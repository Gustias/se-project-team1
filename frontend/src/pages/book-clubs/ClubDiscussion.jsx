import { useEffect, useState } from "react";
import {
  MessageCircle,
  Send,
  LockKeyhole,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  ShieldCheck,
} from "lucide-react";

import {
  getBookClubDiscussions,
  createBookClubDiscussion,
} from "../../api/bookClubs.js";

import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";

import { Link } from "react-router-dom";

import "./ClubDiscussion.css";

function formatCommentDate(value) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function ReadingProgressSummary({ progress, bookPath }) {
  return (
    <div className="bc-discussion-reading-summary">
      <div className="bc-discussion-reading-header">
        <div className="bc-discussion-reading-title">
          <BookOpen size={20} aria-hidden="true" />

          <div>
            <h3>Your reading progress</h3>
            <p>Spoiler protection adapts to your progress.</p>
          </div>
        </div>

        <strong>{progress}%</strong>
      </div>

      <div
        className="bc-discussion-progress-track"
        role="progressbar"
        aria-label="Your reading progress"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="bc-discussion-progress-fill"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="bc-discussion-reading-footer">
        <span>
          <ShieldCheck size={15} aria-hidden="true" />
          Spoiler protection is active
        </span>

        {bookPath && (
          <Link
            to={`${bookPath}/progress`}
            className="bc-discussion-update-link"
          >
            Update progress
          </Link>
        )}
      </div>
    </div>
  );
}

function SpoilerNotice({ requiredProgress, viewerProgress }) {
  const remaining = Math.max(
    0,
    requiredProgress - viewerProgress
  );

  const unlockProgress = Math.min(
    100,
    (viewerProgress / Math.max(1, requiredProgress)) * 100
  );

  return (
    <div className="bc-discussion-spoiler">
      <div className="bc-discussion-spoiler-heading">
        <LockKeyhole size={20} aria-hidden="true" />

        <div>
          <strong>Spoiler protected</strong>

          <p>
            This comment contains spoilers up to
            {" "}{requiredProgress}% of the book.
          </p>
        </div>
      </div>

      <div className="bc-discussion-spoiler-track"
        aria-hidden="true"
      >
        <div
          style={{ width: `${unlockProgress}%` }}
        />
      </div>

      <span className="bc-discussion-spoiler-caption">
        Read another {remaining} percentage points to
        unlock this comment.
      </span>
    </div>
  );
}

function DiscussionComment({ comment, viewerProgress }) {
  const author = comment.authorUserName || "Unknown user";

  return (
    <article className="bc-discussion-comment">
      <div className="bc-discussion-avatar" aria-hidden="true">
        {author.charAt(0).toUpperCase()}
      </div>

      <div className="bc-discussion-comment-main">
        <header className="bc-discussion-comment-header">
          <strong>{author}</strong>

          <time dateTime={comment.createdAtUtc}>
            {formatCommentDate(comment.createdAtUtc)}
          </time>
        </header>

        <span
          className={`bc-discussion-spoiler-label ${
            comment.requiredProgressPercent === 0
              ? "is-spoiler-free"
              : ""
          }`}
        >
          {comment.requiredProgressPercent === 0 ? (
            <>
              <ShieldCheck size={13} aria-hidden="true" />
              Spoiler-free
            </>
          ) : (
            <>
              <BookOpen size={13} aria-hidden="true" />
              Up to {comment.requiredProgressPercent}%
            </>
          )}
        </span>

        {comment.isSpoilerHidden ? (
          <SpoilerNotice
            requiredProgress={comment.requiredProgressPercent}
            viewerProgress={viewerProgress}
          />
        ) : (
          <p className="bc-discussion-comment-content">
            {comment.content}
          </p>
        )}
      </div>
    </article>
  );
}

const spoilerLevels = [
  { value: 0, label: "Spoiler-free" },
  { value: 25, label: "25%" },
  { value: 50, label: "50%" },
  { value: 75, label: "75%" },
  { value: 100, label: "Finished book" },
];

function SpoilerLevelPicker({ value, onChange, disabled }) {
  return (
    <fieldset
      className="bc-spoiler-picker"
      disabled={disabled}
    >
      <legend>Spoiler protection</legend>

      <p>
        How much should someone have read before seeing
        your comment?
      </p>

      <div className="bc-spoiler-options">
        {spoilerLevels.map((level) => (
          <button
            key={level.value}
            type="button"
            className="bc-spoiler-option"
            aria-pressed={value === String(level.value)}
            onClick={() => onChange(String(level.value))}
          >
            {level.label}
          </button>
        ))}
      </div>

      <label className="bc-spoiler-custom">
        Required reading progress (%)

        <input
          type="number"
          min={0}
          max={100}
          step={1}
          required
          placeholder="0–100"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>

      {value !== "" && (
        <span className="bc-spoiler-explanation">
          {Number(value) === 0
            ? "All club members will be able to read this comment."
            : `Only members who have reached ${value}% of the book will be able to read this comment.`}
        </span>
      )}
    </fieldset>
  );
}

