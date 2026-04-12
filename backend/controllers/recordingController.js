'use strict';

const path = require('path');
const fs = require('fs');
const cameras = require('../config/cameras');

const RECORDINGS_DIR = path.resolve(__dirname, '..', process.env.RECORDINGS_DIR || '../../recordings');

/**
 * MediaMTX records into a flat directory per camera:
 *   recordings/<camId>/<YYYY-MM-DD>_<HH-MM-SS>-<ffffff>.mp4
 *
 * GET /api/recordings/:cameraId?date=YYYY-MM-DD
 * Scans recordings/<camId>/ and returns files whose name starts with the
 * requested date, e.g. "2026-03-21_13-00-00-000000.mp4"
 */
exports.getRecordings = (req, res) => {
  const { cameraId } = req.params;
  const date = req.query.date || new Date().toISOString().slice(0, 10);

  const camDir = path.join(RECORDINGS_DIR, cameraId);

  if (!fs.existsSync(camDir)) {
    return res.json({ cameraId, date, segments: [] });
  }

  try {
    const files = fs.readdirSync(camDir)
      .filter((f) => f.endsWith('.mp4') && f.startsWith(date))
      .sort();

    const segments = files.map((file) => {
      const stat = fs.statSync(path.join(camDir, file));

      // Extract time from filename: "2026-03-21_HH-MM-SS-ffffff.mp4"
      // → time string "HH-MM-SS" (drop the microseconds part for display)
      const afterDate = file.replace(`${date}_`, '').replace('.mp4', '');
      // afterDate is like "13-00-00-000000", take first 3 parts = HH-MM-SS
      const timePart = afterDate.split('-').slice(0, 3).join('-'); // "HH-MM-SS"

      return {
        file,
        time: timePart, // "HH-MM-SS"
        sizeBytes: stat.size,
        url: `/api/video/${cameraId}/${file}`,
        downloadUrl: `/api/download/${cameraId}/${file}`,
      };
    });

    res.json({ cameraId, date, segments });
  } catch (err) {
    console.error('Error reading recordings:', err);
    res.status(500).json({ error: 'Failed to read recordings' });
  }
};

/**
 * POST /api/record/start/:cameraId
 * MediaMTX handles recording natively. This endpoint exists for compatibility.
 */
exports.startRecording = (req, res) => {
  const { cameraId } = req.params;
  const camera = cameras.find((c) => c.id === cameraId);
  if (!camera) return res.status(404).json({ error: `Camera '${cameraId}' not found` });
  res.json({ success: true, message: `Recording is managed by MediaMTX for ${cameraId}` });
};

/**
 * POST /api/record/stop/:cameraId
 * MediaMTX handles recording natively. This endpoint exists for compatibility.
 */
exports.stopRecording = (req, res) => {
  const { cameraId } = req.params;
  res.json({ success: true, message: `Recording is managed by MediaMTX for ${cameraId}` });
};
