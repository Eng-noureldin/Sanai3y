# Sanai3y — Project Documentation

Sanai3y (صنايعي) is a web platform that connects residents of Egypt's new cities
with verified tradesmen — plumbers, electricians, carpenters, AC technicians and
painters. A customer describes a home-repair problem once; matched, verified
workers in that district send fixed-price quotes; the customer compares them,
accepts one, chats with the workers, marks the job complete, and rates the
worker. An administrator verifies workers, keeps the lookup lists tidy, blocks
misbehaving users and hides abusive reviews.

---

## Table of Contents

1. [Overview](#1-overview)
2. [Problem Statement](#2-problem-statement)
3. [Objectives](#3-objectives)
4. [Actors and Core Features](#4-actors-and-core-features)
5. [System Architecture](#5-system-architecture)
6. [Domain Model](#6-domain-model)
7. [Request Lifecycle](#7-request-lifecycle)
8. [Security and Business Rules](#8-security-and-business-rules)
9. [Verification and Testing](#9-verification-and-testing)
10. [Running the Project](#10-running-the-project)

---

## 1. Overview

- **Product:** A two-sided marketplace for home-repair services.
- **Stack:** ASP.NET Core (.NET 10) Web API + MVC, EF Core 10, SQL Server,
  ASP.NET Core Identity + JWT, SignalR.
- **One application, two faces:** the `Sanai3y.Api` project serves both the JSON
  API under `/api/...` and the Arabic, right-to-left MVC front end (Razor views
  under `Views/`). There is no separate front-end server or build step.
- **Scope:** a deliberately small MVP — one job flow, no payments, no emails, no
  disputes. Everything cut is listed as future work.

### Repository layout

```text
Sanai3y.sln
├── Sanai3y.Data/          Entities, Enums, AppDbContext, Configurations, Migrations, DbSeeder
├── Sanai3y.Services/      Business logic: Auth, Workers, Requests, Quotes, Chat,
│                          Reviews, Notifications, Admin, Lookups, Files, Dtos, Common
├── Sanai3y.Api/           Controllers (API + MVC page controllers), Hubs/ChatHub,
│                          Workers/ExpireRequestsWorker, Middleware, Views, wwwroot, Program.cs
├── Sanai3y.Tests/         xUnit tests against a real SQL Server test database
└── docs/                  Project and API documentation , Presentation and Infogram
```

References flow one way only: **Api → Services → Data**. Controllers never touch
`AppDbContext`; business rules live in services.

---

## 2. Problem Statement

People who move to a new city usually have no word-of-mouth network. Finding a
trustworthy plumber or electrician at a fair price is slow and risky: the
neighbourhood is unfamiliar, prices are negotiated blind, and there is no record
of whether a tradesman does good work.

Tradesmen face the mirror problem. A skilled worker with no online presence
cannot reach new residents and has no credible way to prove their reputation.

**Sanai3y closes that gap** by giving both sides one place to meet:

- Customers post a specific problem and receive comparable, fixed-price offers
  from verified workers who actually serve their area.
- Workers get a stream of relevant jobs and build a visible track record (average
  rating, completed-jobs count) that is earned only from completed work.

---

## 3. Objectives

| # | Objective |
|---|-----------|
| 1 | Let customers reach verified tradesmen near them without relying on word of mouth. |
| 2 | Guarantee only identity-verified, unblocked workers can be found, quote and chat. |
| 3 | Make prices comparable with one fixed-price quote per worker per request. |
| 4 | Let the customer pick exactly one quote, safely, even with concurrent clicks. |
| 5 | Expose contact details only after a customer and worker have agreed. |
| 6 | Build worker reputation from real, completed jobs and customer reviews. |
| 7 | Give administrators the tools to keep the platform clean and safe. |
| 8 | Deliver a complete, demonstrable flow in a short graduation-project timeline. |

### Non-goals (out of scope)

Direct requests to one worker, email/SMS OTP, refresh tokens, price ranges, quote
amendments, an intermediate "in progress" state, online payment, worker-to-
customer reviews, blind reviews, disputes, report handling, e-mail notifications,
read receipts and images in chat. See [§Future Work](#future-work).

---

## 4. Actors and Core Features

| Actor | Capabilities |
|-------|--------------|
| **Guest** | Browse cities, professions and verified worker profiles; register and log in. |
| **Customer** | Post a request (with up to 3 photos), review quotes, chat with workers, accept one quote, mark the job complete, rate the worker, cancel an open request. |
| **Worker** | Edit profile, upload verification documents, toggle availability, see matching requests, send/edit/withdraw a quote, chat with customers. |
| **Admin** | Approve or reject workers, manage lookups, block/unblock users, hide reviews, see simple statistics. |
| **System** | A background service expires stale open requests every hour. |

### Feature summary

- **Authentication** — Email + password registration as Customer or Worker, JWT
  login, role-based access, blocked-account enforcement. Admin accounts are
  seeded, never publicly registered.
- **Worker verification** — Upload a national-ID photo and a selfie; admin
  approves or rejects with a reason. Only approved, unblocked workers participate.
- **Worker profiles** — Bio, experience, photo, one home city, several served
  districts, up to three professions, availability.
- **Worker search** — Filter by city/district/profession and rating, paged, sorted
  by rating; guests may browse. Busy (unavailable) workers are hidden by default.
- **Requests** — Customer posts a request with description and optional photos;
  matching approved workers are notified; open requests expire after 7 days.
- **Quotes** — One quote per worker per request (price, duration, note); edit or
  withdraw only while pending and the request is open.
- **Chat** — Plain-text, per-request conversation between the customer and a
  worker, delivered live over SignalR.
- **Review and rating** — The customer rates a completed request once; the
  worker's average rating and count are recalculated from visible reviews.
- **Notifications** — In-app bell, persisted and pushed live over SignalR.
- **Admin** — Pending-worker queue, user management, review moderation, lookup
  management and dashboard statistics.

---

## 5. System Architecture

### Layers

```text
┌───────────────────────────────────────────────────────────────┐
│  Sanai3y.Api                                                  │
│  Controllers ──► Services ──► AppDbContext                    │
│  Hubs/ChatHub        ▲                                        │
│  ExpireRequestsWorker│ (hourly)                               │
│  Middleware/ErrorHandlingMiddleware                           │
└───────────────────────────────┬───────────────────────────────┘
                                │ EF Core
                     ┌──────────▼──────────┐
                     │  SQL Server          │
                     └─────────────────────┘
```

- **Controllers** read the current user id from the JWT, call one service method,
  and return a DTO. They contain no business rules.
- **Services** own all rules, query `AppDbContext`, and throw `BusinessException`
  when a rule is broken. Each service has an interface, registered with
  `AddScoped`.
- **Data** holds entities, enums, EF Core configurations and migrations.

### Runtime components

| Component | Responsibility |
|-----------|----------------|
| **REST API** (`/api/...`) | The JSON surface consumed by the MVC pages and any API client. |
| **MVC front end** (`Views/`) | Arabic RTL Razor pages served by the same app. Page JavaScript calls the API with the JWT from `localStorage`. |
| **SignalR hub** (`/hubs/chat`) | Live chat messages (`ReceiveMessage`) and bell notifications (`ReceiveNotification`). The browser authenticates the WebSocket with `?access_token=`. |
| **Error-handling middleware** | Turns `BusinessException` into `400 { "message": ... }` and any other exception into `500` with a generic message. |
| **`ExpireRequestsWorker`** | A hosted `BackgroundService` that moves Open requests past their expiry to Expired and notifies each customer. |

### Front end (MVC + page JavaScript)

The front end is plain Razor views plus page scripts; there is no SPA, bundler or
separate build step. Each page is served by a thin **page controller** that only
selects a view, while the data comes from the JSON API with `fetch`.

- **Page controllers** live next to the API controllers but use page routes and
  `[Authorize]`: `HomeController` (`/`, `/home/error`), `AccountController`
  (`/account/login`, `/account/register`, `/account/accessdenied`),
  `PagesWorkersController` (`/workers`, `/workers/{id}`), `RequestsController`
  (`/requests/create`, `/requests/mine`, `/requests/{id}`), `WorkerPagesController`
  (`/worker/profile`, `/worker/verification`, `/worker/requests`),
  `ChatsController` (`/chats/{id}`) and `AdminPagesController`
  (`/admin`, `/admin/workers`, `/admin/users`, `/admin/lookups`, `/admin/reviews`).
- **Shared scripts** load on every page from `_Layout.cshtml`: `api.js` (fetch
  wrapper and bearer token), `session.js` (current user in `localStorage`),
  `ui.js` (DOM helpers, Arabic date/number formatting, badges, toasts),
  `lookups.js` (cached cities/districts/professions), `shell.js` (role-aware nav
  and user menu), `notifications.js` and `signalr.js` (live updates).
- **Page scripts** (`wwwroot/js/<page>.js`) are included per view through a
  `@section Scripts` block and render the page from the API response.
- **Access control on pages** mirrors the JWT into a path-wide cookie
  (`sanai3y.auth`) at sign-in, so server-rendered pages can apply `[Authorize]`.
  Unauthenticated page requests redirect to `/account/login?returnUrl=...` and
  forbidden ones to `/account/accessdenied`; API and hub requests keep `401`/`403`.
- **Error pages:** browser requests that miss a route (or fail) are redirected to
  `/home/error?code=...`, which renders an Arabic message for 404/403/401/500.
  API and hub responses are never redirected.

### Cross-cutting concerns

- **Authentication:** ASP.NET Core Identity + JWT bearer tokens (one token, 24h).
  The token carries `NameIdentifier`, `Name` and `Role` claims.
- **Blocked users:** validated on every request via the JWT `OnTokenValidated`
  event, so a block takes effect on the next call even with a valid token.
- **Pagination:** list endpoints that page return `PagedResult<T>`
  `{ Items, Page, PageSize, TotalCount, TotalPages, HasPreviousPage, HasNextPage }`.
- **Files:** public images under `wwwroot/uploads`; ID photos in a private folder
  outside `wwwroot`, served only through the admin endpoint.

---

## 6. Domain Model

Fourteen tables, all `nvarchar` for Arabic text, money as `decimal(18,2)`, dates
stored in UTC, enums stored as `int`.

| Entity | Key fields | Notes |
|--------|-----------|-------|
| **User** (IdentityUser) | Id, FullName (100), Email (unique), PhoneNumber, Role, IsBlocked, CreatedAt | One account per email; nav WorkerProfile. |
| **WorkerProfile** | UserId (PK/FK), CityId, Bio (500), ExperienceYears, PhotoUrl, IsAvailable, VerificationStatus, IdPhotoPath, SelfiePath, RejectReason (300), CompletedJobsCount, AvgRating (3,2), RatingCount | `CanWork()` = Approved and not blocked. |
| **City** | Id, Name (100), IsActive | Lookup; deactivated instead of deleted. |
| **District** | Id, CityId, Name (100), IsActive | Lookup scoped to a city. |
| **Profession** | Id, Name (100), IsActive | Lookup. |
| **WorkerProfession** | WorkerId, ProfessionId | Composite PK join. |
| **WorkerDistrict** | WorkerId, DistrictId | Composite PK join. |
| **JobRequest** | Id, CustomerId, ProfessionId, DistrictId, Description (1000), Status, AcceptedQuoteId?, CancelReason? (300), ExpiresAt, CompletedAt?, CreatedAt, RowVersion | `IsOpen(now)` = Open and now < ExpiresAt. Concurrency guard. |
| **RequestPhoto** | Id, JobRequestId, Url | Up to 3 photos per request. |
| **Quote** | Id, JobRequestId, WorkerId, Price, DurationDays, Note (500), Status, CreatedAt | Unique (JobRequestId, WorkerId). `IsPending()`. |
| **Conversation** | Id, JobRequestId, CustomerId, WorkerId, CreatedAt | Unique (JobRequestId, CustomerId, WorkerId). `HasMember(userId)`. |
| **Message** | Id, ConversationId, SenderId, Body (1000), SentAt | Indexed by (ConversationId, SentAt). |
| **Review** | Id, JobRequestId (unique), CustomerId, WorkerId, Stars (1–5), Comment? (500), IsHidden, CreatedAt | One review per request. |
| **Notification** | Id, UserId, Text (300), Link (200), IsRead, CreatedAt | Indexed by (UserId, IsRead) for the bell. |

### Enums

| Enum | Values |
|------|--------|
| UserRole | `Customer = 1`, `Worker = 2`, `Admin = 3` |
| VerificationStatus | `NotSubmitted = 0`, `Pending = 1`, `Approved = 2`, `Rejected = 3` |
| RequestStatus | `Open = 1`, `Agreed = 2`, `Completed = 3`, `Cancelled = 4`, `Expired = 5` |
| QuoteStatus | `Pending = 1`, `Accepted = 2`, `Rejected = 3`, `Withdrawn = 4` |

### Database integrity

- **Unique indexes:** `Users.Email`, `Quotes(JobRequestId, WorkerId)`,
  `Conversations(JobRequestId, CustomerId, WorkerId)`, `Reviews.JobRequestId`.
- **Performance indexes:** `JobRequests(Status, ProfessionId, DistrictId)`,
  `JobRequests(CustomerId)`, `WorkerDistricts(DistrictId)`,
  `Messages(ConversationId, SentAt)`, `Notifications(UserId, IsRead)`.
- **Check constraints:** `Reviews.Stars BETWEEN 1 AND 5`, `Quotes.Price > 0`,
  `Quotes.DurationDays > 0`.
- **Delete behaviour:** `Restrict` on every foreign key to `Users` (SQL Server
  forbids multiple cascade paths); `Cascade` where a child cannot exist alone
  (for example request photos, messages); `NoAction` for the circular
  `JobRequest.AcceptedQuoteId → Quote` link.

---

## 7. Request Lifecycle

A request moves through exactly these states:

```text
                 accept quote
   ┌──► Open ─────────────────► Agreed ─────────────► Completed
   │      │  \                     │
   │      │   \ cancel             │ cancel (reason)
   │      │    ▼                   ▼
   │      │  Cancelled           Cancelled
   │      │
   │      └──► Expired (system, after 7 days)
   │
   └─────────────── created by customer ────────────────
```

| From | To | Who | When |
|------|----|-----|------|
| — | Open | Customer | Posts the request; ExpiresAt = now + 7 days. |
| Open | Agreed | Customer (owner) | Accepts one pending quote; others become Rejected. |
| Open | Cancelled | Customer (owner) | Reason optional; pending quotes become Rejected. |
| Open | Expired | System | ExpiresAt passed. |
| Agreed | Completed | Customer (owner) | CompletedAt set; worker's CompletedJobsCount + 1. |
| Agreed | Cancelled | Customer or accepted worker | Reason required. |

---

## 8. Security and Business Rules

### Authentication and authorization

- Passwords: minimum 8 characters with at least one letter and one digit.
- One JWT valid for 24 hours, carrying the user id, name and role.
- Role guards use `[Authorize(Roles = "...")]` on both the API action (the real
  protection) and, when added, the MVC page action (redirect to login).
- **Blocked users** cannot log in, and every authenticated request re-checks the
  block flag, so blocking is immediate.
- Admin accounts exist only through seeding (or another admin); public
  registration accepts only `Customer` or `Worker`.
- Phone numbers appear in a request's details only when the request is Agreed or
  Completed **and** the viewer is the customer or the accepted worker.

### Business rules

1. Only workers where `CanWork()` is true (approved and not blocked) appear in
   search, see matching requests, quote and chat.
2. A worker sees an Open request only if it matches one of their professions and
   one of their served districts.
3. One quote per worker per request; a quote can be edited or withdrawn only while
   Pending and the request is Open.
4. Exactly one quote can be accepted: the request is loaded with its quotes, the
   statuses change, and a single `SaveChangesAsync` commits them. A
   `DbUpdateConcurrencyException` (RowVersion clash) yields
   "This request was already updated. Please refresh."
5. Phone reveal is gated as described above.
6. Only the customer of a Completed request can review it, once. After the review
   is saved, the worker's `AvgRating` (rounded to one decimal) and `RatingCount`
   are recalculated from visible reviews. Hiding a review recalculates them too.
7. Blocked users cannot log in, and requests from a blocked user are rejected even
   with a valid token.
8. A user can only read or send messages in conversations they belong to — checked
   in both the chat service and the SignalR hub.
9. File uploads are limited to `.jpg`, `.jpeg` and `.png`, at most 5 MB, renamed to
   a GUID and validated by content (magic bytes) before saving.
10. Notifications are created through `INotificationService.NotifyAsync`, which
    saves the row and pushes `ReceiveNotification`. They fire on: a new matching
    request (to workers), a new quote (to the customer), quote acceptance and
    rejection (to workers), a new message, worker approval/rejection, job
    completion and request expiry. They are sent after the data is committed and
    never fail the caller.

### Upload security

- Extensions are checked, size is capped at 5 MB, and the magic bytes must match a
  real JPEG/PNG.
- Public images are written under `wwwroot/uploads`; ID photos and selfies are
  written to a private folder outside `wwwroot` and can only be streamed through
  the admin-only document endpoint.

---

## 9. Verification and Testing

The suite is xUnit against a **real SQL Server test database** (created from the
EF Core model and dropped afterward), so RowVersion, unique indexes, foreign keys
and check constraints behave exactly as in production. The EF Core InMemory
provider is deliberately not used because it ignores all of those.

| Area | Coverage |
|------|----------|
| Quote acceptance | Concurrent double-accept only lets one win; RowVersion changes on update. |
| Admin | Approve/reject state guards, block/unblock (admins cannot be blocked), hide-review rating recalculation, dashboard counters, lookup CRUD and uniqueness. |
| Ratings | Creating reviews averages stars and rounds to one decimal. |
| Schema | Check constraints reject out-of-range stars and non-positive prices/durations; worker profiles expose raw lookup ids. |

### Running the tests

A SQL Server instance is required (the Docker container from the README works).
Point the tests at it with a connection string and run:

```bash
export Sanai3yTests__ConnectionString="Server=localhost,1433;Database=Sanai3yTestsDb;User Id=sa;Password=<YOUR_DB_PASSWORD>;TrustServerCertificate=True;"
dotnet test Sanai3y.Tests/Sanai3y.Tests.csproj
```

Continuous integration runs the build, the full test suite against a SQL Server
service, and a vulnerable-package scan on every push and pull request to `main`.

### Manual smoke checks

1. Register a worker at `/account/register?role=Worker`, upload verification at
   `/worker/verification`, and confirm the worker appears on `/admin/workers`.
2. Approve the worker as an admin and confirm the worker receives a bell
   notification and can open `/worker/requests`.
3. As a customer, post a request at `/requests/create`; confirm matching workers
   see it in their nearby list and are notified.
4. Submit quotes as two workers from `/requests/{id}`; accept one and confirm the
   other is rejected and the phones are revealed only to the two participants.
5. Complete the job, rate the worker from the review card on the request page, and
   confirm the worker's rating updates and the card no longer appears.
6. Block a user from `/admin/users` and confirm their next request is refused.

---

## 10. Running the Project

See the repository `README.md` for the full setup. In short:

1. Start SQL Server with `docker compose up -d --wait` (after setting
   `MSSQL_SA_PASSWORD` in `.env`).
2. Configure `ConnectionStrings:DefaultConnection` and `Jwt:Key/Issuer/Audience`
   with `dotnet user-secrets`.
3. Apply migrations: `dotnet ef database update --project Sanai3y.Data --startup-project Sanai3y.Api`.
4. Run: `dotnet run --project Sanai3y.Api` and open Swagger in Development.

Demo accounts are seeded on first run with the shared password `Demo@1234`.

### Future Work

Deliberately excluded from this MVP: direct requests to a single worker, email OTP
and refresh tokens, price ranges and quote amendments, an "in progress" state and
auto-completion, payments, two-way/blind reviews, disputes and reports, email
notifications, read receipts, images in chat, and a heavier architecture
(CQRS, MediatR, microservices).
