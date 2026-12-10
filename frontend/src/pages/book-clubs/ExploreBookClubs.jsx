
import { useEffect, useState } from "react";
import {
  Search,
  Users,
  Check,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  Compass,
} from "lucide-react";

import {
  discoverBookClubs,
  joinBookClub,
} from "../../api/bookClubs.js";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import ClubCard from "./ClubCard.jsx";
import "./ExploreBookClubs.css";

const PAGE_SIZE = 10;

function ExploreClubRow({ club }) {
  return (
    <div className="bc-club-row bc-explore-row">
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

        <div className="bc-explore-member-count">
          <Users size={14} strokeWidth={1.7} />
          <span>
            {club.memberCount}{" "}
            {club.memberCount === 1 ? "member" : "members"}
          </span>
        </div>
      </div>

      <div className="bc-explore-actions">
        {club.isMember ? (
          <>
            <span className="bc-membership-label">
              <Check size={14} />
              Member
            </span>

            <Link
              to={`/book-clubs/${club.id}`}
              className="bc-explore-view-link"
            >
              View club
              <ChevronRight size={16} />
            </Link>
          </>
        ) : (
          <span className="bc-non-member-label">
            Not a member
          </span>
        )}
      </div>
    </div>
  );
}

function ExploreSkeleton() {
  return (
    <div
      className="bc-club-grid"
      role="status"
      aria-label="Loading clubs"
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

export default function ExploreBookClubs({
  onJoined,
}) {
  const [filters, setFilters] = useState({
    search: "",
    sort: "newest",
    page: 1,
  });

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [joiningIds, setJoiningIds] = useState([]);
  const [joinError, setJoinError] = useState("");

  const { search, sort, page } = filters;

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");

    const timeout = setTimeout(async () => {
      try {
        const data = await discoverBookClubs(
          {
            search,
            sort,
            page,
            pageSize: PAGE_SIZE,
          },
          controller.signal
        );

        if (!controller.signal.aborted) {
          setResult(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || "Failed to load clubs.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [search, sort, page, retry]);

  function updateSearch(value) {
    setFilters((previous) => ({
      ...previous,
      search: value,
      page: 1,
    }));
  }

  function updateSort(value) {
    setFilters((previous) => ({
      ...previous,
      sort: value,
      page: 1,
    }));
  }

  function changePage(value) {
    setFilters((previous) => ({
      ...previous,
      page: value,
    }));
  }

  async function handleJoin(id) {
    if (joiningIds.includes(id)) return;

    setJoiningIds((previous) => [...previous, id]);
    setJoinError("");

    try {
      const joinedClub = await joinBookClub(id);

      setResult((previous) => {
        if (!previous) return previous;

        return {
          ...previous,
          items: previous.items.map((club) =>
            club.id === id
              ? {
                  ...club,
                  ...joinedClub,
                  isMember: true,
                }
              : club
          ),
        };
      });

      onJoined?.(joinedClub);

      setRetry((value) => value + 1);
    } catch (err) {
      setJoinError(
        err.message || "Couldn't join this club."
      );
    } finally {
      setJoiningIds((previous) =>
        previous.filter((item) => item !== id)
      );
    }
  }

  return (
    <section className="bc-explore">
      {joinError && (
        <div className="bc-membership-error" role="alert">
          <AlertCircle size={17} />
          <span>{joinError}</span>
        </div>
      )}
      <div className="bc-explore-toolbar">
        <div className="bc-search bc-explore-search">
          <Search size={16} aria-hidden="true" />

          <input
            type="search"
            placeholder="Search clubs, books or authors"
            aria-label="Search all book clubs"
            value={search}
            maxLength={120}
            onChange={(event) =>
              updateSearch(event.target.value)
            }
          />
        </div>

        <div className="bc-sort-control">
          <label htmlFor="bc-sort">Sort by</label>

          <select
            id="bc-sort"
            value={sort}
            onChange={(event) =>
              updateSort(event.target.value)
            }
          >
            <option value="newest">Newest</option>
            <option value="popular">Most popular</option>
          </select>
        </div>
      </div>

      <div className="bc-explore-result-count" role="status">
        {!loading && !error && result
          ? `${result.totalCount} ${
              result.totalCount === 1 ? "club" : "clubs"
            } found`
          : "Discover book clubs"}
      </div>

      {loading ? (
        <ExploreSkeleton />
      ) : error ? (
        <div className="bc-empty" role="alert">
          <AlertCircle size={28} strokeWidth={1.5} />

          <h3>Couldn't load clubs</h3>
          <p>{error}</p>

          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            onClick={() => setRetry((value) => value + 1)}
          >
            Try again
          </Button>
        </div>
      ) : !result || result.items.length === 0 ? (
        <div className="bc-empty">
          <Compass size={32} strokeWidth={1.4} />

          <h3>
            {search.trim() ? "No results" : "No clubs found"}
          </h3>

          <p>
            {search.trim()
              ? "Try a different club name, book or author."
              : "There are no clubs to explore on this page."}
          </p>

          {search.trim() && (
            <button
              type="button"
              className="bc-text-button"
              onClick={() => updateSearch("")}
            >
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className="bc-club-grid">
          {result.items.map((club) => (
            <ClubCard
              key={club.id}
              club={club}
              discovery
              onJoin={handleJoin}
              joining={joiningIds.includes(club.id)}
            />
          ))}
        </div>
      )}

      {!loading &&
        !error &&
        result &&
        (result.totalPages > 1 || page > 1) && (
          <nav
            className="bc-pagination"
            aria-label="Club catalog pagination"
          >
            <button
              type="button"
              disabled={!result.hasPreviousPage}
              onClick={() => changePage(page - 1)}
            >
              <ChevronLeft size={17} />
              Previous
            </button>

            <span>
              Page {page} of {Math.max(result.totalPages, 1)}
            </span>

            <button
              type="button"
              disabled={!result.hasNextPage}
              onClick={() => changePage(page + 1)}
            >
              Next
              <ChevronRight size={17} />
            </button>
          </nav>
        )}
    </section>
  );
}
