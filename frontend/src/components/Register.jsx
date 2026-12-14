import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { register } from "../api/client.js";
import Button from "./ui/Button.jsx";
import { isInvitationToken } from "../pages/book-clubs/invitationLink.js";

function Register() {
  const [userName, setUserName] = useState("");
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
      await register(userName, email, password);
      const token = location.state?.invitationToken;

      if (isInvitationToken(token)) {
        navigate("/login", {
          replace: true,
          state: { invitationToken: token },
        });
      } else {
        navigate("/login");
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
        <h1>Sign up</h1>
        <p>Create your BookClub account.</p>
      </header>

      <form className="bc-auth-form" onSubmit={handleSubmit}>
        <div className="bc-form-field">
          <label className="bc-form-label" htmlFor="register-username">
            Username
          </label>

          <input
            className="bc-input"
            id="register-username"
            type="text"
            placeholder="Enter your username"
            autoComplete="username"
            value={userName}
            onChange={(event) => setUserName(event.target.value)}
            minLength={3}
            maxLength={50}
            required
          />
        </div>

        <div className="bc-form-field">
          <label className="bc-form-label" htmlFor="register-email">
            Email
          </label>

          <input
            className="bc-input"
            id="register-email"
            type="email"
            placeholder="Enter your email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <div className="bc-form-field">
          <label className="bc-form-label" htmlFor="register-password">
            Password
          </label>

          <input
            className="bc-input"
            id="register-password"
            type="password"
            placeholder="Enter your password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={8}
            required
          />
        </div>

        {error && (
          <p className="bc-error-message" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" loading={loading}>
          {loading ? "Signing up..." : "Sign up"}
        </Button>

        <p className="bc-auth-footer">
          Already have an account?{" "}
          <Link to="/login" state={{ invitationToken: location.state?.invitationToken }}>Sign in</Link>
        </p>
      </form>
    </div>
  );
}

export default Register;
