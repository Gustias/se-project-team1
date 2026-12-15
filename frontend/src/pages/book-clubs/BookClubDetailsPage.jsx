import { useEffect, useState } from "react";
import {
  Link,
  useParams,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Crown,
  UserRound,
  Users,
  AlertCircle,
  RefreshCw,
  LogOut,
  Settings,
  Link2,
  BookOpen,
  MessageCircle,
} from "lucide-react";

import {
  getBookClub,
  leaveBookClub,
} from "../../api/bookClubs.js";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import BookCover from "./BookCover.jsx";
import ClubInvitations from "./ClubInvitations.jsx";
import ClubDiscussion from "./ClubDiscussion.jsx";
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

      <div className="bc-details-panel">
        <div className="bc-current-book">
          <Skeleton width={156} height={224} radius={4} />

          <div className="bc-skeleton-content">
            <Skeleton width="85%" height={26} />
            <Skeleton width="50%" height={16} />
            <Skeleton width="40%" height={36} />
          </div>
        </div>
      </div>
    </div>
  );
}

function CurrentBook({ club }) {
  const bookPath = getBookPath(club);

  return (
    <section className="bc-overview-book">
      <div className="bc-details-artwork">
        <BookCover
          club={club}
          className="bc-details-cover"
        />
      </div>

      <div className="bc-current-book-info">
        <span className="bc-page-eyebrow">
          Currently reading
        </span>

        <h2>{club.bookTitle}</h2>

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
            <ArrowUpRight size={16} />
          </Link>
        )}
      </div>
    </section>
  );
}

