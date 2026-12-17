export const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

export async function getCsrfToken() {
  const response = await fetch(`${BASE_URL}/api/auth/csrf`, {
    credentials: "include",
  });

  const data = await handle(response);
  return data.token;
}

export async function register(userName, email, password) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": csrfToken,
    },
    body: JSON.stringify({
      userName,
      email,
      password,
    }),
  });

  return handle(response);
}

export async function login(email, password) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": csrfToken,
    },
    body: JSON.stringify({
      email,
      password,
    }),
  });

  return handle(response);
}

export async function logout() {
  const csrfToken = await getCsrfToken();

  const response = await fetch(`${BASE_URL}/api/auth/logout`, {
    method: "POST",
    credentials: "include",
    headers: {
      "X-CSRF-TOKEN": csrfToken,
    },
  });

  return handle(response);
}

export async function getCurrentUser(signal) {
  const response = await fetch(`${BASE_URL}/api/auth/me`, {
    credentials: "include",
    signal,
  });

  if (response.status === 401) {
    return null;
  }

  return handle(response);
}

export async function handle(response) {
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    const text = await response.text();

    try {
      const body = JSON.parse(text);

      if (Array.isArray(body.errors) && body.errors.length > 0) {
        message = body.errors.join(" ");
      } else {
        message = body.detail || body.message || body.title || message;
      }
    } catch {
      // not JSON - the API sometimes returns a plain-text message
      if (text && text.length <= 200) message = text;
    }

    throw new Error(message);
  }

  if (response.status === 204) return null;
  return response.json();
}

export async function searchBooks(query, signal, { limit } = {}) {
  const params = new URLSearchParams({ q: query });

  if (limit != null) {
    params.set("limit", String(limit));
  }

  const url = `${BASE_URL}/api/books/search?${params}`;
  const response = await fetch(url, { signal });

  return handle(response);
}

export async function createBook({
  externalId,
  isbn10,
  isbn13,
  title,
  author,
}) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(`${BASE_URL}/api/books`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": csrfToken,
    },
    body: JSON.stringify({
      externalId,
      isbn10,
      isbn13,
      title,
      author,
    }),
  });

  return handle(response);
}

export async function getBook(id) {
  const response = await fetch(`${BASE_URL}/api/books/${id}`);
  return handle(response);
}

// Today in the user's own timezone, as YYYY-MM-DD. Matches the day the stats page uses.
function localDateIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export async function createReadingProgress({
  bookId,
  progress,
  lastChapterRead,
  status,
  totalPages,
  pagesRead,
}) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(`${BASE_URL}/api/reading-progress`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": csrfToken
     },
    body: JSON.stringify({
      bookId,
      progress,
      lastChapterRead: lastChapterRead ?? null,
      status,
      totalPages: totalPages ?? null,
      pagesRead: pagesRead ?? null,
      date: localDateIso(),
    }),
  });
  return handle(response);
}

// The current user's reading progress for a work, or null if there is none yet.
export async function getReadingProgressByWork(externalId, signal) {
  const response = await fetch(
    `${BASE_URL}/api/reading-progress/by-work/${encodeURIComponent(toWorkId(externalId))}`,
    { credentials: "include", signal },
  );

  if (response.status === 404) return null;
  return handle(response);
}

export async function getReadingProgress(id) {
  const response = await fetch(`${BASE_URL}/api/reading-progress/${id}`, {
      credentials: "include"
    });

  return handle(response);
}

export async function updateReadingProgress(
  id,
  {
    progress,
    lastChapterRead,
    status,
    totalPages,
    pagesRead,
  }) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(`${BASE_URL}/api/reading-progress/${id}`, {
    method: "PUT",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": csrfToken,
    },
    body: JSON.stringify({
      progress,
      lastChapterRead: lastChapterRead ?? null,
      status,
      totalPages: totalPages ?? null,
      pagesRead: pagesRead ?? null,
      date: localDateIso(),
    }),
  });

  return handle(response);
}

export async function deleteReadingProgress(id) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(`${BASE_URL}/api/reading-progress/${id}`, {
    method: "DELETE",
    credentials: "include",
    headers: {
      "X-CSRF-TOKEN": csrfToken,
    }
  });

  return handle(response);
}

export async function createBookRating({ bookId, rating }) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(`${BASE_URL}/api/book-ratings`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": csrfToken,
    },
    body: JSON.stringify({ bookId, rating }),
  });

  return handle(response);
}

export async function getReadingSummary(from, to){
  const response = await fetch(
    `${BASE_URL}/api/reading-log/summary?from=${from}&to=${to}`,
  {
    credentials: "include",
  });

  return handle(response);
}

export async function getRatingList(signal){
  const response = await fetch(
    `${BASE_URL}/api/book-ratings/list`,
    {
      credentials: "include",
      signal,
    });

  return handle(response);
}

// ---- Work details + editions (both served by our API) ----
// externalId may be "OL45883W" or "/works/OL45883W" - always return "OL45883W"
export function toWorkId(externalId) {
  return String(externalId).replace(/^\/?works\//, "");
}

export async function getWork(externalId, signal) {
  const response = await fetch(
    `${BASE_URL}/api/works/${encodeURIComponent(toWorkId(externalId))}`,
    { signal },
  );
  return handle(response);
}

export async function getWorkEditions(
  externalId,
  { limit = 20, offset = 0 } = {},
  signal,
) {
  const params = new URLSearchParams({
    workId: toWorkId(externalId),
    limit,
    offset,
  });

  const response = await fetch(`${BASE_URL}/api/editions/search?${params}`, {
    signal,
  });
  const data = await handle(response);

  return { total: data.total, editions: data.items };
}

export async function getPersonalLibrary(signal) {
  const response = await fetch(
    `${BASE_URL}/api/reading-progress`,
    {
      credentials: "include",
      signal,
    },
  );

  return handle(response);
}

export async function searchUsers(query, signal) {
  const response = await fetch(
    `${BASE_URL}/api/users/search?q=${encodeURIComponent(query)}`,
    { credentials: "include", signal }
  );

  return handle(response);
}

export async function getUserProfile(id, signal) {
  const response = await fetch(
    `${BASE_URL}/api/users/${encodeURIComponent(id)}`,
    { credentials: "include", signal }
  );

  return handle(response);
}
