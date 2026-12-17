import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getRatingList, getReadingSummary } from "../api/client.js";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CalendarDays,
  BookOpen,
  BookMarked,
  ChartNoAxesColumnIncreasing,
  Star,
  AlertCircle,
  LockKeyhole,
  LogIn,
} from "lucide-react";
import Button from "../components/ui/Button.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import "./ReadingStats.css";

function toIso(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

function fillDays(days, from, to) {
  const result = [];

  const fromParts = from.split("-");
  const toParts = to.split("-");

  const current = new Date(
    Number(fromParts[0]),
    Number(fromParts[1]) - 1,
    Number(fromParts[2]),
  );

  const end = new Date(
    Number(toParts[0]),
    Number(toParts[1]) - 1,
    Number(toParts[2]),
  );

  while (current <= end) {
    const date = toIso(current);

    const matchingDay = days.find((day) => day.date === date);

    result.push({
      date,
      pagesRead: matchingDay?.pagesRead ?? 0,
    });

    current.setDate(current.getDate() + 1);
  }

  return result;
}

function fillMonths(days, from, to) {
  const result = [];

  const fromParts = from.split("-");
  const toParts = to.split("-");

  const current = new Date(Number(fromParts[0]), Number(fromParts[1]) - 1, 1);

  const end = new Date(Number(toParts[0]), Number(toParts[1]) - 1, 1);

  while (current <= end) {
    const month = toIso(current).slice(0, 7);

    const pagesRead = days
      .filter((day) => day.date.startsWith(month))
      .reduce((total, day) => total + day.pagesRead, 0);

    result.push({
      date: month,
      pagesRead,
    });

    current.setMonth(current.getMonth() + 1);
  }

  return result;
}

function getRange(key) {
  const today = new Date();

  if (key === "month") {
    const from = new Date(today);
    from.setDate(today.getDate() - 29);

    return {
      from: toIso(from),
      to: toIso(today),
    };
  }

  if (key === "year") {
    const from = new Date(
      today.getFullYear() - 1,
      today.getMonth(),
      today.getDate(),
    );

    return {
      from: toIso(from),
      to: toIso(today),
    };
  }

  return {
    from: "2000-01-01",
    to: toIso(today),
  };
}

function getHighestRatedBook(ratingList) {
  if (!ratingList || ratingList.length === 0) {
    return null;
  }

  let highest = ratingList[0];

  for (const book of ratingList) {
    if (book.rating > highest.rating) {
      highest = book;
    }
  }

  return highest;
}

function getLowestRatedBook(ratingList) {
  if (!ratingList || ratingList.length === 0) {
    return null;
  }

  let lowest = ratingList[0];

  for (const book of ratingList) {
    if (book.rating < lowest.rating) {
      lowest = book;
    }
  }

  return lowest;
}

function StatCard({ label, value, icon: Icon }) {
  return (
    <article className="bc-stat-card">
      <div className="bc-stat-card-header">
        <span>{label}</span>

        <div className="bc-stat-icon">
          <Icon size={20} aria-hidden="true" />
        </div>
      </div>

      <strong className="bc-stat-value">{value}</strong>
    </article>
  );
}

function RatingCard({ label, book }) {
  return (
    <article className="bc-stat-rating-card">
      <span className="bc-stat-rating-label">{label}</span>

      <h3>{book.title}</h3>

      {book.author && <p>{book.author}</p>}

      <div
        className="bc-stat-stars"
        aria-label={`${book.rating} out of 5 stars`}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={18}
            className={star <= book.rating ? "filled" : ""}
            aria-hidden="true"
          />
        ))}

        <span>{book.rating}/5</span>
      </div>
    </article>
  );
}

function StatsSkeleton() {
  return (
    <div role="status" aria-label="Loading statistics">
      <div className="bc-stats-grid">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="bc-stat-card" key={index}>
            <Skeleton width="70%" height={16} />
            <Skeleton width="80px" height={36} />
          </div>
        ))}
      </div>

      <div className="bc-stats-chart">
        <Skeleton width="160px" height={22} />
        <Skeleton width="220px" height={14} />
        <Skeleton height={250} />
      </div>
    </div>
  );
}

