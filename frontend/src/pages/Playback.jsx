import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  getCameras,
  getRecordings,
  getAvailableDates,
  getVideoUrl,
  getDownloadUrl,
} from '../api';
import Timeline from '../components/Timeline';
import VideoPlayer from '../components/VideoPlayer';

function formatBytes(bytes) {
  if (!bytes) return '—';
  return bytes > 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${(bytes / 1024).toFixed(0)} KB`;
}

export default function Playback() {
  const { id: paramId } = useParams();

  const [cameras, setCameras] = useState([]);
  const [selectedCamera, setSelectedCamera] = useState(paramId || '');
  const [availableDates, setAvailableDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [segments, setSegments] = useState([]);
  const [currentSeg, setCurrentSeg] = useState(null);
  const [loading, setLoading] = useState(false);

  // Load cameras list once
  useEffect(() => {
    getCameras().then((list) => {
      setCameras(list);
      if (!selectedCamera && list.length > 0) {
        setSelectedCamera(list[0].id);
      }
    });
  }, []);

  // When camera changes, load available dates
  useEffect(() => {
    if (!selectedCamera) return;
    getAvailableDates(selectedCamera)
      .then((data) => {
        setAvailableDates(data.dates || []);
        if (data.dates && data.dates.length > 0 && !data.dates.includes(selectedDate)) {
          setSelectedDate(data.dates[0]);
        }
      })
      .catch(() => {});
  }, [selectedCamera]);

  // When camera or date changes, load segments
  const loadSegments = useCallback(() => {
    if (!selectedCamera) return;
    setLoading(true);
    getRecordings(selectedCamera, selectedDate)
      .then((data) => {
        setSegments(data.segments || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [selectedCamera, selectedDate]);

  useEffect(() => {
    loadSegments();
  }, [loadSegments]);

  const handleSegmentSelect = (seg) => {
    setCurrentSeg(seg);
  };

  const videoSrc = currentSeg
    ? getVideoUrl(selectedCamera, selectedDate, currentSeg.file)
    : null;

  const downloadHref = currentSeg
    ? getDownloadUrl(selectedCamera, selectedDate, currentSeg.file)
    : null;

  const cameraName = cameras.find((c) => c.id === selectedCamera)?.name || selectedCamera;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">▶ Playback</h1>
          <p className="page-sub">Browse and replay recorded footage</p>
        </div>
        <Link to="/" className="btn btn-ghost">← Dashboard</Link>
      </div>

      {/* Controls bar */}
      <div className="card">
        <div className="card-body" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="date-picker">
            {/* Camera selector */}
            <select
              className="select-input"
              value={selectedCamera}
              onChange={(e) => { setSelectedCamera(e.target.value); setCurrentSeg(null); }}
            >
              {cameras.length === 0 && <option value="">Loading…</option>}
              {cameras.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.id})</option>
              ))}
            </select>

            {/* Date picker */}
            <input
              type="date"
              className="date-input"
              value={selectedDate}
              onChange={(e) => { setSelectedDate(e.target.value); setCurrentSeg(null); }}
            />

            <button className="btn btn-ghost" onClick={loadSegments}>
              🔄 Refresh
            </button>
          </div>

          {/* Available dates quick-select */}
          {availableDates.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginLeft: 'auto' }}>
              {availableDates.slice(0, 7).map((d) => (
                <button
                  key={d}
                  className={`btn btn-sm ${d === selectedDate ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => { setSelectedDate(d); setCurrentSeg(null); }}
                >
                  {d}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Video player + segments list */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 16, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Video */}
          <VideoPlayer
            src={videoSrc}
            title={currentSeg ? `${cameraName} — ${selectedDate} ${currentSeg.time}` : undefined}
          />

          {/* Download button */}
          {currentSeg && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <a
                href={downloadHref}
                download
                className="btn btn-success"
                target="_blank"
                rel="noreferrer"
              >
                ⬇ Download {currentSeg.file}
              </a>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {formatBytes(currentSeg.sizeBytes)}
              </span>
            </div>
          )}
        </div>

        {/* Segments list */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              🗂 Segments
              <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)', marginLeft: 4 }}>
                ({segments.length})
              </span>
            </div>
          </div>
          <div className="card-body" style={{ padding: '10px' }}>
            {loading ? (
              <div className="flex-center" style={{ padding: 24 }}>
                <div className="spinner" />
              </div>
            ) : segments.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>
                <span className="empty-state-icon">📭</span>
                <div className="empty-state-text">No recordings on {selectedDate}</div>
              </div>
            ) : (
              <div className="segments-list">
                {segments.map((seg) => (
                  <div
                    key={seg.file}
                    className={`segment-item${currentSeg?.file === seg.file ? ' active' : ''}`}
                    onClick={() => handleSegmentSelect(seg)}
                  >
                    <div>
                      <div className="segment-time">{seg.time.replace(/-/g, ':')}</div>
                      <div className="segment-size">{formatBytes(seg.sizeBytes)}</div>
                    </div>
                    <div className="segment-actions">
                      <a
                        href={getDownloadUrl(selectedCamera, selectedDate, seg.file)}
                        download
                        onClick={(e) => e.stopPropagation()}
                        className="btn btn-ghost btn-sm"
                        title="Download"
                      >
                        ⬇
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Timeline */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">⏱ Timeline — {selectedDate}</div>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Click on a colored bar to jump to that recording
          </span>
        </div>
        <div className="card-body" style={{ padding: '12px 0' }}>
          <Timeline
            segments={segments}
            onSelect={handleSegmentSelect}
            currentSegment={currentSeg}
          />
        </div>
      </div>
    </>
  );
}