export default function ClubDiscussion({ clubId, bookPath }) {
  const [discussion, setDiscussion] = useState(null);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [content, setContent] = useState("");
  const [requiredProgress, setRequiredProgress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadDiscussion() {
      setLoading(true);
      setError("");
      setDiscussion(null);

      try {
        const result = await getBookClubDiscussions(
          clubId,
          { page, pageSize: 20 },
          controller.signal
        );

        if (!controller.signal.aborted) {
          setDiscussion(result);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err.message || "Couldn't load the discussion."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadDiscussion();

    return () => controller.abort();
  }, [clubId, page, retry]);

  const normalizedContent = content.trim();

  const progressValue = Number(requiredProgress);

  const canSubmit =
    normalizedContent.length > 0 &&
    normalizedContent.length <= 4000 &&
    requiredProgress !== "" &&
    Number.isInteger(progressValue) &&
    progressValue >= 0 &&
    progressValue <= 100;

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting || !canSubmit) return;

    setSubmitting(true);
    setSubmitError("");

    try {
      await createBookClubDiscussion(clubId, {
        content: normalizedContent,
        requiredProgressPercent: progressValue,
      });

      setContent("");
      setRequiredProgress("");
      setPage(1);
      setRetry((previous) => previous + 1);
    } catch (err) {
      setSubmitError(
        err.message || "Couldn't publish your comment."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="bc-discussion">
      <header className="bc-discussion-heading">
        <div>
          <h2>Discussion</h2>

          <p>
            Share your thoughts with your reading circle.
          </p>
        </div>

        <Button
          variant="ghost"
          icon={RefreshCw}
          disabled={loading || submitting}
          onClick={() => setRetry((previous) => previous + 1)}
        >
          Refresh
        </Button>
      </header>

      {!loading && !error && discussion && (
        <ReadingProgressSummary
          progress={discussion.viewerProgressPercent}
          bookPath={bookPath}
        />
      )}

      {!error && discussion && (
        <form
          className="bc-discussion-composer"
          onSubmit={handleSubmit}
        >
          <label htmlFor="discussion-content">
            Your thoughts
          </label>

          <textarea
            id="discussion-content"
            value={content}
            maxLength={4000}
            rows={5}
            disabled={submitting}
            placeholder="What are your thoughts on this book?"
            onChange={(event) => setContent(event.target.value)}
          />

          <SpoilerLevelPicker
            value={requiredProgress}
            onChange={setRequiredProgress}
            disabled={submitting}
          />

          <div className="bc-discussion-composer-footer">

            <span className="bc-discussion-character-count">
              {content.length}/4000
            </span>

            <Button
              type="submit"
              icon={Send}
              loading={submitting}
              disabled={!canSubmit}
            >
              Post comment
            </Button>
          </div>

          {submitError && (
            <p className="bc-discussion-error" role="alert">
              {submitError}
            </p>
          )}
        </form>
      )}

      {loading ? (
        <div
          className="bc-discussion-loading"
          role="status"
          aria-label="Loading discussion"
        >
          <Skeleton height={100} />
          <Skeleton height={100} />
          <Skeleton height={100} />
        </div>
      ) : error ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load the discussion"
          description={error}
          action={
            <Button
              variant="secondary"
              icon={RefreshCw}
              onClick={() => setRetry((previous) => previous + 1)}
            >
              Try again
            </Button>
          }
        />
      ) : discussion?.items.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="Every conversation starts somewhere"
          description="Be the first to share your thoughts."
        />
      ) : (
        <div className="bc-discussion-comments">
          {discussion?.items.map((comment) => (
            <DiscussionComment
              key={comment.id}
              comment={comment}
              viewerProgress={discussion.viewerProgressPercent}
            />
          ))}
        </div>
      )}

      {discussion?.totalPages > 1 && (
        <nav
          className="bc-discussion-pagination"
          aria-label="Discussion pagination"
        >
          <Button
            variant="secondary"
            icon={ChevronLeft}
            disabled={!discussion.hasPreviousPage || submitting}
            onClick={() => setPage((previous) => previous - 1)}
          >
            Previous
          </Button>

          <span>
            Page {discussion.page} of {discussion.totalPages}
          </span>

          <Button
            variant="secondary"
            icon={ChevronRight}
            disabled={!discussion.hasNextPage || submitting}
            onClick={() => setPage((previous) => previous + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </section>
  );
}