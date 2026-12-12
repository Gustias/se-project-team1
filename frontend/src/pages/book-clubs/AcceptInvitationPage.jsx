import { useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  ArrowRight,
  LockKeyhole,
} from "lucide-react";

import Button from "../../components/ui/Button.jsx";
import { acceptBookClubInvitation } from "../../api/bookClubs.js";
import { isInvitationToken } from "./invitationLink.js";

import "../../styles/design-system.css";
import "./BookClubs.css";
import "./ClubInvitations.css";

export default function AcceptInvitationPage({
  user,
  loadingUser,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const token = location.hash.slice(1);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  const valid = isInvitationToken(token);

  async function accept() {
    if (!valid || !user || submitting.current) return;

    submitting.current = true;
    setBusy(true);
    setError("");

    try {
      const result = await acceptBookClubInvitation(token);

      navigate(`/book-clubs/${result.clubId}`, {
        replace: true,
      });
    } catch (err) {
      setError(
        err.message || "This invitation may be expired, revoked or already used."
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="bc-theme bc-invite-page">
      <section className="bc-invite-accept">
        <div className="bc-invite-icon">
          <LockKeyhole size={28} strokeWidth={1.6} />
        </div>

        <span className="bc-page-eyebrow">Private book club</span>
        <h1>You're invited!</h1>

        {!valid ? (
          <p role="alert" className="bc-invite-error">
            This invitation link is invalid. Ask the club owner for a new one.
          </p>
        ) : loadingUser ? (
          <p role="status">Checking your account...</p>
        ) : !user ? (
          <>
            <p>
              Sign in or create an account to accept your invitation.
            </p>

            <div className="bc-invite-auth-links">
              <Link
                to="/login"
                state={{ invitationToken: token }}
                className="bc-button bc-button--md bc-button--primary"
              >
                Sign in
              </Link>

              <Link
                to="/register"
                state={{ invitationToken: token }}
                className="bc-button bc-button--md bc-button--secondary"
              >
                Create an account
              </Link>
            </div>
          </>
        ) : (
          <>
            <p>
              Join this private reading community as{" "}
              <strong>{user.userName || "Reader"}</strong>.
            </p>

            <p className="bc-invite-description">
              This single-use link will be redeemed when you accept.
            </p>

            {error && (
              <p className="bc-invite-error" role="alert">
                {error}
              </p>
            )}

            <Button
              icon={ArrowRight}
              loading={busy}
              onClick={accept}
            >
              Accept invitation
            </Button>
          </>
        )}

        <Link
          className="bc-invite-back"
          to={user ? "/book-clubs" : "/"}
        >
          Back to BookClub
        </Link>
      </section>
    </div>
  );
}
