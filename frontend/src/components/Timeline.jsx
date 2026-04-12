import { useRef, useState, useEffect, useCallback } from 'react';

const TOTAL_SECONDS = 24 * 3600;

function timeToSeconds(timeStr) {
  const parts = timeStr.replace(/-/g, ':').split(':');
  return parseInt(parts[0], 10) * 3600 + parseInt(parts[1], 10) * 60;
}

function secondsToTime(secs) {
  const h = Math.floor(secs / 3600).toString().padStart(2, '0');
  const m = Math.floor((secs % 3600) / 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function nowSeconds() {
  const d = new Date();
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
}

function secondsToTimeHMS(secs) {
  const h = Math.floor(secs / 3600).toString().padStart(2, '0');
  const m = Math.floor((secs % 3600) / 60).toString().padStart(2, '0');
  const s = Math.floor(secs % 60).toString().padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export default function Timeline({ segments = [], onSelect, currentSegment, zoom = 1, isToday = false }) {
  const trackRef = useRef(null);
  const [tooltip, setTooltip] = useState(null);
  const [cursorPct, setCursorPct] = useState(null);
  const [liveSeconds, setLiveSeconds] = useState(nowSeconds);

  useEffect(() => {
    if (!isToday) return;
    setLiveSeconds(nowSeconds());
    const id = setInterval(() => setLiveSeconds(nowSeconds()), 1000);
    return () => clearInterval(id);
  }, [isToday]);

  const livePct = (liveSeconds / TOTAL_SECONDS) * 100;
  const hourLabels = Array.from({ length: 25 }, (_, i) => i);
  const pctFromSeconds = (secs) => (secs / TOTAL_SECONDS) * 100;

  const handleTrackClick = useCallback(
    (e) => {
      if (!trackRef.current || segments.length === 0) return;
      const rect = trackRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const pct = Math.max(0, Math.min(1, x / rect.width));
      const clickedSec = pct * TOTAL_SECONDS;

      const match = segments.find((seg) => {
        const start = timeToSeconds(seg.time);
        const end = start + 60;
        return clickedSec >= start && clickedSec < end;
      });

      if (match) {
        onSelect?.(match);
        setCursorPct(pct * 100);
      }
    },
    [segments, onSelect]
  );

  const handleMouseMove = useCallback((e) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, x / rect.width));
    const secs = pct * TOTAL_SECONDS;
    setTooltip({ x, label: secondsToTime(secs) });
  }, []);

  const handleMouseLeave = () => setTooltip(null);

  useEffect(() => {
    if (currentSegment) {
      const secs = timeToSeconds(currentSegment.time);
      setCursorPct(pctFromSeconds(secs));
    }
  }, [currentSegment]);

  return (
    <div style={{ overflowX: 'auto', paddingBottom: 10 }}>
      <div className="timeline-wrapper" style={{ width: `${100 * zoom}%`, minWidth: '100%', position: 'relative' }}>

        {/* Hour markers */}
        <div className="timeline-hours" style={{ width: '100%' }}>
          {hourLabels.map((h) => (
            <span
              key={h}
              className="timeline-hour-label"
              style={{ left: `${(h / 24) * 100}%` }}
            >
              {h.toString().padStart(2, '0')}:00
            </span>
          ))}
        </div>

        {/* Track */}
        <div
          className="timeline-track"
          ref={trackRef}
          onClick={handleTrackClick}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{ width: '100%' }}
        >
          {segments.map((seg, idx) => {
            const startSec = timeToSeconds(seg.time);
            const left = pctFromSeconds(startSec);
            const width = pctFromSeconds(60);
            const isActive = currentSegment?.file === seg.file;

            return (
              <div
                key={seg.file || idx}
                className="timeline-segment"
                style={{
                  left: `${left}%`,
                  width: `${Math.max(width, 0.1)}%`,
                  background: isActive
                    ? 'linear-gradient(90deg, var(--accent-2), #9b59b6)'
                    : undefined,
                  opacity: isActive ? 1 : 0.8,
                }}
                title={`${seg.time} — click to play`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect?.(seg);
                  setCursorPct(left);
                }}
              />
            );
          })}

          {/* Click/playback cursor */}
          {cursorPct !== null && (
            <div
              className="timeline-cursor"
              style={{ left: `${cursorPct}%` }}
            />
          )}

          {/* ── Live time cursor ── */}
          {isToday && (
            <div
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: `${livePct}%`,
                width: 2,
                background: '#e74c3c',
                boxShadow: '0 0 6px rgba(231,76,60,0.7)',
                zIndex: 10,
                pointerEvents: 'none',
                transform: 'translateX(-50%)',
              }}
            >
              {/* Downward-pointing triangle cap */}
              <div style={{
                position: 'absolute',
                top: -6,
                left: '50%',
                transform: 'translateX(-50%)',
                width: 0,
                height: 0,
                borderLeft: '5px solid transparent',
                borderRight: '5px solid transparent',
                borderTop: '6px solid #e74c3c',
              }} />
              {/* HH:MM:SS label */}
              <div style={{
                position: 'absolute',
                top: -22,
                left: '50%',
                transform: 'translateX(-50%)',
                background: '#e74c3c',
                color: '#fff',
                fontSize: 10,
                fontWeight: 700,
                fontFamily: 'monospace',
                padding: '1px 5px',
                borderRadius: 3,
                whiteSpace: 'nowrap',
                letterSpacing: '0.03em',
                lineHeight: '14px',
              }}>
                {secondsToTimeHMS(liveSeconds)}
              </div>
            </div>
          )}

          {/* Hover tooltip */}
          {tooltip && (
            <div
              className="timeline-tooltip"
              style={{ left: tooltip.x }}
            >
              {tooltip.label}
            </div>
          )}
        </div>

        {segments.length === 0 && (
          <div style={{ textAlign: 'center', padding: '12px 0', color: 'var(--text-muted)', fontSize: 12 }}>
            No recordings found for this date
          </div>
        )}
      </div>
    </div>
  );
}
