import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { client } from "../api/index.js";
import { ReadingStatus } from "../constants/readingStatus.js";
import { BookOpen, Trash2, Bookmark, CheckCircle } from "lucide-react";
import "./PersonalLibrary.css";
import Button from "../components/ui/Button.jsx";
import Select from "../components/ui/Select.jsx";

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

function LibraryRow({ item, updating, removing, onStatusChange, onRemove }) {
  const [imgFailed, setImgFailed] = useState(false);

  const coverUrl = item.isbn13
    ? `https://covers.openlibrary.org/b/isbn/${item.isbn13}-M.jpg?default=false`
    : null;

  const workPath = `/books/${encodeURIComponent(client.toWorkId(item.externalId))}`;

  const bookState = {
    externalId: item.externalId,
    title: item.title,
    author: item.author,
    isbn13: item.isbn13,
    coverUrl,
  };

  return (
    <li className="bc-library-card">
      {coverUrl && !imgFailed ? (
        <img
          className="bc-library-cover"
          src={coverUrl}
          alt=""
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div className="bc-library-cover bc-library-no-cover">
          <BookOpen size={24} aria-hidden="true" />
          <span>No cover</span>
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

        <div className="bc-library-status">
          <Select
            label="Reading status"
            value={item.status}
            options={readingStatusOptions}
            disabled={updating || removing}
            onChange={(status) => onStatusChange(item, status)}
          />
        </div>
      </div>

      <div className="bc-library-actions">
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
          disabled={updating}
          onClick={() => onRemove(item)}
        >
          {removing ? "Removing..." : "Remove"}
        </Button>
      </div>
    </li>
  );
}

function PersonalLibrary() {
  const location = useLocation();

  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [updatingId, setUpdatingId] = useState(null);
  const [removingId, setRemovingId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadLibrary() {
      setLoading(true);
      setError("");

      try {
        const currentUser = await client.getCurrentUser();
        setUser(currentUser);

        if (!currentUser) {
          return;
        }

        const library = await client.getPersonalLibrary(controller.signal);

        setItems(library);
      } catch (err) {
        if (err.name !== "AbortError") {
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
  }, []);

  async function handleStatusChange(item, newStatus) {
    const previousStatus = item.status;

    setUpdatingId(item.id);
    setError("");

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
      await client.updateReadingProgress(item.id, {
        progress: item.progress,
        lastChapterRead: item.lastChapterRead,
        status: newStatus,
        totalPages: item.totalPages,
        pagesRead: item.pagesRead,
      });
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

      setError(err.message || "Could not update reading status.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleRemove(item) {
    const confirmed = window.confirm(
      `Remove "${item.title}" from your library?`,
    );

    if (!confirmed) {
      return;
    }

    setRemovingId(item.id);
    setError("");

    try {
      await client.deleteReadingProgress(item.id);

      setItems((currentItems) =>
        currentItems.filter((currentItem) => currentItem.id !== item.id),
      );
    } catch (err) {
      setError(err.message || "Could not remove book from library.");
    } finally {
      setRemovingId(null);
    }
  }

  if (loading) {
    return (
      <div className="book-section">
        <p>Loading library...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="book-section">
        <p>
          <Link to="/login" state={{ from: location.pathname }}>
            Log in
          </Link>{" "}
          to view your personal library.
        </p>
      </div>
    );
  }

  return (
    <div className="bc-theme bc-library-page">
      <header className="bc-library-header">
        <div>
          <h1>My Library</h1>
          <p>Manage your books and keep track of your reading journey.</p>
        </div>

        <Link to="/" className="bc-library-find-books">
          <BookOpen size={18} aria-hidden="true" />
          Find books
        </Link>
      </header>

      {error && <p className="error">{error}</p>}

      {!error && items.length === 0 && (
        <p>
          Your library is empty. <Link to="/">Find a book</Link> to get started.
        </p>
      )}

      {!error && items.length > 0 && (
        <>
          <p className="meta">
            {items.length} {items.length === 1 ? "book" : "books"}
          </p>

          <ul className="bc-library-list">
            {items.map((item) => (
              <LibraryRow
                key={item.id}
                item={item}
                updating={updatingId === item.id}
                removing={removingId === item.id}
                onStatusChange={handleStatusChange}
                onRemove={handleRemove}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default PersonalLibrary;
