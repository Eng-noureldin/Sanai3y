# Sanai3y 

A web platform connecting residents in Egypt's new cities with verified tradesmen (plumbers, electricians, carpenters, AC technicians, and painters).

## Tech Stack
- **Backend:** ASP.NET Core Web API (.NET 10), EF Core, SQL Server, ASP.NET Core Identity + JWT
- **Frontend:** React + TypeScript (Vite), Axios, Arabic RTL

---

## Local Development Setup

> **Important:** Database passwords and JWT keys are excluded from version control. The API will fail fast on startup if `DefaultConnection` or `Jwt:Key` are not configured in `user-secrets`.

### 1. Start SQL Server (Docker)
Copy `.env.example` to `.env` in the repository root and set a strong `MSSQL_SA_PASSWORD`:

```bash
cp .env.example .env
# Edit .env and set MSSQL_SA_PASSWORD (e.g., Sanai3y#Local2026!)
```

Start the database container:

```bash
docker compose up -d --wait
```

*(Note: If you previously ran an older container/volume with a different `sa` password, reset it first using `docker compose down -v` before running `up`.)*

### 2. Configure API User Secrets (Mandatory)
The .NET API reads secrets from `user-secrets` (not `.env`). Run the following from the repository root, replacing `<YOUR_DB_PASSWORD>` with the password from `.env`:

```bash
dotnet user-secrets init --project Sanai3y.Api
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=localhost,1433;Database=Sanai3yDb;User Id=sa;Password=<YOUR_DB_PASSWORD>;TrustServerCertificate=True;MultipleActiveResultSets=true;" --project Sanai3y.Api
dotnet user-secrets set "Jwt:Key" "Sanai3y_Super_Secret_Local_Dev_Key_At_Least_32_Chars!" --project Sanai3y.Api
dotnet user-secrets set "Jwt:Issuer" "Sanai3y" --project Sanai3y.Api
dotnet user-secrets set "Jwt:Audience" "Sanai3y" --project Sanai3y.Api
```

*(For Windows LocalDB without Docker, set `ConnectionStrings:DefaultConnection` to `"Server=(localdb)\\MSSQLLocalDB;Database=Sanai3yDb;Trusted_Connection=True;MultipleActiveResultSets=true;"`.)*

### 3. Apply Migrations & Run the API

```bash
dotnet ef database update --project Sanai3y.Data --startup-project Sanai3y.Api
dotnet run --project Sanai3y.Api
```

- **Swagger UI (Development):** `http://localhost:<port>/swagger`
- **Demo Accounts:** Seeded automatically on first run (shared password: `Demo@1234`).

### 4. Run the Frontend

```bash
cd client
npm install
npm run dev
```

---

## Repository Rules
- **Do not commit secrets** (`.env`, connection strings, or JWT keys).
- **Do not commit uploaded files** (`Sanai3y.Api/PrivateUploads/` and `Sanai3y.Api/wwwroot/uploads/` are git-ignored).
- **Do not push directly to `main`** — open a Pull Request for every feature or fix.
---

## Developer 5 – Reviews, Chat & Notifications

### 1. Reviews
- Allows customers to submit reviews for workers after a job request is completed.
- Stores review information.
- Updates the worker's average rating.

### 2. Chat & SignalR
- Provides chat functionality between the customer and the worker associated with a job request.
- Uses SignalR for real-time communication.
- Chat hub endpoint: `/hubs/chat`.

### 3. Notifications
- Stores notifications in the database.
- Provides notification-related API functionality.
- Uses SignalR to publish notifications to users in real time.

### API Integration
The API registers the review, chat, and notification services through dependency injection. SignalR is enabled and the chat hub is mapped in the API application.
