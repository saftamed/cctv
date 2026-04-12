'use strict';

const { spawn }          = require('child_process');
const fs                 = require('fs');
const path               = require('path');
const CameraService      = require('./cameraService');
const MediaMtxService    = require('./mediamtxService');
const { sendMotionClip } = require('./telegramService');

const OUTPUT_DIR         = path.resolve(__dirname, '..', process.env.RECORDINGS_DIR || '../../recordings', 'motion');
const DEFAULT_SCENE_THRESHOLD = 0.1;  // fallback when not set per-camera
const COOLDOWN_MS        = 10_000;
const DEFAULT_CLIP_DURATION = 10;

const MAX_RETRIES  = 10;
const BASE_BACKOFF = 5_000;
const WATCHDOG_MS  = 8_000;

let detectors = {};

if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

function log(msg) { console.log(`[Motion] ${msg}`); }

// ── Schedule check ─────────────────────────────────────────────────────────
function isInSchedule(cam) {
  if (!cam.motion_schedule_enabled) return true;
  const from = cam.motion_time_from || '00:00';
  const to   = cam.motion_time_to   || '23:59';
  const now  = new Date();
  const hhmm = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
  if (from <= to) return hhmm >= from && hhmm <= to;
  return hhmm >= from || hhmm <= to;    // overnight
}

// ── Core spawn ─────────────────────────────────────────────────────────────
function spawnDetector(cam) {
  const existing = detectors[cam.id];
  if (existing?.proc && !existing.proc.killed) return;
  if (existing?.manuallyStopped) return;

  // ── Pick the right input stream ──────────────────────────────────────────
  // Use {id}_sub (substream via MediaMTX) when substream is enabled,
  // otherwise fall back to the main stream path.
  const motionInput = MediaMtxService.getMotionStreamPath(cam);
  const threshold   = (cam.motion_scene_threshold != null && !isNaN(Number(cam.motion_scene_threshold)))
    ? Number(cam.motion_scene_threshold)
    : DEFAULT_SCENE_THRESHOLD;

  const subEnabled = cam.substream_enabled === 1 || cam.substream_enabled === true;
  log(`▶ Starting detector for ${cam.name} — input: ${subEnabled ? 'substream' : 'mainstream'} (${motionInput}) — threshold: ${threshold}`);

  let lastTrigger = 0;
  let isRecording = false;

  const proc = spawn('ffmpeg', [
    '-y',
    '-rtsp_transport', 'tcp',
    '-i', motionInput,
    '-vf', `scale=320:180,fps=5,select='gt(scene,${threshold})',metadata=print`,
    '-an', '-f', 'null', '-',
  ]);

  detectors[cam.id] = {
    proc,
    status:          'active',
    lastMotion:      existing?.lastMotion ?? null,
    triggers:        existing?.triggers   ?? 0,
    retries:         existing?.retries    ?? 0,
    manuallyStopped: false,
    retryTimer:      null,
    cam,
    cameraName:      cam.name,
    motionInput,
  };

  proc.stderr.on('data', data => {
    const line = data.toString();
    if (line.includes('scene_score')) {
      const now = Date.now();
      if (!isRecording && now - lastTrigger > COOLDOWN_MS && isInSchedule(cam)) {
        detectors[cam.id].lastMotion = new Date().toISOString();
        detectors[cam.id].triggers++;
        log(`🚨 Motion detected on ${cam.name}`);
        recordClip(cam);
        lastTrigger = now;
        isRecording = true;
      }
    }
  });

  proc.on('error', err => {
    log(`Error on ${cam.name}: ${err.message}`);
    if (detectors[cam.id]) {
      detectors[cam.id].proc   = null;
      detectors[cam.id].status = 'error';
    }
    scheduleRestart(cam);
  });

  proc.on('close', code => {
    const d = detectors[cam.id];
    if (!d) return;
    d.proc   = null;
    d.status = 'stopped';
    log(`❌ Detector stopped for ${cam.name} (code ${code})`);
    scheduleRestart(cam);
  });

  // ── Record clip from the MAIN stream (always) ──────────────────────────
  // Motion detection uses substream for efficiency; the recorded clip
  // always comes from the main stream for full quality.
  function recordClip(cam) {
    const duration    = Number(cam.motion_clip_duration) || DEFAULT_CLIP_DURATION;
    const recordInput = `rtsp://localhost:8558/${cam.id}`;   // always main stream

    const ts     = new Date().toISOString().replace(/[:.]/g, '-');
    const date   = ts.slice(0, 10);
    const camDir = path.join(OUTPUT_DIR, cam.id, date);
    if (!fs.existsSync(camDir)) fs.mkdirSync(camDir, { recursive: true });

    const file = path.join(camDir, `motion-${ts}.mp4`);
    const rec  = spawn('ffmpeg', [
      '-y', '-rtsp_transport', 'tcp',
      '-i', recordInput,
      '-t', String(duration),
      '-c', 'copy', '-movflags', '+faststart', file,
    ]);

    rec.on('exit', () => {
      log(`🎥 Saved clip (${duration}s) for ${cam.name}: ${file}`);
      isRecording = false;
      if (cam.telegram_enabled === 1 || cam.telegram_enabled === true)
        sendMotionClip(cam.name, file);
    });
  }
}

