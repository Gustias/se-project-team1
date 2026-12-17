# Architecture

This document describes the current high-level architecture of the Book Club application.

## Overview

The application uses a client-server architecture.

```text
                 ┌─────────────────────┐
                 │    React Frontend   │
                 └──────────┬──────────┘
                            │
                            │ HTTP / JSON
                            ▼
                 ┌─────────────────────┐
                 │   ASP.NET Core API  │
                 └───────┬───────┬─────┘
                         │       │
                         │       │
                         ▼       ▼
              ┌──────────────┐  ┌─────────────────┐
              │ PostgreSQL   │  │ Open Library API│
              │ Database     │  │                 │
              └──────────────┘  └─────────────────┘
```

The frontend communicates with the ASP.NET Core backend.

The backend is responsible for:

- exposing the application's REST API;
- validating requests;
- coordinating application logic;
- accessing PostgreSQL through Entity Framework Core;
- calling Open Library;
- mapping external data into application DTOs.

## Frontend

Technology:

- React
- Vite
- JavaScript

Current structure:

```text
frontend/
├── src/
│   ├── api/
│   ├── components/
│   ├── constants/
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── index.html 
└── package.json
```

Responsibilities:

- render the user interface;
- collect user input;
- call backend endpoints;
- display loading and error states;
- display normalized backend responses.

The frontend should not depend directly on Open Library response structures.

## Backend

Technology:

- C#
- ASP.NET Core
- .NET 10

Current structure:

```text
backend/BookClub.Api/
├── Controllers/
├── Services/
├── DTOs/
├── Models/
├── Data/
└── Integrations/
```

## Controllers

Controllers define HTTP endpoints and translate service results into HTTP responses.

Example:

```text
HTTP request
    ↓
Controller
    ↓
Service
    ↓
HTTP response
```

Current examples:

- BooksController
- ReadingProgressController
- BookRatingsController

Controllers should remain small and should not contain database or external API implementation details.

## Services

Services contain application logic and coordinate dependencies.

### Book Search

```text
BooksController
      ↓
OpenLibraryService + OpenLibrarySearchCache
      ↓
HttpClient
      ↓
Open Library
```

`OpenLibraryService` calls Open Library and maps external results into DTOs. `BookService` persists or retrieves referenced books in the local database.

### Reading Progress

```text
ReadingProgressController
          ↓
ReadingProgressService
          ↓
AppDbContext
          ↓
PostgreSQL
```

## DTOs

DTOs define the public API contract.

Example:

```json
{
  "externalId": "/works/OL...",
  "title": "Dune",
  "author": "Frank Herbert",
  "coverUrl": "https://covers.openlibrary.org/b/id/..."
}
```

The backend should expose DTOs instead of raw EF Core entities or raw Open Library objects.

This keeps the API contract independent from:

- database schema changes;
- Open Library schema changes;
- internal implementation details.

## Models

Models represent application/database entities.

Current examples include:

```text
Book
User
ReadingProgress
ReadingLog
```

Database models should not automatically be used as public API response models.

## Data Layer

Entity Framework Core is used for database access.

Main component:

```text
AppDbContext
```

The data layer contains:

- DbContext configuration;
- database entity sets;
- indexes and constraints;
- EF Core migrations.

The database is PostgreSQL-compatible and can be hosted using Neon.

## Database Responsibilities

The application database stores project-specific state.

Examples:

- users;
- books referenced by the application;
- reading progress;
- personal-library entries and reading logs;
- ratings;
- clubs, membership, invitations and discussion comments.

The complete Open Library catalog should not be copied into PostgreSQL.

## Open Library Integration

Open Library provides external book catalog data.

Current flow:

```text
React
  ↓
GET /api/books/search?q=dune
  ↓
BooksController
  ↓
OpenLibraryService
  ↓
HttpClient
  ↓
Open Library Search API
  ↓
Open Library JSON
  ↓
BookSearchResultDto
  ↓
React
```

Current search behavior:

- the query is URL-encoded;
- up to 100 upstream results are requested by default, with up to 30 matching results returned;
- entries without titles are filtered out;
- authors are joined into one string;
- cover IDs are mapped to Open Library cover URLs.

The frontend never needs to understand the raw Open Library response.

## Dependency Injection

ASP.NET Core dependency injection provides dependencies to controllers and services.

Conceptually:

```text
BooksController → BookService → AppDbContext
BooksController → OpenLibraryService → HttpClient
ReadingProgressController → ReadingProgressService → AppDbContext
```

`OpenLibraryService` is registered as a typed `HttpClient`; the application services use scoped dependencies.

Database and application services are registered in `Program.cs`.

## Configuration and Secrets

Database credentials must not be committed to Git.

Developers configure the database connection locally with .NET User Secrets:

```bash
dotnet user-secrets set "ConnectionStrings:ConnectionString" "<connection-string>"
```

## CORS

During local development:

```text
React:   http://localhost:5173
Backend: local ASP.NET Core port
```

Because these are different origins, the backend enables CORS for the React development origin.

## API Design

Current endpoints:

```text
GET    /api/books/search?q=dune

POST   /api/reading-progress
GET    /api/reading-progress/{id}
PUT    /api/reading-progress/{id}
DELETE /api/reading-progress/{id}
```

Common HTTP status codes currently used:

```text
200 OK
201 Created
204 No Content
400 Bad Request
404 Not Found
409 Conflict
```

Detailed endpoint contracts are documented in:

```text
docs/api.md
```

## Current Product Flow

A reader signs in, discovers a book, adds it to the library, records reading progress, marks it read and optionally rates it. Reading activity is summarized from reading logs. Readers can also create or join clubs and discuss their current book.

## Book clubs and real-time discussions

- Club services enforce membership and owner-only operations. Invitation tokens permit controlled access to private clubs.
- The discussion service filters comment content on the server according to the authenticated reader's progress for the club book.
- `BookClubDiscussionHub` authenticates each connection and verifies membership. `DiscussionRealtimeNotifier` resolves current member groups before sending a comment-change notification or typing event.
- A notification carries no comment body. Clients retrieve the current spoiler-filtered discussion page through the REST API.
- SignalR uses long polling through the Vercel proxy and reconnects when the connection is interrupted. The current deployment uses a single backend instance.

## Authentication and observability

ASP.NET Core Identity manages user accounts and cookie sessions. State-changing REST requests require an antiforgery token. Personal data operations derive the user ID from the authenticated principal, not the request body.

EF Core migrations run automatically on startup. OpenTelemetry exports application metrics, traces and logs to Grafana Cloud when configured.

## Future Architecture

Possible future work includes independent reading history corrections and rereading sessions, friends' progress, events and map integration. New features should preserve the existing service and data-access boundaries.
