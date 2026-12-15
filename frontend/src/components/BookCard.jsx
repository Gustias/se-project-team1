import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { client } from "../api/index.js";
import {
  BookOpen,
  Bookmark,
  CheckCircle,
  Check,
  Star,
  LogIn,
} from "lucide-react";
import Button from "./ui/Button.jsx";
import Select from "./ui/Select.jsx";

const readingStatusOptions = [
  {
    value: "WantToRead",
    label: "Want to read",
    icon: Bookmark,
  },
  {
    value: "Reading",
    label: "Currently reading",
    icon: BookOpen,
  },
  {
    value: "Read",
    label: "Read",
    icon: CheckCircle,
  },
];

function BookCard({ book, user, loadingUser }) {
  const location = useLocation();
  const searchPath = location.pathname + location.search;

  const [imgFailed, setImgFailed] = useState(false);
  const [status, setStatus] = useState("WantToRead");
  const [savedStatus, setSavedStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [savedBookId, setSavedBookId] = useState(null);
  const [readingProgressId, setReadingProgressId] = useState(null);

  const [rating, setRating] = useState(0);
  const [ratingSaving, setRatingSaving] = useState(false);
  const [ratingMessage, setRatingMessage] = useState("");
  const [ratingError, setRatingError] = useState("");

  const statusValues = {
    Reading: 0,
    Read: 1,
    WantToRead: 2,
  };

  async function handleAddToList() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const savedBook = await client.createBook({
        externalId: book.externalId,
        isbn10: book.isbn10 ?? null,
        isbn13: book.isbn13 ?? null,
        title: book.title,
        author: book.author || null,
      });

      setSavedBookId(savedBook.id);

      const readingProgress = await client.createReadingProgress({
        bookId: savedBook.id,
        progress: 0,
        lastChapterRead: null,
        status: statusValues[status],
      });

      setReadingProgressId(readingProgress.id);
      setSavedStatus(status);
      setMessage("Book added to your list!");
    } catch (err) {
      if (
        err.message ===
        "Reading progress for this user and book already exists."
      ) {
        setError(
          "This book is already in your library. You can update its reading status there.",
        );
      } else {
        setError(err.message || "Couldn't add this book.");
      }
    } finally {
      setSaving(false);
    }
  }

  function handleStatusChange(newStatus) {
    setStatus(newStatus);
    setMessage("");
    setError("");
  }

  async function handleSaveStatus() {
    if (!readingProgressId || status === savedStatus) return;

    setSaving(true);
    setMessage("");
    setError("");

    try {
      await client.updateReadingProgress(readingProgressId, {
        progress: 0,
        lastChapterRead: null,
        status: statusValues[status],
      });

      setSavedStatus(status);
      setMessage("Reading status updated!");
    } catch (err) {
      setError(err.message || "Could not update reading status.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRating() {
    if (!savedBookId || rating === 0) return;

    setRatingSaving(true);
    setRatingMessage("");
    setRatingError("");

    try {
      await client.createBookRating({
        bookId: savedBookId,
        rating,
      });

      setRatingMessage("Rating saved!");
    } catch (err) {
      setRatingError(err.message || "Could not save rating.");
    } finally {
      setRatingSaving(false);
    }
  }

  return (
    <article className="bc-search-card">
      <Link
        className="bc-search-card-cover"
        to={`/books/${encodeURIComponent(client.toWorkId(book.externalId))}`}
        state={{ book, searchPath }}
        aria-label={`View details for ${book.title}`}
      >
        {book.coverUrl && !imgFailed ? (
          <img
            src={book.coverUrl}
            alt={book.title}
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="bc-search-card-no-cover">
            <BookOpen size={40} strokeWidth={1.3} aria-hidden="true" />
            <span>No cover available</span>
          </div>
        )}
      </Link>

      <div className="bc-search-card-info">
        <h2>
          <Link
            className="book-link"
            to={`/books/${encodeURIComponent(client.toWorkId(book.externalId))}`}
            state={{ book, searchPath }}
          >
            {book.title}
          </Link>
        </h2>

        <p className="bc-search-card-author">
          {book.author || "Unknown author"}
        </p>

        {book.year && (
          <p className="bc-search-card-year">First published: {book.year}</p>
        )}

        <Link
          className="bc-search-card-view"
          to={`/books/${encodeURIComponent(client.toWorkId(book.externalId))}`}
          state={{ book, searchPath }}
        >
          View book
        </Link>

        {!loadingUser &&
          (user ? (
            <div className="bc-search-card-actions">
              <Select
                label="Reading status"
                value={status}
                options={readingStatusOptions}
                onChange={handleStatusChange}
                disabled={saving}
              />

              <Button
                size="sm"
                icon={Check}
                onClick={readingProgressId ? handleSaveStatus : handleAddToList}
                loading={saving}
                disabled={readingProgressId !== null && status === savedStatus}
              >
                {saving
                  ? "Saving..."
                  : !readingProgressId
                    ? "Add to my library"
                    : status !== savedStatus
                      ? "Save changes"
                      : "Saved"}
              </Button>

              {message && (
                <p className="bc-success-message" role="status">
                  {message}
                </p>
              )}

              {error && (
                <p className="bc-error-message" role="alert">
                  {error}
                </p>
              )}
            </div>
          ) : (
            <div className="bc-search-card-guest">
              <Link className="bc-search-card-login" to="/login">
                <LogIn size={15} aria-hidden="true" />
                Log in to add to library
              </Link>
            </div>
          ))}

        {!loadingUser && user && savedStatus === "Read" && savedBookId && (
          <div className="bc-search-card-rating">
            <p className="bc-search-card-rating-label">Rate this book</p>

            <div className="bc-search-card-stars">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Rate ${value} out of 5`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                  disabled={ratingSaving || Boolean(ratingMessage)}
                >
                  <Star
                    size={22}
                    strokeWidth={1.6}
                    fill={value <= rating ? "currentColor" : "none"}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleSaveRating}
              loading={ratingSaving}
              disabled={rating === 0 || Boolean(ratingMessage)}
            >
              {ratingMessage
                ? "Rating saved"
                : ratingSaving
                  ? "Saving..."
                  : "Save rating"}
            </Button>

            {ratingMessage && (
              <p className="bc-success-message" role="status">
                {ratingMessage}
              </p>
            )}

            {ratingError && (
              <p className="bc-error-message" role="alert">
                {ratingError}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export default BookCard;
