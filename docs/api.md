# API Documentation

This document describes the current Book Club backend API.

> Local backend ports may differ by development environment.  
> Examples below use `http://localhost:5027`.

## Base URL

```text
http://localhost:5027
```

During local development, CORS is enabled for:

```text
http://localhost:5173
```

---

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
GET http://localhost:5027/api/books/search?q=dune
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
    `http://localhost:5027/api/books/search?q=${encodeURIComponent(query)}`,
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
GET http://localhost:5027/api/reading-progress/1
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
PUT http://localhost:5027/api/reading-progress/1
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
DELETE http://localhost:5027/api/reading-progress/1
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
