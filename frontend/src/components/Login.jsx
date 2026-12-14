import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { login, getCurrentUser } from "../api/client.js";
import Button from "./ui/Button.jsx";
import { invitationPath } from "../pages/book-clubs/invitationLink.js";

function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(email, password);
      const user = await getCurrentUser();

      if (!user) {
        throw new Error("Could not verify the login.");
      }

      onLogin(user);
      const destination = invitationPath(
        location.state?.invitationToken
      );

      if (destination) {
        navigate(destination, { replace: true });
      } else {
        navigate("/");
      }

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
  <div className="bc-theme bc-auth-page">
    <header className="bc-page-heading">
      <h1>Sign in</h1>
      <p>Welcome back to BookClub.</p>
    </header>

    <form className="bc-auth-form" onSubmit={handleSubmit}>
      <div className="bc-form-field">
        <label className="bc-form-label" htmlFor="email">
          Email
        </label>

        <input
          className="bc-input"
          id="email"
          type="email"
          placeholder="Enter your email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>

      <div className="bc-form-field">
        <label className="bc-form-label" htmlFor="password">
          Password
        </label>

        <input
          className="bc-input"
          id="password"
          type="password"
          placeholder="Enter your password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>

      {error && (
        <p className="bc-error-message" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" loading={loading}>
        {loading ? "Signing in..." : "Sign in"}
      </Button>

      <p className="bc-auth-footer">
        Don't have an account?{" "}
        <Link to="/register" state={{ invitationToken: location.state?.invitationToken }}>Sign up</Link>
      </p>
    </form>
  </div>
  );
}

export default Login;
