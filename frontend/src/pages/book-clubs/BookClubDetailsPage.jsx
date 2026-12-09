
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Users,
  CalendarDays,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

import { getBookClub } from "../../api/bookClubs.js";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import BookCover from "./BookCover.jsx";

import "../../styles/design-system.css";
import "./BookClubs.css";
import "./BookClubDetails.css";

function formatDate(value) {
  if (!value) return "Unknown";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function getBookPath(club) {
  const externalId = club.bookExternalId
    ?.replace(/^\/?(works|books)\//, "");

  if (!externalId || !/^OL\d+W$/.test(externalId)) {
    return null;
  }

  return `/books/${encodeURIComponent(externalId)}`;
}

function DetailsSkeleton() {
  return (
    <div role="status" aria-label="Loading book club">
      <div className="bc-details-loading">
        <Skeleton width="45%" height={34} />
        <Skeleton width="25%" height={16} />
      </div>

      <div className="bc-details-layout">
        <div className="bc-details-panel">
          <Skeleton width="40%" height={18} />

          <div className="bc-current-book">
            <Skeleton width={132} height={190} radius={4} />

            <div className="bc-skeleton-content">
              <Skeleton width="85%" height={26} />
              <Skeleton width="50%" height={16} />
              <Skeleton width="65%" height={36} />
            </div>
          </div>
        </div>

        <div className="bc-details-panel">
          <Skeleton width="60%" height={18} />
          <Skeleton width="90%" height={45} />
          <Skeleton width="90%" height={45} />
        </div>
      </div>
    </div>
  );
}

export default function BookClubDetailsPage({
  user,
  loadingUser,
}) {
  const { id } = useParams();

  const [club, setClub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (loadingUser || !user) return;

    const controller = new AbortController();

    async function loadClub() {
      setLoading(true);
      setError("");
      setClub(null);

      try {
        const data = await getBookClub(
          id,
          controller.signal
        );

        if (!controller.signal.aborted) {
          setClub(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err.message || "Couldn't load this book club."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadClub();

    return () => controller.abort();
  }, [id, user, loadingUser, retry]);

  const bookPath = club ? getBookPath(club) : null;

  return (
    <div className="bc-theme bc-dashboard bc-details">
      <Link to="/book-clubs" className="bc-back-link">
        <ArrowLeft size={16} />
        All book clubs
      </Link>

      {loadingUser ? (
        <DetailsSkeleton />
      ) : !user ? (
        <div className="bc-empty">
          <Users size={30} strokeWidth={1.4} />

          <h3>Sign in to view this club</h3>

          <p>
            You need to be signed in to access your
            book clubs.
          </p>

          <Link to="/login" className="bc-text-link">
            Sign in
          </Link>
        </div>
      ) : loading ? (
        <DetailsSkeleton />
      ) : error || !club ? (
        <div className="bc-empty" role="alert">
          <AlertCircle size={30} strokeWidth={1.4} />

          <h3>Couldn't open this club</h3>

          <p>
            {error || "This book club is unavailable."}
          </p>

          <Button
            variant="secondary"
            icon={RefreshCw}
            onClick={() =>
              setRetry((previous) => previous + 1)
            }
          >
            Try again
          </Button>
        </div>
      ) : (
        <>
          <header className="bc-details-header">
            <div className="bc-club-avatar">
              {club.name.charAt(0).toUpperCase()}
            </div>

            <div className="bc-details-heading">
              <h1>{club.name}</h1>

              <div className="bc-details-meta">
                <span>
                  <Users size={15} />
                  {club.memberCount}{" "}
                  {club.memberCount === 1
                    ? "member"
                    : "members"}
                </span>

                <span className="bc-meta-separator">
                  ·
                </span>

                <span>
                  Created {formatDate(club.createdAtUtc)}
                </span>
              </div>
            </div>
          </header>

          <div className="bc-tabs">
            <span className="bc-tab bc-tab--active">
              Overview
            </span>
          </div>

          <div className="bc-details-layout">
            <section className="bc-details-main">
              <div className="bc-details-panel">
                <div className="bc-panel-heading">
                  <BookOpen size={18} strokeWidth={1.7} />
                  <h2>Currently reading</h2>
                </div>

                <div className="bc-current-book">
                  <BookCover
                    club={club}
                    className="bc-details-cover"
                  />

                  <div className="bc-current-book-info">
                    <h3>{club.bookTitle}</h3>

                    {club.bookAuthor && (
                      <p className="bc-current-book-author">
                        {club.bookAuthor}
                      </p>
                    )}

                    {bookPath && (
                      <Link
                        to={bookPath}
                        className="bc-book-page-link"
                      >
                        View book
                        <ArrowUpRight size={15} />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <aside className="bc-details-sidebar">
              <section className="bc-details-panel">
                <div className="bc-panel-heading">
                  <h2>Club information</h2>
                </div>

                <div className="bc-info-item">
                  <Users size={18} strokeWidth={1.6} />

                  <div>
                    <span>Members</span>
                    <strong>{club.memberCount}</strong>
                  </div>
                </div>

                <div className="bc-info-item">
                  <CalendarDays
                    size={18}
                    strokeWidth={1.6}
                  />

                  <div>
                    <span>Founded</span>
                    <strong>
                      {formatDate(club.createdAtUtc)}
                    </strong>
                  </div>
                </div>

                <div className="bc-info-item">
                  <BookOpen
                    size={18}
                    strokeWidth={1.6}
                  />

                  <div>
                    <span>Current book</span>
                    <strong>{club.bookTitle}</strong>
                  </div>
                </div>
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
