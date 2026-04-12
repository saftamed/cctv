'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const recordingStore = require('./recordingStore');

/**
 * Start recording an RTSP stream using ffmpeg.
 * Recordings are segmented into 60-second MP4 chunks stored as:
 *   recordings/<cameraId>/<YYYY-MM-DD>/<HH-MM-%02d.mp4>
 *
 * @param {object} camera   - Camera config { id, rtsp }
 * @param {string} recordingsDir - Absolute path to recordings root
 */
function startRecording(camera, recordingsDir) {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10); // YYYY-MM-DD
  const timeStr = now.toTimeString().slice(0, 5).replace(':', '-'); // HH-MM

  const outDir = path.join(recordingsDir, camera.id, dateStr);
  fs.mkdirSync(outDir, { recursive: true });

  // Output filename pattern: HH-MM-%02d.mp4 where %02d is the segment counter
  const outputPattern = path.join(outDir, `${timeStr}-%02d.mp4`);

  const args = [
    '-loglevel', 'warning',
    '-rtsp_transport', 'tcp',       // Reliable TCP transport for RTSP
    '-i', camera.rtsp,              // Input RTSP stream
    '-c', 'copy',                   // Copy codec (no re-encode — low CPU)
    '-f', 'segment',                // Segment muxer
    '-segment_time', '60',          // 60 seconds per segment
    '-segment_format', 'mp4',
    '-reset_timestamps', '1',       // Reset PTS/DTS per segment
    '-strftime', '0',               // Use pattern-based naming
    outputPattern,
  ];

  console.log(`▶ Starting recording for ${camera.id}: ffmpeg ${args.join(' ')}`);

  const proc = spawn('ffmpeg', args, {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  proc.stdout.on('data', (d) => process.stdout.write(`[ffmpeg:${camera.id}] ${d}`));
  proc.stderr.on('data', (d) => process.stderr.write(`[ffmpeg:${camera.id}] ${d}`));

  proc.on('exit', (code, signal) => {
    console.log(`■ ffmpeg for ${camera.id} exited — code: ${code}, signal: ${signal}`);
    recordingStore.delete(camera.id);
  });

  proc.on('error', (err) => {
    console.error(`ffmpeg error for ${camera.id}:`, err.message);
    recordingStore.delete(camera.id);
    if (err.code === 'ENOENT') {
      console.error('❌  ffmpeg not found. Please install ffmpeg and ensure it is on PATH.');
    }
  });

  recordingStore.set(camera.id, proc);
}

/**
 * Stop an active recording process for a camera.
 * @param {string} cameraId
 */
function stopRecording(cameraId) {
  const proc = recordingStore.get(cameraId);
  if (!proc) throw new Error(`No active recording for ${cameraId}`);

  // Send SIGINT so ffmpeg can finalize the last segment cleanly
  if (process.platform === 'win32') {
    // Windows: use taskkill since SIGINT via kill() doesn't work for child_process
    const { execSync } = require('child_process');
    try {
      execSync(`taskkill /pid ${proc.pid} /f /t`);
    } catch (_) { /* ignore */ }
  } else {
    proc.kill('SIGINT');
  }

  recordingStore.delete(cameraId);
  console.log(`■ Recording stopped for ${cameraId}`);
}

module.exports = { startRecording, stopRecording };
