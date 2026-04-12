'use strict';

/**
 * Loads camera definitions from environment variables.
 * Pattern: CAM<N>_ID, CAM<N>_NAME, CAM<N>_RTSP
 * Add as many cameras as needed in .env.
 */
function loadCameras() {
  const cameras = [];
  let n = 1;

  while (true) {
    const id = process.env[`CAM${n}_ID`];
    if (!id) break;

    cameras.push({
      id,
      name: process.env[`CAM${n}_NAME`] || `Camera ${n}`,
      rtsp: process.env[`CAM${n}_RTSP`] || '',
      // WebRTC stream URL served by MediaMTX at port 8889
      webrtcUrl: `http://localhost:8889/${id}`,
    });
    n++;
  }

  if (cameras.length === 0) {
    console.warn('⚠️  No cameras defined in .env. Add CAM1_ID, CAM1_NAME, CAM1_RTSP etc.');
  }

  return cameras;
}

module.exports = loadCameras();
