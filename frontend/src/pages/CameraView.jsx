import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getCameras } from '../api';
import { getStreamUrl, getSubstreamPreviewUrl, getBackendOrigin } from '../hooks/useStreamUrls';

// ── Info row ───────────────────────────────────────────────────────────────
function InfoRow({ label, value, mono }) {
  return (
    <tr style={{ borderBottom: '1px solid var(--border)' }}>
      <td style={{ padding: '9px 0', color: 'var(--text-muted)', fontSize: 12, width: 180, verticalAlign: 'top' }}>
        {label}
      </td>
      <td style={{
        padding: '9px 0', fontSize: 12,
        fontFamily: mono ? 'monospace' : 'inherit',
        color: 'var(--text-primary)', wordBreak: 'break-all',
      }}>
        {value ?? '—'}
      </td>
    </tr>
  );
}

// ── Stream frame with offline fallback ────────────────────────────────────
function StreamFrame({ src, title }) {
  const [offline, setOffline]   = useState(false);
  const [loading, setLoading]   = useState(true);
  const iframeRef               = useRef(null);

  // Reset when src changes
  useEffect(() => { setOffline(false); setLoading(true); }, [src]);

  // Timeout — if iframe doesn't fire load within 8s mark offline
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 8000);
    return () => clearTimeout(t);
  }, [src]);

  if (offline) return (
    <div style={{
      aspectRatio: '16/9', background: '#0d1117',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 10,
      color: '#4a5568',
    }}>
      <span style={{ fontSize: 48 }}>📡</span>
      <span style={{ fontSize: 14, fontWeight: 600 }}>Stream unavailable</span>
      <code style={{ fontSize: 11, color: '#374151', maxWidth: 320, textAlign: 'center', wordBreak: 'break-all' }}>{src}</code>
      <button
        onClick={() => { setOffline(false); setLoading(true); }}
        style={{
          marginTop: 8, padding: '6px 18px', borderRadius: 7,
          background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
          color: '#8892a0', cursor: 'pointer', fontSize: 13,
        }}
      >
        🔄 Retry
      </button>
    </div>
  );

  return (
    <div style={{ position: 'relative', background: '#000', aspectRatio: '16/9' }}>
      {loading && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          background: '#0d1117', gap: 12, color: '#4a5568', zIndex: 1,
        }}>
          <div className="spinner" style={{ width: 22, height: 22 }} />
          <span style={{ fontSize: 13 }}>Connecting to stream…</span>
        </div>
      )}
      <iframe
        ref={iframeRef}
        src={src}
        title={title}
        allow="autoplay"
        onLoad={() => setLoading(false)}
        onError={() => { setLoading(false); setOffline(true); }}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
      />
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────
export default function CameraView() {
  const { id } = useParams();
  const [camera, setCamera] = useState(null);

  const fetchCamera = useCallback(() => {
    getCameras().then(list => {
      const cam = list.find(c => c.id === id);
      if (cam) setCamera(cam);
    }).catch(() => {});
  }, [id]);

  useEffect(() => {
    fetchCamera();
    const iv = setInterval(fetchCamera, 8000);
    return () => clearInterval(iv);
  }, [fetchCamera]);

  const streamUrl    = getStreamUrl(camera || { id, type: 'h264' });
  const subStreamUrl = camera ? getSubstreamPreviewUrl(camera) : '';
  const backendOrigin= getBackendOrigin();

  const subEnabled = camera?.substream_enabled === 1 || camera?.substream_enabled === true;

  // Effective substream URL (derive if blank)
  const effectiveSubUrl = subEnabled
    ? (camera?.substream_url?.trim() || '(auto-derived)')
    : null;

  return (
    <>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">📷 {camera?.name || id}</h1>
          <p className="page-sub">
            <Link to="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>Dashboard</Link>
            {' / '}{camera?.name || id}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="badge badge-live">LIVE</span>
          {(camera?.motion_enabled === 1 || camera?.motion_enabled === true) && (
            <span className="badge" style={{ background: 'rgba(255,71,87,0.15)', color: '#ff4757', border: '1px solid #ff4757', borderRadius: 4, fontSize: 11, padding: '2px 7px', fontWeight: 600 }}>
              🏃 Motion
            </span>
          )}
          <Link to={`/playback/${id}`} className="btn btn-ghost">▶ Playback</Link>
        </div>
      </div>

      {/* ── Main live stream ─────────────────────────────────────────── */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            📡 Live — {camera?.name || id}
            <span style={{
              marginLeft: 10, fontSize: 11, fontWeight: 400,
              color: 'var(--text-muted)', fontFamily: 'monospace',
            }}>
              {camera?.type === 'h265' ? 'go2rtc · port 1984' : 'MediaMTX · port 8889'}
            </span>
          </div>
        </div>
        <StreamFrame src={streamUrl} title={camera?.name || id} />
      </div>

      {/* ── Substream preview (if enabled) ─────────────────────────── */}
      {subEnabled && subStreamUrl && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              📡 Substream Preview — {camera?.name}
              <span style={{ marginLeft: 10, fontSize: 11, fontWeight: 400, color: '#a78ef7', fontFamily: 'monospace' }}>
                {camera?.id}_sub · used for motion detection
              </span>
            </div>
          </div>
          <StreamFrame src={subStreamUrl} title={`${camera?.name} substream`} />
        </div>
      )}

      {/* ── Camera Info ──────────────────────────────────────────────── */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">ℹ️ Camera Info</div>
        </div>
        <div className="card-body">
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <InfoRow label="System ID"       value={camera?.id || id}               mono />
              <InfoRow label="Type"            value={camera?.type?.toUpperCase() || 'H264'} />
              <InfoRow label="Main Stream URL" value={camera?.url || '—'}             mono />
              {subEnabled && (
                <InfoRow label="Substream URL" value={effectiveSubUrl}               mono />
              )}
              <InfoRow label="Motion Detection"
                value={camera?.motion_enabled === 1 || camera?.motion_enabled === true ? '✅ Enabled' : '❌ Disabled'} />
              {(camera?.motion_enabled === 1 || camera?.motion_enabled === true) && (
                <InfoRow label="Motion Input"
                  value={subEnabled ? `${camera?.id}_sub (substream)` : `${camera?.id} (main stream)`}
                  mono />
              )}
              <InfoRow label="Telegram Alerts"
                value={camera?.telegram_enabled === 1 || camera?.telegram_enabled === true ? '✅ Enabled' : '❌ Disabled'} />
              <InfoRow label="Live Stream URL" value={streamUrl} mono />
              <InfoRow label="Recording"       value="Continuous — managed by MediaMTX" />
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Quick links ──────────────────────────────────────────────── */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">🔗 Quick Links</div>
        </div>
        <div className="card-body" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <a href={streamUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
            📺 Open Stream ↗
          </a>
          <a href={`${backendOrigin}:9997`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
            🎞️ MediaMTX API ↗
          </a>
          {camera?.type === 'h265' && (
            <a href={`${backendOrigin}:1984`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              📡 go2rtc UI ↗
            </a>
          )}
          <Link to={`/playback/${id}`} className="btn btn-ghost">
            ▶ Recordings
          </Link>
          <Link to="/motion" className="btn btn-ghost">
            🚨 Motion Clips
          </Link>
        </div>
      </div>
    </>
  );
}
