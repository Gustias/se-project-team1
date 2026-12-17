import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { getUserProfile } from "../api/client.js";
import "./ui/ui.css";
import "./ProfileSearch.css";

export default function ProfilePage() {
  const { id } = useParams();
  const [result, setResult] = useState({ id: null });

  useEffect(() => {
    const controller = new AbortController();

    getUserProfile(id, controller.signal)
      .then((profile) => {
        if (!controller.signal.aborted) setResult({ id, profile });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({ id, error: error.message });
        }
      });

    return () => controller.abort();
  }, [id]);

  const { profile, error } = result.id === id ? result : {};

  return (
    <div className="bc-theme bc-profile-search bc-profile-page">
      <Link to="/profiles">Back to search</Link>

      {error ? (
        <p className="bc-error-message" role="alert">{error}</p>
      ) : !profile && <p role="status">Loading profile…</p>}

      {profile && (
        <>
          <header className="bc-page-heading">
            <span className="avatar" aria-hidden="true">
              {profile.userName.charAt(0).toUpperCase()}
            </span>
            <h1>{profile.userName}</h1>
          </header>

          <h2>Book ratings</h2>
          {profile.ratings.length === 0 && <p>No ratings yet.</p>}
          <ul>
            {profile.ratings.map((book) => {
              const workId = book.externalId.replace(/^\/?works\//, "");

              return (
                <li key={book.bookId}>
                  {/^OL\d+W$/.test(workId) ? (
                    <Link to={`/books/${workId}`}>{book.title}</Link>
                  ) : (
                    <strong>{book.title}</strong>
                  )}
                  <div>
                    {book.author ?? "Unknown author"}, rated {book.rating} of 5
                  </div>
                </li>
              );
            })}
          </ul>

          <h2>Book clubs</h2>
          {profile.clubs.length === 0 && <p>No clubs to show.</p>}
          <ul>
            {profile.clubs.map((club) => (
              <li key={club.id}>
                {club.isMember ? (
                  <Link to={`/book-clubs/${club.id}`}>{club.name}</Link>
                ) : (
                  <strong>{club.name}</strong>
                )}
                <div>
                  Joined{" "}
                  {new Date(club.joinedAtUtc).toLocaleDateString("en-GB", {
                    dateStyle: "medium",
                  })}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
