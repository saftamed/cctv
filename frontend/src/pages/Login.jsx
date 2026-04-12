import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import BackendUrlSwitcher, { getActive } from '../components/BackendUrlSwitcher';

export default function Login() {
  const { user, login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);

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

  const activeUrl = getActive();

  return (
    <div className="login-page">
      <div className="login-scanlines" />
      <div className="login-grid-bg" />

      <div className="login-card">
        {/* Logo */}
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

        {/* ── Backend URL strip ─────────────────────────────────────────── */}
        <div style={{ marginBottom: 22 }}>
          <button
            type="button"
            onClick={() => setServerOpen(v => !v)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center',
              justifyContent: 'space-between',
              background: serverOpen ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.09)',
              borderRadius: serverOpen ? '10px 10px 0 0' : 10,
              padding: '9px 13px', cursor: 'pointer',
              transition: 'background .15s',
            }}
            onMouseEnter={e => { if (!serverOpen) e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
            onMouseLeave={e => { if (!serverOpen) e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; }}
          >
            {/* Left: icon + label + active URL */}
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span style={{ fontSize: 15 }}>🌐</span>
              <span style={{
                fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
                textTransform: 'uppercase', color: '#4a5568', flexShrink: 0,
              }}>
                Backend
              </span>
              <code style={{
                fontSize: 11, fontFamily: 'monospace', color: '#64748b',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                maxWidth: 220,
              }}>
                {activeUrl}
              </code>
            </span>

            {/* Right: gear + chevron */}
            <span style={{
              fontSize: 12, color: '#4a5568', display: 'flex', alignItems: 'center', gap: 4,
              flexShrink: 0,
              transform: serverOpen ? 'rotate(180deg)' : 'none',
              transition: 'transform .2s',
            }}>
              ▾
            </span>
          </button>

          {/* Dropdown panel */}
          {serverOpen && (
            <div style={{
              background: 'rgba(10,14,20,0.97)',
              border: '1px solid rgba(255,255,255,0.09)',
              borderTop: 'none',
              borderRadius: '0 0 10px 10px',
              padding: '14px 13px',
            }}>
              <p style={{
                margin: '0 0 9px', fontSize: 10, fontWeight: 700,
                letterSpacing: '0.06em', textTransform: 'uppercase', color: '#374151',
              }}>
                Select backend server
              </p>
              <BackendUrlSwitcher compact />
            </div>
          )}
        </div>

        {/* ── Form ──────────────────────────────────────────────────────── */}
        <form className="login-form" onSubmit={handleSubmit} autoComplete="off">
          <div className="login-form-group">
            <label className="login-label">
              <span className="login-label-icon">👤</span> Username
            </label>
            <input
              className="login-input" type="text"
              value={username} onChange={e => setUsername(e.target.value)}
              placeholder="Enter your username"
              required autoFocus autoComplete="username"
            />
          </div>

          <div className="login-form-group">
            <label className="login-label">
              <span className="login-label-icon">🔑</span> Password
            </label>
            <div className="login-input-wrap">
              <input
                className="login-input" type={showPass ? 'text' : 'password'}
                value={password} onChange={e => setPassword(e.target.value)}
                placeholder="Enter your password"
                required autoComplete="current-password"
              />
              <button
                type="button" className="login-eye-btn"
                onClick={() => setShowPass(p => !p)} tabIndex={-1}
              >
                {showPass ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          {error && (
            <div className="login-error"><span>⚠️</span> {error}</div>
          )}

          <button
            className={`login-btn${loading ? ' loading' : ''}`}
            type="submit" disabled={loading}
          >
            {loading
              ? <><span className="login-spinner" /> Authenticating...</>
              : <><span>🔐</span> Sign In</>
            }
          </button>
        </form>

        <div className="login-footer">
          <span className="login-status-dot" /> Secure connection
        </div>
      </div>
    </div>
  );
}
