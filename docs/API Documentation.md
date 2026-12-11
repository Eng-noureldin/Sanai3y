# Sanai3y — API Documentation

The Sanai3y backend exposes a JSON API under `/api/...` and a SignalR hub under
`/hubs/chat`. This document lists every endpoint, the authentication and role it
requires, its request and response models, and the status codes it returns.

- **Base URL (local):** everything is relative to the API host, for example
  `http://localhost:5024`. The paths below are written relative to that host.
- **Content type:** JSON (`application/json`) unless noted as
  `multipart/form-data`.
- **Dates:** ISO-8601, UTC.
- **Enums:** serialized as their integer values (for example
  `RequestStatus.Open = 1`).
- **Pages are not API routes:** the same host also serves the Arabic MVC front end
  at page routes such as `/workers`, `/requests/{id}` and `/admin`. Those return
  HTML and are listed in the Project Documentation; only `/api/...` paths below
  return JSON.

---

## Table of Contents

1. [Conventions](#1-conventions)
2. [Authentication](#2-authentication)
3. [Endpoints](#3-endpoints)
   - [Auth](#31-auth)
   - [Lookups](#32-lookups)
   - [Workers](#33-workers)
   - [Requests](#34-requests)
   - [Quotes](#35-quotes)
   - [Chat](#36-chat)
   - [Reviews](#37-reviews)
   - [Notifications](#38-notifications)
   - [Admin](#39-admin)
   - [SignalR Hub](#310-signalr-hub)
4. [Standard Status Codes](#4-standard-status-codes)
5. [Shared Models](#5-shared-models)

---

## 1. Conventions

### Authorization header

Authenticated endpoints expect a bearer token:

```text
Authorization: Bearer <jwt>
```

### Roles

`Guest` (no token), `Customer`, `Worker`, `Admin`. A role guard returns `403` when
the caller is authenticated but lacks the role, and `401` when there is no token.

### Paged results

List endpoints that page return a `PagedResult<T>`:

```json
{
  "items": [],
  "page": 1,
  "pageSize": 10,
  "totalCount": 42,
  "totalPages": 5,
  "hasPreviousPage": false,
  "hasNextPage": true
}
```

Query parameters `page` (1-based, default `1`) and `pageSize` (default `10`,
clamped by each service, usually to 50) control paging where shown.

### Errors

Validation failures (data annotations) return `400` with a `ProblemDetails`
body. Business-rule violations return `400` with:

```json
{ "message": "A human-readable explanation." }
```

Unhandled errors return `500` with a generic `{ "message": ... }`.

---

## 2. Authentication

1. `POST /api/auth/register` with a role of `Customer` or `Worker` (never
   `Admin`).
2. `POST /api/auth/login` to receive a JWT.
3. Send `Authorization: Bearer <token>` on every protected call.

The token carries the user id, full name and role. It is valid for 24 hours.
Requests from a blocked user are rejected even with a valid token.

---

## 3. Endpoints

### 3.1 Auth

#### `POST /api/auth/register` — Guest

Create a Customer or Worker account and receive a token.

**Request (JSON):**

```json
{
  "fullName": "Mona Ahmed",
  "email": "mona@example.com",
  "phoneNumber": "01011112222",
  "password": "Secret123",
  "role": 1
}
```

| Field | Rules |
|-------|-------|
| `fullName` | required, max 100 |
| `email` | required, valid email, max 256, unique |
| `phoneNumber` | required, valid phone, max 20 |
| `password` | required, min 8, at least one letter and one digit |
| `role` | required, `1` (Customer) or `2` (Worker) |

**Response `200`:** `AuthResultDto`

```json
{ "token": "<jwt>", "userId": "...", "fullName": "Mona Ahmed", "role": 1 }
```

**Status codes:** `200` success · `400` validation error or email already used.

#### `POST /api/auth/login` — Guest

```json
{ "email": "mona@example.com", "password": "Secret123" }
```

**Response `200`:** `AuthResultDto` (same shape as register).

**Status codes:** `200` success · `400` invalid credentials or account
suspended.

---

### 3.2 Lookups

Public reference data. Inactive cities, districts and professions are omitted.

#### `GET /api/cities` — Guest

**Response `200`:** `LookupItemDto[]`

```json
[ { "id": 1, "name": "New Cairo" } ]
```

#### `GET /api/cities/{cityId}/districts` — Guest

**Response `200`:** `LookupItemDto[]` for the city's active districts.

#### `GET /api/professions` — Guest

**Response `200`:** `LookupItemDto[]`.

---

### 3.3 Workers

#### `GET /api/workers` — Guest

Search verified workers. Query parameters (all optional):

| Parameter | Type | Meaning |
|-----------|------|---------|
| `page` | int | 1-based page (default 1). |
| `pageSize` | int | Page size (default 10, max 50). |
| `search` | string | Name search. |
| `cityId` | int | Filter by city. |
| `districtId` | int | Filter by served district. |
| `professionId` | int | Filter by profession. |
| `minRating` | decimal | Minimum average rating. |
| `isAvailable` | bool | When omitted, only available workers are returned. |

Results are sorted by rating (descending) and return
`PagedResult<WorkerListItemDto>`:

```json
{
  "items": [
    {
      "id": "...",
      "fullName": "Ahmed Plumber",
      "photoUrl": "/uploads/x.jpg",
      "cityName": "New Cairo",
      "professions": ["Plumbing"],
      "experienceYears": 5,
      "avgRating": 4.6,
      "ratingCount": 14,
      "completedJobsCount": 18,
      "isAvailable": true
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalCount": 1,
  "totalPages": 1,
  "hasPreviousPage": false,
  "hasNextPage": false
}
```

**Status codes:** `200`.

#### `GET /api/workers/{id}` — Guest

A worker's public profile including recent reviews.

**Response `200`:** `WorkerDetailsDto`

```json
{
  "id": "...",
  "fullName": "Ahmed Plumber",
  "photoUrl": "...",
  "bio": "...",
  "cityName": "New Cairo",
  "districts": ["Fifth Settlement"],
  "professions": ["Plumbing"],
  "experienceYears": 5,
  "avgRating": 4.6,
  "ratingCount": 14,
  "completedJobsCount": 18,
  "isAvailable": true,
  "reviews": [
    { "customerName": "Mona", "stars": 5, "comment": "...", "createdAt": "..." }
  ]
}
```

**Status codes:** `200` · `404` worker not found.

#### `GET /api/workers/me` — Worker

The signed-in worker's own profile, including raw ids for the edit form.

**Response `200`:** `WorkerProfileDto`

```json
{
  "id": "...",
  "fullName": "...",
  "photoUrl": "...",
  "bio": "...",
  "cityName": "New Cairo",
  "districts": ["Fifth Settlement"],
  "professions": ["Plumbing"],
  "cityId": 1,
  "districtIds": [2],
  "professionIds": [1],
  "experienceYears": 5,
  "avgRating": 4.6,
  "ratingCount": 14,
  "completedJobsCount": 18,
  "isAvailable": true,
  "verificationStatus": "Approved",
  "rejectReason": null
}
```

**Status codes:** `200` · `401` no token · `403` not a worker · `404` no
profile.

#### `PUT /api/workers/me` — Worker

Update the signed-in worker's profile.

**Request (JSON):** `UpdateWorkerProfileDto`

```json
{
  "fullName": "Ahmed Plumber",
  "bio": "Licensed plumber.",
  "cityId": 1,
  "districtIds": [2, 3],
  "professionIds": [1],
  "experienceYears": 5,
  "photoUrl": "/uploads/x.jpg",
  "isAvailable": true
}
```

| Field | Rules |
|-------|-------|
| `fullName` | required, max 100 |
| `bio` | max 500 |
| `cityId` | required, must be an active city |
| `districtIds` | at least one, all active and in the selected city |
| `professionIds` | at least one, at most 3 |
| `experienceYears` | 0–60 |
| `isAvailable` | boolean |

**Response `200`:** `{ "message": "Worker profile updated successfully." }`

**Status codes:** `200` · `400` rule/validation error · `401` · `403` not a
worker.

#### `POST /api/workers/me/verification` — Worker

Upload verification documents. `multipart/form-data` with two files:

| Field | Type |
|-------|------|
| `idPhoto` | image |
| `selfie` | image |

Only `.jpg`, `.jpeg` and `.png`, at most 5 MB each. The worker's status becomes
`Pending` and the files are stored privately.

**Response `200`:** `{ "message": "Verification documents uploaded successfully." }`

**Status codes:** `200` · `400` invalid or missing file · `401` · `403` not a
worker.

---

### 3.4 Requests

#### `POST /api/requests` — Customer

Create a job request. `multipart/form-data`.

| Field | Type | Rules |
|-------|------|-------|
| `professionId` | int | required, active profession |
| `districtId` | int | required, active district |
| `description` | string | required, 20–1000 characters |
| `photos` | files | optional, up to 3 images |

**Response `200`:** `{ "id": 12 }`

**Status codes:** `200` · `400` validation/rule error · `401` · `403` not a
customer.

#### `GET /api/requests/mine` — Customer

The signed-in customer's requests. Accepts `page`/`pageSize` query parameters but
returns a **plain JSON array** of `RequestListItemDto` (not a `PagedResult`
envelope):

```json
[
  {
    "id": 12,
    "description": "...",
    "professionName": "Plumbing",
    "districtName": "Fifth Settlement",
    "status": "Open",
    "quotesCount": 2,
    "createdAt": "...",
    "expiresAt": "..."
  }
]
```

**Status codes:** `200` · `401` · `403` not a customer.

#### `GET /api/requests/nearby` — Worker

Open requests matching the worker's professions and districts. Accepts
`page`/`pageSize` and returns a **plain JSON array** of `RequestListItemDto`.

**Status codes:** `200` · `401` · `403` not a worker.

#### `GET /api/requests/{id}` — Customer or Worker

Full request details, including the quotes table. Phone numbers are populated
only when the request is Agreed or Completed **and** the caller is the customer
or the accepted worker. Visibility: the customer, the accepted worker, any worker
who has quoted, an admin, or a matching available worker may view it.

**Response `200`:** `RequestDetailsDto`

```json
{
  "id": 12,
  "description": "...",
  "professionName": "Plumbing",
  "districtName": "Fifth Settlement",
  "status": "Agreed",
  "createdAt": "...",
  "expiresAt": "...",
  "completedAt": null,
  "cancelReason": null,
  "photoUrls": ["/uploads/..."],
  "customerName": "Mona Ahmed",
  "customerPhone": "01011112222",
  "workerName": "Ahmed Plumber",
  "acceptedWorkerPhone": "01112345678",
  "hasReview": false,
  "quotes": [
    {
      "id": 5,
      "workerId": "...",
      "workerName": "Ahmed Plumber",
      "workerAvgRating": 4.6,
      "workerRatingCount": 14,
      "workerCompletedJobs": 18,
      "price": 300.0,
      "durationDays": 1,
      "note": "...",
      "status": 2,
      "createdAt": "...",
      "isMine": false
    }
  ]
}
```

**Status codes:** `200` · `400` not found or not allowed to view · `401`.

#### `POST /api/requests/{id}/cancel` — Customer or accepted Worker

Cancel a request.

**Request (JSON, optional body):**

```json
{ "reason": "Postponed renovation." }
```

| Field | Rules |
|-------|-------|
| `reason` | optional for an Open request; **required** when cancelling an Agreed request; max 300 |

**Response `204`:** No content.

**Status codes:** `204` · `400` not found, wrong state, missing reason or not
allowed · `401`.

#### `POST /api/requests/{id}/complete` — Customer

Mark an Agreed request Completed (sets `CompletedAt`, increments the worker's
completed-jobs count).

**Response `204`:** No content.

**Status codes:** `204` · `400` not found, not the owner, or not Agreed · `401`
· `403` not a customer.

---

### 3.5 Quotes

#### `POST /api/requests/{id}/quotes` — Worker

Send a quote for an open, matching request (one per worker per request).

**Request (JSON):**

```json
{ "price": 300.0, "durationDays": 1, "note": "Available today." }
```

| Field | Rules |
|-------|-------|
| `price` | 1–1,000,000 EGP |
| `durationDays` | 1–365 |
| `note` | optional, max 500 |

**Response `200`:** `QuoteDto`

```json
{
  "id": 5,
  "jobRequestId": 12,
  "workerId": "...",
  "price": 300.0,
  "durationDays": 1,
  "note": "...",
  "status": 1,
  "createdAt": "..."
}
```

**Status codes:** `200` · `400` rule/validation error · `401` · `403` not a
worker.

#### `PUT /api/quotes/{id}` — Worker

Edit a pending quote while the request is still open. Body: same as create.

**Response `200`:** `QuoteDto`.

**Status codes:** `200` · `400` rule/validation error · `401` · `403` not a
worker.

#### `POST /api/quotes/{id}/withdraw` — Worker

Withdraw a pending quote.

**Response `200`:** `QuoteDto` with `status: 4` (Withdrawn).

**Status codes:** `200` · `400` rule error · `401` · `403` not a worker.

#### `POST /api/quotes/{id}/accept` — Customer

Accept one quote. In a single save the accepted quote becomes Accepted, the
others Rejected, and the request becomes Agreed. Concurrency is guarded by
`RowVersion`.

**Response `200`:** `QuoteDto` with `status: 2` (Accepted).

**Status codes:** `200` · `400` not found, not your request, not open, or
already accepted from another tab · `401` · `403` not a customer.

---

### 3.6 Chat

#### `POST /api/requests/{requestId}/chat` — Customer or Worker

Get or create the conversation for a request.

**Request (JSON, optional):** `{ "workerId": "..." }` (used when the customer
starts a chat with a specific worker).

**Response `200`:** `{ "conversationId": 7 }`

**Status codes:** `200` · `400` rule error · `401`.

#### `GET /api/chats/{conversationId}/messages` — Participant

Messages in a conversation the caller belongs to.

**Response `200`:** `MessageDto[]`

```json
[
  {
    "id": 1,
    "conversationId": 7,
    "senderId": "...",
    "senderName": "Mona Ahmed",
    "body": "Hi",
    "sentAt": "..."
  }
]
```

**Status codes:** `200` · `400` not a member · `401`.

---

### 3.7 Reviews

#### `POST /api/requests/{jobRequestId}/review` — Customer

Review the worker of a Completed request (once). Recalculates the worker's
rating.

**Request (JSON):**

```json
{ "stars": 5, "comment": "Great work!" }
```

| Field | Rules |
|-------|-------|
| `stars` | 1–5 |
| `comment` | optional, max 500 |

**Response `200`:** `{ "id": 3 }`

**Status codes:** `200` · `400` not found, not completed, not the owner, or
already reviewed · `401` · `403` not a customer.

#### `GET /api/workers/{workerId}/reviews` — Guest

Paged reviews for a worker. Query: `page`, `pageSize`.

**Response `200`:** `PagedResult<ReviewDto>`

```json
{
  "items": [
    {
      "id": 3,
      "jobRequestId": 12,
      "customerName": "Mona Ahmed",
      "stars": 5,
      "comment": "Great work!",
      "createdAt": "..."
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalCount": 1,
  "totalPages": 1,
  "hasPreviousPage": false,
  "hasNextPage": false
}
```

**Status codes:** `200`.

---

### 3.8 Notifications

#### `GET /api/notifications` — Logged in

The caller's notifications (newest first).

**Response `200`:** `NotificationDto[]`

```json
[
  {
    "id": 9,
    "text": "Your quote was accepted",
    "link": "/requests/12",
    "isRead": false,
    "createdAt": "..."
  }
]
```

**Status codes:** `200` · `401`.

#### `POST /api/notifications/{id}/read` — Logged in

Mark one of the caller's notifications as read.

**Response `204`:** No content.

**Status codes:** `204` · `400` not found or not owned · `401`.

---

### 3.9 Admin

Every endpoint below requires the **Admin** role and lives under `/api/admin`.

#### Workers and verification

| Method & path | Purpose | Response |
|---------------|---------|----------|
| `GET /api/admin/workers/pending?page=&pageSize=` | Pending-verification workers. | `PagedResult<AdminWorkerDto>` |
| `GET /api/admin/workers/{workerId}/documents/{type}` | Stream a private document; `type` is `id` or `selfie`. | The image file (for example `image/jpeg`) |
| `POST /api/admin/workers/{workerId}/approve` | Approve a pending worker (notifies them). | `204` |
| `POST /api/admin/workers/{workerId}/reject` | Reject with a reason (notifies them). Body: `{ "reason": "..." }` (required, max 500). | `204` |

`AdminWorkerDto`:

```json
{
  "userId": "...",
  "fullName": "Tamer Painter",
  "email": "...",
  "phoneNumber": "...",
  "cityName": "New Cairo",
  "professions": ["Painting"],
  "districts": ["Fifth Settlement"],
  "experienceYears": 5,
  "bio": "...",
  "verificationStatus": "Pending",
  "rejectReason": null,
  "hasIdPhoto": true,
  "hasSelfie": true
}
```

#### Users

| Method & path | Purpose | Response |
|---------------|---------|----------|
| `GET /api/admin/users?search=&page=&pageSize=` | Search users. | `PagedResult<AdminUserDto>` |
| `POST /api/admin/users/{userId}/block` | Block a user. | `204` |
| `POST /api/admin/users/{userId}/unblock` | Unblock a user. | `204` |

`AdminUserDto`:

```json
{
  "id": "...",
  "fullName": "Mona Ahmed",
  "email": "...",
  "phoneNumber": "...",
  "role": "Customer",
  "isBlocked": false,
  "verificationStatus": "",
  "createdAt": "..."
}
```

Blocking an administrator is refused (`400`).

#### Reviews

| Method & path | Purpose | Response |
|---------------|---------|----------|
| `GET /api/admin/reviews?page=&pageSize=` | All reviews, including hidden. | `PagedResult<AdminReviewDto>` |
| `POST /api/admin/reviews/{reviewId}/hide` | Hide a review and recalculate the worker's rating. | `204` |

`AdminReviewDto`:

```json
{
  "id": 3,
  "jobRequestId": 12,
  "customerName": "Mona Ahmed",
  "workerName": "Hany Carpenter",
  "workerId": "...",
  "stars": 5,
  "comment": "...",
  "isHidden": false,
  "createdAt": "..."
}
```

#### Statistics

`GET /api/admin/stats` → `AdminStatsDto`

```json
{
  "totalUsers": 10,
  "totalCustomers": 2,
  "totalWorkers": 7,
  "pendingVerifications": 1,
  "approvedWorkers": 5,
  "blockedUsers": 0,
  "totalRequests": 17,
  "openRequests": 10,
  "agreedRequests": 4,
  "completedRequests": 1,
  "cancelledRequests": 1,
  "expiredRequests": 1,
  "totalQuotes": 9,
  "totalReviews": 1
}
```

#### Lookups (write side)

| Method & path | Purpose | Body | Response |
|---------------|---------|------|----------|
| `GET /api/admin/lookups/cities` | All cities, active or not. | — | `AdminLookupDto[]` |
| `POST /api/admin/lookups/cities` | Create a city. | `{ "name": "..." }` | `201` `{ "id": n }` |
| `PUT /api/admin/lookups/cities/{id}` | Rename a city. | `{ "name": "..." }` | `204` |
| `POST /api/admin/lookups/cities/{id}/active` | Toggle active. | `{ "isActive": false }` | `204` |
| `GET /api/admin/lookups/districts` | All districts. | — | `AdminLookupDto[]` |
| `POST /api/admin/lookups/districts` | Create a district. | `{ "name": "...", "cityId": 1 }` | `201` `{ "id": n }` |
| `PUT /api/admin/lookups/districts/{id}` | Rename a district. | `{ "name": "..." }` | `204` |
| `POST /api/admin/lookups/districts/{id}/active` | Toggle active. | `{ "isActive": false }` | `204` |
| `GET /api/admin/lookups/professions` | All professions. | — | `AdminLookupDto[]` |
| `POST /api/admin/lookups/professions` | Create a profession. | `{ "name": "..." }` | `201` `{ "id": n }` |
| `PUT /api/admin/lookups/professions/{id}` | Rename a profession. | `{ "name": "..." }` | `204` |
| `POST /api/admin/lookups/professions/{id}/active` | Toggle active. | `{ "isActive": false }` | `204` |

`AdminLookupDto`:

```json
{ "id": 1, "name": "New Cairo", "isActive": true, "cityId": null, "cityName": null }
```

For districts, `cityId` and `cityName` are populated. Names are unique per scope
(city names globally, districts within their city, professions globally); a
duplicate is a `400`.

**Admin status codes:** `200`/`201`/`204` as shown · `400` rule/validation error
(for example duplicate name, missing city, blocking an admin) · `401` no token ·
`403` not an admin.

---

### 3.10 SignalR Hub

**Endpoint:** `/hubs/chat` — requires an authenticated user.

The browser cannot set an `Authorization` header on a WebSocket handshake, so the
client passes the token as a query string parameter:

```text
/hubs/chat?access_token=<jwt>
```

**Client → server**

| Method | Arguments | Result |
|--------|-----------|--------|
| `JoinConversation` | `conversationId` | Joins the conversation group (must be a member). |
| `SendMessage` | `conversationId`, `text` | Persists a message and broadcasts it to the group. |

**Server → client**

| Event | Payload | Meaning |
|-------|---------|---------|
| `ReceiveMessage` | `MessageDto` | A new chat message in a joined conversation. |
| `ReceiveNotification` | `NotificationDto` | A new bell notification for this user. |

Sending to a conversation the user does not belong to raises a `HubException`
("You are not allowed to join this conversation.").

---

## 4. Standard Status Codes

| Code | Meaning |
|------|---------|
| `200 OK` | Success with a body. |
| `201 Created` | A lookup was created (returns its id). |
| `204 No Content` | Success with no body (state changes such as approve, block, hide, cancel, complete, mark-read). |
| `400 Bad Request` | Validation error (`ProblemDetails`) or a broken business rule (`{ "message": ... }`). |
| `401 Unauthorized` | No token, an invalid token, or a blocked account. |
| `403 Forbidden` | Authenticated but the wrong role. |
| `404 Not Found` | The requested resource does not exist (worker, profile). |
| `500 Internal Server Error` | Unexpected error; the body is a generic message. |

---

## 5. Shared Models

### Enumerations

- **UserRole:** `1` Customer, `2` Worker, `3` Admin
- **VerificationStatus:** `0` NotSubmitted, `1` Pending, `2` Approved, `3` Rejected
- **RequestStatus:** `1` Open, `2` Agreed, `3` Completed, `4` Cancelled, `5` Expired
- **QuoteStatus:** `1` Pending, `2` Accepted, `3` Rejected, `4` Withdrawn

### `AuthResultDto`

```json
{ "token": "<jwt>", "userId": "...", "fullName": "...", "role": 1 }
```

### `LookupItemDto`

```json
{ "id": 1, "name": "New Cairo" }
```

> **Note:** request status is returned as a string in the request DTOs
> (`RequestListItemDto.status`, `RequestDetailsDto.status`), while quote status
> is the integer enum value (`QuoteDto.status`, `RequestQuoteDto.status`).

### Phone visibility

`RequestDetailsDto.customerPhone` and `acceptedWorkerPhone` are `null` unless the
request is Agreed or Completed and the caller is the customer or the accepted
worker. Search results and public profiles never include phone numbers.

### Reviews on the request page

`RequestDetailsDto.hasReview` is `true` once the customer has rated the accepted
worker. The details page uses it to show the rating form only on a completed
request that has not been reviewed yet and to hide it afterwards.
