'use strict';
const { spawn } = require('child_process');
const path = require('path');
const MotionService = require('./motionService');

const MEDIAMTX_BIN = path.resolve(__dirname, '../../mediamtx');
const GO2RTC_BIN   = path.resolve(__dirname, '../../go2rtc');
const CWD          = path.resolve(__dirname, '../../');

const MAX_LOGS       = 300;
const WATCHDOG_MS    = 5000;   // Check every 5 s
const MAX_RETRIES    = 10;     // Stop auto-restart after 10 consecutive crashes
const BASE_BACKOFF   = 3000;   // ms — doubles each retry, capped at 60 s

let systemLogs = [];

// ── Per-service state ──────────────────────────────────────────────────────
const svc = {
  mediamtx: { proc: null, status: 'stopped', retries: 0, lastStart: null, autoRestart: true, enabled: true },
  go2rtc:   { proc: null, status: 'stopped', retries: 0, lastStart: null, autoRestart: true, enabled: true },
};

// ── Logging ────────────────────────────────────────────────────────────────
function addLog(source, level, message) {
  const timestamp = new Date().toISOString();
  systemLogs.push({ timestamp, source, level, message });
  if (systemLogs.length > MAX_LOGS) systemLogs.shift();
  if (level === 'error') console.error(`[${source}] ERR: ${message}`);
  else                   console.log(`[${source}] ${message}`);
}


// ── Kill any orphan process holding a port ─────────────────────────────────
const PORTS = { mediamtx: [8554, 8888, 8889], go2rtc: [1984, 8555] };

function freeOrphanPorts(name) {
  const { execSync } = require('child_process');
  (PORTS[name] || []).forEach(port => {
    try {
      if (process.platform === 'win32') {
        const out = execSync('netstat -ano | findstr :' + port, { encoding: 'utf8', stdio: ['pipe','pipe','ignore'] });
        const pid = out.trim().split(/\s+/).pop();
        if (pid && !isNaN(pid)) execSync('taskkill /PID ' + pid + ' /F', { stdio: 'ignore' });
      } else {
        execSync('fuser -k ' + port + '/tcp 2>/dev/null || true', { stdio: 'ignore' });
      }
    } catch (_) {}
  });
}

// ── Core spawn logic ───────────────────────────────────────────────────────
function spawnProcess(name) {
  const s = svc[name];
  if (s.proc && !s.proc.killed) return; // Already alive

  const bin = name === 'mediamtx' ? MEDIAMTX_BIN : GO2RTC_BIN;
  addLog('watchdog', 'info', `Starting ${name} (attempt ${s.retries + 1})…`);
  s.status   = 'starting';
  s.lastStart = new Date().toISOString();

  // Free any orphan processes holding the port
  freeOrphanPorts(name);

  try {
    const proc = spawn(bin, [], { cwd: CWD, stdio: 'pipe' });
    s.proc   = proc;
    s.status = 'running';

    if (name === 'mediamtx') {
      setTimeout(() => {
        if (s.status === 'running') {
          addLog('watchdog', 'info', 'MediaMTX ready — starting motion detectors…');
          MotionService.startAll();
        }
      }, 3000);
    }

    proc.stdout.on('data', d =>
      d.toString().trim().split('\n').filter(Boolean).forEach(m => addLog(name, 'info', m))
    );
    proc.stderr.on('data', d =>
      d.toString().trim().split('\n').filter(Boolean).forEach(m => addLog(name, 'error', m))
    );

    proc.on('close', code => {
      s.proc   = null;
      s.status = 'stopped';
      addLog('watchdog', code === 0 ? 'info' : 'error', `${name} exited (code ${code})`);

      if (name === 'mediamtx') {
        addLog('watchdog', 'info', 'Stopping motion detectors — MediaMTX exited.');
        MotionService.stopAll();
      }

      // Auto-restart with back-off
      if (s.autoRestart && s.enabled && s.retries < MAX_RETRIES) {
        s.retries++;
        const delay = Math.min(BASE_BACKOFF * Math.pow(2, s.retries - 1), 60000);
        addLog('watchdog', 'warn', `${name} will restart in ${(delay/1000).toFixed(0)}s (retry ${s.retries}/${MAX_RETRIES})`);
        s.status = 'retrying';
        setTimeout(() => { if (s.autoRestart && s.enabled) spawnProcess(name); }, delay);
      } else if (s.retries >= MAX_RETRIES) {
        s.status = 'failed';
        addLog('watchdog', 'error', `${name} hit max retries (${MAX_RETRIES}). Manual restart required.`);
      }
    });

  } catch (err) {
    s.proc   = null;
    s.status = 'error';
    addLog('watchdog', 'error', `Failed to spawn ${name}: ${err.message}`);
  }
}

