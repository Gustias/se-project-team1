
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";

import SiteHeader from "./components/SiteHeader.jsx";

import {
  getCurrentUser,
  logout,
} from "./api/client.js";

const BookSearch = lazy(() =>
  import("./components/BookSearch.jsx")
);

const ReadingStats = lazy(() =>
  import("./components/ReadingStats.jsx")
);

const Login = lazy(() =>
  import("./components/Login.jsx")
);

const Register = lazy(() =>
  import("./components/Register.jsx")
);

const PersonalLibrary = lazy(() =>
  import("./components/PersonalLibrary.jsx")
);

const BookPage = lazy(() =>
  import("./pages/book/BookPage.jsx")
);

const BookOverview = lazy(() =>
  import("./pages/book/BookOverview.jsx")
);

const BookEditions = lazy(() =>
  import("./pages/book/BookEditions.jsx")
);

const BookReadingProgress = lazy(() =>
  import("./pages/book/BookReadingProgress.jsx")
);

const BookClubsPage = lazy(() =>
  import("./pages/book-clubs/BookClubsPage.jsx")
);

const BookClubDetailsPage = lazy(() =>
  import("./pages/book-clubs/BookClubDetailsPage.jsx")
);

const AcceptInvitationPage = lazy(() =>
  import("./pages/book-clubs/AcceptInvitationPage.jsx")
);

const ProfileSearch = lazy(() =>
  import("./components/ProfileSearch.jsx")
);

const ProfilePage = lazy(() =>
  import("./components/ProfilePage.jsx")
);

function PageLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "240px",
        color: "#737b72",
        fontSize: "14px",
      }}
    >
      Loading page...
    </div>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [sessionRetry, setSessionRetry] = useState(0);
  const sessionRequestRef = useRef(null);

  const navigate = useNavigate();

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
      sessionRequestRef.current?.abort();
      setLoadingUser(false);
      setUser(null);
      setSessionError("");
      navigate("/login");
    } catch {
      setLogoutError("Could not sign out. Please try again.");
    }
  }

  function handleLogin(currentUser) {
    sessionRequestRef.current?.abort();
    setLoadingUser(false);
    setUser(currentUser);
    setSessionError("");
    setLogoutError("");
  }

  useEffect(() => {
    const controller = new AbortController();
    sessionRequestRef.current = controller;
    async function checkUser() {
      setLoadingUser(true);
      setSessionError("");
      try {
        const currentUser = await getCurrentUser(controller.signal);
        if (!controller.signal.aborted) setUser(currentUser);
      } catch {
        if (!controller.signal.aborted) {
          setSessionError("Could not check your session. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted) setLoadingUser(false);
      }
    }

    void checkUser();
    return () => controller.abort();
  }, [sessionRetry]);

  return (
    <>
      <SiteHeader
        user={user}
        loadingUser={loadingUser}
        onLogout={handleLogout}
      />

      <main className="container">
        {(sessionError || logoutError) && (
          <div className="bc-theme">
            {sessionError && (
              <>
                <p className="bc-error-message" role="alert">{sessionError}</p>
                <button
                  type="button"
                  className="bc-button bc-button--secondary bc-button--sm"
                  onClick={() => setSessionRetry((value) => value + 1)}
                >
                  Try again
                </button>
              </>
            )}
            {logoutError && (
              <p className="bc-error-message" role="alert">{logoutError}</p>
            )}
          </div>
        )}
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route
              path="/"
              element={
                <BookSearch
                  user={user}
                  loadingUser={loadingUser}
                />
              }
            />

            <Route
              path="/books/:externalId"
              element={<BookPage />}
            >
              <Route
                index
                element={<BookOverview />}
              />

              <Route
                path="editions"
                element={<BookEditions />}
              />

              <Route
                path="progress"
                element={<BookReadingProgress />}
              />
            </Route>

            <Route
              path="/profiles"
              element={<ProfileSearch />}
            />

            <Route
              path="/profiles/:id"
              element={<ProfilePage />}
            />

            <Route
              path="/stats"
              element={
                <ReadingStats
                  user={user}
                  loadingUser={loadingUser}
                />
              }
            />

            <Route
              path="/library"
              element={<PersonalLibrary />}
            />

            <Route
              path="/reading"
              element={
                <Navigate to="/library?status=reading" replace />
              }
            />

            <Route
              path="/login"
              element={<Login onLogin={handleLogin} />}
            />

            <Route
              path="/register"
              element={<Register />}
            />

            <Route
              path="/book-clubs"
              element={
                <BookClubsPage
                  user={user}
                  loadingUser={loadingUser}
                />
              }
            />

            <Route
              path="/book-clubs/invitations/accept"
              element={
                <AcceptInvitationPage
                  user={user}
                  loadingUser={loadingUser}
                />
              }
            />

            <Route
              path="/book-clubs/:id/manage"
              element={
                <BookClubDetailsPage
                  user={user}
                  loadingUser={loadingUser}
                  management
                />
              }
            />

            <Route
              path="/book-clubs/:id"
              element={
                <BookClubDetailsPage
                  user={user}
                  loadingUser={loadingUser}
                />
              }
            />
          </Routes>
        </Suspense>
      </main>
    </>
  );
}

export default App;
