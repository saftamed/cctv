import { Link } from 'react-router-dom';
import { useState } from 'react';
import { startRecording, stopRecording } from '../api';

export default function CameraCard({ camera, showControls = false, onStatusChange }) {
  const [recording, setRecording] = useState(camera.recording || false);
  const [loading, setLoading] = useState(false);
  const [iframeError, setIframeError] = useState(false);

  const handleStartRecording = async () => {
    setLoading(true);
    try {
      await startRecording(camera.id);
      setRecording(true);
      onStatusChange?.();
    } catch (err) {
      console.error('Failed to start recording:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleStopRecording = async () => {
    setLoading(true);
    try {
      await stopRecording(camera.id);
      setRecording(false);
      onStatusChange?.();
    } catch (err) {
      console.error('Failed to stop recording:', err);
    } finally {
      setLoading(false);
    }
  };

  // MediaMTX built-in WebRTC player URL
  // const webrtcUrl = `http://localhost:8889/${camera.id}/`;
  // const webrtcUrl = camera.type === 'h265' ? `http://10.21.127.245:1984/stream.html?src=${camera.id}` : `http://10.21.127.245:8889/${camera.id}/`;
  const webrtcUrl = camera.type === 'h265' ? `http://localhost:1984/stream.html?src=${camera.id}` : `http://localhost:8889/${camera.id}/`;

  return (
    <div className="camera-card">
      <div className="camera-card-header">
        <div className="camera-card-name">
          <span>📷</span>
          {camera.name}
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {recording && (
            <span className="badge badge-recording">● REC</span>
          )}
          <span className="badge badge-live">LIVE</span>
        </div>
      </div>

      <div className="camera-stream-wrapper">
        {!iframeError ? (
          <iframe
            src={webrtcUrl}
            title={camera.name}
            allow="autoplay"
            onError={() => setIframeError(true)}
          />
        ) : (
          <div className="stream-overlay">
            <span className="stream-overlay-icon">📡</span>
            <span>Stream unavailable</span>
            <span style={{ fontSize: 11 }}>{webrtcUrl}</span>
          </div>
        )}
      </div>

      <div className="camera-card-footer">
        <Link to={`/camera/${camera.id}`} className="btn btn-ghost btn-sm">
          Expand ↗
        </Link>
        <Link to={`/playback/${camera.id}`} className="btn btn-ghost btn-sm">
          ▶ Playback
        </Link>

        {showControls && (
          <>
            {!recording ? (
              <button
                className="btn btn-danger btn-sm"
                onClick={handleStartRecording}
                disabled={loading}
              >
                {loading ? '…' : '● Record'}
              </button>
            ) : (
              <button
                className="btn btn-ghost btn-sm"
                onClick={handleStopRecording}
                disabled={loading}
              >
                {loading ? '…' : '■ Stop'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
