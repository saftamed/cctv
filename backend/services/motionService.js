'use strict';

const { spawn }          = require('child_process');
const fs                 = require('fs');
const path               = require('path');
const CameraService      = require('./cameraService');
const { sendMotionClip } = require('./telegramService');

const OUTPUT_DIR      = path.resolve(__dirname, '..', process.env.RECORDINGS_DIR || '../../recordings', 'motion');
const SCENE_THRESHOLD = 0.1;
const COOLDOWN_MS     = 10_000;
const CLIP_DURATION   = 10;

// ── Retry config (mirrors processManager) ─────────────────────────────────
const MAX_RETRIES  = 10;
const BASE_BACKOFF = 5_000;   // 5 s, doubles each crash, capped at 60 s
const WATCHDOG_MS  = 8_000;   // heartbeat interval

/*
 * detectors[cameraId] = {
 *   proc          – child_process | null
 *   status        – 'active' | 'stopped' | 'retrying' | 'disabled' | 'error' | 'failed'
 *   lastMotion    – ISO string | null
 *   triggers      – number
 *   retries       – number
 *   manuallyStopped – boolean   ← prevents auto-restart after explicit stop
 *   retryTimer    – Timeout | null
 *   cam           – camera object (cached so we can re-spawn without DB)
 *   cameraName    – string
 * }
 */
let detectors = {};

if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

function log(msg) { console.log(`[Motion] ${msg}`); }

// ── Core spawn ─────────────────────────────────────────────────────────────
function spawnDetector(cam) {
  const existing = detectors[cam.id];

  // Guard: already alive
  if (existing?.proc && !existing.proc.killed) return;

  // Guard: manually stopped — don't auto-restart
  if (existing?.manuallyStopped) return;

  log(`▶ Starting detector for ${cam.name} (retry ${existing?.retries ?? 0})`);

  let lastTrigger = 0;
  let isRecording = false;

  const proc = spawn('ffmpeg', [
    '-y',
    '-rtsp_transport', 'tcp',
    '-i', `rtsp://localhost:8558/${cam.id}`,
    '-vf', `scale=320:180,fps=5,select='gt(scene,${SCENE_THRESHOLD})',metadata=print`,
    '-an', '-f', 'null', '-',
  ]);

  // Merge/preserve cumulative stats
  detectors[cam.id] = {
    proc,
    status:         'active',
    lastMotion:     existing?.lastMotion  ?? null,
    triggers:       existing?.triggers    ?? 0,
    retries:        existing?.retries     ?? 0,
    manuallyStopped: false,
    retryTimer:     null,
    cam,
    cameraName:     cam.name,
  };

  proc.stderr.on('data', data => {
    const line = data.toString();
    if (line.includes('scene_score')) {
      const now = Date.now();
      if (!isRecording && now - lastTrigger > COOLDOWN_MS) {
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

  // ── Clip recorder ────────────────────────────────────────────────────────
  function recordClip(cam) {
    const ts     = new Date().toISOString().replace(/[:.]/g, '-');
    const date   = ts.slice(0, 10);
    const camDir = path.join(OUTPUT_DIR, cam.id, date);
    if (!fs.existsSync(camDir)) fs.mkdirSync(camDir, { recursive: true });

    const file = path.join(camDir, `motion-${ts}.mp4`);
    const rec  = spawn('ffmpeg', [
      '-y', '-rtsp_transport', 'tcp',
      '-i', `rtsp://localhost:8558/${cam.id}`,
      '-t', String(CLIP_DURATION),
      '-c', 'copy', '-movflags', '+faststart', file,
    ]);

    rec.on('exit', () => {
      log(`🎥 Saved clip for ${cam.name}: ${file}`);
      isRecording = false;
      if (cam.telegram_enabled === 1 || cam.telegram_enabled === true)
        sendMotionClip(cam.name, file);
    });
  }
}

// ── Auto-restart with exponential back-off ─────────────────────────────────
function scheduleRestart(cam) {
  const d = detectors[cam.id];
  if (!d) return;

  // Don't restart if manually stopped or motion disabled
  if (d.manuallyStopped) return;
  if (cam.motion_enabled !== 1 && cam.motion_enabled !== true) return;

  // Hit max retries → mark failed, stop trying
  if (d.retries >= MAX_RETRIES) {
    d.status = 'failed';
    log(`🛑 ${cam.name}: max retries (${MAX_RETRIES}) reached. Manual restart required.`);
    return;
  }

  // Clear any pending timer
  if (d.retryTimer) { clearTimeout(d.retryTimer); d.retryTimer = null; }

  d.retries++;
  const delay = Math.min(BASE_BACKOFF * Math.pow(2, d.retries - 1), 60_000);
  d.status     = 'retrying';
  log(`⏳ ${cam.name}: retry ${d.retries}/${MAX_RETRIES} in ${(delay / 1000).toFixed(0)}s`);

  d.retryTimer = setTimeout(() => {
    if (detectors[cam.id]?.manuallyStopped) return;
    spawnDetector(cam);
  }, delay);
}

// ── Watchdog: catches processes that die without firing 'close' ────────────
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

// ── MotionService public API ───────────────────────────────────────────────
const MotionService = {

  startAll: async () => {
    try {
      const cameras = await CameraService.getAllCameras();
      for (const cam of cameras) {
        if (cam.motion_enabled === 1 || cam.motion_enabled === true) {
          // Reset manual-stop flag on global start
          if (detectors[cam.id]) detectors[cam.id].manuallyStopped = false;
          spawnDetector(cam);
        } else {
          detectors[cam.id] = {
            proc: null, status: 'disabled',
            lastMotion: null, triggers: 0,
            retries: 0, manuallyStopped: true,
            retryTimer: null, cam, cameraName: cam.name,
          };
        }
      }
    } catch (err) {
      console.error('[Motion] startAll error:', err);
    }
  },

  stopAll: () => {
    Object.entries(detectors).forEach(([id, d]) => {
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
        d.retries         = 0;    // Reset retry counter on manual start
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
        status:      d.status,
        lastMotion:  d.lastMotion,
        triggers:    d.triggers,
        retries:     d.retries,
        cameraName:  d.cameraName,
      };
    });
    return out;
  },
};

module.exports = MotionService;
