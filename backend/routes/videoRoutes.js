'use strict';

const express = require('express');
const router = express.Router();
const videoController = require('../controllers/videoController');

/**
 * GET /api/video/:cameraId/:file
 * Streams a recorded MP4 file with HTTP range support (seek-friendly).
 * File is at recordings/<cameraId>/<file> — date is encoded in the filename.
 */
router.get('/video/:cameraId/:file', videoController.streamVideo);
router.get('/video/:cameraId/:date/:file', videoController.streamVideo);

/**
 * GET /api/download/:cameraId/:file
 * Sends an MP4 file as a download attachment.
 */
router.get('/download/:cameraId/:file', videoController.downloadVideo);
router.get('/download/:cameraId/:date/:file', videoController.downloadVideo);

/**
 * GET /api/recordings/dates/:cameraId
 * Returns list of dates that have recordings for a given camera.
 */
router.get('/recordings/dates/:cameraId', videoController.getAvailableDates);

/**
 * POST /api/video/clip
 * Trims a clip from a recording.
 */
router.post('/video/clip', videoController.clipVideo);

/**
 * GET /api/motion/clips
 * Lists motion video clips (optionally filtered by cameraId and/or date).
 */
router.get('/motion/clips', videoController.getMotionClips);

/**
 * GET /api/motion/video/:cameraId/:date/:file
 * Streams a motion clip MP4 with HTTP range support.
 */
router.get('/motion/video/:cameraId/:date/:file', videoController.streamMotionClip);

/**
 * GET /api/motion/download/:cameraId/:date/:file
 * Downloads a motion clip.
 */
router.get('/motion/download/:cameraId/:date/:file', videoController.downloadMotionClip);

/**
 * POST /api/motion/snapshot
 * Saves a motion-detected image (base64) to the motion folder.
 */
router.post('/motion/snapshot', videoController.saveMotionSnapshot);

/**
 * GET /api/motion/snapshots
 * Returns list of saved motion snapshots.
 */
router.get('/motion/snapshots', videoController.getMotionSnapshots);

/**
 * GET /api/motion/image/:cameraId/:date/:file
 * Serves a motion snapshot image.
 */
router.get('/motion/image/:cameraId/:date/:file', (req, res) => {
  const { cameraId, date, file } = req.params;
  if ([cameraId, date, file].some(p => p.includes('..'))) {
    return res.status(400).json({ error: 'Invalid path' });
  }
  const filePath = require('path').join(
    require('path').resolve(__dirname, '..', process.env.RECORDINGS_DIR || '../../recordings'),
    'motion', cameraId, date, file
  );
  if (!require('fs').existsSync(filePath)) {
    return res.status(404).json({ error: 'Image not found' });
  }
  res.sendFile(filePath);
});

/**
 * GET /api/snapshot/:cameraId
 * Captures a single JPEG frame from camera's RTSP stream via ffmpeg.
 */
router.get('/snapshot/:cameraId', videoController.captureFrame);

module.exports = router;
