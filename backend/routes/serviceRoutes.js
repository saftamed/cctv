'use strict';

const router         = require('express').Router();
const ProcessManager = require('../services/processManager');
const MotionService  = require('../services/motionService');

// GET  /api/services/status
router.get('/status', (req, res) => {
  res.json(ProcessManager.getStatus());
});

// GET  /api/services/logs
router.get('/logs', (req, res) => {
  res.json({ logs: ProcessManager.getLogs() });
});

// DELETE /api/services/logs
router.delete('/logs', (req, res) => {
  ProcessManager.clearLogs();
  res.json({ message: 'Logs cleared' });
});

// ── Global controls ────────────────────────────────────────────────────────
router.post('/start',   (req, res) => { ProcessManager.startAll();   res.json({ message: 'All services starting' }); });
router.post('/stop',    (req, res) => { ProcessManager.stopAll();    res.json({ message: 'All services stopped' }); });
router.post('/restart', (req, res) => { ProcessManager.restartAll(); res.json({ message: 'All services restarting' }); });

// ── Per-service controls  :name = go2rtc | mediamtx ───────────────────────
router.post('/:name/start', (req, res) => {
  const ok = ProcessManager.startService(req.params.name);
  if (!ok) return res.status(400).json({ error: `Unknown service: ${req.params.name}` });
  res.json({ message: `${req.params.name} starting` });
});

router.post('/:name/stop', (req, res) => {
  const ok = ProcessManager.stopService(req.params.name);
  if (!ok) return res.status(400).json({ error: `Unknown service: ${req.params.name}` });
  res.json({ message: `${req.params.name} stopped` });
});

router.post('/:name/restart', (req, res) => {
  const ok = ProcessManager.restartService(req.params.name);
  if (!ok) return res.status(400).json({ error: `Unknown service: ${req.params.name}` });
  res.json({ message: `${req.params.name} restarting` });
});

// ── Motion detector controls ───────────────────────────────────────────────
router.post('/motion/:cameraId/start', async (req, res) => {
  try {
    await MotionService.startDetector(req.params.cameraId);
    res.json({ message: `Motion detector started for ${req.params.cameraId}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/motion/:cameraId/stop', (req, res) => {
  MotionService.stopDetector(req.params.cameraId);
  res.json({ message: `Motion detector stopped for ${req.params.cameraId}` });
});

router.post('/motion/:cameraId/restart', async (req, res) => {
  try {
    await MotionService.restartDetector(req.params.cameraId);
    res.json({ message: `Motion detector restarted for ${req.params.cameraId}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
