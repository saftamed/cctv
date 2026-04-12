import { useRef, useState, useEffect, useCallback, useMemo } from 'react';

const TOTAL_SECONDS = 24 * 3600;
const DEFAULT_SEGMENT_DURATION = 600; // 10 min — MediaMTX default

// ── Time helpers ───────────────────────────────────────────────────────────
function timeToSeconds(timeStr) {
  // Handles both "HH-MM-SS" and "HH:MM:SS"
  const parts = String(timeStr).replace(/-/g, ':').split(':');
  return (parseInt(parts[0], 10) || 0) * 3600
       + (parseInt(parts[1], 10) || 0) * 60
       + (parseInt(parts[2], 10) || 0);
}

function secondsToHHMM(secs) {
  const h = Math.floor(secs / 3600).toString().padStart(2, '0');
  const m = Math.floor((secs % 3600) / 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function secondsToHHMMSS(secs) {
  const h = Math.floor(secs / 3600).toString().padStart(2, '0');
  const m = Math.floor((secs % 3600) / 60).toString().padStart(2, '0');
  const s = Math.floor(secs % 60).toString().padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function nowSeconds() {
  const d = new Date();
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
}

function formatDuration(secs) {
  if (secs < 60) return `${secs}s`;
  if (secs < 3600) return `${Math.round(secs / 60)}m`;
  return `${(secs / 3600).toFixed(1)}h`;
}

function formatBytes(b) {
  if (!b) return '';
  if (b > 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  return `${(b / 1024).toFixed(0)} KB`;
}

function pct(secs) { return (secs / TOTAL_SECONDS) * 100; }

// ── Derive segment durations from adjacent timestamps ─────────────────────
function enrichSegments(segments) {
  if (!segments.length) return [];
  const sorted = [...segments]
    .map(s => ({ ...s, _startSec: timeToSeconds(s.time) }))
    .sort((a, b) => a._startSec - b._startSec);

  return sorted.map((seg, i) => {
    const startSec = seg._startSec;
    let endSec;
    if (i < sorted.length - 1) {
      // Use next segment's start as this segment's end
      endSec = sorted[i + 1]._startSec;
    } else {
      // Last segment: use configured default or current time if live
      endSec = startSec + DEFAULT_SEGMENT_DURATION;
    }
    return { ...seg, startSec, endSec, durationSec: Math.max(60, endSec - startSec) };
  });
}

// ── Coverage calculation ───────────────────────────────────────────────────
function coverage(enriched) {
  if (!enriched.length) return 0;
  const coveredSec = enriched.reduce((sum, s) => sum + s.durationSec, 0);
  return Math.min(100, (coveredSec / TOTAL_SECONDS) * 100);
}

// ── Hour-tick density based on zoom ───────────────────────────────────────
function getTicksForZoom(zoom) {
  if (zoom >= 12) return Array.from({ length: 24 * 4 + 1 }, (_, i) => i / 4);  // every 15 min
  if (zoom >= 4)  return Array.from({ length: 24 * 2 + 1 }, (_, i) => i / 2);  // every 30 min
  return Array.from({ length: 25 }, (_, i) => i);                               // every 1 hr
}

// ── Main component ─────────────────────────────────────────────────────────
export default function Timeline({
  cameraName,
  segments = [],
  onSelect,
  currentSegment,
  zoom = 1,
  isToday = false,
}) {
  const trackRef      = useRef(null);
  const wrapRef       = useRef(null);
  const [tooltip, setTooltip]   = useState(null);
  const [liveNow, setLiveNow]   = useState(nowSeconds);

  const enriched = useMemo(() => enrichSegments(segments), [segments]);
  const coveragePct = useMemo(() => coverage(enriched), [enriched]);

  // Live clock tick
  useEffect(() => {
    if (!isToday) return;
    const id = setInterval(() => setLiveNow(nowSeconds()), 1000);
    return () => clearInterval(id);
  }, [isToday]);

  // Auto-scroll to current time on today
  useEffect(() => {
    if (!isToday || !wrapRef.current) return;
    const t = setTimeout(() => {
      const liveFrac = liveNow / TOTAL_SECONDS;
      const scrollW  = wrapRef.current.scrollWidth;
      const clientW  = wrapRef.current.clientWidth;
      wrapRef.current.scrollLeft = liveFrac * scrollW - clientW / 2;
    }, 200);
    return () => clearTimeout(t);
  }, [isToday]); // only on mount

  const cursorLeft = currentSegment
    ? pct(timeToSeconds(currentSegment.time))
    : null;

  const handleClick = useCallback((e) => {
    if (!trackRef.current || !enriched.length) return;
    const rect = trackRef.current.getBoundingClientRect();
    const clickedSec = ((e.clientX - rect.left) / rect.width) * TOTAL_SECONDS;
    const match = enriched.find(s => clickedSec >= s.startSec && clickedSec < s.endSec);
    if (match) onSelect?.(match);
  }, [enriched, onSelect]);

  const handleMouseMove = useCallback((e) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const x   = e.clientX - rect.left;
    const sec = Math.max(0, Math.min(TOTAL_SECONDS, (x / rect.width) * TOTAL_SECONDS));
    // Find segment under cursor
    const seg = enriched.find(s => sec >= s.startSec && sec < s.endSec);
    setTooltip({ x, time: secondsToHHMM(sec), seg });
  }, [enriched]);

  const ticks = getTicksForZoom(zoom);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {/* Camera label + stats */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        paddingLeft: 2,
      }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', minWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          🎥 {cameraName}
        </span>
        {/* Coverage bar */}
        <div style={{
          flex: 1, height: 4, borderRadius: 2,
          background: 'rgba(255,255,255,0.06)',
          overflow: 'hidden', maxWidth: 100,
        }}>
          <div style={{
            height: '100%', borderRadius: 2,
            width: `${coveragePct}%`,
            background: coveragePct > 80 ? '#2ed573' : coveragePct > 40 ? '#ffa502' : '#ff4757',
            transition: 'width .3s',
          }} />
        </div>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
          {coveragePct.toFixed(0)}% · {enriched.length} seg{enriched.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Scrollable timeline row */}
      <div ref={wrapRef} style={{ overflowX: 'auto', paddingBottom: 4 }}>
        <div style={{ width: `${100 * zoom}%`, minWidth: '100%', position: 'relative' }}>

          {/* Hour ticks */}
          <div style={{ position: 'relative', height: 16, marginBottom: 4 }}>
            {ticks.map(h => {
              const isHour = Number.isInteger(h);
              return (
                <span key={h} style={{
                  position: 'absolute',
                  left: `${(h / 24) * 100}%`,
                  transform: 'translateX(-50%)',
                  fontSize: isHour ? 10 : 8,
                  color: isHour ? 'var(--text-muted)' : 'rgba(255,255,255,0.2)',
                  fontFamily: 'monospace',
                  whiteSpace: 'nowrap',
                  userSelect: 'none',
                }}>
                  {isHour ? `${String(h).padStart(2,'0')}:00` : '·'}
                </span>
              );
            })}
          </div>

          {/* Track */}
          <div
            ref={trackRef}
            onClick={handleClick}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTooltip(null)}
            style={{
              position: 'relative',
              height: 32,
              background: 'rgba(0,0,0,0.35)',
              borderRadius: 5,
              border: '1px solid rgba(255,255,255,0.07)',
              cursor: 'crosshair',
              overflow: 'visible',
            }}
          >
            {/* Hour grid lines */}
            {Array.from({ length: 23 }, (_, i) => i + 1).map(h => (
              <div key={h} style={{
                position: 'absolute',
                top: 0, bottom: 0,
                left: `${(h / 24) * 100}%`,
                width: 1,
                background: 'rgba(255,255,255,0.04)',
                pointerEvents: 'none',
              }} />
            ))}

            {/* Segments */}
            {enriched.map((seg, idx) => {
              const isActive = currentSegment?.file === seg.file;
              const left     = pct(seg.startSec);
              const width    = pct(seg.durationSec);
              return (
                <div
                  key={seg.file || idx}
                  onClick={e => { e.stopPropagation(); onSelect?.(seg); }}
                  style={{
                    position: 'absolute',
                    top: 2, bottom: 2,
                    left: `${left}%`,
                    width: `${Math.max(width, 0.15)}%`,
                    borderRadius: 3,
                    cursor: 'pointer',
                    background: isActive
                      ? 'linear-gradient(90deg, #764af1, #00c6ff)'
                      : 'linear-gradient(90deg, #00c6ff88, #0099cc88)',
                    boxShadow: isActive ? '0 0 8px rgba(0,198,255,0.6)' : 'none',
                    border: isActive ? '1px solid #00c6ff' : '1px solid rgba(0,198,255,0.3)',
                    transition: 'filter .1s, box-shadow .1s',
                    zIndex: isActive ? 4 : 2,
                  }}
                  onMouseEnter={e => { e.currentTarget.style.filter = 'brightness(1.4)'; e.currentTarget.style.zIndex = 5; }}
                  onMouseLeave={e => { e.currentTarget.style.filter = 'none'; e.currentTarget.style.zIndex = isActive ? 4 : 2; }}
                />
              );
            })}

            {/* Playback cursor */}
            {cursorLeft !== null && (
              <div style={{
                position: 'absolute',
                top: -5, bottom: -5,
                left: `${cursorLeft}%`,
                width: 2,
                transform: 'translateX(-50%)',
                background: '#764af1',
                borderRadius: 2,
                boxShadow: '0 0 8px #764af1',
                pointerEvents: 'none',
                zIndex: 8,
              }}>
                <div style={{
                  position: 'absolute', top: -5, left: '50%',
                  transform: 'translateX(-50%)',
                  width: 8, height: 8,
                  borderRadius: '50%',
                  background: '#764af1',
                  boxShadow: '0 0 6px #764af1',
                }} />
              </div>
            )}

            {/* Live cursor */}
            {isToday && (
              <div style={{
                position: 'absolute',
                top: -8, bottom: -4,
                left: `${pct(liveNow)}%`,
                width: 2,
                transform: 'translateX(-50%)',
                background: '#ff4757',
                boxShadow: '0 0 6px rgba(255,71,87,0.8)',
                pointerEvents: 'none',
                zIndex: 9,
              }}>
                {/* Triangle cap */}
                <div style={{
                  position: 'absolute', top: -5, left: '50%',
                  transform: 'translateX(-50%)',
                  width: 0, height: 0,
                  borderLeft: '4px solid transparent',
                  borderRight: '4px solid transparent',
                  borderTop: '5px solid #ff4757',
                }} />
                {/* Time label */}
                <div style={{
                  position: 'absolute', top: -20, left: '50%',
                  transform: 'translateX(-50%)',
                  background: '#ff4757',
                  color: '#fff',
                  fontSize: 9, fontWeight: 700,
                  fontFamily: 'monospace',
                  padding: '1px 4px', borderRadius: 3,
                  whiteSpace: 'nowrap',
                  lineHeight: '12px',
                }}>
                  {secondsToHHMMSS(liveNow)}
                </div>
              </div>
            )}

            {/* Hover tooltip */}
            {tooltip && (
              <div style={{
                position: 'absolute',
                bottom: 'calc(100% + 10px)',
                left: tooltip.x,
                transform: 'translateX(-50%)',
                background: 'var(--bg-surface, #1a1f2e)',
                border: '1px solid rgba(255,255,255,0.15)',
                borderRadius: 6,
                padding: '6px 10px',
                fontSize: 11,
                fontFamily: 'monospace',
                color: 'var(--text-primary)',
                whiteSpace: 'nowrap',
                pointerEvents: 'none',
                zIndex: 20,
                boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
              }}>
                <div style={{ color: '#00c6ff', fontWeight: 700 }}>{tooltip.time}</div>
                {tooltip.seg && (
                  <>
                    <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
                      {secondsToHHMM(tooltip.seg.startSec)} → {secondsToHHMM(tooltip.seg.endSec)}
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {formatDuration(tooltip.seg.durationSec)}
                      {tooltip.seg.sizeBytes ? ` · ${formatBytes(tooltip.seg.sizeBytes)}` : ''}
                    </div>
                    <div style={{ color: '#764af1', marginTop: 2 }}>Click to play ▶</div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Empty state */}
          {enriched.length === 0 && (
            <div style={{
              textAlign: 'center', padding: '6px 0',
              color: 'rgba(255,255,255,0.15)', fontSize: 11,
              fontStyle: 'italic',
            }}>
              No recordings for this date
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
