# API Documentation

This document describes the current Book Club backend API.

> Local backend ports may differ by development environment.  
> Examples below use `https://localhost:7211`.

## Base URL

```text
https://localhost:7211
```

During local development, CORS is enabled for:

```text
http://localhost:5173
```

---

# Authentication and authorization

The browser uses an ASP.NET Core Identity cookie. Protected endpoints require an authenticated session. For state-changing REST requests (including registration, login and invitation preview), first obtain a token from `GET /api/auth/csrf`, retain its cookie, and send the returned token in the `X-CSRF-TOKEN` header. Fetch a fresh token after signing in or changing identity. Do not supply a user ID to act on behalf of another account.

Local development uses the HTTPS API at `https://localhost:7211` and the Vite frontend at `https://localhost:5173`. The examples below use the HTTPS launch profile; authenticated requests must use HTTPS. Production requests use the same-origin Vercel `/api` proxy.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/auth/csrf` | Obtain antiforgery token |
| POST | `/api/auth/register` | Register with userName, email, password |
| POST | `/api/auth/login` | Sign in with email, password |
| GET | `/api/auth/me` | Retrieve the current account |
| POST | `/api/auth/logout` | Sign out |

# Book Search

Searches for books through Open Library.

## Endpoint

```http
GET /api/books/search
```

## Query Parameters

| Parameter | Type   | Required | Description               |
| --------- | ------ | -------- | ------------------------- |
| `q`       | string | Yes      | Search query / book title |

## Example Request

```http
GET https://localhost:7211/api/books/search?q=dune
```

## Example Response

```json
[
    {
        "externalId": "/works/OL...",
        "title": "Dune",
        "author": "Frank Herbert",
        "coverUrl": "https://covers.openlibrary.org/b/id/..."
    }
]
```

## Response Fields

| Field        | Type           | Description                                     |
| ------------ | -------------- | ----------------------------------------------- |
| `externalId` | string         | Open Library identifier returned by the backend |
| `title`      | string         | Book title                                      |
| `author`     | string         | One or more authors joined into a single string |
| `coverUrl`   | string or null | Open Library cover URL when available           |

## Behavior

The backend:

1. URL-encodes the search query.
2. Requests up to 100 results from Open Library.
3. Filters out entries without a title and keeps books whose title or author matches the search query.
4. Returns up to 30 matching books.
5. Maps the results to `BookSearchResultDto`.
6. Returns the normalized result to the frontend.

The frontend should depend on this response format rather than the raw Open Library response.

## Empty Query

If `q` is empty or contains only whitespace:

```http
GET /api/books/search?q=
```

Response:

```text
400 Bad Request
```

Response body:

```text
Search query cannot be empty.
```

## Frontend Example

```javascript
const response = await fetch(
    `https://localhost:7211/api/books/search?q=${encodeURIComponent(query)}`,
);

