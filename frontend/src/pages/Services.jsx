import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../api';

// ── helpers ───────────────────────────────────────────────────────────────────
const STATUS_META = {
  running:  { label: 'Running',   color: '#2ed573', bg: 'rgba(46,213,115,0.10)',  dot: '#2ed573' },
  active:   { label: 'Active',    color: '#2ed573', bg: 'rgba(46,213,115,0.10)',  dot: '#2ed573' },
  starting: { label: 'Starting',  color: '#ffa502', bg: 'rgba(255,165,2,0.10)',   dot: '#ffa502' },
  stopping: { label: 'Stopping',  color: '#ffa502', bg: 'rgba(255,165,2,0.10)',   dot: '#ffa502' },
  retrying: { label: 'Retrying',  color: '#ffa502', bg: 'rgba(255,165,2,0.10)',   dot: '#ffa502' },
  stopped:  { label: 'Stopped',   color: '#8892a0', bg: 'rgba(136,146,160,0.08)', dot: '#8892a0' },
  disabled: { label: 'Disabled',  color: '#4a5568', bg: 'rgba(74,85,104,0.08)',   dot: '#4a5568' },
  error:    { label: 'Error',     color: '#ff4757', bg: 'rgba(255,71,87,0.10)',   dot: '#ff4757' },
  failed:   { label: 'Max Retries', color: '#ff4757', bg: 'rgba(255,71,87,0.10)', dot: '#ff4757' },
};

const sm = (status) => STATUS_META[status] || STATUS_META.stopped;

const SVC_INFO = {
  go2rtc:   { label: 'go2rtc',   icon: '📡', desc: 'WebRTC / HLS relay — H.265 transcoding' },
  mediamtx: { label: 'MediaMTX', icon: '🎞️', desc: 'RTSP proxy and stream multiplexer' },
};

const LOG_COLORS = { info: '#8892a0', error: '#ff4757', warn: '#ffa502' };

function RelativeTime({ iso }) {
  const [label, setLabel] = useState('');
  useEffect(() => {
    if (!iso) { setLabel('—'); return; }
    const tick = () => {
      const diff = Math.floor((Date.now() - new Date(iso)) / 1000);
      if (diff < 60)        setLabel(`${diff}s ago`);
      else if (diff < 3600) setLabel(`${Math.floor(diff / 60)}m ago`);
      else                  setLabel(new Date(iso).toLocaleTimeString());
    };
    tick();
    const iv = setInterval(tick, 5000);
    return () => clearInterval(iv);
  }, [iso]);
  return <span>{label}</span>;
}

function StatusBadge({ status }) {
  const m = sm(status);
  return (
    <span className="svc-badge" style={{ color: m.color, background: m.bg }}>
      <span className="svc-dot" style={{ background: m.dot,
        boxShadow: ['running','active'].includes(status) ? `0 0 6px ${m.dot}` : 'none',
        animation: ['starting','retrying','stopping'].includes(status) ? 'pulse 1.2s infinite' : 'none',
      }} />
      {m.label}
    </span>
  );
}

