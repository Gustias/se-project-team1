import { useEffect, useState } from "react";
import { client } from "../../api/index.js";

const CACHE_TTL = 5 * 60 * 1000;
const MAX_ENTRIES = 40;
const DEBOUNCE_MS = 250;
const PICKER_LIMIT = 40;
const cache = new Map();

function getCached(key) {
  const entry = cache.get(key);
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return entry.books;
}

function remember(key, books) {
  cache.delete(key);
  cache.set(key, { books, expiresAt: Date.now() + CACHE_TTL });

  while (cache.size > MAX_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
}

const idle = { books: [], searching: false, searched: false, searchError: "" };
const pending = { ...idle, searching: true };

export default function useBookPickerSearch(query, enabled = true) {
  const normalized = query.trim().replace(/\s+/g, " ");
  const key = normalized.toLowerCase();
  const active = enabled && normalized.length >= 2;
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!active) return;

    const cached = getCached(key);
    if (cached) {
      setResult({ key, books: cached, searched: true, searching: false, searchError: "" });
      return;
    }

    const controller = new AbortController();
    setResult({ key, ...pending });

    const timeout = setTimeout(async () => {
      try {
        const results = await client.searchBooks(normalized, controller.signal, {
          limit: PICKER_LIMIT,
        });

        if (controller.signal.aborted) return;

        const unique = new Map();
        for (const book of results) {
          if (book.externalId && !unique.has(book.externalId)) {
            unique.set(book.externalId, book);
          }
        }

        const books = [...unique.values()];
        remember(key, books);
        setResult({ key, books, searched: true, searching: false, searchError: "" });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            key,
            ...idle,
            searchError: error.message || "Couldn't search for books.",
          });
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [active, key, normalized]);

  if (!active) return idle;

  // Never display selectable results from an older search string.
  const cached = getCached(key);
  if (cached) {
    return { ...idle, books: cached, searched: true };
  }

  return result?.key === key ? result : pending;
}
