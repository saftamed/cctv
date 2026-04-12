'use strict';

require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const cookieParser = require('cookie-parser');
const path       = require('path');
const fs         = require('fs');

const cameraRoutes    = require('./routes/cameraRoutes');
const recordingRoutes = require('./routes/recordingRoutes');
const videoRoutes     = require('./routes/videoRoutes');
const authRoutes      = require('./routes/authRoutes');
const userRoutes      = require('./routes/userRoutes');
const serviceRoutes   = require('./routes/serviceRoutes');
const settingsRoutes  = require('./routes/settingsRoutes');
const { authenticate } = require('./middleware/auth');

const app  = express();
const PORT = process.env.PORT || 3001;

const RECORDINGS_DIR = path.resolve(__dirname, process.env.RECORDINGS_DIR || '../recordings');
const PUBLIC_DIR     = path.resolve(__dirname, 'public');   // React build output

if (!fs.existsSync(RECORDINGS_DIR)) {
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
}

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// ── Static: recordings ────────────────────────────────────────────────────────
app.use('/recordings', express.static(RECORDINGS_DIR));

// ── Static: React build (assets, icons, etc.) ────────────────────────────────
// Served BEFORE API routes so /assets/* files resolve instantly.
if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR));
}

// ── Public API routes (no auth) ───────────────────────────────────────────────
app.use('/api/auth', authRoutes);

// ── Protected API routes (require valid JWT) ──────────────────────────────────
app.use('/api/users',    authenticate, userRoutes);
app.use('/api/services', authenticate, serviceRoutes);
app.use('/api/settings', authenticate, settingsRoutes);
app.use('/api',          authenticate, cameraRoutes);
app.use('/api',          authenticate, videoRoutes);
app.use('/api',          authenticate, recordingRoutes);

// ── Health check (public) ─────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// ── SPA catch-all — send index.html for every non-API, non-asset route ────────
// This lets React Router handle /login, /users, /cameras, etc. on the client.
app.get('*', (req, res) => {
  const index = path.join(PUBLIC_DIR, 'index.html');
  if (fs.existsSync(index)) {
    res.sendFile(index);
  } else {
    res.status(404).json({
      error: 'Frontend not built yet. Run: cd frontend && npm run build',
    });
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────
const ProcessManager = require('./services/processManager');
const MotionService  = require('./services/motionService');

app.listen(PORT, () => {
  console.log(`\n🎥  CCTV Backend  →  http://localhost:${PORT}`);
  console.log(`📁  Recordings   →  ${RECORDINGS_DIR}`);
  console.log(`🌐  Frontend     →  ${fs.existsSync(PUBLIC_DIR) ? PUBLIC_DIR : '(not built yet)'}\n`);
  ProcessManager.startAll();
});

function shutdown() {
  console.log('Backend shutting down...');
  ProcessManager.stopAll();
  MotionService.stopAll();
  process.exit();
}
process.on('SIGINT',  shutdown);
process.on('SIGTERM', shutdown);
