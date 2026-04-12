import { useState, useEffect, useRef, useCallback } from 'react';
import { getCameras, updateCamera, getMotionClips, getMotionVideoUrl, getMotionDownloadUrl } from '../api';

// ── Helpers ────────────────────────────────────────────────────────────────
function formatBytes(bytes) {
  if (!bytes) return '—';
  return bytes > 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${(bytes / 1024).toFixed(0)} KB`;
}

function formatTimestamp(raw) {
  try {
    return raw.replace(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2}).*$/, '$2:$3:$4');
  } catch { return raw; }
}

function isInWindow(from, to) {
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const [fh, fm] = (from || '00:00').split(':').map(Number);
  const [th, tm] = (to   || '23:59').split(':').map(Number);
  const f = fh * 60 + fm, t = th * 60 + tm;
  if (f <= t) return cur >= f && cur <= t;
  return cur >= f || cur <= t;
}

// ── Label ──────────────────────────────────────────────────────────────────
function Label({ children, color }) {
  return (
    <div style={{
      fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
      textTransform: 'uppercase', color: color || 'var(--text-muted)',
      marginBottom: 5,
    }}>
      {children}
    </div>
  );
}

// ── Per-camera settings card ───────────────────────────────────────────────
function CameraSettingsCard({ cam, onSaved, notifyParent }) {
  const motionOn = cam.motion_enabled === 1 || cam.motion_enabled === true;

  const [form, setForm] = useState({
    motion_schedule_enabled: cam.motion_schedule_enabled ? true : false,
    motion_time_from:        cam.motion_time_from        || '00:00',
    motion_time_to:          cam.motion_time_to          || '23:59',
    motion_clip_duration:    cam.motion_clip_duration    != null ? cam.motion_clip_duration : 10,
    motion_scene_threshold:  cam.motion_scene_threshold  != null ? cam.motion_scene_threshold : 0.1,
  });
  const [saving, setSaving] = useState(false);

  // Re-sync when parent reloads cameras
  useEffect(() => {
    setForm({
      motion_schedule_enabled: cam.motion_schedule_enabled ? true : false,
      motion_time_from:        cam.motion_time_from        || '00:00',
      motion_time_to:          cam.motion_time_to          || '23:59',
      motion_clip_duration:    cam.motion_clip_duration    != null ? cam.motion_clip_duration : 10,
      motion_scene_threshold:  cam.motion_scene_threshold  != null ? cam.motion_scene_threshold : 0.1,
    });
  }, [cam]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateCamera(cam.id, { ...cam, ...form });
      notifyParent(`✅ Saved settings for ${cam.name}`);
      onSaved?.();
    } catch {
      notifyParent(`⚠️ Failed to save ${cam.name}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const schedOn = !!form.motion_schedule_enabled;
  const inWin   = schedOn && isInWindow(form.motion_time_from, form.motion_time_to);

  const inputStyle = {
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid var(--border)',
    borderRadius: 7, color: 'var(--text-primary)',
    fontSize: 13, outline: 'none',
    padding: '7px 10px',
    fontFamily: 'monospace',
    width: '100%',
  };

  const thresholdPct = Math.round(form.motion_scene_threshold * 100);

  return (
    <div style={{
      border: `1px solid ${motionOn ? 'rgba(46,213,115,0.2)' : 'var(--border)'}`,
      borderRadius: 10,
      background: motionOn ? 'rgba(46,213,115,0.03)' : 'rgba(255,255,255,0.02)',
      overflow: 'hidden',
    }}>
      {/* Card top bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '10px 14px',
        borderBottom: '1px solid var(--border)',
        background: 'rgba(0,0,0,0.15)',
      }}>
        <span style={{ fontSize: 16 }}>📷</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{cam.name}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'monospace' }}>{cam.id}</div>
        </div>
        {/* Status badges */}
        <div style={{ display: 'flex', gap: 6 }}>
          <span style={{
            fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99,
            background: motionOn ? 'rgba(46,213,115,0.15)' : 'rgba(136,146,160,0.1)',
            color: motionOn ? '#2ed573' : '#8892a0',
            border: `1px solid ${motionOn ? 'rgba(46,213,115,0.3)' : 'rgba(136,146,160,0.15)'}`,
          }}>
            {motionOn ? '● Active' : '○ Inactive'}
          </span>
          {schedOn && (
            <span style={{
              fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99,
              background: inWin ? 'rgba(0,198,255,0.1)' : 'rgba(255,165,2,0.1)',
              color: inWin ? '#00c6ff' : '#ffa502',
              border: `1px solid ${inWin ? 'rgba(0,198,255,0.2)' : 'rgba(255,165,2,0.2)'}`,
            }}>
              {inWin ? '🟢 In Window' : '🟡 Outside Window'}
            </span>
          )}
        </div>
      </div>

      {/* Settings grid */}
      <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Row 1 — Threshold + Clip Duration */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

          {/* Scene threshold */}
          <div>
            <Label color="#ffa502">Scene Threshold</Label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="range"
                  min={1} max={100}
                  value={thresholdPct}
                  disabled={!motionOn}
                  onChange={e => set('motion_scene_threshold', Number(e.target.value) / 100)}
                  style={{ flex: 1, accentColor: '#ffa502' }}
                />
                <span style={{
                  fontSize: 13, fontWeight: 700, fontFamily: 'monospace',
                  color: '#ffa502', minWidth: 38, textAlign: 'right',
                }}>
                  {thresholdPct}%
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                {thresholdPct < 5
                  ? '⚠️ Very sensitive — many false alerts'
                  : thresholdPct < 15
                  ? '✅ Recommended for indoor cameras'
                  : thresholdPct < 30
                  ? '👍 Good for outdoor or busy scenes'
                  : '🔕 High — only major movement triggers'}
              </div>
            </div>
          </div>

          {/* Clip duration */}
          <div>
            <Label color="#00c6ff">Clip Duration</Label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="number"
                min={3} max={300}
                value={form.motion_clip_duration}
                disabled={!motionOn}
                onChange={e => set('motion_clip_duration', Number(e.target.value))}
                style={{ ...inputStyle, width: 80, textAlign: 'center' }}
              />
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>seconds</span>
              <span style={{
                fontSize: 11, color: 'var(--text-muted)',
                fontFamily: 'monospace', marginLeft: 4,
              }}>
                ({Math.floor(form.motion_clip_duration / 60)}m {form.motion_clip_duration % 60}s)
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5, lineHeight: 1.4 }}>
              Length of MP4 clip saved when motion triggers. Recorded from the main stream.
            </div>
          </div>
        </div>

        {/* Row 2 — Schedule */}
        <div style={{
          background: schedOn ? 'rgba(0,198,255,0.05)' : 'rgba(255,255,255,0.02)',
          border: `1px solid ${schedOn ? 'rgba(0,198,255,0.18)' : 'rgba(255,255,255,0.06)'}`,
          borderRadius: 8, padding: '12px 14px',
          display: 'flex', flexDirection: 'column', gap: 12,
          transition: 'background .2s, border-color .2s',
        }}>
          {/* Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: motionOn ? 'pointer' : 'default' }}>
              <input
                type="checkbox"
                checked={schedOn}
                disabled={!motionOn}
                onChange={e => set('motion_schedule_enabled', e.target.checked)}
                style={{ width: 15, height: 15, accentColor: '#00c6ff' }}
              />
              <span style={{ fontWeight: 600, fontSize: 13, color: schedOn ? '#00c6ff' : 'var(--text-muted)' }}>
                ⏰ Recording Schedule
              </span>
            </label>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {schedOn ? 'Motion only records inside the time window' : 'Records 24/7 (no time restriction)'}
            </span>
          </div>

          {/* Time pickers — always rendered, greyed when off */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, opacity: (schedOn && motionOn) ? 1 : 0.4, transition: 'opacity .2s' }}>
            <div>
              <Label color="#00c6ff">From</Label>
              <input
                type="time"
                value={form.motion_time_from}
                disabled={!schedOn || !motionOn}
                onChange={e => set('motion_time_from', e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <Label color="#00c6ff">To</Label>
              <input
                type="time"
                value={form.motion_time_to}
                disabled={!schedOn || !motionOn}
                onChange={e => set('motion_time_to', e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>

          {/* Overnight hint */}
          {schedOn && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {form.motion_time_from > form.motion_time_to
                ? `🌙 Overnight window: ${form.motion_time_from} → midnight → ${form.motion_time_to}`
                : `☀️ Daytime window: ${form.motion_time_from} → ${form.motion_time_to}`
              }
              {' '}&nbsp;
              {inWin
                ? <span style={{ color: '#2ed573', fontWeight: 600 }}>● Currently INSIDE window</span>
                : <span style={{ color: '#ffa502', fontWeight: 600 }}>○ Currently OUTSIDE window</span>
              }
            </div>
          )}
        </div>

        {/* Save */}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={handleSave}
            disabled={saving || !motionOn}
            className="btn-primary"
            style={{ padding: '7px 20px', fontSize: 13 }}
            title={!motionOn ? 'Enable motion detection on this camera first (Manage Cameras)' : ''}
          >
            {saving ? '⏳ Saving…' : '💾 Save'}
          </button>
        </div>

        {!motionOn && (
          <div style={{
            fontSize: 12, color: '#4a5568', textAlign: 'center',
            padding: '6px 0', borderTop: '1px solid var(--border)',
            marginTop: -6,
          }}>
            Motion detection is disabled for this camera — enable it in{' '}
            <a href="/cameras" style={{ color: '#00c6ff', textDecoration: 'none' }}>Manage Cameras</a>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Motion Settings Panel ──────────────────────────────────────────────────
function MotionSettingsPanel({ cameras, onSaved }) {
  const [open, setOpen]   = useState(true);  // open by default so settings are visible
  const [notif, setNotif] = useState(null);

  const notifyParent = (msg, type = 'success') => {
    setNotif({ msg, type });
    setTimeout(() => setNotif(null), 3000);
  };

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      {/* Header */}
      <div
        className="card-header-bar"
        onClick={() => setOpen(v => !v)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <div className="card-header-title">
          <span>⚙️</span> Motion Detection Settings
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Threshold · Clip duration · Recording schedule
          </span>
          <span style={{
            fontSize: 18, color: 'var(--text-muted)',
            transition: 'transform .2s',
            transform: open ? 'rotate(180deg)' : 'none',
          }}>▾</span>
        </div>
      </div>

      {/* Notification toast */}
      {notif && (
        <div className={`alert ${notif.type === 'error' ? 'alert-error' : 'alert-success'}`}
          style={{ margin: '8px 16px 0' }}>
          {notif.msg}
        </div>
      )}

      {/* Camera cards */}
      {open && (
        <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {cameras.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: 0 }}>
              No cameras configured yet.
            </p>
          ) : (
            cameras.map(cam => (
              <CameraSettingsCard
                key={cam.id}
                cam={cam}
                onSaved={onSaved}
                notifyParent={notifyParent}
              />
            ))
          )}

          {/* Legend */}
          <div style={{
            marginTop: 4, padding: '10px 14px',
            background: 'rgba(74,85,104,0.08)', borderRadius: 8,
            fontSize: 12, color: 'var(--text-muted)',
            display: 'flex', gap: 20, flexWrap: 'wrap', lineHeight: 1.6,
          }}>
            <span>🎯 <strong>Threshold</strong>: how much the scene must change to trigger motion (lower = more sensitive)</span>
            <span>🎬 <strong>Clip Duration</strong>: length of the recorded MP4 (always from main stream for full quality)</span>
            <span>⏰ <strong>Schedule</strong>: restrict detection to a time window; supports overnight windows</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────
export default function MotionDetection() {
  const [cameras, setCameras]               = useState([]);
  const [selectedCamera, setSelectedCamera] = useState('all');
  const [selectedDate, setSelectedDate]     = useState('');
  const [clips, setClips]                   = useState([]);
  const [loading, setLoading]               = useState(false);
  const [currentClip, setCurrentClip]       = useState(null);
  const [viewMode, setViewMode]             = useState('grid');
  const videoRef = useRef(null);

  const loadCameras = useCallback(() => {
    getCameras().then(setCameras).catch(() => {});
  }, []);

  useEffect(() => { loadCameras(); }, [loadCameras]);

  const loadClips = useCallback(() => {
    setLoading(true);
    const params = {};
    if (selectedCamera !== 'all') params.cameraId = selectedCamera;
    if (selectedDate)             params.date      = selectedDate;
    getMotionClips(params)
      .then(data => { setClips(data.clips || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [selectedCamera, selectedDate]);

  useEffect(() => { loadClips(); }, [loadClips]);

  useEffect(() => {
    if (currentClip && videoRef.current) {
      videoRef.current.load();
      videoRef.current.play().catch(() => {});
    }
  }, [currentClip]);

  const cameraName = id => cameras.find(c => c.id === id)?.name || id;

  const clipsByDate = clips.reduce((acc, clip) => {
    if (!acc[clip.date]) acc[clip.date] = [];
    acc[clip.date].push(clip);
    return acc;
  }, {});

  const videoSrc     = currentClip ? getMotionVideoUrl(currentClip.cameraId, currentClip.date, currentClip.file) : null;
  const downloadHref = currentClip ? getMotionDownloadUrl(currentClip.cameraId, currentClip.date, currentClip.file) : null;

  return (
    <>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">🚨 Motion Detection</h1>
          <p className="page-sub">Settings · recorded clips · schedule per camera</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setViewMode('grid')}>⊞ Grid</button>
          <button className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setViewMode('list')}>☰ List</button>
        </div>
      </div>

      {/* Motion Settings Panel — open by default */}
      <MotionSettingsPanel cameras={cameras} onSaved={loadCameras} />

      {/* Filters */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-body" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="select-input" value={selectedCamera}
            onChange={e => { setSelectedCamera(e.target.value); setCurrentClip(null); }}>
            <option value="all">All Cameras</option>
            {cameras.map(c => <option key={c.id} value={c.id}>{c.name} ({c.id})</option>)}
          </select>

          <input type="date" className="date-input" value={selectedDate}
            onChange={e => { setSelectedDate(e.target.value); setCurrentClip(null); }} />

          {selectedDate && (
            <button className="btn btn-ghost btn-sm" onClick={() => { setSelectedDate(''); setCurrentClip(null); }}>
              ✕ Clear date
            </button>
          )}

          <button className="btn btn-ghost" onClick={loadClips} style={{ marginLeft: 'auto' }}>🔄 Refresh</button>

          <div style={{
            padding: '4px 12px', borderRadius: 'var(--radius-sm)',
            background: clips.length > 0 ? 'var(--danger-dim)' : 'var(--bg-raised)',
            color: clips.length > 0 ? 'var(--danger)' : 'var(--text-muted)',
            fontSize: 12, fontWeight: 600,
            border: `1px solid ${clips.length > 0 ? 'var(--danger)' : 'var(--border)'}`,
          }}>
            {clips.length} event{clips.length !== 1 ? 's' : ''}
          </div>
        </div>
      </div>

      {/* Clip browser + player */}
      <div style={{ display: 'grid', gridTemplateColumns: currentClip ? '1fr 340px' : '1fr', gap: 16, alignItems: 'start' }}>

        {/* Player */}
        {currentClip && (
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ background: '#000', position: 'relative', borderRadius: 'var(--radius) var(--radius) 0 0' }}>
              <div style={{
                position: 'absolute', top: 12, left: 12, zIndex: 2,
                display: 'flex', alignItems: 'center', gap: 6,
                background: 'rgba(255,71,87,0.85)', color: '#fff',
                fontSize: 11, fontWeight: 700, padding: '3px 8px',
                borderRadius: 'var(--radius-sm)', letterSpacing: '0.5px',
              }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#fff', display: 'inline-block', animation: 'pulse 1.2s infinite' }} />
                MOTION EVENT
              </div>
              <video ref={videoRef} src={videoSrc} controls
                style={{ width: '100%', display: 'block', maxHeight: 480, background: '#000' }} />
            </div>
            <div className="card-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '12px 16px' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>📷 {cameraName(currentClip.cameraId)}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  {currentClip.date} · {formatTimestamp(currentClip.timestamp)} · {formatBytes(currentClip.sizeBytes)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <a href={downloadHref} download className="btn btn-success" target="_blank" rel="noreferrer">⬇ Download</a>
                <button className="btn btn-ghost" onClick={() => setCurrentClip(null)}>✕ Close</button>
              </div>
            </div>
          </div>
        )}

        {/* Clip browser */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {loading ? (
            <div className="card"><div className="flex-center" style={{ padding: 60 }}><div className="spinner" /></div></div>
          ) : clips.length === 0 ? (
            <div className="card">
              <div className="empty-state" style={{ padding: 60 }}>
                <span className="empty-state-icon">🎯</span>
                <div className="empty-state-text">No motion events found</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>Try changing the camera or date filter</div>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
              {clips.map(clip => {
                const isActive = currentClip?.file === clip.file && currentClip?.cameraId === clip.cameraId;
                return (
                  <div key={`${clip.cameraId}-${clip.date}-${clip.file}`} onClick={() => setCurrentClip(clip)}
                    style={{
                      background: isActive ? 'var(--accent-dim)' : 'var(--bg-surface)',
                      border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                      borderRadius: 'var(--radius)', padding: 12, cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', gap: 8,
                      transition: 'border-color .15s',
                    }}
                  >
                    <div style={{ width: '100%', paddingBottom: '56.25%', position: 'relative', background: '#0d1117', borderRadius: 'var(--radius-sm)' }}>
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ fontSize: 28 }}>🎬</span>
                      </div>
                      <div style={{ position: 'absolute', top: 6, left: 6, background: 'rgba(255,71,87,0.85)', color: '#fff', fontSize: 9, fontWeight: 700, padding: '2px 5px', borderRadius: 3 }}>
                        MOTION
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: isActive ? 'var(--accent)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        📷 {cameraName(clip.cameraId)}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{clip.date}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>🕐 {formatTimestamp(clip.timestamp)}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }} onClick={e => e.stopPropagation()}>
                      <button className="btn btn-ghost btn-sm" style={{ flex: 1, fontSize: 11 }} onClick={() => setCurrentClip(clip)}>▶ Play</button>
                      <a href={getMotionDownloadUrl(clip.cameraId, clip.date, clip.file)} download className="btn btn-ghost btn-sm" style={{ fontSize: 11 }}>⬇</a>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {Object.entries(clipsByDate).map(([date, dateClips]) => (
                <div key={date} className="card">
                  <div className="card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div className="card-title">📅 {date}</div>
                    <span style={{ fontSize: 11, color: 'var(--danger)', background: 'var(--danger-dim)', border: '1px solid var(--danger)', borderRadius: 4, padding: '2px 8px', fontWeight: 600 }}>
                      {dateClips.length} event{dateClips.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="card-body" style={{ padding: '8px 10px' }}>
                    <div className="segments-list">
                      {dateClips.map(clip => {
                        const isActive = currentClip?.file === clip.file && currentClip?.cameraId === clip.cameraId;
                        return (
                          <div key={`${clip.cameraId}-${clip.file}`}
                            className={`segment-item${isActive ? ' active' : ''}`}
                            onClick={() => setCurrentClip(clip)}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--danger)', flexShrink: 0, marginRight: 4, boxShadow: '0 0 6px var(--danger)' }} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span className="segment-time">🕐 {formatTimestamp(clip.timestamp)}</span>
                                <span style={{ fontSize: 11, color: 'var(--text-secondary)', background: 'var(--bg-raised)', padding: '1px 6px', borderRadius: 4 }}>
                                  📷 {cameraName(clip.cameraId)}
                                </span>
                              </div>
                              <div className="segment-size">{formatBytes(clip.sizeBytes)}</div>
                            </div>
                            <div className="segment-actions" onClick={e => e.stopPropagation()}>
                              <button className="btn btn-ghost btn-sm" onClick={() => setCurrentClip(clip)}>▶</button>
                              <a href={getMotionDownloadUrl(clip.cameraId, clip.date, clip.file)} download className="btn btn-ghost btn-sm" onClick={e => e.stopPropagation()}>⬇</a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
