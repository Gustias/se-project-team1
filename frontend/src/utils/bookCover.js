const COVER_BASE_URL = "https://covers.openlibrary.org/b";

export function getBookCoverUrls({ isbn13, isbn10, externalId }) {
  const urls = [];

  for (const isbn of [isbn13, isbn10]) {
    const value = typeof isbn === "string" ? isbn.trim() : "";

    if (value) {
      urls.push(
        `${COVER_BASE_URL}/isbn/${encodeURIComponent(value)}-M.jpg?default=false`,
      );
    }
  }

  const openLibraryId = typeof externalId === "string"
    ? externalId.trim().replace(/^\/?(works|books)\//, "")
    : "";

  if (/^OL\d+[WM]$/.test(openLibraryId)) {
    urls.push(`${COVER_BASE_URL}/olid/${openLibraryId}-M.jpg?default=false`);
  }

  return [...new Set(urls)];
}

export function getBookCoverUrl(book, failedUrls = []) {
  return getBookCoverUrls(book).find((url) => !failedUrls.includes(url)) ?? null;
}

export function getCoverWorkId(externalId) {
  const id = typeof externalId === "string"
    ? externalId.trim().replace(/^\/?works\//, "")
    : "";
  return /^OL\d+W$/.test(id) ? id : null;
}

// Work details provide the real cover ID, rather than an ISBN-based guess.
export function getWorkCoverUrl(work) {
  const url = work?.coverUrl;
  const match = typeof url === "string"
    ? url.match(/^https:\/\/covers\.openlibrary\.org\/b\/id\/(\d+)-[SML]\.jpg(?:\?.*)?$/)
    : null;
  return match && Number(match[1]) > 0
    ? `${COVER_BASE_URL}/id/${match[1]}-M.jpg?default=false`
    : null;
}
