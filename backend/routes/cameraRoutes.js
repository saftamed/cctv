'use strict';

const express = require('express');
const router = express.Router();
const cameraController = require('../controllers/cameraController');

/**
 * GET /api/cameras
 * Returns all configured cameras.
 */
router.get('/cameras', cameraController.getAllCameras);

/**
 * GET /api/cameras/:id
 */
router.get('/cameras/:id', cameraController.getCameraById);

/**
 * POST /api/cameras
 */
router.post('/cameras', cameraController.createCamera);

/**
 * PUT /api/cameras/:id
 */
router.put('/cameras/:id', cameraController.updateCamera);

/**
 * DELETE /api/cameras/:id
 */
router.delete('/cameras/:id', cameraController.deleteCamera);

// ── System Service Controls ─────────────────────────────────────────────────




module.exports = router;
