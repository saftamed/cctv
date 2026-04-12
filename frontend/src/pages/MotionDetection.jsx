import { useState, useEffect, useRef, useCallback } from 'react';
import { getCameras, getMotionClips, getMotionVideoUrl, getMotionDownloadUrl } from '../api';

function formatBytes(bytes) {
  if (!bytes) return '—';
  return bytes > 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${(bytes / 1024).toFixed(0)} KB`;
}

function formatTimestamp(raw) {
  // "2026-03-23T12-00-00-000Z"  →  "12:00:00"
  try {
    return raw.replace(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2}).*$/, '$2:$3:$4');
  } catch {
    return raw;
  }
}

export default function MotionDetection() {
  const [cameras, setCameras]           = useState([]);
  const [selectedCamera, setSelectedCamera] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [clips, setClips]               = useState([]);
  const [loading, setLoading]           = useState(false);
  const [currentClip, setCurrentClip]   = useState(null);
  const [viewMode, setViewMode]         = useState('grid'); // 'grid' | 'list'
  const videoRef = useRef(null);

  // Load cameras on mount
  useEffect(() => {
    getCameras().then(setCameras).catch(() => {});
  }, []);

  const loadClips = useCallback(() => {
    setLoading(true);
    const params = {};
    if (selectedCamera !== 'all') params.cameraId = selectedCamera;
    if (selectedDate)             params.date      = selectedDate;

    getMotionClips(params)
      .then((data) => {
        setClips(data.clips || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [selectedCamera, selectedDate]);

  useEffect(() => {
    loadClips();
  }, [loadClips]);

  // Auto-play when a clip is selected
  useEffect(() => {
    if (currentClip && videoRef.current) {
      videoRef.current.load();
      videoRef.current.play().catch(() => {});
    }
  }, [currentClip]);

  const cameraName = (id) =>
    cameras.find((c) => c.id === id)?.name || id;

  // Group clips by date for the list view
  const clipsByDate = clips.reduce((acc, clip) => {
    const key = clip.date;
    if (!acc[key]) acc[key] = [];
    acc[key].push(clip);
    return acc;
  }, {});

  const videoSrc = currentClip
    ? getMotionVideoUrl(currentClip.cameraId, currentClip.date, currentClip.file)
    : null;

  const downloadHref = currentClip
    ? getMotionDownloadUrl(currentClip.cameraId, currentClip.date, currentClip.file)
    : null;

  return (
    <>
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="page-header">
        <div>
          <h1 className="page-title">🚨 Motion Detection</h1>
          <p className="page-sub">Review all motion-triggered video clips</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setViewMode('grid')}
            title="Grid view"
          >
            ⊞ Grid
          </button>
          <button
            className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setViewMode('list')}
            title="List view"
          >
            ☰ List
          </button>
        </div>
      </div>

      {/* ── Filters ────────────────────────────────────────────────── */}
      <div className="card">
        <div
          className="card-body"
          style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}
        >
          {/* Camera filter */}
          <select
            className="select-input"
            value={selectedCamera}
            onChange={(e) => { setSelectedCamera(e.target.value); setCurrentClip(null); }}
          >
            <option value="all">All Cameras</option>
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.id})
              </option>
            ))}
          </select>

          {/* Date filter */}
          <input
            type="date"
            className="date-input"
            value={selectedDate}
            onChange={(e) => { setSelectedDate(e.target.value); setCurrentClip(null); }}
          />

          {selectedDate && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => { setSelectedDate(''); setCurrentClip(null); }}
            >
              ✕ Clear date
            </button>
          )}

          <button className="btn btn-ghost" onClick={loadClips} style={{ marginLeft: 'auto' }}>
            🔄 Refresh
          </button>

          {/* Stats badge */}
          <div
            style={{
              padding: '4px 12px',
              borderRadius: 'var(--radius-sm)',
              background: clips.length > 0 ? 'var(--danger-dim)' : 'var(--bg-raised)',
              color: clips.length > 0 ? 'var(--danger)' : 'var(--text-muted)',
              fontSize: 12,
              fontWeight: 600,
              border: `1px solid ${clips.length > 0 ? 'var(--danger)' : 'var(--border)'}`,
            }}
          >
            {clips.length} event{clips.length !== 1 ? 's' : ''}
          </div>
        </div>
      </div>

      {/* ── Main area: player + clip list ──────────────────────────── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: currentClip ? '1fr 340px' : '1fr',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* ── Left: Video Player ──────────────────────────────────── */}
        {currentClip && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Player */}
            <div className="card" style={{ overflow: 'hidden' }}>
              <div
                style={{
                  background: '#000',
                  position: 'relative',
                  borderRadius: 'var(--radius) var(--radius) 0 0',
                }}
              >
                {/* Motion badge */}
                <div
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: 12,
                    zIndex: 2,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: 'rgba(255,71,87,0.85)',
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '3px 8px',
                    borderRadius: 'var(--radius-sm)',
                    backdropFilter: 'blur(4px)',
                    letterSpacing: '0.5px',
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: '#fff',
                      display: 'inline-block',
                      animation: 'pulse-dot 1.2s infinite',
                    }}
                  />
                  MOTION EVENT
                </div>

                <video
                  ref={videoRef}
                  src={videoSrc}
                  controls
                  style={{ width: '100%', display: 'block', maxHeight: 480, background: '#000' }}
                />
              </div>

              {/* Player info bar */}
              <div
                className="card-body"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '12px 16px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>
                    📷 {cameraName(currentClip.cameraId)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    {currentClip.date} &nbsp;·&nbsp; {formatTimestamp(currentClip.timestamp)}{' '}
                    &nbsp;·&nbsp; {formatBytes(currentClip.sizeBytes)}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <a
                    href={downloadHref}
                    download
                    className="btn btn-success"
                    target="_blank"
                    rel="noreferrer"
                  >
                    ⬇ Download
                  </a>
                  <button
                    className="btn btn-ghost"
                    onClick={() => setCurrentClip(null)}
                  >
                    ✕ Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Right / Full: Clip Browser ──────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {loading ? (
            <div className="card">
              <div className="flex-center" style={{ padding: 60 }}>
                <div className="spinner" />
              </div>
            </div>
          ) : clips.length === 0 ? (
            <div className="card">
              <div className="empty-state" style={{ padding: 60 }}>
                <span className="empty-state-icon">🎯</span>
                <div className="empty-state-text">No motion events found</div>
                <div
                  style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}
                >
                  Try changing the camera or date filter
                </div>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            /* ── GRID VIEW ───────────────────────────────── */
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                gap: 12,
              }}
            >
              {clips.map((clip) => {
                const isActive =
                  currentClip?.file === clip.file &&
                  currentClip?.cameraId === clip.cameraId;
                return (
                  <div
                    key={`${clip.cameraId}-${clip.date}-${clip.file}`}
                    onClick={() => setCurrentClip(clip)}
                    style={{
                      background: isActive ? 'var(--accent-dim)' : 'var(--bg-surface)',
                      border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                      borderRadius: 'var(--radius)',
                      padding: '12px',
                      cursor: 'pointer',
                      transition: 'var(--transition)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) e.currentTarget.style.borderColor = 'var(--border-bright)';
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) e.currentTarget.style.borderColor = 'var(--border)';
                    }}
                  >
                    {/* Thumbnail placeholder */}
                    <div
                      style={{
                        width: '100%',
                        paddingBottom: '56.25%',
                        position: 'relative',
                        background: '#0d1117',
                        borderRadius: 'var(--radius-sm)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <span style={{ fontSize: 28 }}>🎬</span>
                      </div>

                      {/* Motion tag */}
                      <div
                        style={{
                          position: 'absolute',
                          top: 6,
                          left: 6,
                          background: 'rgba(255,71,87,0.85)',
                          color: '#fff',
                          fontSize: 9,
                          fontWeight: 700,
                          padding: '2px 5px',
                          borderRadius: 3,
                          letterSpacing: '0.4px',
                        }}
                      >
                        MOTION
                      </div>

                      {/* Play overlay */}
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: 0,
                          background: 'rgba(0,198,255,0.15)',
                          transition: 'var(--transition)',
                        }}
                        className="clip-play-overlay"
                      >
                        <span style={{ fontSize: 32 }}>▶</span>
                      </div>
                    </div>

                    {/* Clip info */}
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: isActive ? 'var(--accent)' : 'var(--text-primary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        📷 {cameraName(clip.cameraId)}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {clip.date}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        🕐 {formatTimestamp(clip.timestamp)}
                      </div>
                    </div>

                    {/* Actions */}
                    <div
                      style={{ display: 'flex', gap: 6, marginTop: 'auto' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ flex: 1, fontSize: 11 }}
                        onClick={() => setCurrentClip(clip)}
                      >
                        ▶ Play
                      </button>
                      <a
                        href={getMotionDownloadUrl(clip.cameraId, clip.date, clip.file)}
                        download
                        className="btn btn-ghost btn-sm"
                        title="Download"
                        style={{ fontSize: 11 }}
                      >
                        ⬇
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* ── LIST VIEW ───────────────────────────────── */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {Object.entries(clipsByDate).map(([date, dateClips]) => (
                <div key={date} className="card">
                  {/* Date header */}
                  <div
                    className="card-header"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                  >
                    <div className="card-title">
                      📅 {date}
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        color: 'var(--danger)',
                        background: 'var(--danger-dim)',
                        border: '1px solid var(--danger)',
                        borderRadius: 4,
                        padding: '2px 8px',
                        fontWeight: 600,
                      }}
                    >
                      {dateClips.length} event{dateClips.length !== 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="card-body" style={{ padding: '8px 10px' }}>
                    <div className="segments-list">
                      {dateClips.map((clip) => {
                        const isActive =
                          currentClip?.file === clip.file &&
                          currentClip?.cameraId === clip.cameraId;
                        return (
                          <div
                            key={`${clip.cameraId}-${clip.file}`}
                            className={`segment-item${isActive ? ' active' : ''}`}
                            onClick={() => setCurrentClip(clip)}
                          >
                            {/* Red motion dot */}
                            <span
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                background: 'var(--danger)',
                                flexShrink: 0,
                                marginRight: 4,
                                boxShadow: '0 0 6px var(--danger)',
                              }}
                            />

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 8,
                                  flexWrap: 'wrap',
                                }}
                              >
                                <span className="segment-time">
                                  🕐 {formatTimestamp(clip.timestamp)}
                                </span>
                                <span
                                  style={{
                                    fontSize: 11,
                                    color: 'var(--text-secondary)',
                                    background: 'var(--bg-raised)',
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                  }}
                                >
                                  📷 {cameraName(clip.cameraId)}
                                </span>
                              </div>
                              <div className="segment-size">{formatBytes(clip.sizeBytes)}</div>
                            </div>

                            <div className="segment-actions" onClick={(e) => e.stopPropagation()}>
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => setCurrentClip(clip)}
                                title="Play"
                              >
                                ▶
                              </button>
                              <a
                                href={getMotionDownloadUrl(clip.cameraId, clip.date, clip.file)}
                                download
                                className="btn btn-ghost btn-sm"
                                title="Download"
                                onClick={(e) => e.stopPropagation()}
                              >
                                ⬇
                              </a>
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

      {/* ── Pulse animation for the "MOTION EVENT" badge ─────────── */}
      <style>{`
        @keyframes pulse-dot {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(0.7); }
        }
        .clip-play-overlay { opacity: 0 !important; }
        div:hover > .clip-play-overlay { opacity: 1 !important; }
      `}</style>
    </>
  );
}
