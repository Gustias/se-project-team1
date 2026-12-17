import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { searchUsers } from "../api/client.js";
import "./ui/ui.css";
import "./ProfileSearch.css";

export default function ProfileSearch() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState({ term: "", users: [], error: "" });
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const users = await searchUsers(term, controller.signal);
        if (!controller.signal.aborted) setResult({ term, users, error: "" });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ term, users: [], error: error.message });
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term]);

  let status = "";

  if (term.length === 0) status = "";
  else if (term.length < 2) status = "Type at least 2 characters.";
  else if (result.term !== term) status = "Searching…";
  else if (result.error) status = result.error;
  else if (result.users.length === 0) status = "No readers found.";

  return (
    <div className="bc-theme bc-profile-search">
      <header className="bc-page-heading">
        <h1>Find readers</h1>
        <p>Search by username.</p>
      </header>

      <input
        className="bc-input"
        type="search"
        aria-label="Username"
        placeholder="Username"
        maxLength={50}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      <p role={result.term === term && result.error ? "alert" : "status"}>{status}</p>

      {term.length >= 2 && result.term === term && (
        <ul>
          {result.users.map((user) => (
            <li key={user.id}>
              <Link to={`/profiles/${user.id}`}>
                <span aria-hidden="true">
                  {user.userName.charAt(0).toUpperCase()}
                </span>
                {user.userName}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
