'use strict';

const express = require('express');
const router = express.Router();
const recordingController = require('../controllers/recordingController');

/**
 * GET /api/recordings/:cameraId?date=YYYY-MM-DD
 * Returns list of recorded segments for a camera on a given date.
 * If no date is provided, returns today's recordings.
 */
router.get('/recordings/:cameraId', recordingController.getRecordings);

/**
 * POST /api/record/start/:cameraId
 * Starts ffmpeg recording for the specified camera.
 */
router.post('/record/start/:cameraId', recordingController.startRecording);

/**
 * POST /api/record/stop/:cameraId
 * Stops ffmpeg recording for the specified camera.
 */
router.post('/record/stop/:cameraId', recordingController.stopRecording);

module.exports = router;
