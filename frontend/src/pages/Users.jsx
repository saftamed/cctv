import { useState, useEffect } from 'react';
import api from '../api';

const ROLE_BADGE = {
  admin:  { label: 'Admin',  color: '#00c6ff', bg: 'rgba(0,198,255,0.12)', icon: '👑' },
  viewer: { label: 'Viewer', color: '#2ed573', bg: 'rgba(46,213,115,0.12)', icon: '👁️' },
};

const EMPTY_FORM = { username: '', email: '', password: '', role: 'viewer' };

export default function Users() {
  const [users, setUsers]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [modal, setModal]       = useState(null); // null | 'create' | 'edit'
  const [form, setForm]         = useState(EMPTY_FORM);
  const [editId, setEditId]     = useState(null);
  const [saving, setSaving]     = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [error, setError]       = useState('');
  const [success, setSuccess]   = useState('');
  const [showPass, setShowPass] = useState(false);

  const fetchUsers = () => {
    setLoading(true);
    api.get('/api/users')
      .then(r => setUsers(r.data.users))
      .catch(() => setError('Failed to load users'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchUsers(); }, []);

  const flash = (msg, type = 'success') => {
    if (type === 'success') setSuccess(msg);
    else setError(msg);
    setTimeout(() => { setSuccess(''); setError(''); }, 3500);
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setEditId(null);
    setError('');
    setShowPass(false);
    setModal('create');
  };

  const openEdit = (user) => {
    setForm({ username: user.username, email: user.email, password: '', role: user.role });
    setEditId(user.id);
    setError('');
    setShowPass(false);
    setModal('edit');
  };

  const closeModal = () => { setModal(null); setError(''); };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { ...form };
      if (!payload.password) delete payload.password;

      if (modal === 'create') {
        await api.post('/api/users', payload);
        flash('User created successfully');
      } else {
        await api.patch(`/api/users/${editId}`, payload);
        flash('User updated successfully');
      }
      closeModal();
      fetchUsers();
    } catch (err) {
      setError(err?.response?.data?.error || 'Operation failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, username) => {
    if (!window.confirm(`Delete user "${username}"? This cannot be undone.`)) return;
    setDeleting(id);
    try {
      await api.delete(`/api/users/${id}`);
      flash('User deleted');
      fetchUsers();
    } catch (err) {
      flash(err?.response?.data?.error || 'Failed to delete user', 'error');
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <span style={{ marginRight: 10 }}>👥</span> User Management
          </h1>
          <p className="page-subtitle">
            Manage system users and access roles
          </p>
        </div>
        <button className="btn-primary" onClick={openCreate}>
          <span>＋</span> Add User
        </button>
      </div>

      {/* Flash messages */}
      {success && <div className="alert alert-success"><span>✅</span> {success}</div>}
      {error && !modal && <div className="alert alert-error"><span>⚠️</span> {error}</div>}

      {/* Stats bar */}
      <div className="users-stats">
        <div className="stat-chip">
          <span className="stat-chip-icon">👥</span>
          <span className="stat-chip-value">{users.length}</span>
          <span className="stat-chip-label">Total Users</span>
        </div>
        <div className="stat-chip">
          <span className="stat-chip-icon">👑</span>
          <span className="stat-chip-value">{users.filter(u => u.role === 'admin').length}</span>
          <span className="stat-chip-label">Admins</span>
        </div>
        <div className="stat-chip">
          <span className="stat-chip-icon">👁️</span>
          <span className="stat-chip-value">{users.filter(u => u.role === 'viewer').length}</span>
          <span className="stat-chip-label">Viewers</span>
        </div>
      </div>

      {/* Users table */}
      <div className="card">
        {loading ? (
          <div className="users-empty">
            <div className="spinner" />
            <p>Loading users...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="users-empty">
            <div style={{ fontSize: 40, marginBottom: 10 }}>👥</div>
            <p>No users found</p>
          </div>
        ) : (
          <table className="users-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Username</th>
                <th>Email</th>
                <th>Role</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const badge = ROLE_BADGE[u.role];
                return (
                  <tr key={u.id}>
                    <td className="users-table-id">{u.id}</td>
                    <td>
                      <div className="users-avatar-row">
                        <div className="users-avatar">{u.username[0].toUpperCase()}</div>
                        <span className="users-username">{u.username}</span>
                      </div>
                    </td>
                    <td className="users-email">{u.email}</td>
                    <td>
                      <span
                        className="role-badge"
                        style={{ color: badge.color, background: badge.bg, borderColor: badge.color + '44' }}
                      >
                        {badge.icon} {badge.label}
                      </span>
                    </td>
                    <td className="users-date">
                      {new Date(u.created_at).toLocaleDateString('en-GB', {
                        day: '2-digit', month: 'short', year: 'numeric'
                      })}
                    </td>
                    <td>
                      <div className="users-actions">
                        <button
                          className="btn-icon btn-edit"
                          onClick={() => openEdit(u)}
                          title="Edit user"
                        >
                          ✏️
                        </button>
                        <button
                          className="btn-icon btn-delete"
                          onClick={() => handleDelete(u.id, u.username)}
                          disabled={deleting === u.id}
                          title="Delete user"
                        >
                          {deleting === u.id ? '⏳' : '🗑️'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Role access info */}
      <div className="roles-info">
        <div className="roles-info-title">Role Permissions</div>
        <div className="roles-info-grid">
          <div className="roles-info-card admin">
            <div className="roles-info-header">
              <span>👑</span>
              <strong>Admin</strong>
            </div>
            <ul>
              <li>✅ Live Dashboard & Camera Feeds</li>
              <li>✅ Playback & Recordings</li>
              <li>✅ Timeline & Motion Detection</li>
              <li>✅ Manage Cameras</li>
              <li>✅ System Logs</li>
              <li>✅ User Management</li>
            </ul>
          </div>
          <div className="roles-info-card viewer">
            <div className="roles-info-header">
              <span>👁️</span>
              <strong>Viewer</strong>
            </div>
            <ul>
              <li>✅ Live Dashboard & Camera Feeds</li>
              <li>🔒 Playback — Admin only</li>
              <li>🔒 Timeline — Admin only</li>
              <li>🔒 Motion Detection — Admin only</li>
              <li>🔒 Manage Cameras — Admin only</li>
              <li>🔒 System Logs — Admin only</li>
              <li>🔒 User Management — Admin only</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Modal */}
      {modal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{modal === 'create' ? '➕ Add New User' : '✏️ Edit User'}</h2>
              <button className="modal-close" onClick={closeModal}>✕</button>
            </div>

            <form className="modal-form" onSubmit={handleSave}>
              <div className="form-row">
                <div className="form-group">
                  <label>Username</label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                    placeholder="e.g. john_doe"
                    required
                    autoFocus
                  />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                    placeholder="user@example.com"
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>{modal === 'edit' ? 'New Password' : 'Password'}</label>
                  <div className="input-icon-wrap">
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={form.password}
                      onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                      placeholder={modal === 'edit' ? 'Leave blank to keep current' : 'Min 6 characters'}
                      required={modal === 'create'}
                    />
                    <button
                      type="button"
                      className="input-eye-btn"
                      onClick={() => setShowPass(p => !p)}
                      tabIndex={-1}
                    >
                      {showPass ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>
                <div className="form-group">
                  <label>Role</label>
                  <div className="role-select-group">
                    {['admin', 'viewer'].map(r => (
                      <label key={r} className={`role-option${form.role === r ? ' selected' : ''}`}>
                        <input
                          type="radio"
                          name="role"
                          value={r}
                          checked={form.role === r}
                          onChange={() => setForm(f => ({ ...f, role: r }))}
                        />
                        <span>{ROLE_BADGE[r].icon}</span>
                        <span>{ROLE_BADGE[r].label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {error && <div className="alert alert-error"><span>⚠️</span> {error}</div>}

              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? <><span className="login-spinner" /> Saving...</> : modal === 'create' ? '➕ Create User' : '💾 Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
