import { useEffect, useState } from "react";
import {
  MessageCircle,
  Send,
  LockKeyhole,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import {
  getBookClubDiscussions,
  createBookClubDiscussion,
} from "../../api/bookClubs.js";

import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";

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

function DiscussionComment({ comment }) {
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

        {comment.isSpoilerHidden ? (
          <div className="bc-discussion-hidden">
            <LockKeyhole size={16} aria-hidden="true" />

            <span>
              Reach {comment.requiredProgressPercent}% of the
              book to view this comment.
            </span>
          </div>
        ) : (
          <p className="bc-discussion-comment-content">
            {comment.content}
          </p>
        )}
      </div>
    </article>
  );
}

export default function ClubDiscussion({ clubId }) {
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

          <div className="bc-discussion-composer-footer">
            <label className="bc-discussion-progress-field">
              Required reading progress (%)

              <input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                placeholder="0–100"
                value={requiredProgress}
                disabled={submitting}
                onChange={(event) =>
                  setRequiredProgress(event.target.value)
                }
              />
            </label>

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