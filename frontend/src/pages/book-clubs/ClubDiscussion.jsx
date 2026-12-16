import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

import {
  getBookClubDiscussions,
  createBookClubDiscussion,
} from "../../api/bookClubs.js";
import Button from "../../components/ui/Button.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import BookCover from "./BookCover.jsx";
import useDiscussionLive from "./useDiscussionLive.js";

import "./ClubDiscussion.css";
import "./DiscussionTyping.css";

const spoilerLevels = [
  { value: 0, label: "No spoilers" },
  { value: 25, label: "25%" },
  { value: 50, label: "50%" },
  { value: 75, label: "75%" },
  { value: 100, label: "Finished" },
];

function formatCommentDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function ProgressTrack({ value, label }) {
  return (
    <div
      className="bc-discussion-progress-track"
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div style={{ width: `${value}%` }} />
    </div>
  );
}

function ReadingSidebar({ club, progress, bookPath }) {
  return (
    <aside className="bc-discussion-sidebar" aria-label="Reading information">
      <div className="bc-discussion-reading-card">
        <span className="bc-discussion-eyebrow">The current read</span>

        <div className="bc-discussion-book">
          <BookCover key={club.bookId} club={club} />

          <div className="bc-discussion-book-details">
            <h3>{club.bookTitle}</h3>
            {club.bookAuthor && <p>{club.bookAuthor}</p>}
          </div>
        </div>

        <div className="bc-discussion-reading-progress">
          <div className="bc-discussion-reading-label">
            <span>Your reading progress</span>
            {progress != null && <strong>{progress}%</strong>}
          </div>

          {progress == null ? (
            <Skeleton height={8} />
          ) : (
            <ProgressTrack value={progress} label="Your reading progress" />
          )}

          <p>Synced with your personal library.</p>

          {bookPath && (
            <Link
              to={`${bookPath}/progress`}
              className="bc-discussion-update-link"
            >
              Update reading progress
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      <div className="bc-discussion-guide">
        <ShieldCheck size={21} strokeWidth={1.6} aria-hidden="true" />
        <h3>Read at your own pace.</h3>
        <p>
          Comments are unlocked as you reach their reading checkpoints.
          Choose a checkpoint when posting to protect other readers.
        </p>
      </div>
    </aside>
  );
}

function DiscussionComment({ comment, viewerProgress }) {
  const author = comment.authorUserName || "Unknown user";
  const threshold = comment.requiredProgressPercent;
  const isHidden = comment.isSpoilerHidden || comment.content == null;

  return (
    <article className="bc-discussion-comment">
      <div className="bc-discussion-avatar" aria-hidden="true">
        {author.charAt(0).toUpperCase()}
      </div>

      <div className="bc-discussion-comment-main">
        <header className="bc-discussion-comment-header">
          <div>
            <strong>{author}</strong>
            <time dateTime={comment.createdAtUtc}>
              {formatCommentDate(comment.createdAtUtc)}
            </time>
          </div>

          <span className={`bc-discussion-tag ${isHidden ? "is-locked" : ""}`}>
            {isHidden ? (
              <LockKeyhole size={12} aria-hidden="true" />
            ) : (
              <ShieldCheck size={13} aria-hidden="true" />
            )}
            {threshold === 0 ? "Spoiler-free" : `${threshold}% checkpoint`}
          </span>
        </header>

        {isHidden ? (
          <div className="bc-discussion-spoiler">
            <div className="bc-discussion-spoiler-icon">
              <LockKeyhole size={19} strokeWidth={1.7} aria-hidden="true" />
            </div>
            <div className="bc-discussion-spoiler-body">
              <strong>Saved for later</strong>
              <p>
                Reach {threshold}% of the book to join this part of the conversation.
              </p>
              <div className="bc-discussion-checkpoint" aria-hidden="true">
                <div className="bc-discussion-checkpoint-track">
                  <div style={{ width: `${Math.min(viewerProgress / Math.max(threshold, 1) * 100, 100)}%` }} />
                </div>
                <span>{viewerProgress}% / {threshold}%</span>
              </div>
            </div>
          </div>
        ) : (
          <p className="bc-discussion-comment-content">{comment.content}</p>
        )}
      </div>
    </article>
  );
}

function SpoilerPicker({ value, onChange, disabled }) {
  const numeric = Number(value);
  const valid = value !== "" && Number.isInteger(numeric) &&
    numeric >= 0 && numeric <= 100;

  return (
    <fieldset className="bc-discussion-spoiler-picker" disabled={disabled}>
      <legend>
        <ShieldCheck size={16} aria-hidden="true" />
        Who can read this?
      </legend>

      <div className="bc-discussion-levels">
        {spoilerLevels.map((level) => (
          <button
            key={level.value}
            type="button"
            aria-pressed={value === String(level.value)}
            className="bc-discussion-level"
            onClick={() => onChange(String(level.value))}
          >
            {level.label}
          </button>
        ))}

        <label className="bc-discussion-custom-level">
          <span>Custom</span>
          <input
            aria-label="Custom reading checkpoint percentage"
            type="number"
            min={0}
            max={100}
            step={1}
            placeholder="%"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
      </div>

      <p className="bc-discussion-level-hint">
        {!valid
          ? "Choose a checkpoint before sharing your thoughts."
          : numeric === 0
            ? "Everyone in the club can read this comment."
            : `Only readers who have reached ${numeric}% will see your comment.`}
      </p>
    </fieldset>
  );
}

function TypingIndicator({ users }) {
  let message = "";
  if (users.length === 1) message = `${users[0]} is typing…`;
  else if (users.length === 2) message = `${users[0]} and ${users[1]} are typing…`;
  else if (users.length > 2) message = `${users[0]}, ${users[1]} and ${users.length - 2} other${users.length === 3 ? "" : "s"} are typing…`;

  return (
    <div className="bc-discussion-typing" role="status" aria-live="polite" aria-atomic="true">
      {message && (
        <>
          <span className="bc-discussion-typing-dots" aria-hidden="true">
            <span /><span /><span />
          </span>
          <span>{message}</span>
        </>
      )}
    </div>
  );
}

export default function ClubDiscussion({ club, bookPath }) {
  const [discussion, setDiscussion] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [content, setContent] = useState("");
  const [requiredProgress, setRequiredProgress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [notice, setNotice] = useState("");
  const submittingRef = useRef(false);

  const reloadDiscussionRef = useRef(null);
  const onDiscussionChanged = useCallback(() => {
    reloadDiscussionRef.current?.(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    let pending = false;
    setLoading(true);
    setError("");
    setDiscussion(null);

    async function load(showLoading = false) {
      if (controller.signal.aborted) return;
      if (running) {
        pending = true;
        return;
      }

      running = true;
      if (showLoading) setLoading(true);
      try {
        do {
          pending = false;
          try {
            const result = await getBookClubDiscussions(
              club.id,
              { page, pageSize: 20 },
              controller.signal
            );

            if (!controller.signal.aborted) {
              setDiscussion(result);
              setError("");
            }
          } catch (err) {
            if (!controller.signal.aborted) {
              setDiscussion(null);
              setError(err.message || "Couldn't load the discussion.");
            }
          }
        } while (pending && !controller.signal.aborted);
      } finally {
        running = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    reloadDiscussionRef.current = load;
    void load(true);
    return () => {
      controller.abort();
      if (reloadDiscussionRef.current === load) reloadDiscussionRef.current = null;
    };
  }, [club.id, club.bookId, page]);

  const { typingUsers, reportTyping, stopTyping } =
    useDiscussionLive(club.id, onDiscussionChanged);

  function refresh() {
    reloadDiscussionRef.current?.(!discussion);
  }

  function changePage(nextPage) {
    setLoading(true);
    setDiscussion(null);
    setPage(nextPage);
  }

  const normalizedContent = content.trim();
  const progressValue = Number(requiredProgress);
  const canSubmit = !loading && !!discussion && !error && !submitting &&
    normalizedContent.length > 0 && normalizedContent.length <= 4000 &&
    requiredProgress !== "" && Number.isInteger(progressValue) &&
    progressValue >= 0 && progressValue <= 100;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit || submittingRef.current) return;

    submittingRef.current = true;
    setSubmitting(true);
    stopTyping();
    setSubmitError("");
    setNotice("");

    try {
      await createBookClubDiscussion(club.id, {
        content: normalizedContent,
        requiredProgressPercent: progressValue,
      });

      setContent("");
      setRequiredProgress("");
      setNotice("Your comment has been published.");
      if (page === 1) refresh();
      else changePage(1);
    } catch (err) {
      setSubmitError(err.message || "Couldn't publish your comment.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <section className="bc-discussion">
      <header className="bc-discussion-heading">
        <div>
          <span className="bc-discussion-eyebrow">The reading circle</span>
          <h2>Between the pages</h2>
          <p>Ideas, favourite moments and everything worth discussing.</p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          disabled={loading || submitting}
          onClick={refresh}
        >
          Refresh
        </Button>
      </header>

      <div className="bc-discussion-layout">
        <ReadingSidebar
          club={club}
          progress={discussion?.viewerProgressPercent ?? null}
          bookPath={bookPath}
        />

        <div className="bc-discussion-feed">
          <form className="bc-discussion-composer" onSubmit={handleSubmit}>
            <div className="bc-discussion-composer-heading">
              <div className="bc-discussion-composer-icon">
                <MessageCircle size={20} strokeWidth={1.6} aria-hidden="true" />
              </div>
              <div>
                <h3><label htmlFor="discussion-content">Start a conversation</label></h3>
                <p>Leave a thought for your fellow readers.</p>
              </div>
            </div>

            <textarea
              id="discussion-content"
              value={content}
              maxLength={4000}
              rows={4}
              disabled={submitting || !!error}
              placeholder="What stayed with you after the last few pages?"
              onChange={(event) => {
                setContent(event.target.value);
                reportTyping(event.target.value);
              }}
              onBlur={stopTyping}
            />

            <SpoilerPicker
              value={requiredProgress}
              onChange={setRequiredProgress}
              disabled={submitting || !!error}
            />

            <div className="bc-discussion-composer-footer">
              <span>{content.length} / 4000</span>
              <Button type="submit" icon={Send} loading={submitting} disabled={!canSubmit}>
                Post comment
              </Button>
            </div>

            {submitError && <p className="bc-discussion-error" role="alert">{submitError}</p>}
            {notice && <p className="bc-discussion-notice" role="status">{notice}</p>}
          </form>

          <TypingIndicator users={typingUsers} />

          <div className="bc-discussion-feed-heading">
            <h3>Conversation</h3>
            {discussion && (
              <span>{discussion.totalCount} {discussion.totalCount === 1 ? "comment" : "comments"} · Newest first</span>
            )}
          </div>

          {loading ? (
            <div className="bc-discussion-comments" role="status" aria-label="Loading discussion">
              {[1, 2, 3].map((item) => <Skeleton key={item} height={118} radius={12} />)}
            </div>
          ) : error ? (
            <div className="bc-discussion-empty">
              <EmptyState
                icon={AlertCircle}
                title="Couldn't load the discussion"
                description={error}
                action={<Button variant="secondary" icon={RefreshCw} onClick={refresh}>Try again</Button>}
              />
            </div>
          ) : discussion?.items.length === 0 ? (
            <div className="bc-discussion-empty">
              <EmptyState
                icon={MessageCircle}
                title="The first page is yours"
                description="Share a favourite moment or a question to get the conversation started."
              />
            </div>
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
            <nav className="bc-discussion-pagination" aria-label="Discussion pagination">
              <Button variant="secondary" size="sm" icon={ChevronLeft}
                disabled={!discussion.hasPreviousPage || submitting}
                onClick={() => changePage(page - 1)}>
                Previous
              </Button>
              <span>Page {discussion.page} of {discussion.totalPages}</span>
              <Button variant="secondary" size="sm" icon={ChevronRight}
                disabled={!discussion.hasNextPage || submitting}
                onClick={() => changePage(page + 1)}>
                Next
              </Button>
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
