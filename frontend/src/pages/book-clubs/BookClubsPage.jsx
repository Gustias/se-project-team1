
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  BookOpen,
  Users,
  Search,
  RefreshCw,
  AlertCircle,
  Plus,
  Check,
  ChevronRight,
} from "lucide-react";

import { getMyBookClubs } from "../../api/bookClubs.js";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import CreateBookClubModal from "./CreateBookClubModal.jsx";
import BookCover from "./BookCover.jsx";
import ExploreBookClubs from "./ExploreBookClubs.jsx";

import "../../styles/design-system.css";
import "./BookClubs.css";

function ClubRow({ club }) {
  return (
    <Link
      to={`/book-clubs/${club.id}`}
      className="bc-club-row bc-club-row--link"
    >
      <BookCover club={club} />

      <div className="bc-club-info">
        <h3>{club.name}</h3>

        <div className="bc-club-book">
          <span className="bc-reading-label">
            Currently reading
          </span>

          <span className="bc-book-title">
            {club.bookTitle}
          </span>

          {club.bookAuthor && (
            <span className="bc-book-author">
              {club.bookAuthor}
            </span>
          )}
        </div>
      </div>

      <div className="bc-club-meta">
        <Users size={15} strokeWidth={1.7} />

        <span>
          {club.memberCount}{" "}
          {club.memberCount === 1 ? "member" : "members"}
        </span>
      </div>

      <ChevronRight
        size={18}
        className="bc-club-chevron"
        aria-hidden="true"
      />
    </Link>
  );
}

function ClubListSkeleton() {
  return (
    <div
      className="bc-club-list"
      role="status"
      aria-label="Loading book clubs"
    >
      {[1, 2, 3].map((id) => (
        <div className="bc-club-row" key={id}>
          <Skeleton width={76} height={108} radius={4} />

          <div className="bc-skeleton-content">
            <Skeleton width="55%" height={20} />
            <Skeleton width="75%" height={14} />
            <Skeleton width="40%" height={12} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BookClubsPage({
  user,
  loadingUser,
}) {
  const [activeTab, setActiveTab] = useState("mine");
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [retry, setRetry] = useState(0);

  const [showCreateModal, setShowCreateModal] =
    useState(false);

  const [successMessage, setSuccessMessage] =
    useState("");

  useEffect(() => {
    if (loadingUser || !user) return;

    const controller = new AbortController();

    async function loadClubs() {
      setLoading(true);
      setError("");

      try {
        const data = await getMyBookClubs(
          controller.signal
        );

        if (!controller.signal.aborted) {
          setClubs(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadClubs();

    return () => controller.abort();
  }, [user, loadingUser, retry]);

  useEffect(() => {
    if (!successMessage) return;

    const timeout = setTimeout(
      () => setSuccessMessage(""),
      5000
    );

    return () => clearTimeout(timeout);
  }, [successMessage]);

  const filteredClubs = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    return clubs.filter((club) =>
      [club.name, club.bookTitle, club.bookAuthor]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(normalized)
    );
  }, [clubs, query]);

  function handleClubCreated(club) {
    setClubs((previous) => [
      club,
      ...previous.filter((item) => item.id !== club.id),
    ]);

    setQuery("");
    setShowCreateModal(false);
    setActiveTab("mine");
    setSuccessMessage(`"${club.name}" was created.`);
    setRetry((value) => value + 1);
  }

  return (
    <div className="bc-theme bc-dashboard">
      <header className="bc-page-header">
        <div>
          <h1>Book clubs</h1>
          <p>Read and discuss books with other readers.</p>
        </div>

        {user && !loadingUser && (
          <Button
            icon={Plus}
            onClick={() => setShowCreateModal(true)}
          >
            Create club
          </Button>
        )}
      </header>

      {successMessage && user && (
        <div className="bc-success-message" role="status">
          <Check size={17} aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {loadingUser ? (
        <ClubListSkeleton />
      ) : !user ? (
        <div className="bc-empty">
          <BookOpen size={30} strokeWidth={1.4} />

          <h3>Sign in to your account</h3>
          <p>Sign in to view and manage your book clubs.</p>

          <Link className="bc-text-link" to="/login">
            Sign in
          </Link>
        </div>
      ) : (
        <>
          <div
            className="bc-tabs"
            role="group"
            aria-label="Book club views"
          >
            <button
              type="button"
              aria-pressed={activeTab === "mine"}
              className={`bc-tab ${
                activeTab === "mine"
                  ? "bc-tab--active"
                  : ""
              }`}
              onClick={() => setActiveTab("mine")}
            >
              My clubs

              {!loading && !error && (
                <span className="bc-tab-count">
                  {clubs.length}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-pressed={activeTab === "explore"}
              className={`bc-tab ${
                activeTab === "explore"
                  ? "bc-tab--active"
                  : ""
              }`}
              onClick={() => setActiveTab("explore")}
            >
              Explore
            </button>
          </div>

          {activeTab === "explore" ? (
            <ExploreBookClubs />
          ) : (
            <>
              <div className="bc-list-toolbar">
                <span className="bc-result-count">
                  {!loading && !error
                    ? `${filteredClubs.length} ${
                        filteredClubs.length === 1
                          ? "club"
                          : "clubs"
                      }`
                    : "Your clubs"}
                </span>

                <div className="bc-search">
                  <Search size={16} aria-hidden="true" />

                  <input
                    type="search"
                    placeholder="Search clubs"
                    aria-label="Search your book clubs"
                    value={query}
                    onChange={(event) =>
                      setQuery(event.target.value)
                    }
                  />
                </div>
              </div>

              {loading ? (
                <ClubListSkeleton />
              ) : error ? (
                <div className="bc-empty" role="alert">
                  <AlertCircle
                    size={28}
                    strokeWidth={1.5}
                  />

                  <h3>Couldn't load your clubs</h3>
                  <p>{error}</p>

                  <Button
                    variant="secondary"
                    size="sm"
                    icon={RefreshCw}
                    onClick={() =>
                      setRetry((value) => value + 1)
                    }
                  >
                    Try again
                  </Button>
                </div>
              ) : clubs.length === 0 ? (
                <div className="bc-empty">
                  <Users size={32} strokeWidth={1.4} />

                  <h3>No book clubs yet</h3>
                  <p>
                    Clubs you create or join will appear
                    here.
                  </p>

                  <Button
                    icon={Plus}
                    onClick={() => setShowCreateModal(true)}
                  >
                    Create your first club
                  </Button>

                  <button
                    type="button"
                    className="bc-text-button"
                    onClick={() => setActiveTab("explore")}
                  >
                    Explore existing clubs
                  </button>
                </div>
              ) : filteredClubs.length === 0 ? (
                <div className="bc-empty">
                  <Search size={28} strokeWidth={1.5} />

                  <h3>No results</h3>
                  <p>No clubs match your search.</p>

                  <button
                    type="button"
                    className="bc-text-button"
                    onClick={() => setQuery("")}
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <div className="bc-club-list">
                  {filteredClubs.map((club) => (
                    <ClubRow key={club.id} club={club} />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      {showCreateModal && user && !loadingUser && (
        <CreateBookClubModal
          onClose={() => setShowCreateModal(false)}
          onCreated={handleClubCreated}
        />
      )}
    </div>
  );
}