const books = await response.json();
```

---

# Books

Creates a book in the database or returns an existing book if it
has already been saved.

## Create Book

### Endpoint

```http
POST /api/books
```

### Request Body

```json
{
    "externalId": "/works/OL...W",
    "isbn10": null,
    "isbn13": "9780441172719",
    "title": "Dune",
    "author": "Frank Herbert"
}
```

### Request Fields

| Field        | Type           | Required | Description                                |
| ------------ | -------------- | -------- | ------------------------------------------ |
| `externalId` | string         | Yes      | External book identifier from Open Library |
| `isbn10`     | string or null | No       | Book ISBN-10                               |
| `isbn13`     | string or null | No       | Book ISBN-13                               |
| `title`      | string         | Yes      | Book title                                 |
| `author`     | string or null | No       | Book author                                |

### Success: New Book

If a book with the given `externalId` does not exist, it is created.

Response:

```text
201 Created
```

Example response:

```json
{
    "id": 1,
    "externalId": "/works/OL...W",
    "isbn10": null,
    "isbn13": "9780441172719",
    "title": "Dune",
    "author": "Frank Herbert"
}
```

### Success: Existing Book

If a book with the same `externalId` already exists, the API returns
the existing book instead of creating a duplicate.

Response:

```text
200 OK
```

The response body contains the existing book's data, including its
database ID. The existing book is not modified.

### Validation Error

Invalid request data may return:

```text
400 Bad Request
```

---

# Reading Progress

Reading progress endpoints are available under:

```text
/api/reading-progress
```

A reading progress entry belongs to one user and one book.

All reading progress endpoints require authentication. The user ID is obtained from the authenticated user and does not need to be provided in the request body.

Users can only access, update or delete their own reading progress entries.

Unauthenticated requests return `401 Unauthorized`.

`progress` must be between `0` and `100`.

## Reading Status

The following reading statuses are supported:

| Value | Status       | Description                            |
| ----- | ------------ | -------------------------------------- |
| `0`   | `Reading`    | The user is currently reading the book |
| `1`   | `Read`       | The user has finished the book         |
| `2`   | `WantToRead` | The user plans to read the book        |

## Response Fields

Reading progress responses include the following fields:

| Field             | Type            | Description                               |
| ----------------- | --------------- | ----------------------------------------- |
| `id`              | integer         | Reading progress entry ID                 |
| `userId`          | integer         | ID of the user who owns the entry         |
| `bookId`          | integer         | Book ID                                   |
| `progress`        | integer         | Reading progress from `0` to `100`        |
| `lastChapterRead` | string or null  | Last chapter read                         |
| `dateRead`        | date or null    | Date stored in the reading progress entry |
| `status`          | integer (enum)  | Current reading status                    |
| `totalPages`      | integer or null | Total number of pages in the book         |
| `pagesRead`       | integer         | Current number of pages read              |

---

## Create Reading Progress

### Endpoint

```http
POST /api/reading-progress
```

### Request Body

```json
{
    "bookId": 1,
    "progress": 25,
    "lastChapterRead": "Chapter 3",
    "status": 0,
    "totalPages": 200,
    "pagesRead": 50,
    "date": "2026-12-16"
}
```

### Request Fields

| Field             | Type            | Required | Description                                                            |
| ----------------- | --------------- | -------- | ---------------------------------------------------------------------- |
| `bookId`          | integer         | Yes      | Book ID. Must be greater than `0`                                      |
| `progress`        | integer         | No       | Reading progress from `0` to `100`. Defaults to `0`                    |
| `lastChapterRead` | string or null  | No       | Last chapter read. Maximum length: 200 characters                      |
| `status`          | integer (enum)  | No       | Reading status. Defaults to `Reading` (`0`)                            |
| `totalPages`      | integer or null | No       | Total number of pages, from `1` to `100000`                            |
| `pagesRead`       | integer or null | No       | Number of pages read, from `0` to `100000`                             |
| `date`            | date or null    | No       | Reading activity date (`YYYY-MM-DD`). Defaults to the current UTC date |

### Behavior

- Creating a reading progress entry with the `Reading` status records the initial number of pages read, if provided.
- If no pages have been read, no reading log is created.
- Adding a previously finished book with the `Read` status does not create a reading log or increase reading statistics.
- Adding a book with the `WantToRead` status does not increase reading statistics.

### Success

```text
201 Created
```

Example response:

```json
{
    "id": 1,
    "userId": 1,
    "bookId": 1,
    "progress": 25,
    "lastChapterRead": "Chapter 3",
    "dateRead": "2026-12-16",
    "status": 0,
    "totalPages": 200,
    "pagesRead": 50
}
```

### Duplicate Entry

Only one reading progress entry should exist for the same user and book.

If one already exists:

```text
409 Conflict
```

Example:

```json
{
    "message": "Reading progress for this user and book already exists."
}
```

### Validation Error

Invalid request data may return:

```text
400 Bad Request
```

Validation includes:

- Book ID must be greater than `0`.
- Progress must be between `0` and `100`.
- Last chapter read must not exceed 200 characters.
- Reading status must be a valid `ReadingStatus` value.
- Total pages, if provided, must be between `1` and `100000`.
- Pages read, if provided, must be between `0` and `100000`.

## Get Reading Progress

### Endpoint

```http
GET /api/reading-progress/{id}
```

### Example

```http
GET https://localhost:7211/api/reading-progress/1
```

### Success

```text
200 OK
```

Example response:

```json
{
    "id": 1,
    "userId": 1,
    "bookId": 1,
    "progress": 25,
    "lastChapterRead": "Chapter 3",
    "dateRead": "2026-12-16",
    "status": 0,
    "totalPages": 200,
    "pagesRead": 50
}
```

### Not Found

```text
404 Not Found
```

---

## Update Reading Progress

### Endpoint

```http
PUT /api/reading-progress/{id}
```

### Example

```http
PUT https://localhost:7211/api/reading-progress/1
Content-Type: application/json
```

```json
{
    "progress": 50,
    "lastChapterRead": "Chapter 5",
    "status": 0,
    "totalPages": 200,
    "pagesRead": 100,
    "date": "2026-12-16"
}
```

### Request Fields

| Field             | Type            | Required | Description                                                            |
| ----------------- | --------------- | -------- | ---------------------------------------------------------------------- |
| `progress`        | integer         | No       | Updated reading progress from `0` to `100`. Defaults to `0`            |
| `lastChapterRead` | string or null  | No       | Last chapter read. Maximum length: 200 characters                      |
| `status`          | integer (enum)  | No       | Updated reading status. Defaults to `Reading` (`0`)                    |
| `totalPages`      | integer or null | No       | Total number of pages, from `1` to `100000`                            |
| `pagesRead`       | integer or null | No       | Updated number of pages read, from `0` to `100000`                     |
| `date`            | date or null    | No       | Reading activity date (`YYYY-MM-DD`). Defaults to the current UTC date |

Although `progress` and `status` are not required by request validation, the frontend should explicitly provide both fields when updating reading progress to avoid unintended changes.

### Behavior

- Increasing the number of pages read while reading a book creates a reading log for the newly read pages.
- Saving the same number of pages does not create duplicate reading logs.
- Decreasing the number of pages read corrects existing reading logs by shortening or removing entries that exceed the updated progress.
- Changing the reading status from `Reading` to `Read` automatically sets progress to 100%. If the total number of pages is known, the remaining pages are recorded in the reading history.
- Reading progress corrections only affect the authenticated user's reading history for the corresponding book.

### Success

```text
200 OK
```

Example response:

```json
{
    "id": 1,
    "userId": 1,
    "bookId": 1,
    "progress": 50,
    "lastChapterRead": "Chapter 5",
    "dateRead": "2026-12-16",
    "status": 0,
    "totalPages": 200,
    "pagesRead": 100
}
```

### Not Found

If the reading progress entry does not exist or belongs to another user:

```text
404 Not Found
```

### Validation Error

Invalid request data may return:

```text
400 Bad Request
```

Validation includes:

- Progress must be between `0` and `100`.
- Last chapter read must not exceed 200 characters.
- Reading status must be a valid `ReadingStatus` value.
- Total pages, if provided, must be between `1` and `100000`.
- Pages read, if provided, must be between `0` and `100000`.

---

## Delete Reading Progress

### Endpoint

```http
DELETE /api/reading-progress/{id}
```

### Behavior

Deleting a reading progress entry removes the book from the user's personal library but preserves its reading history. Previously recorded reading activity remains included in reading statistics.

### Example

```http
DELETE https://localhost:7211/api/reading-progress/1
```

### Success

```text
204 No Content
```

### Not Found

```text
404 Not Found
```

---

# Reading Statistics

Reading statistics are calculated from the user's reading logs rather than current reading progress entries.

## Endpoint

```http
GET /api/reading-log/summary
```

## Example Request

```http
GET /api/reading-log/summary?from=2026-12-01&to=2026-12-31
```

## Behavior

- Reading statistics are calculated for the selected date range.
- Daily reading activity is calculated from the difference between the start and end pages of each reading log.
- Correcting reading progress updates the corresponding reading statistics.
- Removing a book from the personal library does not remove its reading history.

## Current Limitations

- Reading progress reductions are treated as corrections to existing reading history.
- Individual historical reading entries cannot currently be edited through the frontend.
- Separate rereading sessions are not supported.
- Marking a currently reading book as finished assumes that the remaining pages were read on the recorded completion activity date.

These limitations may be addressed in future user stories.

---

# Clubs, discussions, ratings and profiles

The following endpoints require authentication unless explicitly marked public. Private club access and owner-only management are enforced on the server. Missing or inaccessible club resources return 404 where applicable.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/books/{id}` | Saved book details (public) |
| GET | `/api/works/{workId}` | Open Library work details (public) |
| GET | `/api/editions/search?workId={id}&limit=20&offset=0` | Work editions (public) |
| POST | `/api/book-ratings` | Submit a rating for a finished book (`bookId`, `rating`) |
| GET | `/api/book-ratings/{id}` | Own rating |
| GET | `/api/book-ratings/list` | Own ratings |
| POST | `/api/reading-log` | Create reading log |
| GET | `/api/reading-log/{id}` | Own reading log |
| DELETE | `/api/reading-log/{id}` | Delete own reading log |
| POST | `/api/book-clubs` | Create a club (`name`, `bookId`, `isPublic`) |
| GET | `/api/book-clubs/mine` | Clubs the current user belongs to |
| GET | `/api/book-clubs/discover` | Public club search, sort and pagination |
| GET | `/api/book-clubs/{id}` | Club details for members |
| POST | `/api/book-clubs/{id}/join` | Join a public club |
| DELETE | `/api/book-clubs/{id}/leave` | Leave a club (owner cannot leave) |
| PUT | `/api/book-clubs/{id}/visibility` | Owner changes visibility (`isPublic`) |
| POST | `/api/book-clubs/{id}/invitations` | Owner creates private-club invitation |
| GET | `/api/book-clubs/{id}/invitations` | Owner lists invitations |
| DELETE | `/api/book-clubs/{id}/invitations/{invitationId}` | Owner revokes invitation |
| POST | `/api/book-clubs/invitations/preview` | Preview invitation (`token`, public with CSRF) |
| POST | `/api/book-clubs/invitations/accept` | Accept invitation (`token`) |
| GET | `/api/book-clubs/{id}/discussions?page=1&pageSize=20` | Member's spoiler-filtered comments |
| POST | `/api/book-clubs/{id}/discussions` | Member posts a comment |
| GET | `/api/users/search?q={username}` | Search reader usernames |
| GET | `/api/users/{id}` | Reader profile, ratings and visible clubs |
| GET | `/health` | Database connectivity health check (public) |

