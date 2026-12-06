import { BASE_URL, getCsrfToken, handle } from "./client.js";

const BOOK_CLUBS_URL = `${BASE_URL}/api/book-clubs`;

export async function getMyBookClubs(signal) {
  const response = await fetch(`${BOOK_CLUBS_URL}/mine`, {
    credentials: "include",
    signal,
  });

  return handle(response);
}

export async function getBookClub(id, signal) {
  const response = await fetch(`${BOOK_CLUBS_URL}/${id}`, {
    credentials: "include",
    signal,
  });

  return handle(response);
}

export async function createBookClub({ name, bookId }) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(BOOK_CLUBS_URL, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": csrfToken,
    },
    body: JSON.stringify({ name, bookId }),
  });

  return handle(response);
}