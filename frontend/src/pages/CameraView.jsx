import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getCameras, startRecording, stopRecording } from '../api';

export default function CameraView() {
  const { id } = useParams();
  const [camera, setCamera] = useState(null);
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const fetchCamera = useCallback(() => {
    getCameras().then((list) => {
      const cam = list.find((c) => c.id === id);
      if (cam) {
        setCamera(cam);
        setRecording(cam.recording);
      }
    });
  }, [id]);

  useEffect(() => {
    fetchCamera();
    const interval = setInterval(fetchCamera, 5000);
    return () => clearInterval(interval);
  }, [fetchCamera]);

  const handleStart = async () => {
    setLoading(true);
    try {
      await startRecording(id);
      setRecording(true);
      setStatusMsg('✅ Recording started');
    } catch (e) {
      setStatusMsg('❌ Failed: ' + (e.response?.data?.error || e.message));
    } finally {
      setLoading(false);
      setTimeout(() => setStatusMsg(''), 4000);
    }
  };

  const handleStop = async () => {
    setLoading(true);
    try {
      await stopRecording(id);
      setRecording(false);
      setStatusMsg('■ Recording stopped');
    } catch (e) {
      setStatusMsg('❌ Failed: ' + (e.response?.data?.error || e.message));
    } finally {
      setLoading(false);
      setTimeout(() => setStatusMsg(''), 4000);
    }
  };

  const webrtcUrl = `http://localhost:8889/${id}/`;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            📷 {camera?.name || id}
          </h1>
          <p className="page-sub">
            <Link to="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>Dashboard</Link>
            {' / '}{camera?.name || id}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {recording && <span className="badge badge-recording">● REC</span>}
          <span className="badge badge-live">LIVE</span>
          <Link to={`/playback/${id}`} className="btn btn-ghost">
            ▶ Playback
          </Link>
        </div>
      </div>

      {/* Main stream */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            📡 Live Stream — {camera?.name || id}
          </div>
          {recording && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--danger)', fontSize: 12, fontWeight: 600 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--danger)', animation: 'pulse-dot 1.5s infinite' }} />
              Recording
            </div>
          )}
        </div>
        <div style={{ position: 'relative', background: '#000', aspectRatio: '16/9' }}>
          <iframe
            src={webrtcUrl}
            title={camera?.name || id}
            allow="autoplay"
            style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
          />
        </div>
      </div>

      {/* Recording Controls */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">🔴 Recording Controls</div>
        </div>
        <div className="card-body" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {!recording ? (
            <button className="btn btn-danger btn-lg" onClick={handleStart} disabled={loading}>
              {loading ? <><span className="spinner" /> Starting…</> : '● Start Recording'}
            </button>
          ) : (
            <button className="btn btn-ghost btn-lg" onClick={handleStop} disabled={loading}>
              {loading ? <><span className="spinner" /> Stopping…</> : '■ Stop Recording'}
            </button>
          )}

          {statusMsg && (
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{statusMsg}</span>
          )}

          {camera?.rtsp && (
            <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              rtsp://…{camera.rtsp.slice(-20)}
            </div>
          )}
        </div>
      </div>

      {/* Camera Info */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">ℹ Info</div>
        </div>
        <div className="card-body">
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {[
                ['Camera ID', id],
                ['Stream Protocol', 'WebRTC (MediaMTX)'],
                ['WebRTC URL', webrtcUrl],
                ['Status', recording ? '● Recording' : 'Live'],
              ].map(([k, v]) => (
                <tr key={k} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '8px 0', color: 'var(--text-muted)', fontSize: 12, width: 160 }}>{k}</td>
                  <td style={{ padding: '8px 0', fontSize: 12, fontFamily: k.includes('URL') || k.includes('ID') ? 'JetBrains Mono, monospace' : 'inherit', color: recording && k === 'Status' ? 'var(--danger)' : 'var(--text-primary)' }}>
                    {v}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