function killProcess(name) {
  const s = svc[name];
  s.autoRestart = false; // Prevent watchdog from restarting
  s.retries     = 0;
  if (s.proc) {
    addLog('watchdog', 'info', `Stopping ${name}…`);
    s.status = 'stopping';
    try {
      if (process.platform === 'win32') {
        const { execSync } = require('child_process');
        try { execSync(`taskkill /pid ${s.proc.pid} /f /t`); } catch (_) {}
      } else {
        s.proc.kill('SIGINT');
      }
    } catch (e) {
      addLog('watchdog', 'error', `Kill ${name} failed: ${e.message}`);
    }
    s.proc = null;
  }
  s.status = 'stopped';
}

// ── Watchdog heartbeat ─────────────────────────────────────────────────────
setInterval(() => {
  for (const name of ['go2rtc', 'mediamtx']) {
    const s = svc[name];
    if (!s.enabled || !s.autoRestart) continue;
    if (s.status === 'running' && (!s.proc || s.proc.killed)) {
      addLog('watchdog', 'warn', `${name} found dead by watchdog — scheduling restart…`);
      s.status  = 'stopped';
      s.proc    = null;
      spawnProcess(name);
    }
  }
}, WATCHDOG_MS);

// ── Public API ─────────────────────────────────────────────────────────────
const ProcessManager = {

  startAll: () => {
    ['go2rtc', 'mediamtx'].forEach(n => {
      svc[n].autoRestart = true;
      svc[n].enabled     = true;
      svc[n].retries     = 0;
    });
    spawnProcess('go2rtc');
    setTimeout(() => spawnProcess('mediamtx'), 2000);
  },

  stopAll: () => {
    killProcess('mediamtx');
    killProcess('go2rtc');
    MotionService.stopAll();
  },

  restartAll: () => {
    addLog('watchdog', 'info', 'Restarting all services…');
    ProcessManager.stopAll();
    setTimeout(() => ProcessManager.startAll(), 3000);
  },

  // Per-service controls
  startService: (name) => {
    if (!svc[name]) return false;
    svc[name].autoRestart = true;
    svc[name].enabled     = true;
    svc[name].retries     = 0;
    spawnProcess(name);
    return true;
  },

  stopService: (name) => {
    if (!svc[name]) return false;
    killProcess(name);
    if (name === 'mediamtx') MotionService.stopAll();
    return true;
  },

  restartService: (name) => {
    if (!svc[name]) return false;
    addLog('watchdog', 'info', `Restarting ${name}…`);
    killProcess(name);
    setTimeout(() => {
      svc[name].autoRestart = true;
      svc[name].enabled     = true;
      svc[name].retries     = 0;
      spawnProcess(name);
    }, 2000);
    return true;
  },

  getStatus: () => ({
    go2rtc:   { status: svc.go2rtc.status,   retries: svc.go2rtc.retries,   lastStart: svc.go2rtc.lastStart,   autoRestart: svc.go2rtc.autoRestart },
    mediamtx: { status: svc.mediamtx.status, retries: svc.mediamtx.retries, lastStart: svc.mediamtx.lastStart, autoRestart: svc.mediamtx.autoRestart },
    motion:   MotionService.getStatus(),
  }),

  getLogs:   ()  => systemLogs,
  clearLogs: ()  => { systemLogs = []; },
};

module.exports = ProcessManager;

