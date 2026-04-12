'use strict';

const cameraService = require('../services/cameraService');
const mediamtxService = require('../services/mediamtxService');
const motionService = require('../services/motionService');

exports.getAllCameras = async (req, res) => {
  try {
    const cameras = await cameraService.getAllCameras();
    res.json(cameras);
  } catch (error) {
    console.error('Error fetching cameras:', error);
    res.status(500).json({ error: 'Failed to fetch cameras' });
  }
};

exports.getCameraById = async (req, res) => {
  try {
    const camera = await cameraService.getCameraById(req.params.id);
    if (!camera) return res.status(404).json({ error: 'Camera not found' });
    res.json(camera);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch camera' });
  }
};

exports.createCamera = async (req, res) => {
  try {
    const camera = await cameraService.createCamera(req.body);
    await mediamtxService.syncCameras();
    motionService.restartDetector(camera.id);
    res.status(201).json(camera);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create camera' });
  }
};

exports.updateCamera = async (req, res) => {
  try {
    const updated = await cameraService.updateCamera(req.params.id, req.body);
    await mediamtxService.syncCameras();
    motionService.restartDetector(req.params.id);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update camera' });
  }
};

exports.deleteCamera = async (req, res) => {
  try {
    await cameraService.deleteCamera(req.params.id);
    await mediamtxService.syncCameras();
    motionService.restartDetector(req.params.id);
    res.json({ message: 'Camera deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete camera' });
  }
};

