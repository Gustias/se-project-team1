import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { client } from "../../api/index.js";
import { BookOpen, ExternalLink, ChevronDown } from "lucide-react";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";

const PAGE_SIZE = 20;

function EditionRow({ edition }) {
  const [imgFailed, setImgFailed] = useState(false);

  const publishers = edition.publishers ?? [];

  const meta = [
    publishers.join(", "),
    edition.publishDate,
    edition.pageCount ? `${edition.pageCount} pages` : null,
    edition.format,
    edition.language ? edition.language.toUpperCase() : null,
  ].filter(Boolean);

  return (
    <li className="bc-book-edition">
      {edition.coverUrl && !imgFailed ? (
        <img
          className="bc-edition-cover"
          src={edition.coverUrl}
          alt=""
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div className="bc-edition-cover bc-book-no-cover">
          <BookOpen size={24} />
          <span>No cover</span>
        </div>
      )}

      <div className="bc-edition-info">
        <h3>
          {edition.title}
          {edition.subtitle ? `: ${edition.subtitle}` : ""}
        </h3>

        {meta.length > 0 && <p className="bc-book-meta">{meta.join(" · ")}</p>}

        {edition.isbn13 && (
          <p className="bc-book-meta">ISBN-13: {edition.isbn13}</p>
        )}

        {edition.isbn10 && (
          <p className="bc-book-meta">ISBN-10: {edition.isbn10}</p>
        )}

        <a
          className="bc-edition-link"
          href={`https://openlibrary.org/books/${edition.externalId}`}
          target="_blank"
          rel="noreferrer"
        >
          View on Open Library
          <ExternalLink size={14} />
        </a>
      </div>
    </li>
  );
}

function BookEditions() {
  const { externalId } = useOutletContext();

  const [editions, setEditions] = useState([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Opening the Editions tab loads the first page.
  useEffect(() => {
    const controller = new AbortController();

    setEditions([]);
    setTotal(0);
    setNextOffset(0);
    setError("");
    setLoading(true);

    client
      .getWorkEditions(
        externalId,
        { limit: PAGE_SIZE, offset: 0 },
        controller.signal,
      )
      .then((result) => {
        setEditions(result.editions);
        setTotal(result.total);
        setNextOffset(PAGE_SIZE);
      })
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [externalId]);

  async function handleLoadMore() {
    setLoading(true);
    setError("");

    try {
      const result = await client.getWorkEditions(externalId, {
        limit: PAGE_SIZE,
        offset: nextOffset,
      });
      setEditions((prev) => [...prev, ...result.editions]);
      setTotal(result.total);
      setNextOffset((prev) => prev + PAGE_SIZE);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="bc-book-editions">
      <header className="bc-editions-heading">
        <h2>Available editions</h2>
        <p>Explore different editions of this book.</p>
      </header>

      {total > 0 && <p className="bc-editions-count">{total} editions</p>}

      {error && (
        <p className="bc-error-message" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && editions.length === 0 && (
        <div className="bc-book-section">
          <EmptyState
            icon={BookOpen}
            title="No editions found"
            description="No editions are available for this book."
          />
        </div>
      )}

      <ul className="bc-editions-list">
        {editions.map((edition) => (
          <EditionRow key={edition.externalId} edition={edition} />
        ))}
      </ul>

      {loading && editions.length === 0 && (
        <ul
          className="bc-editions-list"
          aria-label="Loading editions"
          aria-busy="true"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <li className="bc-book-edition" key={index}>
              <Skeleton
                className="bc-edition-cover"
                width="80px"
                height={120}
              />

              <div className="bc-edition-info bc-edition-skeleton">
                <Skeleton width="65%" height={20} />
                <Skeleton width="85%" height={14} />
                <Skeleton width="40%" height={14} />
                <Skeleton width="130px" height={16} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {editions.length > 0 && (nextOffset < total || loading) && (
        <div className="bc-editions-actions">
          <Button
            variant="secondary"
            icon={ChevronDown}
            loading={loading}
            onClick={handleLoadMore}
          >
            {loading ? "Loading editions..." : "Load more editions"}
          </Button>
        </div>
      )}
    </section>
  );
}

export default BookEditions;
