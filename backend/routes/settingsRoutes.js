'use strict';

/**
 * Settings Routes
 *
 * GET  /api/settings           → app settings (json file)
 * PUT  /api/settings           → save app settings
 * POST /api/settings/reset     → restore app defaults
 *
 * GET  /api/settings/recording → read recording config from mediamtx.yml
 * PUT  /api/settings/recording → write recording config to mediamtx.yml
 *                                 + restart mediamtx so it picks up changes
 */

const router = require('express').Router();
const fs     = require('fs');
const path   = require('path');
const yaml   = require('js-yaml');

const SETTINGS_FILE    = path.resolve(__dirname, '../settings.json');
const MEDIAMTX_YML     = path.resolve(__dirname, '../../mediamtx.yml');

// ── App settings ───────────────────────────────────────────────────────────
function defaults() {
  return {
    backendUrl:      `http://localhost:${process.env.PORT || 3001}`,
    ngrokAuthtoken:  process.env.NGROK_AUTHTOKEN   || '',
    mediamtxApi:     process.env.MEDIAMTX_API       || 'http://localhost:9997',
    telegramEnabled: process.env.TELEGRAM_ENABLED !== 'false',
  };
}

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE))
      return { ...defaults(), ...JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) };
  } catch (_) {}
  return defaults();
}

function saveSettings(data) {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

router.get('/', (req, res) => res.json(loadSettings()));

router.put('/', (req, res) => {
  const current = loadSettings();
  const allowed = ['backendUrl', 'ngrokAuthtoken', 'mediamtxApi', 'telegramEnabled'];
  const incoming = {};
  allowed.forEach(k => { if (req.body[k] !== undefined) incoming[k] = req.body[k]; });
  const merged = { ...current, ...incoming };
  saveSettings(merged);
  res.json({ ok: true, settings: merged });
});

router.post('/reset', (req, res) => {
  const d = defaults();
  saveSettings(d);
  res.json({ ok: true, settings: d });
});

// ── MediaMTX recording settings ────────────────────────────────────────────

const RECORDING_DEFAULTS = {
  record:                true,
  recordPath:            './recordings/%path/%Y-%m-%d_%H-%M-%S-%f',
  recordFormat:          'fmp4',
  recordPartDuration:    '1s',
  recordSegmentDuration: '10m',
  recordDeleteAfter:     '168h',
};

/** Read the recording-related fields from mediamtx.yml */
function readRecordingConfig() {
  try {
    const doc = yaml.load(fs.readFileSync(MEDIAMTX_YML, 'utf8')) || {};
    return {
      record:                doc.record                ?? RECORDING_DEFAULTS.record,
      recordPath:            doc.recordPath            ?? RECORDING_DEFAULTS.recordPath,
      recordFormat:          doc.recordFormat          ?? RECORDING_DEFAULTS.recordFormat,
      recordPartDuration:    doc.recordPartDuration    ?? RECORDING_DEFAULTS.recordPartDuration,
      recordSegmentDuration: doc.recordSegmentDuration ?? RECORDING_DEFAULTS.recordSegmentDuration,
      recordDeleteAfter:     doc.recordDeleteAfter     ?? RECORDING_DEFAULTS.recordDeleteAfter,
    };
  } catch (err) {
    console.error('[settings] Failed to read mediamtx.yml:', err.message);
    return { ...RECORDING_DEFAULTS };
  }
}

/** Write only the recording fields — preserves all other mediamtx settings */
function writeRecordingConfig(incoming) {
  let doc = {};
  try { doc = yaml.load(fs.readFileSync(MEDIAMTX_YML, 'utf8')) || {}; } catch (_) {}

  const allowed = [
    'record', 'recordPath', 'recordFormat',
    'recordPartDuration', 'recordSegmentDuration', 'recordDeleteAfter',
  ];
  allowed.forEach(k => { if (incoming[k] !== undefined) doc[k] = incoming[k]; });

  fs.writeFileSync(MEDIAMTX_YML, yaml.dump(doc, { indent: 2, lineWidth: -1 }), 'utf8');
}

/** Ask mediamtx to reload via its API (non-fatal if it fails) */
function reloadMediamtx() {
  const http  = require('http');
  const apiUrl= process.env.MEDIAMTX_API || 'http://localhost:9997';
  const parsed= new URL(apiUrl);

  return new Promise((resolve) => {
    const req = http.request(
      { hostname: parsed.hostname, port: parsed.port || 9997, path: '/v3/config/patches', method: 'PATCH',
        headers: { 'Content-Type': 'application/json' } },
      (res) => {
        console.log(`[settings] mediamtx config patch responded: ${res.statusCode}`);
        resolve();
      }
    );
    req.on('error', (e) => {
      console.warn('[settings] mediamtx reload failed (not critical):', e.message);
      resolve();
    });
    // Send an empty patch — mediamtx re-reads the file on any PATCH
    req.write(JSON.stringify({}));
    req.end();
  });
}

router.get('/recording', (req, res) => {
  res.json(readRecordingConfig());
});

router.put('/recording', async (req, res) => {
  try {
    writeRecordingConfig(req.body);
    // Non-blocking reload attempt
    reloadMediamtx().catch(() => {});
    res.json({ ok: true, config: readRecordingConfig() });
  } catch (err) {
    console.error('[settings] Failed to write recording config:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/recording/reset', (req, res) => {
  try {
    writeRecordingConfig(RECORDING_DEFAULTS);
    reloadMediamtx().catch(() => {});
    res.json({ ok: true, config: readRecordingConfig() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
