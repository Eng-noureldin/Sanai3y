# Sanai3y (صنايعي)

A web platform connecting residents of Egypt's new cities with verified tradesmen
— plumbers, electricians, carpenters, AC technicians and painters. Customers post
a home-repair request, verified workers in their district send fixed-price
quotes, the customer accepts one, chats, marks the job complete, and rates the
worker. An administrator verifies workers, manages lookups, blocks users and
hides abusive reviews.

## Tech Stack

- **Backend:** ASP.NET Core Web API (.NET 10), EF Core 10, SQL Server
- **Auth:** ASP.NET Core Identity + JWT (single token, 24 hours)
- **Real-time:** SignalR (chat and in-app notifications)
- **Background work:** one hosted service that expires stale requests hourly
- **Frontend:** ASP.NET Core MVC (Razor views, Arabic RTL) in the same project,
  using the Fetch API and `@microsoft/signalr`
- **Tests:** xUnit against a real SQL Server test database

> **One application, two faces.** `Sanai3y.Api` serves both the JSON API under
> `/api/...` and the MVC front end (Razor views). There is no separate
> front-end project or build step.

## Repository Layout

```text
Sanai3y.sln
├── Sanai3y.Data/          Entities, Enums, AppDbContext, Configurations, Migrations, DbSeeder
├── Sanai3y.Services/      Business logic + DTOs (Auth, Workers, Requests, Quotes, Chat,
│                          Reviews, Notifications, Admin, Lookups, Files)
├── Sanai3y.Api/           Controllers, Hubs/ChatHub, Workers, Middleware, Views, wwwroot, Program.cs
├── Sanai3y.Tests/         xUnit tests against a real SQL Server test database
└── Documentation/         Project and API documentation
```

References flow one way only: **Api → Services → Data**.

## Prerequisites

- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [Docker](https://www.docker.com/products/docker-desktop) for SQL Server — or a
  local SQL Server / LocalDB instance
- `dotnet-ef` tool: `dotnet tool install --global dotnet-ef`

---

## Local Development Setup

> Database passwords and the JWT key are **not** committed. The API fails fast on
> startup if `ConnectionStrings:DefaultConnection` or `Jwt:Key` is missing.

### 1. Start SQL Server (Docker)

Copy `.env.example` to `.env` and set a strong password:

```bash
cp .env.example .env
# Edit .env and set MSSQL_SA_PASSWORD, e.g. Sanai3y_StrongDevPassword_123!
```

Start the database container:

```bash
docker compose up -d --wait
```

If an older container or volume used a different `sa` password, reset it first
with `docker compose down -v`.

### 2. Configure the API secrets (mandatory)

The API reads secrets from `user-secrets`, not `.env`. From the repository root,
replace `<YOUR_DB_PASSWORD>` with the value from `.env`:

```bash
dotnet user-secrets init --project Sanai3y.Api
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=localhost,1433;Database=Sanai3yDb;User Id=sa;Password=<YOUR_DB_PASSWORD>;TrustServerCertificate=True;MultipleActiveResultSets=true;" --project Sanai3y.Api
dotnet user-secrets set "Jwt:Key" "Sanai3y_Super_Secret_Local_Dev_Key_At_Least_32_Chars!" --project Sanai3y.Api
dotnet user-secrets set "Jwt:Issuer" "Sanai3y" --project Sanai3y.Api
dotnet user-secrets set "Jwt:Audience" "Sanai3y" --project Sanai3y.Api
```

For Windows LocalDB instead of Docker, use:
`Server=(localdb)\\MSSQLLocalDB;Database=Sanai3yDb;Trusted_Connection=True;MultipleActiveResultSets=true;`.

### 3. Apply migrations and run the app

```bash
dotnet ef database update --project Sanai3y.Data --startup-project Sanai3y.Api
dotnet run --project Sanai3y.Api
```

The app starts on the URL shown in the console (for example
`http://localhost:5024`). In Development it:

- serves the MVC front end at `/`
- exposes Swagger UI at `/swagger`
- seeds demo data on first run (accounts below)

> Demo accounts are seeded automatically in **Development only**, all with the
> password `Demo@1234`:
> `admin@sanai3y.test`; customers `mona@` and `karim@`; approved workers
> `ahmed.plumber@`, `mahmoud.plumber@`, `sayed.electric@`, `hany.carpenter@` and
> `omar.ac@` (seeded unavailable); one pending worker `tamer.painter@` and one
> rejected worker `walid.plumber@` (all `@sanai3y.test`).

## Running the Tests

The tests need a SQL Server instance. Point them at one with a connection string:

```bash
export Sanai3yTests__ConnectionString="Server=localhost,1433;Database=Sanai3yTestsDb;User Id=sa;Password=<YOUR_DB_PASSWORD>;TrustServerCertificate=True;"
dotnet test Sanai3y.Tests/Sanai3y.Tests.csproj
```

The test fixture creates a fresh schema from the EF Core model and drops it
afterward, so the tests exercise the real `RowVersion`, unique indexes, foreign
keys and check constraints.

## Build

```bash
dotnet build Sanai3y.sln
```

## Pages

The Razor front end is served by the same app. Once it is running, the main pages
are:

| Page | Route | Who |
|------|-------|-----|
| Home | `/` | Everyone |
| Worker directory | `/workers`, `/workers/{id}` | Everyone |
| Login / register | `/account/login`, `/account/register` | Everyone |
| Post a request | `/requests/create` | Customer |
| My requests | `/requests/mine` | Customer |
| Request details | `/requests/{id}` | Customer, Worker |
| Worker profile / verification / nearby | `/worker/profile`, `/worker/verification`, `/worker/requests` | Worker |
| Conversation | `/chats/{id}` | Customer, Worker |
| Admin dashboard and tools | `/admin`, `/admin/workers`, `/admin/users`, `/admin/lookups`, `/admin/reviews` | Admin |

Page controllers only pick a view; each page script in `Sanai3y.Api/wwwroot/js/`
loads its data from the `/api/...` endpoints.

## Documentation

- [Project Documentation](Documentation/Project%20Documentation.md) — overview,
  architecture, frontend, domain model, rules and testing.
- [API Documentation](Documentation/API%20Documentation.md) — every endpoint, its
  authorization, models and status codes.

---

## Repository Rules

- **Do not commit secrets** (`.env`, connection strings, or JWT keys).
- **Do not commit uploaded files** — `Sanai3y.Api/PrivateUploads/` and
  `Sanai3y.Api/wwwroot/uploads/` are git-ignored.
- **Do not push directly to `main`** — open a pull request for every feature or
  fix.

## Continuous Integration

On every push and pull request to `main`, CI builds the solution, starts a SQL
Server service, runs the full test suite, and scans for known-vulnerable NuGet
packages.
