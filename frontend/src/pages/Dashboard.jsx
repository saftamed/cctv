import { useState, useEffect, useCallback } from 'react';
import { getCameras } from '../api';
import CameraCard from '../components/CameraCard';

const LAYOUTS = [
  { key: 'grid-1', label: '1', title: 'Single view' },
  { key: 'grid-4', label: '4', title: 'Quad view' },
  { key: 'grid-8', label: '8', title: 'Octo view' },
];

export default function Dashboard() {
  const [cameras, setCameras] = useState([]);
  const [layout, setLayout] = useState('grid-4');
  const [loading, setLoading] = useState(true);

  const fetchCameras = useCallback(() => {
    getCameras()
      .then((data) => { setCameras(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchCameras();
    const interval = setInterval(fetchCameras, 10000);
    return () => clearInterval(interval);
  }, [fetchCameras]);

  const recording = cameras.filter((c) => c.recording).length;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Live Dashboard</h1>
          <p className="page-sub">
            {cameras.length} camera{cameras.length !== 1 ? 's' : ''} connected
            {recording > 0 && (
              <span style={{ marginLeft: 10, color: 'var(--danger)' }}>
                ● {recording} recording
              </span>
            )}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="layout-controls">
            {LAYOUTS.map((l) => (
              <button
                key={l.key}
                className={`layout-btn${layout === l.key ? ' active' : ''}`}
                onClick={() => setLayout(l.key)}
                title={l.title}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-label">Total Cameras</div>
          <div className="stat-value accent">{cameras.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Recording Now</div>
          <div className="stat-value danger">{recording}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Online</div>
          <div className="stat-value success">{cameras.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Streams</div>
          <div className="stat-value">WebRTC</div>
        </div>
      </div>

      {/* Camera grid */}
      {loading ? (
        <div className="flex-center" style={{ padding: 48 }}>
          <div className="spinner" />
          <span style={{ marginLeft: 12, color: 'var(--text-muted)' }}>Connecting to cameras…</span>
        </div>
      ) : cameras.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon">📷</span>
          <div className="empty-state-text">No cameras configured</div>
          <div style={{ fontSize: 12 }}>Add CAM1_ID, CAM1_NAME, CAM1_RTSP to backend/.env</div>
        </div>
      ) : (
        <div className={`camera-grid ${layout}`}>
          {cameras.map((cam) => (
            <CameraCard
              key={cam.id}
              camera={cam}
              showControls={true}
              onStatusChange={fetchCameras}
            />
          ))}
        </div>
      )}
    </>
  );
}
