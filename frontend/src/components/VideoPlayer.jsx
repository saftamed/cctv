import { useRef, useState, useEffect, useCallback } from 'react';

const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4, 8];

function formatTime(secs) {
  if (!secs || isNaN(secs)) return '00:00';
  const m = Math.floor(secs / 60).toString().padStart(2, '0');
  const s = Math.floor(secs % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function VideoPlayer({ src, title, onEnded, onPrev, onNext, hasPrev = false, hasNext = false }) {
  const videoRef    = useRef(null);
  const progressRef = useRef(null);
  const hideTimer   = useRef(null);

  const [playing,     setPlaying]     = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration,    setDuration]    = useState(0);
  const [speed,       setSpeed]       = useState(1);
  const [volume,      setVolume]      = useState(1);
  const [muted,       setMuted]       = useState(false);
  const [fullscreen,  setFullscreen]  = useState(false);
  const [controlsVis, setControlsVis] = useState(true);
  const [buffered,    setBuffered]    = useState(0);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !src) return;
    v.load();
    v.playbackRate = speed;
    v.volume = volume;
    v.muted = muted;
    v.play().catch(() => {});
  }, [src]);

  const resetHideTimer = useCallback(() => {
    setControlsVis(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setControlsVis(false);
    }, 3000);
  }, []);

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  useEffect(() => {
    const handler = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    v.paused ? v.play() : v.pause();
    resetHideTimer();
  };

  const seek = (delta) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
  };

  const handleProgressClick = (e) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    const rect = progressRef.current.getBoundingClientRect();
    v.currentTime = ((e.clientX - rect.left) / rect.width) * v.duration;
  };

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    setMuted(val === 0);
    if (videoRef.current) { videoRef.current.volume = val; videoRef.current.muted = val === 0; }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  };

  const toggleFullscreen = () => {
    const wrapper = videoRef.current?.closest('.vp-root');
    if (!wrapper) return;
    document.fullscreenElement ? document.exitFullscreen?.() : wrapper.requestFullscreen?.();
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    setCurrentTime(v.currentTime);
    if (v.buffered.length > 0)
      setBuffered((v.buffered.end(v.buffered.length - 1) / v.duration) * 100);
  };

  const handleKeyDown = (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    ({
      ' ':          () => { e.preventDefault(); togglePlay(); },
      'ArrowRight': () => { e.preventDefault(); seek(10); },
      'ArrowLeft':  () => { e.preventDefault(); seek(-10); },
      'ArrowUp':    () => { e.preventDefault(); seek(30); },
      'ArrowDown':  () => { e.preventDefault(); seek(-30); },
      'm': toggleMute,
      'f': toggleFullscreen,
      '>': cycleSpeed,
      '<': () => {
        const prev = SPEEDS[(SPEEDS.indexOf(speed) - 1 + SPEEDS.length) % SPEEDS.length];
        setSpeed(prev);
        if (videoRef.current) videoRef.current.playbackRate = prev;
      },
    })[e.key]?.();
  };

  const progress = duration ? (currentTime / duration) * 100 : 0;
  const volIcon  = muted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊';

  return (
    <div
      className="vp-root"
      tabIndex={0}
      onMouseMove={resetHideTimer}
      onMouseLeave={() => playing && setControlsVis(false)}
      onKeyDown={handleKeyDown}
      style={{
        position: 'relative',
        width: '100%',
        /* 16:9 aspect ratio box — controls and video both live inside this */
        paddingBottom: src ? '56.25%' : '0',
        minHeight: src ? 0 : 200,
        background: '#000',
        borderRadius: 10,
        overflow: 'hidden',
        outline: 'none',
      }}
    >
      {src ? (
        <>
          {/* ── Video fills the entire aspect-ratio box ── */}
          <video
            ref={videoRef}
            src={src}
            playsInline
            onClick={togglePlay}
            onPlay={() => { setPlaying(true); resetHideTimer(); }}
            onPause={() => { setPlaying(false); setControlsVis(true); }}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={() => setDuration(videoRef.current?.duration || 0)}
            onEnded={() => { setPlaying(false); setControlsVis(true); onEnded?.(); }}
            onError={(e) => {
              const err = e.currentTarget.error;
              if (err) alert(`Video error ${err.code}: ${err.message}`);
            }}
            style={{
              position: 'absolute', inset: 0,
              width: '100%', height: '100%',
              objectFit: 'contain',
              cursor: controlsVis ? 'default' : 'none',
            }}
          />

          {/* ── Top gradient + title ── */}
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0,
            padding: '12px 14px 32px',
            background: 'linear-gradient(to bottom, rgba(0,0,0,0.72) 0%, transparent 100%)',
            opacity: controlsVis ? 1 : 0,
            transition: 'opacity 0.25s',
            pointerEvents: 'none',
          }}>
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.9)', fontWeight: 500 }}>{title}</span>
          </div>

          {/* ── Bottom gradient + controls ── */}
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            padding: '32px 10px 8px',
            background: 'linear-gradient(to top, rgba(0,0,0,0.82) 0%, transparent 100%)',
            opacity: controlsVis ? 1 : 0,
            transition: 'opacity 0.25s',
            display: 'flex', flexDirection: 'column', gap: 5,
          }}>

            {/* Progress bar */}
            <div
              ref={progressRef}
              onClick={handleProgressClick}
              style={{
                position: 'relative', height: 3, borderRadius: 2,
                background: 'rgba(255,255,255,0.18)', cursor: 'pointer', marginBottom: 2,
              }}
            >
              <div style={{ position: 'absolute', inset: 0, width: `${buffered}%`, background: 'rgba(255,255,255,0.22)', borderRadius: 2 }} />
              <div style={{ position: 'absolute', inset: 0, width: `${progress}%`, background: '#e74c3c', borderRadius: 2 }} />
              <div style={{
                position: 'absolute', top: '50%', left: `${progress}%`,
                transform: 'translate(-50%,-50%)',
                width: 11, height: 11, borderRadius: '50%',
                background: '#fff', boxShadow: '0 0 3px rgba(0,0,0,0.7)',
              }} />
            </div>

            {/* Button row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>

              <CtrlBtn onClick={onPrev} disabled={!hasPrev} title="Previous segment">⏮</CtrlBtn>
              <CtrlBtn onClick={() => seek(-10)} title="Back 10s">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="white"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/></svg>
              </CtrlBtn>

              <CtrlBtn onClick={togglePlay} large title={playing ? 'Pause (Space)' : 'Play (Space)'}>
                {playing
                  ? <svg width="17" height="17" viewBox="0 0 24 24" fill="white"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
                  : <svg width="17" height="17" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>
                }
              </CtrlBtn>

              <CtrlBtn onClick={() => seek(10)} title="Forward 10s">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="white"><path d="M12 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z"/></svg>
              </CtrlBtn>
              <CtrlBtn onClick={onNext} disabled={!hasNext} title="Next segment">⏭</CtrlBtn>

              <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.75)', fontFamily: 'monospace', marginLeft: 4, whiteSpace: 'nowrap' }}>
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>

              <div style={{ flex: 1 }} />

              <CtrlBtn onClick={toggleMute} title="Mute (M)" style={{ fontSize: 13 }}>{volIcon}</CtrlBtn>
              <input
                type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume}
                onChange={handleVolumeChange}
                style={{ width: 52, accentColor: '#e74c3c', cursor: 'pointer' }}
              />

              <CtrlBtn onClick={cycleSpeed} title="Speed (>)" style={{ fontFamily: 'monospace', fontSize: 10, fontWeight: 700, minWidth: 30 }}>
                {speed}x
              </CtrlBtn>

              <CtrlBtn onClick={toggleFullscreen} title="Fullscreen (F)">
                {fullscreen
                  ? <svg width="14" height="14" viewBox="0 0 24 24" fill="white"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>
                  : <svg width="14" height="14" viewBox="0 0 24 24" fill="white"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>
                }
              </CtrlBtn>
            </div>
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 200, gap: 10, color: 'rgba(255,255,255,0.35)' }}>
          <span style={{ fontSize: 34 }}>🎬</span>
          <span style={{ fontSize: 12 }}>Select a segment from the timeline to play</span>
        </div>
      )}
    </div>
  );
}

function CtrlBtn({ children, onClick, disabled, title, large, style }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        background: 'none', border: 'none', color: 'white',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.3 : 1,
        padding: large ? '3px 7px' : '3px 5px',
        borderRadius: 4,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: large ? 17 : 15,
        transition: 'background 0.12s',
        ...style,
      }}
      onMouseEnter={e => !disabled && (e.currentTarget.style.background = 'rgba(255,255,255,0.14)')}
      onMouseLeave={e => (e.currentTarget.style.background = 'none')}
    >
      {children}
    </button>
  );
}
