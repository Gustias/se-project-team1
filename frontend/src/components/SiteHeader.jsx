
import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  BookOpen,
  ChevronDown,
  LogOut,
} from "lucide-react";

import "./SiteHeader.css";

export default function SiteHeader({
  user,
  loadingUser,
  onLogout,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    function handleOutsideClick(event) {
      if (!menuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [menuOpen]);

  const userName = user?.userName || "Reader";

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <NavLink
          to="/"
          end
          className="app-brand"
          aria-label="BookClub home"
        >
          <span className="app-brand-icon">
            <BookOpen size={20} strokeWidth={1.8} />
          </span>

          <span className="app-brand-name">
            BookClub
          </span>
        </NavLink>

        <nav
          className="app-navigation"
          aria-label="Main navigation"
        >
          <NavLink to="/" end>
            Search
          </NavLink>

          {[
            { path: "/library", label: "Library" },
            { path: "/book-clubs", label: "Clubs" },
            { path: "/profiles", label: "Profiles" },
            { path: "/stats", label: "Stats" },
          ].map(({ path, label }) =>
            user ? (
              <NavLink key={path} to={path}>
                {label}
              </NavLink>
            ) : (
              <span
                key={path}
                className="app-nav-disabled"
                aria-disabled="true"
              >
                {label}
              </span>
            )
          )}
        </nav>

        <div className="app-header-account">
          {loadingUser ? (
            <span
              className="app-account-placeholder"
              aria-label="Loading account"
            />
          ) : user ? (
            <div
              className="app-account-menu"
              ref={menuRef}
            >
              <button
                type="button"
                ref={triggerRef}
                className="app-account-trigger"
                aria-expanded={menuOpen}
                aria-controls="app-account-dropdown"
                aria-label={`Account: ${userName}`}
                onClick={() =>
                  setMenuOpen((previous) => !previous)
                }
              >
                <span className="app-avatar">
                  {userName.charAt(0).toUpperCase()}
                </span>

                <span className="app-account-name">
                  {userName}
                </span>

                <ChevronDown
                  size={15}
                  className={
                    menuOpen
                      ? "app-account-chevron is-open"
                      : "app-account-chevron"
                  }
                />
              </button>

              {menuOpen && (
                <div
                  id="app-account-dropdown"
                  className="app-account-dropdown"
                >
                  <div className="app-account-summary">
                    <span>Signed in as</span>
                    <strong>{userName}</strong>
                  </div>

                  <button
                    type="button"
                    className="app-logout"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                  >
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="app-auth-links">
              <NavLink to="/login">
                Sign in
              </NavLink>

              <NavLink
                to="/register"
                className="app-register-link"
              >
                Sign up
              </NavLink>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
