import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { client } from "../api/index.js";
import { ReadingStatus } from "../constants/readingStatus.js";
import {
  BookOpen,
  Trash2,
  Bookmark,
  CheckCircle,
  Star,
  LockKeyhole,
  AlertCircle,
  RefreshCw,
  LogIn,
} from "lucide-react";
import "./PersonalLibrary.css";
import Button from "../components/ui/Button.jsx";
import Select from "../components/ui/Select.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { useBookCover } from "../utils/useBookCover.js";

const readingStatusOptions = [
  {
    value: ReadingStatus.WantToRead,
    label: "Want to read",
    icon: Bookmark,
  },
  {
    value: ReadingStatus.Reading,
    label: "Currently reading",
    icon: BookOpen,
  },
  {
    value: ReadingStatus.Read,
    label: "Read",
    icon: CheckCircle,
  },
];

function LibraryRow({
  item,
  rating,
  ratingsError,
  updating,
  removing,
  ratingSaving,
  onStatusChange,
  onRemove,
  onRate,
}) {
  const [selectedRating, setSelectedRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);

  const { coverUrl, onCoverError, loadingCover } = useBookCover(item);

  const workPath = `/books/${encodeURIComponent(client.toWorkId(item.externalId))}`;

  const bookState = {
    externalId: item.externalId,
    title: item.title,
    author: item.author,
    isbn10: item.isbn10,
    isbn13: item.isbn13,
    coverUrl,
  };

  const progress = Math.min(100, Math.max(0, Math.round(item.progress ?? 0)));

  const pagesRead = item.pagesRead ?? 0;
  const totalPages = item.totalPages;

  return (
    <li className="bc-library-card">
      {coverUrl ? (
        <img
          key={coverUrl}
          className="bc-library-cover"
          src={coverUrl}
          alt=""
          loading="lazy"
          onError={onCoverError}
        />
      ) : (
        <div className="bc-library-cover bc-library-no-cover">
          <BookOpen size={24} aria-hidden="true" />
          <span>{loadingCover ? "Loading cover..." : "No cover"}</span>
        </div>
      )}

      <div className="bc-library-info">
        <h3>
          <Link
            className="bc-library-title-link"
            to={workPath}
            state={{ book: bookState }}
          >
            {item.title}
          </Link>
        </h3>

        <p>{item.author || "Unknown author"}</p>

        <div className="bc-library-reading-info">
          <div className="bc-library-status">
            <Select
              label="Reading status"
              value={item.status}
              options={readingStatusOptions}
              disabled={updating || removing || ratingSaving}
              onChange={(status) => onStatusChange(item, status)}
            />
          </div>

          {item.status === ReadingStatus.Reading && (
            <div className="bc-library-progress">
              <div className="bc-library-progress-header">
                <span>Reading progress</span>
                <strong>{progress}%</strong>
              </div>

              <div
                className="bc-library-progress-track"
                role="progressbar"
                aria-label={`Reading progress for ${item.title}`}
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="bc-library-progress-fill"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <span className="bc-library-progress-pages">
                {totalPages > 0
                  ? `${pagesRead} / ${totalPages} pages`
                  : pagesRead > 0
                    ? `${pagesRead} pages read`
                    : "No pages recorded"}
              </span>

              {item.lastChapterRead && (
                <span className="bc-library-progress-pages">
                  Last chapter read: {item.lastChapterRead}
                </span>
              )}
            </div>
          )}

          {item.status === ReadingStatus.Read && (
            <div className="bc-library-rating">
              <span className="bc-library-rating-label">Your rating</span>

              {ratingsError ? (
                <span className="bc-library-rating-empty">
                  Rating unavailable
                </span>
              ) : rating != null ? (
                <div
                  className="bc-library-rating-stars"
                  role="img"
                  aria-label={`Rated ${rating} out of 5 stars`}
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      size={20}
                      className={star <= rating ? "is-filled" : ""}
                      aria-hidden="true"
                    />
                  ))}

                  <span className="bc-library-rating-value">{rating}/5</span>
                </div>
              ) : (
                <div className="bc-library-rating-editor">
                  <div
                    className="bc-library-rating-stars"
                    onMouseLeave={() => setHoveredRating(0)}
                  >
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className="bc-library-rating-button"
                        aria-label={`Rate ${star} out of 5 stars`}
                        aria-pressed={selectedRating === star}
                        disabled={ratingSaving || updating || removing}
                        onMouseEnter={() => setHoveredRating(star)}
                        onClick={() => setSelectedRating(star)}
                      >
                        <Star
                          size={20}
                          className={
                            star <= (hoveredRating || selectedRating)
                              ? "is-filled"
                              : ""
                          }
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    loading={ratingSaving}
                    disabled={!selectedRating || updating || removing}
                    onClick={() => onRate(item, selectedRating)}
                  >
                    {ratingSaving ? "Saving..." : "Save rating"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="bc-library-actions">
        {item.status === ReadingStatus.Reading && (
          <Link
            className="bc-library-update-progress"
            to={`${workPath}/progress`}
            state={{ book: bookState }}
          >
            Update progress
          </Link>
        )}
        <Link
          className="bc-library-details"
          to={workPath}
          state={{ book: bookState }}
        >
          View details
        </Link>

        <Button
          variant="danger"
          size="sm"
          icon={Trash2}
          loading={removing}
          disabled={updating || ratingSaving}
          onClick={() => onRemove(item)}
        >
          {removing ? "Removing..." : "Remove"}
        </Button>
      </div>
    </li>
  );
}

function LibrarySkeleton() {
  return (
    <div
      className="bc-library-list"
      role="status"
      aria-label="Loading your library"
    >
      {[1, 2, 3].map((index) => (
        <div className="bc-library-card" key={index}>
          <div className="bc-library-skeleton-cover">
            <Skeleton width="100%" height="100%" />
          </div>

          <div className="bc-library-info bc-library-skeleton-info">
            <Skeleton width="55%" height={20} />
            <Skeleton width="30%" height={14} />

            <div className="bc-library-skeleton-controls">
              <Skeleton width={210} height={36} />
              <Skeleton width={180} height={36} />
            </div>
          </div>

          <div className="bc-library-actions">
            <Skeleton height={36} />
            <Skeleton height={36} />
          </div>
        </div>
      ))}
    </div>
  );
}

function PersonalLibrary() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [ratings, setRatings] = useState([]);
  const [ratingsError, setRatingsError] = useState(false);
  const [ratingSavingIds, setRatingSavingIds] = useState(new Set());

  const statusParam = searchParams.get("status");

  const activeFilter =
    statusParam === "reading"
      ? ReadingStatus.Reading
      : statusParam === "read"
        ? ReadingStatus.Read
        : statusParam === "want-to-read"
          ? ReadingStatus.WantToRead
          : "all";

  function setActiveFilter(filter) {
    const params = new URLSearchParams(searchParams);

    if (filter === ReadingStatus.Reading) {
      params.set("status", "reading");
    } else if (filter === ReadingStatus.Read) {
      params.set("status", "read");
    } else if (filter === ReadingStatus.WantToRead) {
      params.set("status", "want-to-read");
    } else {
      params.delete("status");
    }

    setSearchParams(params);
  }

  const [updatingIds, setUpdatingIds] = useState(new Set());
  const [removingIds, setRemovingIds] = useState(new Set());

  useEffect(() => {
    const controller = new AbortController();

    async function loadLibrary() {
      setLoading(true);
      setError("");
      setActionError("");
      setRatingsError(false);

      try {
        const currentUser = await client.getCurrentUser(controller.signal);

        if (controller.signal.aborted) {
          return;
        }

        setUser(currentUser);

        if (!currentUser) {
          return;
        }

        const library = await client.getPersonalLibrary(controller.signal);

        if (controller.signal.aborted) return;
        setItems(library);

        try {
          const ratingList = await client.getRatingList(controller.signal);

          if (!controller.signal.aborted) setRatings(ratingList);
        } catch (err) {
          if (!controller.signal.aborted && err.name !== "AbortError") {
            setRatingsError(true);
          }
        }
      } catch (err) {
        if (!controller.signal.aborted && err.name !== "AbortError") {
          setError(err.message || "Could not load your library.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadLibrary();

    return () => controller.abort();
  }, [reloadKey]);

  async function handleStatusChange(item, newStatus) {
    const previousStatus = item.status;

    setUpdatingIds((currentIds) => new Set(currentIds).add(item.id));
    setActionError("");

    setItems((currentItems) =>
      currentItems.map((currentItem) =>
        currentItem.id === item.id
          ? {
              ...currentItem,
              status: newStatus,
            }
          : currentItem,
      ),
    );

    try {
      const updated = await client.updateReadingProgress(item.id, {
        progress: item.progress,
        lastChapterRead: item.lastChapterRead,
        status: newStatus,
        totalPages: item.totalPages,
        pagesRead: item.pagesRead,
      });

      setItems((currentItems) =>
        currentItems.map((currentItem) =>
          currentItem.id === item.id
            ? {
                ...currentItem,
                ...updated,
              }
            : currentItem,
        ),
      );
    } catch (err) {
      setItems((currentItems) =>
        currentItems.map((currentItem) =>
          currentItem.id === item.id
            ? {
                ...currentItem,
                status: previousStatus,
              }
            : currentItem,
        ),
      );

      setActionError(err.message || "Could not update reading status.");
    } finally {
      setUpdatingIds((currentIds) => {
        const nextIds = new Set(currentIds);
        nextIds.delete(item.id);
        return nextIds;
      });
    }
  }

  async function handleRemove(item) {
    const confirmed = window.confirm(
      `Remove "${item.title}" from your library?`,
    );

    if (!confirmed) {
      return;
    }

    setRemovingIds((currentIds) => new Set(currentIds).add(item.id));
    setActionError("");

    try {
      await client.deleteReadingProgress(item.id);

      setItems((currentItems) =>
        currentItems.filter((currentItem) => currentItem.id !== item.id),
      );
    } catch (err) {
      setActionError(err.message || "Could not remove book from library.");
    } finally {
      setRemovingIds((currentIds) => {
        const nextIds = new Set(currentIds);
        nextIds.delete(item.id);
        return nextIds;
      });
    }
  }

  async function handleRate(item, rating) {
    setRatingSavingIds((currentIds) => new Set(currentIds).add(item.id));

    setActionError("");

    try {
      await client.createBookRating({
        bookId: item.bookId,
        rating,
      });

      setRatings((currentRatings) => [
        ...currentRatings.filter((entry) => entry.bookId !== item.bookId),
        {
          bookId: item.bookId,
          rating,
        },
      ]);
    } catch (err) {
      setActionError(err.message || "Could not save your rating.");
    } finally {
      setRatingSavingIds((currentIds) => {
        const nextIds = new Set(currentIds);
        nextIds.delete(item.id);
        return nextIds;
      });
    }
  }

  const ratingsByBookId = new Map(
    ratings.map((entry) => [entry.bookId, entry.rating]),
  );

  const filters = [
    {
      value: "all",
      label: "All books",
      count: items.length,
    },
    {
      value: ReadingStatus.WantToRead,
      label: "Want to read",
      count: items.filter((item) => item.status === ReadingStatus.WantToRead)
        .length,
    },
    {
      value: ReadingStatus.Reading,
      label: "Currently reading",
      count: items.filter((item) => item.status === ReadingStatus.Reading)
        .length,
    },
    {
      value: ReadingStatus.Read,
      label: "Read",
      count: items.filter((item) => item.status === ReadingStatus.Read).length,
    },
  ];

  const filteredItems =
    activeFilter === "all"
      ? items
      : items.filter((item) => item.status === activeFilter);

  return (
    <div className="bc-theme bc-library-page">
      <header className="bc-library-header bc-page-heading">
        <div>
          <h1>My Library</h1>
          <p>All your books in one place.</p>
        </div>

        <Link to="/" className="bc-library-find-books">
          <BookOpen size={18} aria-hidden="true" />
          Find books
        </Link>
      </header>

      {loading ? (
        <LibrarySkeleton />
      ) : error ? (
        <div className="bc-library-state bc-library-state--error">
          <EmptyState
            icon={AlertCircle}
            title="Could not load your library"
            description={error}
            action={
              <Button
                icon={RefreshCw}
                onClick={() => setReloadKey((key) => key + 1)}
              >
                Try again
              </Button>
            }
          />
        </div>
      ) : !user ? (
        <div className="bc-library-state">
          <EmptyState
            icon={LockKeyhole}
            title="Your reading journey starts here"
            description="Log in to manage your books, track your reading progress and rate your favourite reads."
            action={
              <Link
                to="/login"
                state={{ from: location.pathname }}
                className="bc-library-find-books"
              >
                <LogIn size={18} aria-hidden="true" />
                Log in
              </Link>
            }
          />
        </div>
      ) : (
        <>
          {actionError && (
            <div className="bc-library-action-error" role="alert">
              <AlertCircle size={20} aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}

          {items.length === 0 ? (
            <div className="bc-library-state">
              <EmptyState
                icon={BookOpen}
                title="Your library is empty"
                description="Discover new books and add them to your personal library."
                action={
                  <Link to="/" className="bc-library-find-books">
                    <BookOpen size={18} aria-hidden="true" />
                    Explore books
                  </Link>
                }
              />
            </div>
          ) : (
            <>
              <div
                className="bc-library-filters"
                role="group"
                aria-label="Filter books by reading status"
              >
                {filters.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    className={`bc-library-filter ${
                      activeFilter === filter.value ? "is-active" : ""
                    }`}
                    aria-pressed={activeFilter === filter.value}
                    onClick={() => setActiveFilter(filter.value)}
                  >
                    <span>{filter.label}</span>

                    <span className="bc-library-filter-count">
                      {filter.count}
                    </span>
                  </button>
                ))}
              </div>

              <p className="bc-library-results-count" aria-live="polite">
                Showing {filteredItems.length}{" "}
                {filteredItems.length === 1 ? "book" : "books"}
              </p>

              {filteredItems.length === 0 ? (
                <div className="bc-library-state">
                  <EmptyState
                    icon={BookOpen}
                    title="No books in this category"
                    description="Try selecting a different reading status."
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActiveFilter("all")}
                      >
                        Show all books
                      </Button>
                    }
                  />
                </div>
              ) : (
                <ul className="bc-library-list">
                  {filteredItems.map((item) => (
                    <LibraryRow
                      key={item.id}
                      item={item}
                      rating={ratingsByBookId.get(item.bookId)}
                      ratingsError={ratingsError}
                      updating={updatingIds.has(item.id)}
                      removing={removingIds.has(item.id)}
                      ratingSaving={ratingSavingIds.has(item.id)}
                      onStatusChange={handleStatusChange}
                      onRemove={handleRemove}
                      onRate={handleRate}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

export default PersonalLibrary;