export default function ReadingStats({ user, loadingUser }) {
  const [range, setRange] = useState("month");

  const [days, setDays] = useState([]);
  const [daysRead, setDaysRead] = useState(0);
  const [totalBooksRead, setTotalBooksRead] = useState(0);
  const [totalPagesRead, setTotalPagesRead] = useState(0);

  const [ratingList, setRatingList] = useState([]);
  const [ratingsLoading, setRatingsLoading] = useState(true);
  const [ratingsError, setRatingsError] = useState("");
  const [ratingsRetry, setRatingsRetry] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (loadingUser || !user) return;

    const controller = new AbortController();

    async function loadRatings() {
      setRatingsLoading(true);
      setRatingsError("");
      setRatingList([]);
      try {
        const data = await getRatingList(controller.signal);
        if (!controller.signal.aborted) setRatingList(data);
      } catch {
        if (!controller.signal.aborted) {
          setRatingsError("Could not load your book ratings.");
        }
      } finally {
        if (!controller.signal.aborted) setRatingsLoading(false);
      }
    }

    void loadRatings();
    return () => controller.abort();
  }, [user, loadingUser, ratingsRetry]);

  useEffect(() => {
    if (loadingUser || !user) return;

    let cancelled = false;

    async function loadStats() {
      setLoading(true);
      setError("");

      const { from, to } = getRange(range);

      try {
        const data = await getReadingSummary(from, to);

        if (cancelled) {
          return;
        }

        setDaysRead(data.days.length);
        setTotalBooksRead(data.totalBooksRead);
        setTotalPagesRead(data.totalPages);

        if (range === "month") {
          setDays(fillDays(data.days, from, to));

          return;
        }

        if (data.days.length === 0) {
          setDays([]);
          return;
        }

        if (range === "year") {
          setDays(fillMonths(data.days, from, to));

          return;
        }

        // All time starts from the first month
        // that actually has reading activity.
        setDays(fillMonths(data.days, data.days[0].date, to));
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Could not load reading statistics.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadStats();

    return () => {
      cancelled = true;
    };
  }, [range, user, loadingUser]);

  const averagePagesPerReadingDay =
    daysRead > 0 ? Math.round(totalPagesRead / daysRead) : 0;

  const highestRatedBook = getHighestRatedBook(ratingList);

  const lowestRatedBook = getLowestRatedBook(ratingList);

  const allRatingsEqual =
    ratingList.length > 1 &&
    highestRatedBook?.rating === lowestRatedBook?.rating;

  const rangeOptions = [
    { value: "month", label: "Last 30 days" },
    { value: "year", label: "Last year" },
    { value: "all", label: "All time" },
  ];

  return (
    <section className="bc-theme bc-stats-page">
      <header className="bc-page-heading">
        <h1>Reading statistics</h1>
        <p>Your reading journey in numbers.</p>
      </header>
      {user && !loadingUser && (
        <div
          className="bc-stats-filters"
          aria-label="Statistics period"
          role="group"
        >
          {rangeOptions.map((option) => (
            <Button
              key={option.value}
              variant={range === option.value ? "primary" : "secondary"}
              size="sm"
              aria-pressed={range === option.value}
              onClick={() => setRange(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      )}

      {loadingUser ? (
        <StatsSkeleton />
      ) : !user ? (
        <div className="bc-stats-state">
          <EmptyState
            icon={LockKeyhole}
            title="Get to know your reading habits"
            description="Log in to explore your reading statistics."
            action={
              <Link
                to="/login"
                className="bc-button bc-button--primary bc-button--md"
              >
                <LogIn size={18} aria-hidden="true" />
                Log in
              </Link>
            }
          />
        </div>
      ) : loading ? (
        <StatsSkeleton />
      ) : error ? (
        <div className="bc-stats-state">
          <EmptyState
            icon={AlertCircle}
            title="Could not load statistics"
            description={error}
          />
        </div>
      ) : (
        <>
          <div className="bc-stats-grid">
            <StatCard label="Days read" value={daysRead} icon={CalendarDays} />

            <StatCard
              label="Books with activity"
              value={totalBooksRead}
              icon={BookOpen}
            />

            <StatCard
              label="Pages read"
              value={totalPagesRead}
              icon={BookMarked}
            />

            <StatCard
              label="Average pages per reading day"
              value={averagePagesPerReadingDay}
              icon={ChartNoAxesColumnIncreasing}
            />
          </div>

          <section className="bc-stats-chart">
            <header>
              <h2>Reading activity</h2>
              <p>Pages read over the selected period.</p>
            </header>

            {daysRead > 0 ? (
              <div className="bc-stats-chart-container">
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart
                    data={days}
                    margin={{
                      top: 12,
                      right: 12,
                      left: 0,
                      bottom: 8,
                    }}
                  >
                    <CartesianGrid
                      stroke="#e4e7e1"
                      strokeDasharray="3 3"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="date"
                      tick={{
                        fontSize: 12,
                        fill: "#70766f",
                      }}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={16}
                      tickFormatter={(date) =>
                        range === "month"
                          ? new Date(`${date}T00:00:00`).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                              },
                            )
                          : new Date(`${date}-01T00:00:00`).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                year: "numeric",
                              },
                            )
                      }
                    />

                    <YAxis
                      allowDecimals={false}
                      tick={{
                        fontSize: 12,
                        fill: "#70766f",
                      }}
                      tickLine={false}
                      axisLine={false}
                      width={45}
                    />

                    <Tooltip
                      cursor={{ fill: "#e8eee9" }}
                      contentStyle={{
                        borderRadius: "8px",
                        border: "1px solid #dedfd9",
                        fontSize: "13px",
                      }}
                    />

                    <Bar
                      name="Pages read"
                      dataKey="pagesRead"
                      fill="#527568"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={40}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={BookOpen}
                title="No reading activity found"
                description="There is no reading activity for the selected period."
              />
            )}
          </section>

          <section className="bc-stats-ratings">
            <header>
              <h2>Book ratings</h2>
              <p>Your book ratings across all time.</p>
            </header>

            {ratingsLoading ? (
              <p role="status">Loading ratings...</p>
            ) : ratingsError ? (
              <div className="bc-stats-state">
                <EmptyState
                  icon={AlertCircle}
                  title="Could not load ratings"
                  description={ratingsError}
                  action={
                    <Button onClick={() => setRatingsRetry((value) => value + 1)}>
                      Try again
                    </Button>
                  }
                />
              </div>
            ) : ratingList.length === 0 ? (
              <div className="bc-stats-state">
                <EmptyState
                  icon={Star}
                  title="No ratings yet"
                  description="Rate books you have finished to see your ratings here."
                />
              </div>
            ) : (
              <div className="bc-stats-ratings-grid">
                {ratingList.length === 1 ? (
                  <RatingCard label="Only rated book" book={ratingList[0]} />
                ) : allRatingsEqual ? (
                  <RatingCard
                    label="All books rated equally"
                    book={{
                      title: "All your rated books have the same rating.",
                      rating: highestRatedBook.rating,
                    }}
                  />
                ) : (
                  <>
                    <RatingCard
                      label="Highest rated book"
                      book={highestRatedBook}
                    />

                    <RatingCard
                      label="Lowest rated book"
                      book={lowestRatedBook}
                    />
                  </>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
