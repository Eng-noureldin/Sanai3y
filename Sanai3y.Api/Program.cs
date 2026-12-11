using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using Sanai3y.Api.Middleware;
using Sanai3y.Data;
using Sanai3y.Data.Entities;
using Sanai3y.Data.Enums;
using Sanai3y.Services.Auth;
using Sanai3y.Services.Files;
using Sanai3y.Services.Lookups;
using Sanai3y.Services.Quotes;
using Sanai3y.Services.Requests;
using Sanai3y.Services.Workers;
using Sanai3y.Api.Workers;
using Sanai3y.Services.Reviews;
using Sanai3y.Services.Admin;
using Sanai3y.Services.Chat;
using Sanai3y.Services.Notifications;
using Sanai3y.Api.Hubs;
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllersWithViews();
builder.Services.AddOpenApi();

builder.Services.AddSwaggerGen(options =>
{
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Description = "Enter your JWT token here.",
        In = ParameterLocation.Header,
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT"
    });

    options.AddSecurityRequirement(document =>
        new OpenApiSecurityRequirement
        {
            [new OpenApiSecuritySchemeReference("Bearer", document)] = []
        });
});

// Database Context (Fail fast if missing)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
    throw new InvalidOperationException("Connection string 'DefaultConnection' is not configured.");

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(connectionString));

// CORS policy for the API. The MVC pages are served by this same app (same origin),
// so they never need CORS; these origins are only for external API callers/tools.
var allowedOrigins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>()
    ?? ["http://localhost:5173"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("ClientPolicy", policy =>
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod());
});

// Identity: passwords need at least 8 characters and one digit.
builder.Services.AddIdentityCore<User>(options =>
{
    options.Password.RequireDigit = true;
    options.Password.RequiredLength = 8;
    options.Password.RequireNonAlphanumeric = false;
    options.Password.RequireUppercase = false;
})
.AddRoles<IdentityRole>()
.AddEntityFrameworkStores<AppDbContext>();

// JWT Authentication Configuration (No hardcoded fallback)
var jwtKey = builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException("Jwt:Key is not configured. Set it via user-secrets or environment variables.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(jwtKey)),
            ValidateIssuer = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"] ?? "Sanai3y",
            ValidateAudience = true,
            ValidAudience = builder.Configuration["Jwt:Audience"] ?? "Sanai3y",
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };

        options.Events = new JwtBearerEvents
        {
            // SignalR: browsers cannot set the Authorization header on a WebSocket handshake,
            // so the JavaScript client sends the token as ?access_token=...
            // Only accept it for the chat hub path - REST endpoints must keep using the header.
            OnMessageReceived = ctx =>
            {
                var accessToken = ctx.Request.Query["access_token"];

                if (!string.IsNullOrEmpty(accessToken) &&
                    ctx.HttpContext.Request.Path.StartsWithSegments("/hubs/chat"))
                {
                    ctx.Token = accessToken;
                }

                // MVC pages are server-rendered and cannot attach a bearer header, so the
                // sign-in script mirrors the token into a short-lived cookie. Respect that
                // cookie for page requests only; API calls keep using the Authorization header.
                if (string.IsNullOrEmpty(ctx.Token) &&
                    !ctx.HttpContext.Request.Path.StartsWithSegments("/api"))
                {
                    var cookieToken = ctx.Request.Cookies["sanai3y.auth"];
                    if (!string.IsNullOrEmpty(cookieToken))
                        ctx.Token = cookieToken;
                }

                return Task.CompletedTask;
            },

            // A token can outlive a block, so check the user's status on every request.
            OnTokenValidated = async ctx =>
            {
                var userId = ctx.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
                if (string.IsNullOrEmpty(userId))
                {
                    ctx.Fail("Invalid token.");
                    return;
                }

                var db = ctx.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                var isBlocked = await db.Users
                    .AsNoTracking()
                    .Where(u => u.Id == userId)
                    .Select(u => u.IsBlocked)
                    .FirstOrDefaultAsync();

                if (isBlocked)
                    ctx.Fail("Account is suspended.");
            },

            // MVC pages cannot answer with 401/403, so page requests are redirected to the
            // login screen (or the access-denied page). API and hub requests keep the
            // standard status codes.
            OnChallenge = ctx =>
            {
                var path = ctx.HttpContext.Request.Path;
                var isApi = path.StartsWithSegments("/api") || path.StartsWithSegments("/hubs");

                if (!isApi && !ctx.Response.HasStarted)
                {
                    var returnUrl = path + ctx.HttpContext.Request.QueryString;
                    ctx.Response.Redirect($"/account/login?returnUrl={Uri.EscapeDataString(returnUrl)}");
                    ctx.HandleResponse();
                }

                return Task.CompletedTask;
            },

            OnForbidden = ctx =>
            {
                var path = ctx.HttpContext.Request.Path;
                var isApi = path.StartsWithSegments("/api") || path.StartsWithSegments("/hubs");

                if (!isApi && !ctx.Response.HasStarted)
                {
                    ctx.Response.Redirect("/account/accessdenied");
                }

                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();

// Dependency Injection
builder.Services.AddScoped<IFileService, FileService>();
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<ILookupService, LookupService>();
builder.Services.AddScoped<IWorkerService, WorkerService>();
builder.Services.AddScoped<IRequestService, RequestService>();
builder.Services.AddScoped<IQuoteService, QuoteService>();
builder.Services.AddScoped<IReviewService, ReviewService>();
builder.Services.AddScoped<IAdminService, AdminService>();

// Chat & Notifications
builder.Services.AddScoped<IChatService, ChatService>();
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddScoped<INotificationPublisher, SignalRNotificationPublisher>();

// SignalR
builder.Services.AddSignalR();

builder.Services.AddHostedService<ExpireRequestsWorker>();

var app = builder.Build();

// Global Custom Error Handling Middleware
app.UseMiddleware<ErrorHandlingMiddleware>();

// Ensure core roles exist in ALL environments
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    var roleManager = services.GetRequiredService<RoleManager<IdentityRole>>();

    foreach (var roleName in Enum.GetNames<UserRole>())
    {
        if (!await roleManager.RoleExistsAsync(roleName))
            await roleManager.CreateAsync(new IdentityRole(roleName));
    }

    if (app.Environment.IsDevelopment())
    {
        var context = services.GetRequiredService<AppDbContext>();
        var userManager = services.GetRequiredService<UserManager<User>>();
        var env = services.GetRequiredService<IWebHostEnvironment>();
        await DbSeeder.SeedAsync(context, userManager, roleManager, env.ContentRootPath, env.WebRootPath);
    }
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseHttpsRedirection();
app.UseStaticFiles();

app.UseCors("ClientPolicy");

app.UseAuthentication();
app.UseAuthorization();

// API and hub requests keep their status codes; browser page requests get a friendly
// Arabic error page instead of an empty body.
app.UseStatusCodePages(async context =>
{
    var http = context.HttpContext;
    var path = http.Request.Path;

    if (path.StartsWithSegments("/api") || path.StartsWithSegments("/hubs"))
        return;

    if (http.Response.HasStarted || http.Response.StatusCode < 400)
        return;

    // Already on the error page? Do not loop.
    if (path.StartsWithSegments("/home/error"))
        return;

    http.Response.Redirect($"/home/error?code={http.Response.StatusCode}");
});

// API controllers use [Route("api/...")]; MVC page controllers (e.g. HomeController) use the
// conventional {controller}/{action}/{id?} route. MapControllers keeps the attribute-routed API.
app.MapControllers();
app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}");
app.MapHub<ChatHub>("/hubs/chat");
app.Run();