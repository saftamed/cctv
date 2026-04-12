import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function Login() {
  const { user, login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [showPass, setShowPass] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err?.response?.data?.error || 'Login failed. Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* Animated scan lines overlay */}
      <div className="login-scanlines" />

      {/* Grid background */}
      <div className="login-grid-bg" />

      <div className="login-card">
        {/* Camera icon header */}
        <div className="login-header">
          <div className="login-logo">
            <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="48" height="48" rx="12" fill="url(#loginGrad)"/>
              <path d="M10 18a3 3 0 013-3h14a3 3 0 013 3v12a3 3 0 01-3 3H13a3 3 0 01-3-3V18z" fill="white" fillOpacity=".9"/>
              <path d="M30 22l8-5v14l-8-5V22z" fill="white" fillOpacity=".9"/>
              <circle cx="19" cy="24" r="3" fill="url(#loginGrad)"/>
              <defs>
                <linearGradient id="loginGrad" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#00c6ff"/>
                  <stop offset="1" stopColor="#764af1"/>
                </linearGradient>
              </defs>
            </svg>
          </div>
          <h1 className="login-title">VisionGuard</h1>
          <p className="login-subtitle">CCTV Management System</p>
        </div>

        <form className="login-form" onSubmit={handleSubmit} autoComplete="off">
          <div className="login-form-group">
            <label className="login-label">
              <span className="login-label-icon">👤</span> Username
            </label>
            <input
              className="login-input"
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Enter your username"
              required
              autoFocus
              autoComplete="username"
            />
          </div>

          <div className="login-form-group">
            <label className="login-label">
              <span className="login-label-icon">🔑</span> Password
            </label>
            <div className="login-input-wrap">
              <input
                className="login-input"
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                className="login-eye-btn"
                onClick={() => setShowPass(p => !p)}
                tabIndex={-1}
              >
                {showPass ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          {error && (
            <div className="login-error">
              <span>⚠️</span> {error}
            </div>
          )}

          <button
            className={`login-btn${loading ? ' loading' : ''}`}
            type="submit"
            disabled={loading}
          >
            {loading ? (
              <><span className="login-spinner" /> Authenticating...</>
            ) : (
              <><span>🔐</span> Sign In</>
            )}
          </button>
        </form>

        <div className="login-footer">
          <span className="login-status-dot" /> Secure connection
        </div>
      </div>
    </div>
  );
}
