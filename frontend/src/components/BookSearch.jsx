import { client } from "../api/index.js";
import BookCard from "./BookCard.jsx";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, BookOpen, AlertCircle } from "lucide-react";
import Button from "./ui/Button.jsx";
import Skeleton from "./ui/Skeleton.jsx";
import EmptyState from "./ui/EmptyState.jsx";
import "./BookSearch.css";

function SearchSkeleton({ user }) {
  return (
    <div className="bc-search-grid" role="status" aria-label="Loading books">
      {Array.from({ length: 4 }, (_, index) => (
        <div className="bc-search-card bc-search-skeleton" key={index}>
          <Skeleton height={200} radius={8} />

          <Skeleton width="85%" height={20} />
          <Skeleton width="60%" height={14} />
          <Skeleton width="70%" height={12} />

          <Skeleton height={36} />

          {user && (
            <>
              <Skeleton width="40%" height={12} />
              <Skeleton height={36} />
              <Skeleton height={36} />
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function BookSearch({ user, loadingUser }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchedQuery = searchParams.get("q") ?? "";

  const [query, setQuery] = useState(searchedQuery);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(Boolean(searchedQuery));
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
          controller.signal,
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
    <section className="bc-theme bc-search-page">
      <header className="bc-page-heading">
        <h1>Discover books</h1>
        <p>
          Explore new books and discover your next favourite.
        </p>
      </header>

      <form className="bc-search-form" onSubmit={handleSearch}>
        <div className="bc-search-input-wrapper">
          <Search size={20} aria-hidden="true" />

          <input
            className="bc-input"
            type="text"
            aria-label="Search books"
            placeholder="Search by title or author..."
            value={query}
            maxLength={100}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <Button type="submit" loading={loading} disabled={!query.trim()}>
          {loading ? "Searching..." : "Search"}
        </Button>
      </form>

      {loading ? (
        <SearchSkeleton user={user} />
      ) : error ? (
        <EmptyState
          icon={AlertCircle}
          title="Something went wrong"
          description={error}
        />
      ) : !searchedQuery ? (
        <EmptyState
          icon={BookOpen}
          title="Start exploring"
          description="Search for books by title or author."
        />
      ) : books.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No books found"
          description={
            <>
              We couldn't find any books matching "${searchedQuery}". 
              <br />
              Try a different title or author.
            </>
          }
        />
      ) : (
        <>
          <p className="bc-search-results-count">
            {books.length} {books.length === 1 ? "result" : "results"} for{" "}
            <strong>“{searchedQuery}”</strong>
          </p>

          <section className="bc-search-grid">
            {books.map((book) => (
              <BookCard
                key={book.externalId}
                book={book}
                user={user}
                loadingUser={loadingUser}
              />
            ))}
          </section>
        </>
      )}
    </section>
  );
}

export default BookSearch;
