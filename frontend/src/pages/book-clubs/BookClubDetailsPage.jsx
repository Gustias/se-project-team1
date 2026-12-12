import { useEffect, useState } from "react";
import {
  Link,
  useParams,
  useNavigate,
} from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Users,
  CalendarDays,
  AlertCircle,
  RefreshCw,
  LogOut,
} from "lucide-react";

import {
  getBookClub,
  leaveBookClub,
} from "../../api/bookClubs.js";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import BookCover from "./BookCover.jsx";
import ClubInvitations from "./ClubInvitations.jsx";
import {
  VisibilityBadge,
  ClubVisibilitySettings,
} from "./ClubVisibility.jsx";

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

  const navigate = useNavigate();

  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);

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

  const isOwner =
    club &&
    user &&
    String(club.createdByUserId) === String(user.id);

  async function handleLeave() {
    if (leaving || isOwner) return;

    setLeaving(true);
    setLeaveError("");

    try {
      await leaveBookClub(id);

      navigate("/book-clubs", {
        replace: true,
      });
    } catch (err) {
      setLeaveError(
        err.message || "Couldn't leave this club."
      );
    } finally {
      setLeaving(false);
    }
  }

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
              <span className="bc-page-eyebrow">Book club</span>
              <h1>{club.name}</h1>

              <div className="bc-details-meta">
                <VisibilityBadge isPublic={club.isPublic} />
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
            <span className="bc-details-role">
              {isOwner ? "Club owner" : "Club member"}
            </span>
          </header>

          <div className="bc-details-overview">
            <span>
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
                  <div className="bc-details-artwork">
                    <BookCover
                      club={club}
                      className="bc-details-cover"
                    />
                  </div>

                  <div className="bc-current-book-info">
                    <span className="bc-page-eyebrow">
                      Club’s current book
                    </span>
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

              {isOwner && club.isPublic === false && (
                <ClubInvitations
                  key={club.id}
                  clubId={club.id}
                />
              )}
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

              {isOwner && (
                <ClubVisibilitySettings
                  key={club.id}
                  club={club}
                  onSaved={(isPublic) => {
                    setClub((previous) =>
                      previous?.id === club.id
                        ? { ...previous, isPublic }
                        : previous
                    );
                  }}
                />
              )}

              <section className="bc-details-panel bc-membership-panel">
                <div className="bc-panel-heading">
                  <h2>Your membership</h2>
                </div>

                <div className="bc-membership-status">
                  <span className="bc-membership-dot" />

                  {isOwner ? "Club owner" : "Club member"}
                </div>

                {isOwner ? (
                  <p className="bc-membership-description">
                    You created this book club.
                  </p>
                ) : (
                  <>
                    <p className="bc-membership-description">
                      You are currently a member of this club.
                    </p>

                    {confirmLeave ? (
                      <div className="bc-leave-confirmation">
                        <p>
                          Are you sure you want to leave this club?
                        </p>

                        <Button
                          variant="danger"
                          size="sm"
                          loading={leaving}
                          onClick={handleLeave}
                        >
                          Confirm leave
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={leaving}
                          onClick={() => {
                            setConfirmLeave(false);
                            setLeaveError("");
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="secondary"
                        icon={LogOut}
                        size="sm"
                        className="bc-leave-button"
                        onClick={() => setConfirmLeave(true)}
                      >
                        Leave club
                      </Button>
                    )}

                    {leaveError && (
                      <p
                        className="bc-membership-error"
                        role="alert"
                      >
                        {leaveError}
                      </p>
                    )}
                  </>
                )}
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