// ── Auto-restart with back-off ─────────────────────────────────────────────
function scheduleRestart(cam) {
  const d = detectors[cam.id];
  if (!d) return;
  if (d.manuallyStopped) return;
  if (cam.motion_enabled !== 1 && cam.motion_enabled !== true) return;
  if (d.retries >= MAX_RETRIES) {
    d.status = 'failed';
    log(`🛑 ${cam.name}: max retries (${MAX_RETRIES}) reached.`);
    return;
  }
  if (d.retryTimer) { clearTimeout(d.retryTimer); d.retryTimer = null; }
  d.retries++;
  const delay = Math.min(BASE_BACKOFF * Math.pow(2, d.retries - 1), 60_000);
  d.status     = 'retrying';
  log(`⏳ ${cam.name}: retry ${d.retries}/${MAX_RETRIES} in ${(delay/1000).toFixed(0)}s`);
  d.retryTimer = setTimeout(() => {
    if (detectors[cam.id]?.manuallyStopped) return;
    spawnDetector(cam);
  }, delay);
}

// ── Watchdog ───────────────────────────────────────────────────────────────
setInterval(() => {
  Object.values(detectors).forEach(d => {
    if (d.manuallyStopped) return;
    if (d.status === 'active' && (!d.proc || d.proc.killed)) {
      log(`👁 Watchdog: ${d.cameraName} found dead — rescheduling…`);
      d.proc   = null;
      d.status = 'stopped';
      scheduleRestart(d.cam);
    }
  });
}, WATCHDOG_MS);

// ── Public API ─────────────────────────────────────────────────────────────
const MotionService = {

  startAll: async () => {
    try {
      const cameras = await CameraService.getAllCameras();
      for (const cam of cameras) {
        if (cam.motion_enabled === 1 || cam.motion_enabled === true) {
          if (detectors[cam.id]) detectors[cam.id].manuallyStopped = false;
          spawnDetector(cam);
        } else {
          detectors[cam.id] = {
            proc: null, status: 'disabled', lastMotion: null,
            triggers: 0, retries: 0, manuallyStopped: true,
            retryTimer: null, cam, cameraName: cam.name,
          };
        }
      }
    } catch (err) {
      console.error('[Motion] startAll error:', err);
    }
  },

  stopAll: () => {
    Object.values(detectors).forEach(d => {
      if (d.retryTimer) { clearTimeout(d.retryTimer); d.retryTimer = null; }
      d.manuallyStopped = true;
      if (d.proc) { try { d.proc.kill('SIGINT'); } catch (_) {} }
      d.proc   = null;
      d.status = 'stopped';
    });
    log('⏹ All detectors stopped.');
  },

  startDetector: async (cameraId) => {
    try {
      const cam = await CameraService.getCameraById(cameraId);
      if (!cam) return;
      const d = detectors[cameraId];
      if (d) {
        d.manuallyStopped = false;
        d.retries         = 0;
        if (d.retryTimer) { clearTimeout(d.retryTimer); d.retryTimer = null; }
      }
      spawnDetector(cam);
    } catch (err) {
      console.error(`[Motion] startDetector error: ${err.message}`);
    }
  },

  stopDetector: (cameraId) => {
    const d = detectors[cameraId];
    if (!d) return;
    if (d.retryTimer) { clearTimeout(d.retryTimer); d.retryTimer = null; }
    d.manuallyStopped = true;
    if (d.proc) { try { d.proc.kill('SIGINT'); } catch (_) {} }
    d.proc   = null;
    d.status = 'stopped';
    log(`⏹ Detector manually stopped for ${d.cameraName}`);
  },

  restartDetector: async (cameraId) => {
    MotionService.stopDetector(cameraId);
    await new Promise(r => setTimeout(r, 1000));
    await MotionService.startDetector(cameraId);
  },

  getStatus: () => {
    const out = {};
    Object.entries(detectors).forEach(([id, d]) => {
      out[id] = {
        status:          d.status,
        lastMotion:      d.lastMotion,
        triggers:        d.triggers,
        retries:         d.retries,
        cameraName:      d.cameraName,
        scheduleEnabled: d.cam?.motion_schedule_enabled ? true : false,
        timeFrom:        d.cam?.motion_time_from  || '00:00',
        timeTo:          d.cam?.motion_time_to    || '23:59',
        clipDuration:    d.cam?.motion_clip_duration || DEFAULT_CLIP_DURATION,
        inScheduleNow:   isInSchedule(d.cam || {}),
        substreamEnabled: d.cam?.substream_enabled === 1 || d.cam?.substream_enabled === true,
        motionInput:      d.motionInput || null,
      };
    });
    return out;
  },
};

module.exports = MotionService;
