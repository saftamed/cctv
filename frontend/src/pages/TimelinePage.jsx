import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { getCameras, getRecordings, getAvailableDates, getVideoUrl, getDownloadUrl } from '../api';
import Timeline from '../components/Timeline';
import VideoPlayer from '../components/VideoPlayer';

const TODAY = new Date().toISOString().slice(0, 10);

function fmtDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function prevDay(d) {
  const dt = new Date(d + 'T00:00:00');
  dt.setDate(dt.getDate() - 1);
  return dt.toISOString().slice(0, 10);
}

function nextDay(d) {
  const dt = new Date(d + 'T00:00:00');
  dt.setDate(dt.getDate() + 1);
  return dt.toISOString().slice(0, 10);
}

export default function TimelinePage() {
  const [cameras, setCameras]             = useState([]);
  const [selectedDate, setSelectedDate]   = useState(TODAY);
  const [cameraSegments, setCameraSegments] = useState({});
  const [availableDates, setAvailableDates] = useState([]);   // union across all cameras
  const [loading, setLoading]             = useState(false);
  const [selectedVideo, setSelectedVideo] = useState(null);   // { cameraId, seg }
  const [zoom, setZoom]                   = useState(1);

  const isToday    = selectedDate === TODAY;
  const canNext    = selectedDate < TODAY;

  // ── Load cameras ──────────────────────────────────────────────────────────
  useEffect(() => {
    getCameras().then(setCameras).catch(() => {});
  }, []);

  // ── Load available dates across all cameras ────────────────────────────
  useEffect(() => {
    if (!cameras.length) return;
    Promise.all(cameras.map(c => getAvailableDates(c.id).catch(() => ({ dates: [] }))))
      .then(results => {
        const union = [...new Set(results.flatMap(r => r.dates || []))].sort().reverse();
        setAvailableDates(union);
      });
  }, [cameras]);

  // ── Load recordings for selected date ─────────────────────────────────
  const loadAll = useCallback(async () => {
    if (!cameras.length) return;
    setLoading(true);
    setSelectedVideo(null);
    const map = {};
    await Promise.all(cameras.map(async cam => {
      try {
        const data = await getRecordings(cam.id, selectedDate);
        map[cam.id] = data.segments || [];
      } catch { map[cam.id] = []; }
    }));
    setCameraSegments(map);
    setLoading(false);
  }, [cameras, selectedDate]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // ── Keyboard nav ──────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if (!selectedVideo) return;
      if (e.key === 'ArrowRight') goToNext();
      if (e.key === 'ArrowLeft')  goToPrev();
      if (e.key === 'Escape')     setSelectedVideo(null);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  // ── Segment nav ───────────────────────────────────────────────────────
  const segsForSelected = selectedVideo ? (cameraSegments[selectedVideo.cameraId] || []) : [];
  const currentIdx      = selectedVideo
    ? segsForSelected.findIndex(s => s.file === selectedVideo.seg.file)
    : -1;
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < segsForSelected.length - 1;

  const goToPrev = () => hasPrev  && setSelectedVideo(v => ({ ...v, seg: segsForSelected[currentIdx - 1] }));
  const goToNext = () => hasNext  && setSelectedVideo(v => ({ ...v, seg: segsForSelected[currentIdx + 1] }));

  // ── Total recordings count ────────────────────────────────────────────
  const totalSegs = useMemo(
    () => Object.values(cameraSegments).reduce((s, a) => s + a.length, 0),
    [cameraSegments]
  );
  const camsWithData = useMemo(
    () => Object.values(cameraSegments).filter(a => a.length > 0).length,
    [cameraSegments]
  );

  const getCameraName = id => cameras.find(c => c.id === id)?.name || id;

  const videoSrc = selectedVideo
    ? getVideoUrl(selectedVideo.cameraId, selectedDate, selectedVideo.seg.file)
    : null;

  const downloadHref = selectedVideo
    ? getDownloadUrl(selectedVideo.cameraId, selectedDate, selectedVideo.seg.file)
    : null;

  const segLabel = selectedVideo
    ? `${currentIdx + 1} / ${segsForSelected.length}`
    : '';

  return (
    <>
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="page-header">
        <div>
          <h1 className="page-title">📅 Global Timeline</h1>
          <p className="page-sub">
            Synchronized recordings across all cameras
            {!loading && totalSegs > 0 && (
              <span style={{ marginLeft: 10, color: 'var(--text-muted)' }}>
                · {totalSegs} segments · {camsWithData} camera{camsWithData !== 1 ? 's' : ''}
              </span>
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {isToday && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700,
              color: '#ff4757', padding: '4px 10px',
              border: '1px solid rgba(255,71,87,0.35)', borderRadius: 6,
              background: 'rgba(255,71,87,0.08)', letterSpacing: '0.06em',
            }}>
              <span style={{
                width: 6, height: 6, borderRadius: '50%', background: '#ff4757',
                display: 'inline-block', animation: 'pulse 1.4s ease-in-out infinite',
              }} />
              LIVE
            </div>
          )}
          <button className="btn btn-ghost btn-sm" onClick={loadAll} disabled={loading}>
            🔄
          </button>
        </div>
      </div>

      {/* ── Date navigation ─────────────────────────────────────────────── */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{
          padding: '12px 16px', display: 'flex', alignItems: 'center',
          gap: 10, flexWrap: 'wrap',
        }}>
          {/* Prev / Next buttons */}
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setSelectedDate(prevDay(selectedDate))}
            title="Previous day"
          >
            ◀
          </button>
          <input
            type="date"
            className="date-input"
            value={selectedDate}
            max={TODAY}
            onChange={e => setSelectedDate(e.target.value)}
          />
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setSelectedDate(nextDay(selectedDate))}
            disabled={!canNext}
            title="Next day"
          >
            ▶
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setSelectedDate(TODAY)}
            style={{ color: isToday ? 'var(--accent)' : undefined }}
            title="Go to today"
          >
            Today
          </button>

          {/* Available dates quick-pick */}
          {availableDates.length > 0 && (
            <div style={{
              display: 'flex', gap: 5, flexWrap: 'wrap',
              marginLeft: 8, flex: 1,
            }}>
              {availableDates.slice(0, 12).map(d => (
                <button
                  key={d}
                  onClick={() => setSelectedDate(d)}
                  style={{
                    padding: '3px 9px', borderRadius: 5, fontSize: 11,
                    fontWeight: 600, cursor: 'pointer',
                    background: d === selectedDate
                      ? 'rgba(0,198,255,0.15)'
                      : 'rgba(255,255,255,0.04)',
                    border: `1px solid ${d === selectedDate ? 'rgba(0,198,255,0.4)' : 'rgba(255,255,255,0.08)'}`,
                    color: d === selectedDate ? '#00c6ff' : 'var(--text-muted)',
                    transition: 'all .15s',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {fmtDate(d)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Main layout: player + timelines ─────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: selectedVideo ? '1fr 420px' : '1fr',
        gap: 16,
        alignItems: 'start',
      }}>

        {/* ── Timeline panel ────────────────────────────────────────────── */}
        <div className="card">
          <div className="card-header" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div className="card-title" style={{ flex: 1 }}>
              {selectedDate === TODAY ? 'Today' : fmtDate(selectedDate)}
              {loading && <span style={{ marginLeft: 10, fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>Loading…</span>}
            </div>
            {/* Zoom */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Zoom</span>
              <button className="btn btn-ghost btn-sm"
                onClick={() => setZoom(z => Math.max(1, z - 1))}>−</button>
              <span style={{
                fontSize: 12, fontWeight: 700, fontFamily: 'monospace',
                minWidth: 30, textAlign: 'center',
              }}>{zoom}×</span>
              <button className="btn btn-ghost btn-sm"
                onClick={() => setZoom(z => Math.min(24, z + 1))}>+</button>
              <input
                type="range" min={1} max={24} value={zoom}
                onChange={e => setZoom(Number(e.target.value))}
                style={{ width: 80 }}
              />
            </div>
            {selectedVideo && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                ← → to navigate
              </span>
            )}
          </div>

          <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {loading && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-muted)', padding: '20px 0' }}>
                <div className="spinner" style={{ width: 20, height: 20 }} />
                <span>Loading recordings…</span>
              </div>
            )}

            {!loading && cameras.length === 0 && (
              <div className="empty-state">
                <span className="empty-state-icon">📷</span>
                <div className="empty-state-text">No cameras configured</div>
              </div>
            )}

            {!loading && cameras.map(cam => (
              <Timeline
                key={cam.id}
                cameraName={cam.name}
                segments={cameraSegments[cam.id] || []}
                onSelect={seg => setSelectedVideo({ cameraId: cam.id, seg })}
                currentSegment={selectedVideo?.cameraId === cam.id ? selectedVideo.seg : null}
                zoom={zoom}
                isToday={isToday}
              />
            ))}
          </div>
        </div>

        {/* ── Video player panel ─────────────────────────────────────────── */}
        {selectedVideo && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, position: 'sticky', top: 16 }}>
            <div className="card" style={{ overflow: 'hidden' }}>
              {/* Player header */}
              <div className="card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    📷 {getCameraName(selectedVideo.cameraId)}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, display: 'flex', gap: 8 }}>
                    <span>{selectedDate}</span>
                    <span>·</span>
                    <span>{String(selectedVideo.seg.time).replace(/-/g, ':')}</span>
                    <span>·</span>
                    <span style={{
                      background: 'var(--bg-raised)', padding: '0 5px',
                      borderRadius: 3, fontFamily: 'monospace',
                    }}>{segLabel}</span>
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => setSelectedVideo(null)} title="Close (Esc)">
                  ✕
                </button>
              </div>

              {/* Video */}
              <VideoPlayer
                src={videoSrc}
                title={`${getCameraName(selectedVideo.cameraId)} · ${selectedVideo.seg.time}`}
                onEnded={goToNext}
                onPrev={goToPrev}
                onNext={goToNext}
                hasPrev={hasPrev}
                hasNext={hasNext}
              />

              {/* Navigation bar */}
              <div style={{
                padding: '10px 14px',
                display: 'flex', alignItems: 'center', gap: 8,
                borderTop: '1px solid var(--border)',
                background: 'var(--bg-raised)',
              }}>
                <button className="btn btn-ghost btn-sm" onClick={goToPrev} disabled={!hasPrev}>
                  ◀ Prev
                </button>
                <span style={{ flex: 1, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                  {segLabel}
                </span>
                <button className="btn btn-ghost btn-sm" onClick={goToNext} disabled={!hasNext}>
                  Next ▶
                </button>
              </div>
            </div>

            {/* Download link */}
            <div style={{ display: 'flex', gap: 8 }}>
              <a
                href={downloadHref}
                download
                className="btn btn-ghost btn-sm"
                style={{ flex: 1, textAlign: 'center', textDecoration: 'none' }}
              >
                ⬇ Download segment
              </a>
            </div>

            {/* Segments list for current camera */}
            <div className="card">
              <div className="card-header">
                <div className="card-title" style={{ fontSize: 13 }}>
                  📋 {getCameraName(selectedVideo.cameraId)} — {segsForSelected.length} segments
                </div>
              </div>
              <div style={{
                maxHeight: 260, overflowY: 'auto',
                display: 'flex', flexDirection: 'column',
              }}>
                {segsForSelected.map((seg, i) => {
                  const isActive = seg.file === selectedVideo.seg.file;
                  return (
                    <button
                      key={seg.file}
                      onClick={() => setSelectedVideo(v => ({ ...v, seg }))}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '8px 14px', border: 'none',
                        borderBottom: '1px solid var(--border)',
                        background: isActive ? 'rgba(0,198,255,0.1)' : 'transparent',
                        cursor: 'pointer', textAlign: 'left',
                        transition: 'background .1s',
                        color: 'var(--text-primary)',
                      }}
                      onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; }}
                      onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
                    >
                      <span style={{
                        fontSize: 10, fontWeight: 700, fontFamily: 'monospace',
                        color: '#4a5568', minWidth: 22,
                      }}>
                        {i + 1}
                      </span>
                      <span style={{
                        fontSize: 12, fontFamily: 'monospace', fontWeight: 600,
                        color: isActive ? '#00c6ff' : 'var(--text-primary)',
                      }}>
                        {String(seg.time).replace(/-/g, ':')}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto' }}>
                        {seg.sizeBytes ? `${(seg.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : ''}
                      </span>
                      {isActive && (
                        <span style={{ fontSize: 10, color: '#00c6ff' }}>▶</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
