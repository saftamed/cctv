import { Link }                    from 'react-router-dom';
import { useState, useEffect, useRef, useCallback } from 'react';
import { getStreamUrl }            from '../hooks/useStreamUrls';

// ── Aspect ratio options ───────────────────────────────────────────────────
const RATIOS = [
  { key: '16/9',  label: '16:9'  },
  { key: '4/3',   label: '4:3'   },
  { key: '21/9',  label: '21:9'  },
  { key: '1/1',   label: '1:1'   },
  { key: '9/16',  label: '9:16'  },
];

function getRatio(cameraId) {
  return localStorage.getItem(`ar_${cameraId}`) || '16/9';
}
function setRatio(cameraId, ratio) {
  localStorage.setItem(`ar_${cameraId}`, ratio);
}

// ── Fullscreen helpers ─────────────────────────────────────────────────────
function requestFs(el) {
  if (el.requestFullscreen)            return el.requestFullscreen();
  if (el.webkitRequestFullscreen)      return el.webkitRequestFullscreen();
  if (el.mozRequestFullScreen)         return el.mozRequestFullScreen();
  if (el.msRequestFullscreen)          return el.msRequestFullscreen();
}
function exitFs() {
  if (document.exitFullscreen)         return document.exitFullscreen();
  if (document.webkitExitFullscreen)   return document.webkitExitFullscreen();
  if (document.mozCancelFullScreen)    return document.mozCancelFullScreen();
  if (document.msExitFullscreen)       return document.msExitFullscreen();
}
function fsElement() {
  return document.fullscreenElement
    || document.webkitFullscreenElement
    || document.mozFullScreenElement
    || document.msFullscreenElement
    || null;
}

