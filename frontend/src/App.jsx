
import { lazy, Suspense, useEffect, useState } from "react";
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

  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await logout();
      setUser(null);
      navigate("/login");
    } catch (error) {
      console.error("Logout failed:", error);
    }
  }

  useEffect(() => {
    async function checkUser() {
      try {
        const currentUser = await getCurrentUser();
        setUser(currentUser);
      } catch (error) {
        console.error(
          "Failed to check current user:",
          error
        );
      } finally {
        setLoadingUser(false);
      }
    }

    checkUser();
  }, []);

  return (
    <>
      <SiteHeader
        user={user}
        loadingUser={loadingUser}
        onLogout={handleLogout}
      />

      <main className="container">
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
              element={<Login onLogin={setUser} />}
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