function MembershipSettings({ clubId }) {
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);

  async function handleLeave() {
    if (leaving) return;

    setLeaving(true);
    setLeaveError("");

    try {
      await leaveBookClub(clubId);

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
    <section className="bc-details-panel bc-membership-panel">
      <div className="bc-panel-heading">
        <Users size={18} strokeWidth={1.7} />
        <h2>Your membership</h2>
      </div>

      <p className="bc-membership-description">
        You are currently a member of this club.
      </p>

      {confirmLeave ? (
        <div className="bc-leave-confirmation">
          <p>Are you sure you want to leave this club?</p>

          <div className="bc-leave-actions">
            <Button
              variant="danger"
              loading={leaving}
              onClick={handleLeave}
            >
              Confirm leave
            </Button>

            <Button
              variant="ghost"
              disabled={leaving}
              onClick={() => {
                setConfirmLeave(false);
                setLeaveError("");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="secondary"
          icon={LogOut}
          className="bc-leave-button"
          onClick={() => setConfirmLeave(true)}
        >
          Leave club
        </Button>
      )}

      {leaveError && (
        <p className="bc-membership-error" role="alert">
          {leaveError}
        </p>
      )}
    </section>
  );
}

function ClubHeader({ club, isOwner, management }) {
  const RoleIcon = isOwner ? Crown : UserRound;

  return (
    <header className="bc-details-header">
      <div className="bc-club-avatar" aria-hidden="true">
        {club.name.charAt(0).toUpperCase()}
      </div>

      <div className="bc-details-heading">
        <div className="bc-details-title-row">
          <div className="bc-details-title">
            <span className="bc-page-eyebrow">
              {management ? "Club management" : "Book club"}
            </span>
            <h1>{club.name}</h1>
          </div>

          {!management && (
            <Link
              to={`/book-clubs/${club.id}/manage`}
              className="bc-club-manage-link"
              aria-label={
                isOwner ? "Manage club" : "Membership settings"
              }
              title={isOwner ? "Manage club" : "Membership settings"}
            >
              <Settings size={20} strokeWidth={1.7} />
            </Link>
          )}
        </div>

        <div className="bc-details-meta">
          <div className="bc-details-badges">
            <VisibilityBadge isPublic={club.isPublic} />

            <span
              className={`bc-visibility-badge ${
                isOwner ? "bc-role-owner" : "bc-role-member"
              }`}
            >
              <RoleIcon size={12} strokeWidth={1.8} />
              {isOwner ? "Club Owner" : "Member"}
            </span>
          </div>

          <span className="bc-details-member-count">
            <Users size={15} strokeWidth={1.7} />
            {club.memberCount}{" "}
            {club.memberCount === 1 ? "member" : "members"}
          </span>
        </div>
      </div>
    </header>
  );
}

function ClubOverview({ club, isOwner }) {
  const [searchParams] = useSearchParams();

  const activeSection =
    searchParams.get("section") === "discussion"
      ? "discussion"
      : "overview";

  return (
    <>
      <ClubHeader club={club} isOwner={isOwner} />

      <nav
        className="bc-workspace-nav"
        aria-label="Book club navigation"
      >
        <Link
          to={`/book-clubs/${club.id}`}
          className="bc-workspace-tab"
          aria-current={
            activeSection === "overview" ? "page" : undefined
          }
        >
          <BookOpen size={17} strokeWidth={1.7} />
          Overview
        </Link>

        <Link
          to={`/book-clubs/${club.id}?section=discussion`}
          className="bc-workspace-tab"
          aria-current={
            activeSection === "discussion" ? "page" : undefined
          }
        >
          <MessageCircle size={17} strokeWidth={1.7} />
          Discussion
        </Link>
      </nav>

      {activeSection === "overview" ? (
        <>
          <CurrentBook club={club} />

          <p className="bc-club-founded">
            Established {formatDate(club.createdAtUtc)}
          </p>
        </>
      ) : (
        <ClubDiscussion
          key={`${club.id}-${club.bookId}`}
          club={club}
          bookPath={getBookPath(club)}
        />
      )}
    </>
  );
}

function ClubManagement({ club, isOwner, onVisibilitySaved }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const canManageInvitations =
    isOwner && club.isPublic === false;

  const activeSection =
    canManageInvitations && searchParams.get("section") === "invitations"
      ? "invitations"
      : "settings";

  const [invitationsVisited, setInvitationsVisited] =
    useState(activeSection === "invitations");

  useEffect(() => {
    if (activeSection === "invitations") {
      setInvitationsVisited(true);
    }
  }, [activeSection]);

  function handleVisibilitySaved(isPublic) {
    onVisibilitySaved(isPublic);

    if (isPublic) {
      setInvitationsVisited(false);
      setSearchParams({}, { replace: true });
    }
  }

  return (
    <>
      <ClubHeader
        club={club}
        isOwner={isOwner}
        management
      />

      {isOwner ? (
        <>
          <nav className="bc-workspace-nav" aria-label="Club management">
            <Link
              to={`/book-clubs/${club.id}/manage`}
              className="bc-workspace-tab"
              aria-current={
                activeSection === "settings" ? "page" : undefined
              }
            >
              <Settings size={17} strokeWidth={1.7} />
              Settings
            </Link>

            {canManageInvitations && (
              <Link
                to={`/book-clubs/${club.id}/manage?section=invitations`}
                className="bc-workspace-tab"
                aria-current={
                  activeSection === "invitations" ? "page" : undefined
                }
              >
                <Link2 size={17} strokeWidth={1.7} />
                Invitations
              </Link>
            )}
          </nav>

          <div
            className="bc-workspace-view bc-workspace-management"
            hidden={activeSection !== "settings"}
          >
            <ClubVisibilitySettings
              club={club}
              onSaved={handleVisibilitySaved}
            />
          </div>

          {canManageInvitations && (
            <div
              className="bc-workspace-view bc-workspace-management"
              hidden={activeSection !== "invitations"}
            >
              {(invitationsVisited || activeSection === "invitations") && (
                <ClubInvitations clubId={club.id} />
              )}
            </div>
          )}
        </>
      ) : (
        <div className="bc-workspace-management">
          <MembershipSettings clubId={club.id} />
        </div>
      )}
    </>
  );
}

export default function BookClubDetailsPage({
  user,
  loadingUser,
  management = false,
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

  const isOwner =
    club &&
    user &&
    String(club.createdByUserId) === String(user.id);

  function handleVisibilitySaved(isPublic) {
    setClub((previous) =>
      previous?.id === club.id
        ? { ...previous, isPublic }
        : previous
    );
  }

  return (
    <div className="bc-theme bc-dashboard bc-details">
      <Link
        to={management ? `/book-clubs/${id}` : "/book-clubs"}
        className="bc-back-link"
      >
        <ArrowLeft size={16} />
        {management ? "Back to club" : "All book clubs"}
      </Link>

      {loadingUser ? (
        <DetailsSkeleton />
      ) : !user ? (
        <div className="bc-empty">
          <Users size={30} strokeWidth={1.4} />

          <h3>Sign in to view this club</h3>

          <p>
            You need to be signed in to access your book clubs.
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
          <p>{error || "This book club is unavailable."}</p>

          <Button
            variant="secondary"
            icon={RefreshCw}
            onClick={() => setRetry((previous) => previous + 1)}
          >
            Try again
          </Button>
        </div>
      ) : String(club.id) !== String(id) ? (
        <DetailsSkeleton />
      ) : management ? (
        <ClubManagement
          key={`${club.id}-${user.id}`}
          club={club}
          isOwner={isOwner}
          onVisibilitySaved={handleVisibilitySaved}
        />
      ) : (
        <ClubOverview
          key={`${club.id}-${user.id}`}
          club={club}
          isOwner={isOwner}
        />
      )}
    </div>
  );
}
