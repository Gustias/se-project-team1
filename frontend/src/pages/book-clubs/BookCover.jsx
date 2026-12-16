import { BookOpen } from "lucide-react";

import { useBookCover } from "../../utils/useBookCover.js";

export default function BookCover({
  club,
  className = "",
}) {
  const { coverUrl, onCoverError } = useBookCover({
    isbn13: club.bookIsbn13,
    isbn10: club.bookIsbn10,
    externalId: club.bookExternalId,
  });

  return (
    <div className={`bc-cover ${className}`}>
      {coverUrl ? (
        <img
          key={coverUrl}
          src={coverUrl}
          alt={`Cover of ${club.bookTitle}`}
          loading="lazy"
          onError={onCoverError}
        />
      ) : (
        <div className="bc-cover-fallback">
          <BookOpen size={24} strokeWidth={1.3} />
        </div>
      )}
    </div>
  );
}
