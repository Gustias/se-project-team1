import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useParams } from "react-router-dom";
import { client } from "../../api/index.js";
import { ArrowLeft, BookOpen } from "lucide-react";
import "./BookPage.css";

// Add new sections here (and a matching <Route> in App.jsx).
const TABS = [
  { to: ".", label: "Overview", end: true },
  { to: "editions", label: "Editions" },
  { to: "progress", label: "Reading progress" },
];

export function descriptionText(description) {
  if (!description) return "";
  return typeof description === "string" ? description : description.value ?? "";
}

function BookPage() {
  const { externalId } = useParams();
  const location = useLocation();
  const searchPath = location.state?.searchPath ?? "/";

  const [book, setBook] = useState(null);
  const [error, setError] = useState("");
  const [imgFailed, setImgFailed] = useState(false);

  // Runs once per book, not per tab. A card click passes the book along so the
  // header renders instantly; a direct link / refresh fetches it instead.
  useEffect(() => {
    const passed = location.state?.book;

    const initialBook =
      passed && client.toWorkId(passed.externalId) === externalId
        ? passed
        : null;

    setError("");
    setImgFailed(false);
    setBook(initialBook);

    const controller = new AbortController();

    client
      .getWork(externalId, controller.signal)
      .then((work) => {
        setBook({
          ...initialBook,
          externalId,
          title: work.title ?? initialBook?.title,
          author: initialBook?.author ?? work.author ?? null,
          description: work.description ?? initialBook?.description,
          coverUrl: work.coverUrl ?? initialBook?.coverUrl,
        });
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError(err.message);
        }
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalId]);

  return (
    <section className="bc-theme bc-book-page">
      <Link className="bc-book-back" to={searchPath}>
        <ArrowLeft size={16} />
        Back to search
      </Link>

      {error && (
        <p className="bc-error-message" role="alert">
         {error}
        </p>
      )}

      {book && (
        <header className="bc-book-header">
          {book.coverUrl && !imgFailed ? (
            <img
              className="bc-book-cover"
              src={book.coverUrl}
              alt={book.title}
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="bc-book-cover bc-book-no-cover">
              <BookOpen size={32} />
              <span>No cover</span>
            </div>
          )}

          <div className="bc-book-heading">
            <span className="bc-book-eyebrow">Book details</span>
            <h1>{book.title}</h1>
            <p>{book.author || "Unknown author"}</p>

            {book.year && (
              <p className="bc-book-meta">
                First published: {book.year}
              </p>
            )}
          </div>
        </header>
      )}

      <nav className="bc-book-tabs" aria-label="Book sections">
        {TABS.map((tab) => (
          <NavLink 
            key={tab.label} 
            to={tab.to} 
            end={tab.end}
            state={location.state}
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet context={{ book, externalId }} />
    </section>
  );
}

export default BookPage;