## Discussion request

```json
{
  "content": "Thoughts after the first chapter.",
  "requiredProgressPercent": 10
}
```

Comments are limited to 4000 characters and the progress threshold is an integer from 0 to 100. A successful post returns 201 and the comment ID. Discussion pages contain the viewer's progress, pagination metadata and comments. A locked comment contains a null `content` field and `isSpoilerHidden: true`.

## SignalR

The authenticated hub is `/api/hubs/book-club-discussions` (long polling). The client invokes `JoinDiscussion(clubId)` and `SetTyping(isTyping)`. Notifications are `DiscussionChanged`, `UserTyping` and `UserStoppedTyping`. The former carries no comment content; the receiving browser fetches the discussion via the REST API. Membership is checked before joining and sending typing events, and current members are resolved before publication.

## Reading page validation

When the total page count is known, a create request or update of page counts cannot persist a number of pages read above the total. Invalid page-count combinations return 400. A transition from Reading to Read retains the existing completion behavior.

# Endpoint Summary

| Method   | Endpoint                                         | Description                                             |
| -------- | ------------------------------------------------ | ------------------------------------------------------- |
| `GET`    | `/api/books/search?q={query}`                    | Search Open Library for books                           |
| `POST`   | `/api/books`                                     | Create a book or return an existing book                |
| `POST`   | `/api/reading-progress`                          | Create reading progress                                 |
| `GET`    | `/api/reading-progress/{id}`                     | Get reading progress                                    |
| `PUT`    | `/api/reading-progress/{id}`                     | Update reading progress                                 |
| `DELETE` | `/api/reading-progress/{id}`                     | Delete reading progress                                 |
| `GET`    | `/api/reading-log/summary`                       | Get reading statistics for a date range                 |
| `GET`    | `/api/reading-progress`                          | Get the authenticated user's personal library           |
| `GET`    | `/api/reading-progress?status={status}`          | Get personal library entries filtered by reading status |
| `GET`    | `/api/reading-progress/by-work/{workExternalId}` | Get reading progress by Open Library work identifier    |

---

# Development Rules

- Frontend code should communicate with the ASP.NET Core API rather than calling Open Library directly.
- API responses should use DTOs instead of exposing EF Core entities directly.
- Database credentials must not be committed.
- New or changed endpoints should update this document in the same Pull Request.
