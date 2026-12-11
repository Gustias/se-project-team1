
import { useState } from "react";
import { BookOpen } from "lucide-react";

function getCoverUrls(club) {
  const urls = [];

  for (const isbn of [club.bookIsbn13, club.bookIsbn10]) {
    if (isbn) {
      urls.push(
        `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(isbn)}-M.jpg?default=false`
      );
    }
  }

  const externalId = club.bookExternalId
    ?.replace(/^\/?(works|books)\//, "");

  if (externalId && /^OL\d+[WM]$/.test(externalId)) {
    urls.push(
      `https://covers.openlibrary.org/b/olid/${externalId}-M.jpg?default=false`
    );
  }

  return [...new Set(urls)];
}

export default function BookCover({
  club,
  className = "",
}) {
  const [failedUrls, setFailedUrls] = useState([]);

  const coverUrl = getCoverUrls(club).find(
    (url) => !failedUrls.includes(url)
  );

  return (
    <div className={`bc-cover ${className}`}>
      {coverUrl ? (
        <img
          src={coverUrl}
          alt={`Cover of ${club.bookTitle}`}
          loading="lazy"
          onError={() =>
            setFailedUrls((previous) => [
              ...previous,
              coverUrl,
            ])
          }
        />
      ) : (
        <div className="bc-cover-fallback">
          <BookOpen size={24} strokeWidth={1.3} />
        </div>
      )}
    </div>
  );
}
