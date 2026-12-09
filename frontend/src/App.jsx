
import { useEffect, useState } from "react";
import {
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";

import BookSearch from "./components/BookSearch.jsx";
import ReadingStats from "./components/ReadingStats.jsx";
import Login from "./components/Login.jsx";
import Register from "./components/Register.jsx";
import CurrentlyReading from "./components/CurrentlyReading.jsx";
import PersonalLibrary from "./components/PersonalLibrary.jsx";
import SiteHeader from "./components/SiteHeader.jsx";

import BookPage from "./pages/book/BookPage.jsx";
import BookOverview from "./pages/book/BookOverview.jsx";
import BookEditions from "./pages/book/BookEditions.jsx";
import BookReadingProgress from "./pages/book/BookReadingProgress.jsx";

import BookClubsPage from "./pages/book-clubs/BookClubsPage.jsx";
import BookClubDetailsPage from "./pages/book-clubs/BookClubDetailsPage.jsx";

import {
  getCurrentUser,
  logout,
} from "./api/client.js";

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
        <Routes>
          <Route path="/" element={<BookSearch />} />

          <Route
            path="/books/:externalId"
            element={<BookPage />}
          >
            <Route index element={<BookOverview />} />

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
            path="/stats"
            element={<ReadingStats />}
          />

          <Route
            path="/library"
            element={<PersonalLibrary />}
          />

          <Route
            path="/reading"
            element={<CurrentlyReading />}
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
            path="/book-clubs/:id"
            element={
              <BookClubDetailsPage
                user={user}
                loadingUser={loadingUser}
              />
            }
          />
        </Routes>
      </main>
    </>
  );
}

export default App;
