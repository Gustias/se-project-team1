import { useEffect, useRef, useState } from "react";
import {
  Copy,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

import Button from "../../components/ui/Button.jsx";
import {
  createBookClubInvitation,
  getBookClubInvitations,
  revokeBookClubInvitation,
} from "../../api/bookClubs.js";
import { invitationPath } from "./invitationLink.js";

import "./ClubInvitations.css";

function formatDate(value) {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function invitationStatus(invitation, now) {
  if (invitation.revokedAtUtc) return "Revoked";
  if (invitation.redeemedAtUtc) return "Used";
  if (Date.parse(invitation.expiresAtUtc) <= now) {
    return "Expired";
  }

  return "Active";
}

function InvitationRow({
  invitation,
  now,
  busy,
  onRevoke,
}) {
  const status = invitationStatus(invitation, now);

  return (
    <li className="bc-invite-row">
      <div className="bc-invite-row-info">
        <div className="bc-invite-row-main">
          <strong>Invitation #{invitation.id}</strong>

          <span
            className={`bc-invite-status bc-invite-status--${status.toLowerCase()}`}
          >
            {status}
          </span>
        </div>

        <div className="bc-invite-dates">
          <span>
            Created {formatDate(invitation.createdAtUtc)}
          </span>
          <span>
            Expires {formatDate(invitation.expiresAtUtc)}
          </span>
        </div>
      </div>

      {status === "Active" && (
        <Button
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={() => onRevoke(invitation.id)}
        >
          Revoke
        </Button>
      )}
    </li>
  );
}

export default function ClubInvitations({ clubId }) {
  const [invitations, setInvitations] = useState([]);
  const [latest, setLatest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(Date.now);

  const linkInput = useRef(null);
  const mutation = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 30000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadInvitations() {
      setLoading(true);
      setListError("");

      try {
        const data = await getBookClubInvitations(
          clubId,
          controller.signal
        );

        if (!controller.signal.aborted) {
          setInvitations(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setListError(
            err.message || "Couldn't load invitations."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadInvitations();

    return () => controller.abort();
  }, [clubId, revision]);

  function refresh() {
    setNow(Date.now());
    setRevision((value) => value + 1);
  }

  async function generate() {
    if (mutation.current) return;

    mutation.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const created = await createBookClubInvitation(clubId);
      const path = invitationPath(created.token);

      if (!path) {
        throw new Error("The server returned an invalid invitation.");
      }

      setLatest({
        ...created,
        url: new URL(path, window.location.origin).href,
      });

      refresh();
    } catch (err) {
      setError(
        err.message || "Couldn't create an invitation."
      );
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!latest) return;

    try {
      await navigator.clipboard.writeText(latest.url);
      setNotice("Invitation link copied.");
    } catch {
      linkInput.current?.focus();
      linkInput.current?.select();
      setNotice("Press Ctrl+C or Cmd+C to copy the selected link.");
    }
  }

  async function revoke(id) {
    if (mutation.current) return;

    if (!window.confirm("Revoke this invitation? The link will stop working.")) {
      return;
    }

    mutation.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await revokeBookClubInvitation(clubId, id);
      setLatest((value) =>
        value?.id === id ? null : value
      );
      setNotice("Invitation revoked.");
    } catch (err) {
      setError(
        err.message || "Couldn't revoke this invitation."
      );
    } finally {
      refresh();
      mutation.current = false;
      setBusy(false);
    }
  }

  const latestRecord = invitations.find(
    (item) => item.id === latest?.id
  );

  const showLatest =
    latest &&
    Date.parse(latest.expiresAtUtc) > now &&
    (!latestRecord || invitationStatus(latestRecord, now) === "Active");

  const sortedInvitations = [...invitations].sort(
    (a, b) => Date.parse(b.createdAtUtc) - Date.parse(a.createdAtUtc)
  );

  return (
    <section className="bc-details-panel bc-invitations">
      <div className="bc-panel-heading">
        <ShieldCheck size={18} strokeWidth={1.7} />
        <h2>Club invitations</h2>
      </div>

      <p className="bc-invite-description">
        Invite a reader to your private club. Each link can be used once
        and expires after 7 days.
      </p>

      <div className="bc-invite-actions">
        <Button
          size="sm"
          icon={Plus}
          disabled={busy || loading}
          onClick={generate}
        >
          Generate invitation
        </Button>

        <Button
          size="sm"
          variant="secondary"
          icon={RefreshCw}
          disabled={busy || loading}
          onClick={refresh}
        >
          Refresh
        </Button>
      </div>

      {showLatest && (
        <div className="bc-invite-share">
          <strong>
            <Link2 size={16} aria-hidden="true" />
            Your invitation is ready
          </strong>

          <p>
            Copy this link now. The original link cannot be recovered later.
          </p>

          <div className="bc-invite-copy-row">
            <input
              ref={linkInput}
              readOnly
              value={latest.url}
              aria-label="Invitation link"
              onFocus={(event) => event.target.select()}
            />

            <Button
              size="sm"
              variant="secondary"
              icon={Copy}
              onClick={copyLink}
            >
              Copy link
            </Button>
          </div>

          <span>Expires {formatDate(latest.expiresAtUtc)}</span>
        </div>
      )}

      {notice && (
        <p className="bc-invite-notice" role="status">
          {notice}
        </p>
      )}

      {error && (
        <p className="bc-invite-error" role="alert">
          {error}
        </p>
      )}

      <div className="bc-invite-list-heading">
        <h3>Invitation history</h3>
        <span>{invitations.length}</span>
      </div>

      {loading ? (
        <p className="bc-invite-description" role="status">
          Loading invitations...
        </p>
      ) : listError ? (
        <p className="bc-invite-error" role="alert">
          {listError}
        </p>
      ) : invitations.length === 0 ? (
        <p className="bc-invite-description">
          No invitations yet.
        </p>
      ) : (
        <ul className="bc-invite-list">
          {sortedInvitations.map((invitation) => (
            <InvitationRow
              key={invitation.id}
              invitation={invitation}
              now={now}
              busy={busy}
              onRevoke={revoke}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
