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

export async function createBookClub({ name, bookId, isPublic = true }) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(BOOK_CLUBS_URL, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": csrfToken,
    },
    body: JSON.stringify({ name, bookId, isPublic }),
  });

  return handle(response);
}

export async function discoverBookClubs(
  {
    search = "",
    sort = "newest",
    page = 1,
    pageSize = 20,
  } = {},
  signal
) {
  const params = new URLSearchParams({
    sort,
    page: String(page),
    pageSize: String(pageSize),
  });

  if (search.trim()) {
    params.set("search", search.trim());
  }

  const response = await fetch(
    `${BOOK_CLUBS_URL}/discover?${params.toString()}`,
    {
      credentials: "include",
      signal,
    }
  );

  return handle(response);
}

export async function joinBookClub(id) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(
    `${BOOK_CLUBS_URL}/${id}/join`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "X-CSRF-TOKEN": csrfToken,
      },
    }
  );

  return handle(response);
}

export async function leaveBookClub(id) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(
    `${BOOK_CLUBS_URL}/${id}/leave`,
    {
      method: "DELETE",
      credentials: "include",
      headers: {
        "X-CSRF-TOKEN": csrfToken,
      },
    }
  );

  return handle(response);
}

export async function updateBookClubVisibility(id, isPublic) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(
    `${BOOK_CLUBS_URL}/${id}/visibility`,
    {
      method: "PUT",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-TOKEN": csrfToken,
      },
      body: JSON.stringify({ isPublic }),
    }
  );

  return handle(response);
}

export async function getBookClubInvitations(clubId, signal) {
  const response = await fetch(
    `${BOOK_CLUBS_URL}/${clubId}/invitations`,
    {
      credentials: "include",
      cache: "no-store",
      signal,
    }
  );

  return handle(response);
}

export async function createBookClubInvitation(clubId) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(
    `${BOOK_CLUBS_URL}/${clubId}/invitations`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "X-CSRF-TOKEN": csrfToken,
      },
    }
  );

  return handle(response);
}

export async function revokeBookClubInvitation(clubId, invitationId) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(
    `${BOOK_CLUBS_URL}/${clubId}/invitations/${invitationId}`,
    {
      method: "DELETE",
      credentials: "include",
      headers: {
        "X-CSRF-TOKEN": csrfToken,
      },
    }
  );

  return handle(response);
}

export async function previewBookClubInvitation(token, signal) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(
    `${BOOK_CLUBS_URL}/invitations/preview`,
    {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      signal,
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-TOKEN": csrfToken,
      },
      body: JSON.stringify({ token }),
    }
  );

  if (response.status === 404) return null;
  return handle(response);
}

export async function acceptBookClubInvitation(token) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(
    `${BOOK_CLUBS_URL}/invitations/accept`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-TOKEN": csrfToken,
      },
      body: JSON.stringify({ token }),
    }
  );

  if (response.status === 404) return null;
  return handle(response);
}

export async function getBookClubDiscussions(
  clubId,
  { page = 1, pageSize = 20 } = {},
  signal
) {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });

  const response = await fetch(
    `${BOOK_CLUBS_URL}/${clubId}/discussions?${params}`,
    {
      credentials: "include",
      cache: "no-store",
      signal,
    }
  );

  return handle(response);
}

export async function createBookClubDiscussion(
  clubId,
  { content, requiredProgressPercent }
) {
  const csrfToken = await getCsrfToken();

  const response = await fetch(
    `${BOOK_CLUBS_URL}/${clubId}/discussions`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-TOKEN": csrfToken,
      },
      body: JSON.stringify({
        content,
        requiredProgressPercent,
      }),
    }
  );

  return handle(response);
}