export default function Services() {
  const [status, setStatus]         = useState(null);
  const [logs, setLogs]             = useState([]);
  const [loading, setLoading]       = useState(true);
  const [busy, setBusy]             = useState({});   // { 'go2rtc:start': true, … }
  const [logFilter, setLogFilter]   = useState('all');
  const [logSearch, setLogSearch]   = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const [notification, setNotif]    = useState(null);
  const logRef = useRef(null);

  const notify = (msg, type = 'success') => {
    setNotif({ msg, type });
    setTimeout(() => setNotif(null), 3000);
  };

  const fetchStatus = useCallback(async () => {
    try {
      const [sRes, lRes] = await Promise.all([
        api.get('/api/services/status'),
        api.get('/api/services/logs'),
      ]);
      setStatus(sRes.data);
      setLogs(lRes.data.logs || []);
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const iv = setInterval(fetchStatus, 3000);
    return () => clearInterval(iv);
  }, [fetchStatus]);

  // Auto-scroll log pane
  useEffect(() => {
    if (autoScroll && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const action = async (key, fn) => {
    setBusy(b => ({ ...b, [key]: true }));
    try {
      await fn();
      await fetchStatus();
    } catch (err) {
      notify(err?.response?.data?.error || 'Action failed', 'error');
    } finally {
      setBusy(b => ({ ...b, [key]: false }));
    }
  };

  const svcAction = (name, act) =>
    action(`${name}:${act}`, () => api.post(`/api/services/${name}/${act}`));

  const motionAction = (cameraId, act) =>
    action(`motion:${cameraId}:${act}`, async () => {
      await api.post(`/api/services/motion/${cameraId}/${act}`);
      notify(`Motion detector ${act}ed`);
    });

  const globalAction = (act) =>
    action(`global:${act}`, async () => {
      await api.post(`/api/services/${act}`);
      notify(`All services ${act === 'start' ? 'starting' : act === 'stop' ? 'stopped' : 'restarting'}…`);
    });

  const clearLogs = () => action('logs:clear', async () => {
    await api.delete('/api/services/logs');
    setLogs([]);
    notify('Logs cleared');
  });

  // Filtered logs
  const filteredLogs = logs.filter(l => {
    if (logFilter !== 'all' && l.source !== logFilter) return false;
    if (logSearch && !l.message.toLowerCase().includes(logSearch.toLowerCase())) return false;
    return true;
  });

  const motionEntries = status ? Object.entries(status.motion || {}) : [];
  const activeMotion  = motionEntries.filter(([, d]) => d.status === 'active').length;

  if (loading) return (
    <div className="svc-loading">
      <div className="spinner" />
      <p>Loading services…</p>
    </div>
  );

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title"><span style={{ marginRight: 10 }}>⚙️</span>Service Monitor</h1>
          <p className="page-subtitle">Watchdog · auto-restart · live status</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-secondary" onClick={() => globalAction('restart')} disabled={busy['global:restart']}>
            {busy['global:restart'] ? '⏳' : '🔄'} Restart All
          </button>
          <button className="btn-danger-outline" onClick={() => globalAction('stop')} disabled={busy['global:stop']}>
            {busy['global:stop'] ? '⏳' : '⏹'} Stop All
          </button>
          <button className="btn-primary" onClick={() => globalAction('start')} disabled={busy['global:start']}>
            {busy['global:start'] ? '⏳' : '▶'} Start All
          </button>
        </div>
      </div>

      {/* Notification toast */}
      {notification && (
        <div className={`alert ${notification.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          {notification.type === 'error' ? '⚠️' : '✅'} {notification.msg}
        </div>
      )}

      {/* ── Core services ─────────────────────────────────────────────────── */}
      <div className="svc-grid">
        {['go2rtc', 'mediamtx'].map(name => {
          const info  = SVC_INFO[name];
          const state = status?.[name] || {};
          const running = state.status === 'running';
          return (
            <div key={name} className="svc-card" data-status={state.status}>
              <div className="svc-card-header">
                <div className="svc-icon">{info.icon}</div>
                <div className="svc-meta">
                  <div className="svc-name">{info.label}</div>
                  <div className="svc-desc">{info.desc}</div>
                </div>
                <StatusBadge status={state.status} />
              </div>

              <div className="svc-stats">
                <div className="svc-stat">
                  <span className="svc-stat-label">Last start</span>
                  <span className="svc-stat-val"><RelativeTime iso={state.lastStart} /></span>
                </div>
                <div className="svc-stat">
                  <span className="svc-stat-label">Retries</span>
                  <span className="svc-stat-val" style={{ color: state.retries > 0 ? '#ffa502' : 'inherit' }}>
                    {state.retries ?? 0}
                  </span>
                </div>
                <div className="svc-stat">
                  <span className="svc-stat-label">Watchdog</span>
                  <span className="svc-stat-val" style={{ color: state.autoRestart ? '#2ed573' : '#8892a0' }}>
                    {state.autoRestart ? 'On' : 'Off'}
                  </span>
                </div>
              </div>

              <div className="svc-actions">
                <button
                  className="svc-btn svc-btn-start"
                  disabled={running || busy[`${name}:start`]}
                  onClick={() => svcAction(name, 'start')}
                >
                  {busy[`${name}:start`] ? '⏳' : '▶'} Start
                </button>
                <button
                  className="svc-btn svc-btn-restart"
                  disabled={busy[`${name}:restart`]}
                  onClick={() => svcAction(name, 'restart')}
                >
                  {busy[`${name}:restart`] ? '⏳' : '🔄'} Restart
                </button>
                <button
                  className="svc-btn svc-btn-stop"
                  disabled={!running || busy[`${name}:stop`]}
                  onClick={() => svcAction(name, 'stop')}
                >
                  {busy[`${name}:stop`] ? '⏳' : '⏹'} Stop
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── FFmpeg Motion Detectors ─────────────────────────────────────────── */}
      <div className="card">
        <div className="card-header-bar">
          <div className="card-header-title">
            <span>🚨</span> FFmpeg Motion Detectors
          </div>
          <div className="svc-motion-summary">
            <span style={{ color: '#2ed573' }}>{activeMotion} active</span>
            <span style={{ color: '#4a5568' }}> / {motionEntries.length} total</span>
          </div>
        </div>

        {motionEntries.length === 0 ? (
          <div className="users-empty">
            <div style={{ fontSize: 36 }}>📷</div>
            <p>No motion detectors running. Start MediaMTX first, then enable motion on a camera.</p>
          </div>
        ) : (
          <table className="users-table">
            <thead>
              <tr>
                <th>Camera</th>
                <th>Status</th>
                <th>Last Motion</th>
                <th>Triggers</th>
                <th>Retries</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {motionEntries.map(([id, d]) => (
                <tr key={id}>
                  <td>
                    <div className="users-avatar-row">
                      <div className="users-avatar" style={{ background: 'linear-gradient(135deg,#ffa502,#ff4757)' }}>
                        {(d.cameraName || id)[0].toUpperCase()}
                      </div>
                      <div>
                        <div className="users-username">{d.cameraName || id}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{id}</div>
                      </div>
                    </div>
                  </td>
                  <td><StatusBadge status={d.status} /></td>
                  <td className="users-date">
                    {d.lastMotion ? <RelativeTime iso={d.lastMotion} /> : '—'}
                  </td>
                  <td>
                    <span style={{
                      fontWeight: 700,
                      color: (d.triggers || 0) > 0 ? '#ff4757' : 'var(--text-muted)'
                    }}>
                      {d.triggers || 0}
                    </span>
                  </td>
                  <td>
                    <span style={{
                      fontWeight: 700,
                      color: (d.retries || 0) >= 10 ? '#ff4757' : (d.retries || 0) > 0 ? '#ffa502' : 'var(--text-muted)'
                    }}>
                      {d.retries || 0}/10
                    </span>
                  </td>
                  <td>
                    <div className="users-actions">
                      <button
                        className="svc-mini-btn start"
                        onClick={() => motionAction(id, 'start')}
                        disabled={d.status === 'active' || !!busy[`motion:${id}:start`]}
                        title="Start detector"
                      >▶</button>
                      <button
                        className="svc-mini-btn restart"
                        onClick={() => motionAction(id, 'restart')}
                        disabled={!!busy[`motion:${id}:restart`]}
                        title="Restart detector"
                      >🔄</button>
                      <button
                        className="svc-mini-btn stop"
                        onClick={() => motionAction(id, 'stop')}
                        disabled={d.status !== 'active' || !!busy[`motion:${id}:stop`]}
                        title="Stop detector"
                      >⏹</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Live Logs ──────────────────────────────────────────────────────── */}
      <div className="card">
        <div className="card-header-bar">
          <div className="card-header-title"><span>📋</span> Live Logs</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              className="log-search"
              type="text"
              placeholder="Search logs…"
              value={logSearch}
              onChange={e => setLogSearch(e.target.value)}
            />
            <select
              className="log-filter-select"
              value={logFilter}
              onChange={e => setLogFilter(e.target.value)}
            >
              <option value="all">All sources</option>
              <option value="watchdog">Watchdog</option>
              <option value="go2rtc">go2rtc</option>
              <option value="mediamtx">mediamtx</option>
            </select>
            <label className="log-autoscroll-toggle">
              <input type="checkbox" checked={autoScroll} onChange={e => setAutoScroll(e.target.checked)} />
              Auto-scroll
            </label>
            <button className="btn-secondary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={clearLogs}>
              🗑 Clear
            </button>
          </div>
        </div>

        <div className="log-pane" ref={logRef}>
          {filteredLogs.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', padding: '20px 16px', fontStyle: 'italic' }}>
              No log entries…
            </div>
          ) : (
            filteredLogs.map((l, i) => (
              <div key={i} className="log-row">
                <span className="log-time">{new Date(l.timestamp).toLocaleTimeString()}</span>
                <span className="log-source">[{l.source}]</span>
                <span className="log-level" style={{ color: LOG_COLORS[l.level] || '#8892a0' }}>
                  {l.level.toUpperCase()}
                </span>
                <span className="log-msg" style={{ color: l.level === 'error' ? '#ff4757' : 'var(--text-primary)' }}>
                  {l.message}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
