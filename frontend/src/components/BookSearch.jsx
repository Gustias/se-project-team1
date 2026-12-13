import { client } from "../api/index.js";
import BookCard from "./BookCard.jsx";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

function BookSearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchedQuery = searchParams.get("q") ?? "";

  const [query, setQuery] = useState(searchedQuery);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function handleSearch(event) {
    event.preventDefault();

    const trimmedQuery = query.trim();

    if (!trimmedQuery) return;

    setSearchParams({ q: trimmedQuery });
  }

  useEffect(() => {
  setQuery(searchedQuery);
  setError("");
  setBooks([]);

  if (!searchedQuery) {
    setLoading(false);
    return;
  }

  const controller = new AbortController();

  setLoading(true);

  async function loadBooks() {
    try {
      const results = await client.searchBooks(
        searchedQuery,
        controller.signal
      );

      if (!controller.signal.aborted) {
        setBooks(results);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.message);
        setBooks([]);
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }

  loadBooks();

  return () => controller.abort();
}, [searchedQuery]);

  return (
    <>
      <form className="search" onSubmit={handleSearch}>
        <input
          type="text"
          placeholder="Search by title or author..."
          value={query}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
        />

        <button type="submit" disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      {error && <p className="error">{error}</p>}

      {!loading && !error && searchedQuery && books.length === 0 && (
        <p>No books found.</p>
      )}

      <section className="books">
        {books.map((book) => (
          <BookCard key={book.externalId} book={book} />
        ))}
      </section>
    </>
  );
}

export default BookSearch;
