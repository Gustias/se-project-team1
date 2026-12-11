
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Users,
  Check,
} from "lucide-react";

import BookCover from "./BookCover.jsx";
import { VisibilityBadge } from "./ClubVisibility.jsx";
import "./ClubCard.css";
import Button from "../../components/ui/Button.jsx";
import { UserPlus } from "lucide-react";

const coverThemes = [
  "sand",
  "sage",
  "stone",
  "blue",
  "rose",
  "olive",
];

export default function ClubCard({
  club,
  discovery = false,
  onJoin,
  joining = false,
}) {
  const isMember = !discovery || club.isMember;

  const theme =
    coverThemes[Math.abs(club.bookId || club.id) % coverThemes.length];

  const card = (
    <>
      <div className={`bc-card-artwork bc-artwork--${theme}`}>
        <BookCover
          key={club.bookId}
          club={club}
          className="bc-card-cover"
        />

        {discovery && isMember && (
          <span className="bc-card-membership">
            <Check size={12} />
            Member
          </span>
        )}
      </div>

      <div className="bc-card-content">
        <div className="bc-card-heading">
          <h3>{club.name}</h3>

          {isMember && (
            <ArrowUpRight
              size={19}
              className="bc-card-arrow"
              aria-hidden="true"
            />
          )}
        </div>

        <VisibilityBadge isPublic={club.isPublic} />

        <div className="bc-card-reading">
          <span className="bc-card-eyebrow">
            Currently reading
          </span>

          <span className="bc-card-book-title">
            {club.bookTitle}
          </span>

          {club.bookAuthor && (
            <span className="bc-card-author">
              {club.bookAuthor}
            </span>
          )}
        </div>

        <div className="bc-card-footer">
          <span className="bc-card-members">
            <Users size={15} strokeWidth={1.7} />

            {club.memberCount}{" "}
            {club.memberCount === 1 ? "member" : "members"}
          </span>

          {isMember ? (
            <span className="bc-card-action">
              Open club
            </span>
          ) : (
            <Button
              size="sm"
              icon={UserPlus}
              loading={joining}
              disabled={joining}
              onClick={() => onJoin(club.id)}
            >
              Join club
            </Button>
          )}
        </div>
      </div>
    </>
  );

  if (isMember) {
    return (
      <Link
        to={`/book-clubs/${club.id}`}
        className="bc-club-card bc-club-card--interactive"
      >
        {card}
      </Link>
    );
  }

  return (
    <article className="bc-club-card">
      {card}
    </article>
  );
}
