'use strict';

const { spawn }  = require('child_process');
const http       = require('http');

// ── Config ─────────────────────────────────────────────────────────────────
const NGROK_BIN      = process.env.NGROK_BIN || 'ngrok';
const BACKEND_PORT   = process.env.PORT || 3001;
const NGROK_API_PORT = 4040;

// ── State ──────────────────────────────────────────────────────────────────
let proc      = null;
let status    = 'stopped';   // stopped | starting | running | stopping | error
let publicUrl = null;
let urlPollTimer = null;

const logs = [];
const MAX_LOGS = 200;

function addLog(level, message) {
  logs.push({ timestamp: new Date().toISOString(), source: 'ngrok', level, message });
  if (logs.length > MAX_LOGS) logs.shift();
  const fn = level === 'error' ? console.error : console.log;
  fn(`[ngrok] ${message}`);
}

// ── Fetch public URL from ngrok local API ──────────────────────────────────
function fetchPublicUrl() {
  return new Promise((resolve) => {
    const req = http.get(
      { hostname: 'localhost', port: NGROK_API_PORT, path: '/api/tunnels', timeout: 2000 },
      (res) => {
        let raw = '';
        res.on('data', c => (raw += c));
        res.on('end', () => {
          try {
            const tunnels = JSON.parse(raw).tunnels || [];
            const https   = tunnels.find(t => t.proto === 'https');
            resolve(https?.public_url || tunnels[0]?.public_url || null);
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on('error',   () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

function startUrlPoll() {
  stopUrlPoll();
  let attempts = 0;
  urlPollTimer = setInterval(async () => {
    attempts++;
    const url = await fetchPublicUrl();
    if (url) {
      publicUrl = url;
      status    = 'running';
      addLog('info', `✅ Tunnel active → ${url}`);
      stopUrlPoll();
    } else if (attempts >= 20) {
      stopUrlPoll();
      if (status === 'starting') {
        addLog('warn', 'Could not retrieve public URL after 20s — check ngrok authtoken');
      }
    }
  }, 1000);
}

function stopUrlPoll() {
  if (urlPollTimer) { clearInterval(urlPollTimer); urlPollTimer = null; }
}

// ── Public API ─────────────────────────────────────────────────────────────
const NgrokService = {

  start(authtoken) {
    if (proc) return { ok: false, error: 'ngrok is already running' };

    const token = authtoken || process.env.NGROK_AUTHTOKEN || '';
    const args  = ['http', String(BACKEND_PORT), '--log=stdout', '--log-format=json'];
    if (token) args.push(`--authtoken=${token}`);

    addLog('info', `Starting ngrok → localhost:${BACKEND_PORT}…`);
    status    = 'starting';
    publicUrl = null;

    try {
      proc = spawn(NGROK_BIN, args, { stdio: 'pipe' });

      proc.stdout.on('data', chunk => {
        chunk.toString().trim().split('\n').filter(Boolean).forEach(line => {
          try {
            const obj = JSON.parse(line);
            const msg = obj.msg || line;
            const lvl = obj.level === 'error' ? 'error' : obj.level === 'warn' ? 'warn' : 'info';
            addLog(lvl, msg);
          } catch {
            addLog('info', line);
          }
        });
      });

      proc.stderr.on('data', chunk => {
        chunk.toString().trim().split('\n').filter(Boolean)
          .forEach(l => addLog('error', l));
      });

      proc.on('close', code => {
        addLog(code === 0 ? 'info' : 'error', `ngrok exited (code ${code})`);
        proc      = null;
        status    = 'stopped';
        publicUrl = null;
        stopUrlPoll();
      });

      proc.on('error', err => {
        addLog('error', `Spawn error: ${err.message} — is ngrok installed and on PATH?`);
        proc   = null;
        status = 'error';
        stopUrlPoll();
      });

      startUrlPoll();
      return { ok: true };
    } catch (err) {
      status = 'error';
      addLog('error', `Failed to start ngrok: ${err.message}`);
      return { ok: false, error: err.message };
    }
  },

  stop() {
    stopUrlPoll();
    if (!proc) { status = 'stopped'; publicUrl = null; return; }
    addLog('info', 'Stopping ngrok…');
    status = 'stopping';
    try {
      proc.kill(process.platform === 'win32' ? 'SIGTERM' : 'SIGINT');
    } catch (_) {}
    proc      = null;
    status    = 'stopped';
    publicUrl = null;
  },

  async getPublicUrl() {
    if (publicUrl) return publicUrl;
    return await fetchPublicUrl();
  },

  getStatus: () => ({ status, publicUrl }),
  getLogs:   () => logs,
};

module.exports = NgrokService;
