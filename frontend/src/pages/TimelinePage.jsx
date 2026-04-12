import { useState, useEffect, useCallback, useRef } from 'react';
import { getCameras, getRecordings, getVideoUrl } from '../api';
import Timeline from '../components/Timeline';
import VideoPlayer from '../components/VideoPlayer';

const TODAY = new Date().toISOString().slice(0, 10);

export default function TimelinePage() {
  const [cameras, setCameras] = useState([]);
  const [selectedDate, setSelectedDate] = useState(TODAY);
  const [cameraSegments, setCameraSegments] = useState({});
  const [loading, setLoading] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState(null); // { cameraId, seg }

  const [zoom, setZoom] = useState(1);
  const timelineContainerRef = useRef(null);

  const isToday = selectedDate === TODAY;

  // ── Wheel zoom ──────────────────────────────────────────────────────────
  useEffect(() => {
    const el = timelineContainerRef.current;
    if (!el) return;
    const handleWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setZoom((prev) => Math.max(1, Math.min(24, e.deltaY < 0 ? prev + 1 : prev - 1)));
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // ── Load data ───────────────────────────────────────────────────────────
  useEffect(() => { getCameras().then(setCameras); }, []);

  const loadAllRecordings = useCallback(async () => {
    if (cameras.length === 0) return;
    setLoading(true);
    const map = {};
    for (const cam of cameras) {
      try {
        const data = await getRecordings(cam.id, selectedDate);
        map[cam.id] = data.segments || [];
      } catch { map[cam.id] = []; }
    }
    setCameraSegments(map);
    setLoading(false);
    setSelectedVideo(null);
  }, [cameras, selectedDate]);

  useEffect(() => { loadAllRecordings(); }, [loadAllRecordings]);

  // Auto-scroll to now when viewing today
  useEffect(() => {
    if (!isToday || !timelineContainerRef.current) return;
    const t = setTimeout(() => {
      const nowFraction = (new Date().getHours() * 3600 + new Date().getMinutes() * 60) / (24 * 3600);
      timelineContainerRef.current
        ?.querySelectorAll('[style*="overflow"]')
        .forEach((el) => {
          if (el.scrollWidth > el.clientWidth)
            el.scrollLeft = nowFraction * el.scrollWidth - el.clientWidth / 2;
        });
    }, 300);
    return () => clearTimeout(t);
  }, [isToday, loading]);

  // ── Segment navigation ──────────────────────────────────────────────────
  const allSegmentsForCamera = (cameraId) => cameraSegments[cameraId] || [];

  const currentIndex = selectedVideo
    ? allSegmentsForCamera(selectedVideo.cameraId).findIndex(s => s.file === selectedVideo.seg.file)
    : -1;

  const hasPrev = selectedVideo && currentIndex > 0;
  const hasNext = selectedVideo && currentIndex < allSegmentsForCamera(selectedVideo.cameraId).length - 1;

  const goToPrev = () => {
    if (!hasPrev) return;
    const segs = allSegmentsForCamera(selectedVideo.cameraId);
    setSelectedVideo({ ...selectedVideo, seg: segs[currentIndex - 1] });
  };

  const goToNext = () => {
    if (!hasNext) return;
    const segs = allSegmentsForCamera(selectedVideo.cameraId);
    setSelectedVideo({ ...selectedVideo, seg: segs[currentIndex + 1] });
  };

  // ── Helpers ─────────────────────────────────────────────────────────────
  const handleSegmentClick = (cameraId, seg) => setSelectedVideo({ cameraId, seg });
  const getCameraName = (id) => cameras.find(c => c.id === id)?.name || id;

  const videoSrc = selectedVideo
    ? getVideoUrl(selectedVideo.cameraId, selectedDate, selectedVideo.seg.file)
    : null;

  const segsForCurrent = selectedVideo ? allSegmentsForCamera(selectedVideo.cameraId) : [];
  const segLabel = selectedVideo
    ? `${currentIndex + 1} / ${segsForCurrent.length}`
    : '';

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">📅 Global Timeline</h1>
          <p className="page-sub">View synchronized timeline across all cameras</p>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {isToday && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              fontSize: 12, fontWeight: 600, color: '#e74c3c',
              padding: '4px 10px',
              border: '1px solid rgba(231,76,60,0.35)',
              borderRadius: 6, background: 'rgba(231,76,60,0.08)',
              letterSpacing: '0.04em',
            }}>
              <span style={{
                width: 7, height: 7, borderRadius: '50%', background: '#e74c3c',
                display: 'inline-block', animation: 'livePulse 1.4s ease-in-out infinite',
              }} />
              LIVE
              <style>{`@keyframes livePulse { 0%,100%{opacity:1} 50%{opacity:.35} }`}</style>
            </div>
          )}
          <input
            type="date" className="date-input" value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
          <button className="btn btn-ghost" onClick={loadAllRecordings}>🔄 Refresh</button>
        </div>
      </div>

      {/* ── Video player card ── */}
      {selectedVideo && (
        <div className="card" style={{ marginBottom: 20, overflow: 'visible' }}>
          <div className="card-header">
            <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span>▶ {getCameraName(selectedVideo.cameraId)}</span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 400 }}>
                {selectedDate} · {selectedVideo.seg.time.replace(/-/g, ':')}
              </span>
              <span style={{
                fontSize: 11, fontFamily: 'monospace',
                background: 'var(--bg-raised)', padding: '2px 7px',
                borderRadius: 4, color: 'var(--text-muted)',
              }}>
                {segLabel}
              </span>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setSelectedVideo(null)}>✖ Close</button>
          </div>
          <div className="card-body" style={{ padding: 16, width: '80%' }}>
            <VideoPlayer
              src={videoSrc}
              title={`${getCameraName(selectedVideo.cameraId)} · ${selectedVideo.seg.time.replace(/-/g, ':')}`}
              onEnded={goToNext}
              onPrev={goToPrev}
              onNext={goToNext}
              hasPrev={!!hasPrev}
              hasNext={!!hasNext}
            />
          </div>
        </div>
      )}

      {/* ── Timeline card ── */}
      <div className="card" style={{ overflow: 'visible' }}>
        <div className="card-header">
          <div className="card-title">System Overview — {selectedDate}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginLeft: 'auto' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Zoom:</span>
            <input type="range" min="1" max="24" value={zoom}
              onChange={(e) => setZoom(parseInt(e.target.value, 10))} />
            <span style={{ fontSize: 12, fontWeight: 500, width: 30 }}>{zoom}x</span>
          </div>
        </div>
        <div ref={timelineContainerRef} className="card-body"
          style={{ display: 'flex', flexDirection: 'column', gap: 32, padding: 24 }}>

          {loading && <div className="flex-center"><div className="spinner" /></div>}

          {!loading && cameras.length === 0 && (
            <div className="empty-state">
              <span className="empty-state-icon">📷</span>
              <div className="empty-state-text">No cameras configured</div>
            </div>
          )}

          {!loading && cameras.map(cam => (
            <div key={cam.id}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontWeight: 500 }}>
                🎥 {cam.name}
                {selectedVideo?.cameraId === cam.id && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                    · {segLabel}
                  </span>
                )}
              </div>
              <Timeline
                segments={cameraSegments[cam.id] || []}
                onSelect={(seg) => handleSegmentClick(cam.id, seg)}
                currentSegment={selectedVideo?.cameraId === cam.id ? selectedVideo.seg : null}
                zoom={zoom}
                isToday={isToday}
              />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
