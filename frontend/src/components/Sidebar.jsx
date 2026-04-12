import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { getCameras } from '../api';
import { useAuth } from '../contexts/AuthContext';

export default function Sidebar() {
  const [cameras, setCameras]     = useState([]);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme]         = useState(() => localStorage.getItem('theme') || 'dark');
  const location  = useLocation();
  const navigate  = useNavigate();
  const { user, logout, isAdmin } = useAuth();

  useEffect(() => {
    getCameras().then(setCameras).catch(() => {});
    const iv = setInterval(() => getCameras().then(setCameras).catch(() => {}), 5000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => { setMobileOpen(false); }, [location]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarClass = `sidebar${collapsed ? ' collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`;

  return (
    <>
      <button className="mobile-menu-btn" onClick={() => setMobileOpen(true)}>☰</button>
      <div className={`sidebar-overlay${mobileOpen ? ' visible' : ''}`} onClick={() => setMobileOpen(false)} />

      <nav className={sidebarClass}>
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">🎥</div>
          <div>
            <div className="sidebar-logo-text">VisionGuard</div>
            <div className="sidebar-logo-sub">CCTV System</div>
          </div>
          <button
            className="sidebar-toggle-btn"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            style={{ marginLeft: 'auto' }}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>

        {/* User info chip */}
        {user && (
          <div className="sidebar-user-chip">
            <div className="sidebar-user-avatar">{user.username[0].toUpperCase()}</div>
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">{user.username}</div>
              <div className={`sidebar-user-role ${user.role}`}>
                {user.role === 'admin' ? '👑 Admin' : '👁️ Viewer'}
              </div>
            </div>
          </div>
        )}

        <div className="sidebar-nav">
          <div className="sidebar-section-title">Navigation</div>

          {/* Viewer + Admin */}
          <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <span className="nav-link-icon">⊞</span>
            <span>Live Dashboard</span>
          </NavLink>

          {/* Admin only links */}
          {isAdmin && (
            <>
              <NavLink to="/playback" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <span className="nav-link-icon">▶</span>
                <span>Playback</span>
              </NavLink>
              <NavLink to="/timeline" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <span className="nav-link-icon">📅</span>
                <span>Global Timeline</span>
              </NavLink>
              <NavLink to="/motion" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <span className="nav-link-icon">🚨</span>
                <span>Motion Detection</span>
              </NavLink>
              <NavLink to="/cameras" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <span className="nav-link-icon">⚙️</span>
                <span>Manage Cameras</span>
              </NavLink>
              <NavLink to="/logs" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <span className="nav-link-icon">📋</span>
                <span>System Logs</span>
              </NavLink>

              <div className="sidebar-section-title" style={{ marginTop: 8 }}>Admin</div>
              <NavLink to="/users" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <span className="nav-link-icon">👥</span>
                <span>User Management</span>
              </NavLink>
              <NavLink to="/services" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <span className="nav-link-icon">⚙️</span>
                <span>Service Monitor</span>
              </NavLink>
              <NavLink to="/settings" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <span className="nav-link-icon">🔧</span>
                <span>Settings</span>
              </NavLink>
            </>
          )}
        </div>

        {cameras.length > 0 && (
          <div className="sidebar-cameras">
            <div className="sidebar-section-title">Cameras</div>
            {cameras.map((cam) => (
              <Link key={cam.id} to={`/camera/${cam.id}`} className="camera-nav-item">
                <span className={`cam-dot ${cam.recording ? 'recording' : 'online'}`} />
                {cam.name}
                {cam.recording && (
                  <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--danger)', fontWeight: 700 }}>
                    REC
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}

        <div className="sidebar-bottom-section">
          <button className="theme-toggle" onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}>
            <span className="nav-link-icon">{theme === 'dark' ? '☀️' : '🌙'}</span>
            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <button className="nav-link logout-btn" onClick={handleLogout} title="Sign out">
            <span className="nav-link-icon">🚪</span>
            <span>Sign Out</span>
          </button>
        </div>
      </nav>
    </>
  );
}
