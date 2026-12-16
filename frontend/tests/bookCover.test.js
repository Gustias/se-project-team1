import assert from "node:assert/strict";
import { test } from "node:test";
import { getBookCoverUrl, getBookCoverUrls, getCoverWorkId, getWorkCoverUrl } from "../src/utils/bookCover.js";

const isbn13Url = "https://covers.openlibrary.org/b/isbn/9780441172719-M.jpg?default=false";
const isbn10Url = "https://covers.openlibrary.org/b/isbn/0441172717-M.jpg?default=false";
const workUrl = "https://covers.openlibrary.org/b/olid/OL45883W-M.jpg?default=false";

const book = {
  isbn13: "9780441172719",
  isbn10: "0441172717",
  externalId: "/works/OL45883W",
};

test("tries ISBN-13, ISBN-10 and Open Library ID in order", () => {
  assert.deepEqual(getBookCoverUrls(book), [isbn13Url, isbn10Url, workUrl]);
  assert.equal(getBookCoverUrl(book), isbn13Url);
  assert.equal(getBookCoverUrl(book, [isbn13Url]), isbn10Url);
  assert.equal(getBookCoverUrl(book, [isbn13Url, isbn10Url]), workUrl);
  assert.equal(getBookCoverUrl(book, [isbn13Url, isbn10Url, workUrl]), null);
});

test("falls back to ISBN-10 when ISBN-13 is missing", () => {
  assert.equal(getBookCoverUrl({ ...book, isbn13: null }), isbn10Url);
});

test("uses a work ID even when both ISBN values are missing", () => {
  for (const externalId of ["OL45883W", "/works/OL45883W", "works/OL45883W"]) {
    assert.equal(getBookCoverUrl({ externalId }), workUrl);
  }
});

test("supports edition IDs", () => {
  assert.equal(
    getBookCoverUrl({ externalId: "/books/OL123M" }),
    "https://covers.openlibrary.org/b/olid/OL123M-M.jpg?default=false",
  );
});

test("deduplicates cover candidates", () => {
  assert.deepEqual(getBookCoverUrls({ isbn13: "0441172717", isbn10: "0441172717" }), [isbn10Url]);
});

test("returns no cover for missing or unsupported identifiers", () => {
  assert.equal(getBookCoverUrl({ isbn13: " ", isbn10: null, externalId: "unknown" }), null);
  assert.equal(getBookCoverUrl({}), null);
});


test("extracts valid work IDs for metadata fallback", () => {
  for (const id of ["OL45883W", "/works/OL45883W", "works/OL45883W"]) {
    assert.equal(getCoverWorkId(id), "OL45883W");
  }
  for (const id of [null, "unknown", "/books/OL123M"]) {
    assert.equal(getCoverWorkId(id), null);
  }
});

test("uses the actual cover ID from work details", () => {
  assert.equal(getWorkCoverUrl({ coverUrl: "https://covers.openlibrary.org/b/id/12345-L.jpg" }),
    "https://covers.openlibrary.org/b/id/12345-M.jpg?default=false");
  assert.equal(getWorkCoverUrl({ coverUrl: "https://covers.openlibrary.org/b/id/12345-M.jpg?default=false" }),
    "https://covers.openlibrary.org/b/id/12345-M.jpg?default=false");
});

test("rejects missing and invalid metadata covers", () => {
  for (const work of [null, {}, { coverUrl: "https://covers.openlibrary.org/b/id/0-L.jpg" }, { coverUrl: "https://example.com/cover.jpg" }]) {
    assert.equal(getWorkCoverUrl(work), null);
  }
});
