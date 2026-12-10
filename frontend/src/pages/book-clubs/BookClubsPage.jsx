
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
  Compass,
  ArrowRight,
} from "lucide-react";

import { getMyBookClubs } from "../../api/bookClubs.js";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import CreateBookClubModal from "./CreateBookClubModal.jsx";
import ExploreBookClubs from "./ExploreBookClubs.jsx";
import ClubCard from "./ClubCard.jsx";

import "../../styles/design-system.css";
import "./BookClubs.css";

function ClubListSkeleton() {
  return (
    <div
      className="bc-club-grid"
      role="status"
      aria-label="Loading book clubs"
    >
      {[1, 2, 3].map((id) => (
        <div className="bc-club-card" key={id}>
          <Skeleton
            width="100%"
            height={190}
            radius={0}
          />

          <div className="bc-card-content bc-card-skeleton">
            <Skeleton width="70%" height={20} />
            <Skeleton width="40%" height={12} />
            <Skeleton width="80%" height={15} />
            <Skeleton width="55%" height={12} />
            <Skeleton width="100%" height={1} />
            <Skeleton width="35%" height={14} />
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

  function handleClubJoined(club) {
    setClubs((previous) => [
      club,
      ...previous.filter((item) => item.id !== club.id),
    ]);

    setSuccessMessage(`You joined "${club.name}".`);

    setRetry((value) => value + 1);
  }

  return (
    <div className="bc-theme bc-dashboard">
      <header className="bc-page-header">
        <div>
          <span className="bc-page-eyebrow">
            Your community
          </span>

          <h1>Book clubs</h1>

          <p>
            Find your people. Share your next great read.
          </p>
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
          <BookOpen size={32} strokeWidth={1.4} />

          <h3>Sign in to your account</h3>

          <p>
            Sign in to view and manage your book clubs.
          </p>

          <Link className="bc-text-link" to="/login">
            Sign in
          </Link>
        </div>
      ) : (
        <>
          <div className="bc-dashboard-controls">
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

            {activeTab === "mine" && (
              <div className="bc-search">
                <Search size={16} aria-hidden="true" />

                <input
                  type="search"
                  placeholder="Find a club"
                  aria-label="Search your book clubs"
                  value={query}
                  onChange={(event) =>
                    setQuery(event.target.value)
                  }
                />
              </div>
            )}
          </div>

          {activeTab === "explore" ? (
            <ExploreBookClubs
              onJoined={handleClubJoined}
            />
          ) : (
            <>
              <div className="bc-section-heading">
                <h2>Your clubs</h2>

                {!loading && !error && (
                  <span>
                    {filteredClubs.length}{" "}
                    {filteredClubs.length === 1
                      ? "club"
                      : "clubs"}
                  </span>
                )}
              </div>

              {loading ? (
                <ClubListSkeleton />
              ) : error ? (
                <div className="bc-empty" role="alert">
                  <AlertCircle size={28} />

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
                  <Users size={34} strokeWidth={1.4} />

                  <h3>No book clubs yet</h3>

                  <p>
                    Start a club or find a reading
                    community to join.
                  </p>

                  <Button
                    icon={Plus}
                    onClick={() => setShowCreateModal(true)}
                  >
                    Create your first club
                  </Button>
                </div>
              ) : filteredClubs.length === 0 ? (
                <div className="bc-empty">
                  <Search size={28} />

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
                <div className="bc-club-grid">
                  {filteredClubs.map((club) => (
                    <ClubCard
                      key={club.id}
                      club={club}
                    />
                  ))}
                </div>
              )}

              {!loading && !error && (
                <button
                  type="button"
                  className="bc-discover-banner"
                  onClick={() => setActiveTab("explore")}
                >
                  <span className="bc-discover-icon">
                    <Compass size={23} strokeWidth={1.6} />
                  </span>

                  <span className="bc-discover-content">
                    <strong>
                      Discover something new
                    </strong>

                    <span>
                      Find more communities in Explore.
                    </span>
                  </span>

                  <ArrowRight
                    size={19}
                    className="bc-discover-arrow"
                  />
                </button>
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
