'use strict';

/**
 * In-memory store for active ffmpeg recording processes.
 * Key: cameraId (string)
 * Value: ChildProcess
 */
const activeRecordings = new Map();

module.exports = {
  set(cameraId, process) {
    activeRecordings.set(cameraId, process);
  },

  get(cameraId) {
    return activeRecordings.get(cameraId) || null;
  },

  delete(cameraId) {
    activeRecordings.delete(cameraId);
  },

  isRecording(cameraId) {
    return activeRecordings.has(cameraId);
  },

  getAllIds() {
    return [...activeRecordings.keys()];
  },
};
