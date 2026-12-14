import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, LockKeyhole, AlertCircle } from "lucide-react";

import Button from "../../components/ui/Button.jsx";
import BookCover from "./BookCover.jsx";
import {
  acceptBookClubInvitation,
  previewBookClubInvitation,
} from "../../api/bookClubs.js";
import { isInvitationToken } from "./invitationLink.js";

import "../../styles/design-system.css";
import "./BookClubs.css";
import "./ClubInvitations.css";

export default function AcceptInvitationPage(props) {
  const location = useLocation();
  const token = location.hash.slice(1);

  return <InvitationContent key={token} token={token} {...props} />;
}

function InvitationContent({ token, user, loadingUser }) {
  const navigate = useNavigate();
  const valid = isInvitationToken(token);
  const [preview, setPreview] = useState(null);
  const [status, setStatus] = useState(valid ? "loading" : "invalid");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  useEffect(() => {
    if (!valid) return;

    const controller = new AbortController();
    let active = true;

    previewBookClubInvitation(token, controller.signal)
      .then((result) => {
        if (!active) return;
        setPreview(result);
        setStatus(result ? "ready" : "invalid");
      })
      .catch(() => {
        if (!active) return;
        setStatus("error");
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, valid, attempt]);

  async function accept() {
    if (status !== "ready" || !user || submitting.current) return;

    submitting.current = true;
    setBusy(true);
    setError("");

    try {
      const result = await acceptBookClubInvitation(token);

      if (!result) {
        setPreview(null);
        setStatus("unavailable");
        return;
      }

      navigate(`/book-clubs/${result.clubId}`, { replace: true });
    } catch {
      setError("Couldn't accept the invitation right now. Please try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const unavailable = status === "invalid" || status === "unavailable";
  const backPath = user ? "/book-clubs" : "/";

  return (
    <div className="bc-theme bc-invite-page">
      <section className="bc-invite-accept">
        <div className={`bc-invite-icon${unavailable ? " bc-invite-icon--invalid" : ""}`}>
          {unavailable ? <AlertCircle size={28} strokeWidth={1.6} /> : <LockKeyhole size={28} strokeWidth={1.6} />}
        </div>

        <span className="bc-page-eyebrow">Private book club</span>
        <h1>{unavailable ? "Invitation unavailable" : status === "error" ? "Couldn't load invitation" : "You're invited!"}</h1>

        {unavailable ? (
          <>
            <p role="alert" className="bc-invite-error">
              {status === "unavailable"
                ? "This invitation can no longer be accepted."
                : "This invitation is no longer valid."}
            </p>
            <p className="bc-invite-description">
              It may have expired, been revoked or already been used.
              {status === "unavailable" && " You may also already be a member."}
              {" "}Please ask the club owner for a new invitation if needed.
            </p>
          </>
        ) : status === "loading" ? (
          <p role="status">Checking your invitation...</p>
        ) : status === "error" ? (
          <>
            <p role="alert" className="bc-invite-error">
              We couldn't check this invitation. Please try again.
            </p>
            <Button onClick={() => {
              setStatus("loading");
              setAttempt((previous) => previous + 1);
            }}>Try again</Button>
          </>
        ) : (
          <>
            <div className="bc-invite-preview">
              <BookCover club={preview} className="bc-invite-preview-cover" />
              <div className="bc-invite-preview-info">
                <h2>{preview.name}</h2>
                <span>Currently reading</span>
                <strong>{preview.bookTitle}</strong>
                {preview.bookAuthor && <p>{preview.bookAuthor}</p>}
              </div>
            </div>

            {loadingUser ? (
              <p role="status">Checking your account...</p>
            ) : !user ? (
              <>
                <p>Sign in or create an account to accept your invitation.</p>
                <div className="bc-invite-auth-links">
                  <Link
                    to="/login"
                    state={{ invitationToken: token }}
                    className="bc-button bc-button--md bc-button--primary"
                  >Sign in</Link>
                  <Link
                    to="/register"
                    state={{ invitationToken: token }}
                    className="bc-button bc-button--md bc-button--secondary"
                  >Create an account</Link>
                </div>
              </>
            ) : (
              <>
                <p>Join this private reading community as{" "}<strong>{user.userName || "Reader"}</strong>.</p>
                <p className="bc-invite-description">
                  This single-use link will be redeemed when you accept.
                </p>
                {error && <p className="bc-invite-error" role="alert">{error}</p>}
                <Button icon={ArrowRight} loading={busy} onClick={accept}>
                  Accept invitation
                </Button>
              </>
            )}
          </>
        )}

        <Link
          className={unavailable ? "bc-button bc-button--md bc-button--primary" : "bc-invite-back"}
          to={backPath}
        >Back to BookClub</Link>
      </section>
    </div>
  );
}