export default function CameraCard({ camera }) {
  const [offline,   setOffline]   = useState(false);
  const [loading,   setLoading]   = useState(true);
  const [ratio,     setRatioState]= useState(() => getRatio(camera.id));
  const [isFs,      setIsFs]      = useState(false);
  const [showMenu,  setShowMenu]  = useState(false);
  const [hovered,   setHovered]   = useState(false);

  const wrapRef   = useRef(null);   // the stream wrapper div — fullscreen target
  const menuRef   = useRef(null);

  const streamUrl = getStreamUrl(camera);

  // Reset on camera/url change
  useEffect(() => { setOffline(false); setLoading(true); }, [camera.id, streamUrl]);

  // Loading timeout
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 8000);
    return () => clearTimeout(t);
  }, [streamUrl]);

  // Track fullscreen changes (user may press Esc)
  useEffect(() => {
    const handler = () => setIsFs(!!fsElement());
    document.addEventListener('fullscreenchange',       handler);
    document.addEventListener('webkitfullscreenchange', handler);
    document.addEventListener('mozfullscreenchange',    handler);
    return () => {
      document.removeEventListener('fullscreenchange',       handler);
      document.removeEventListener('webkitfullscreenchange', handler);
      document.removeEventListener('mozfullscreenchange',    handler);
    };
  }, []);

  // Close ratio menu when clicking outside
  useEffect(() => {
    if (!showMenu) return;
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setShowMenu(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showMenu]);

  const toggleFs = useCallback(() => {
    if (!isFs) requestFs(wrapRef.current);
    else       exitFs();
  }, [isFs]);

  const changeRatio = (r) => {
    setRatio(camera.id, r);
    setRatioState(r);
    setShowMenu(false);
  };

  const motionOn = camera.motion_enabled === 1 || camera.motion_enabled === true;
  const currentRatioLabel = RATIOS.find(r => r.key === ratio)?.label || '16:9';

  return (
    <div className="camera-card">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="camera-card-header">
        <div className="camera-card-name">
          <span>📷</span>
          {camera.name}
        </div>
        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
          {motionOn && (
            <span style={{
              fontSize: 9, fontWeight: 700, padding: '2px 5px', borderRadius: 3,
              background: 'rgba(255,71,87,0.15)', color: '#ff4757',
              border: '1px solid rgba(255,71,87,0.35)',
            }}>🏃</span>
          )}
          <span className="badge badge-live">LIVE</span>

          {/* Aspect ratio picker */}
          <div ref={menuRef} style={{ position: 'relative' }}>
            <button
              title="Change aspect ratio"
              onClick={() => setShowMenu(v => !v)}
              style={{
                background: showMenu ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 5, padding: '2px 7px',
                color: '#64748b', fontSize: 10, fontWeight: 700,
                cursor: 'pointer', letterSpacing: '0.03em',
                transition: 'background .15s',
              }}
            >
              {currentRatioLabel}
            </button>
            {showMenu && (
              <div style={{
                position: 'absolute', top: '110%', right: 0, zIndex: 50,
                background: 'var(--bg-surface, #1a1f2e)',
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 8, padding: '4px',
                boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                minWidth: 80,
              }}>
                {RATIOS.map(r => (
                  <button
                    key={r.key}
                    onClick={() => changeRatio(r.key)}
                    style={{
                      display: 'block', width: '100%', textAlign: 'left',
                      padding: '6px 12px', fontSize: 12, fontWeight: 600,
                      borderRadius: 5, border: 'none', cursor: 'pointer',
                      background: ratio === r.key ? 'rgba(0,198,255,0.12)' : 'transparent',
                      color: ratio === r.key ? '#00c6ff' : '#8892a0',
                    }}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Fullscreen button */}
          <button
            title={isFs ? 'Exit fullscreen' : 'Fullscreen'}
            onClick={toggleFs}
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 5, padding: '2px 6px',
              color: '#64748b', fontSize: 13,
              cursor: 'pointer', lineHeight: 1,
              transition: 'color .15s, background .15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.color = '#e2e8f0'; e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = '#64748b'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
          >
            {isFs ? '✕' : '⛶'}
          </button>
        </div>
      </div>

      {/* ── Stream wrapper ─────────────────────────────────────────── */}
      <div
        ref={wrapRef}
        data-stream-wrap
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: 'relative',
          width: '100%',
          background: '#000',
          // Use the per-camera ratio normally; in fullscreen fill the screen
          aspectRatio: isFs ? 'unset' : ratio,
          height:      isFs ? '100vh' : 'auto',
          overflow: 'hidden',
        }}
      >
        {/* Loading overlay */}
        {loading && !offline && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 3,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: '#0d1117', gap: 8, color: '#4a5568',
          }}>
            <div className="spinner" style={{ width: 18, height: 18 }} />
            <span style={{ fontSize: 12 }}>Connecting…</span>
          </div>
        )}

        {/* Offline overlay */}
        {offline ? (
          <div className="stream-overlay">
            <span className="stream-overlay-icon">📡</span>
            <span style={{ fontSize: 13 }}>Stream unavailable</span>
            <button
              onClick={() => { setOffline(false); setLoading(true); }}
              style={{
                marginTop: 6, padding: '5px 16px', borderRadius: 7, fontSize: 12,
                background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)',
                color: '#8892a0', cursor: 'pointer',
              }}
            >🔄 Retry</button>
          </div>
        ) : (
          <iframe
            src={streamUrl}
            title={camera.name}
            allow="autoplay"
            onLoad={() => setLoading(false)}
            onError={() => { setLoading(false); setOffline(true); }}
            style={{
              width: '100%', height: '100%',
              border: 'none', display: 'block',
            }}
          />
        )}

        {/* Fullscreen hover controls */}
        {isFs && (hovered || true) && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 16px',
            background: 'linear-gradient(to bottom, rgba(0,0,0,0.7) 0%, transparent 100%)',
            zIndex: 10,
            opacity: hovered ? 1 : 0,
            transition: 'opacity .2s',
          }}>
            {/* Camera name */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 14 }}>📷</span>
              <span style={{ fontWeight: 700, fontSize: 15, color: '#fff' }}>{camera.name}</span>
              <span className="badge badge-live" style={{ fontSize: 10 }}>LIVE</span>
            </div>
            {/* Fullscreen exit */}
            <button
              onClick={exitFs}
              title="Exit fullscreen (Esc)"
              style={{
                background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: 8, padding: '6px 14px',
                color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              ✕ Exit fullscreen
            </button>
          </div>
        )}

        {/* Fullscreen bottom info bar */}
        {isFs && (
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '10px 16px',
            background: 'linear-gradient(to top, rgba(0,0,0,0.65) 0%, transparent 100%)',
            zIndex: 10,
            opacity: hovered ? 1 : 0,
            transition: 'opacity .2s',
          }}>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', fontFamily: 'monospace' }}>
              {streamUrl}
            </span>
            <span style={{ marginLeft: 'auto', fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>
              Press Esc to exit
            </span>
          </div>
        )}
      </div>

      {/* ── Footer (hidden in fullscreen) ──────────────────────────── */}
      {!isFs && (
        <div className="camera-card-footer">
          <Link to={`/camera/${camera.id}`} className="btn btn-ghost btn-sm">
            Expand ↗
          </Link>
          <Link to={`/playback/${camera.id}`} className="btn btn-ghost btn-sm">
            ▶ Playback
          </Link>
          <span style={{
            marginLeft: 'auto', fontSize: 10, color: '#374151',
            fontFamily: 'monospace',
          }}>
            {camera.type?.toUpperCase() || 'H264'}
          </span>
        </div>
      )}
    </div>
  );
}
