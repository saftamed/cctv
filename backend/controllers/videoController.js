'use strict';

const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
const CameraService = require('../services/cameraService');

const RECORDINGS_DIR = path.resolve(__dirname, '..', process.env.RECORDINGS_DIR || '../../recordings');

/**
 * MediaMTX flat structure: recordings/<camId>/<YYYY-MM-DD>_<HH-MM-SS>-<ffffff>.mp4
 *
 * GET /api/video/:cameraId/:file
 * Streams MP4 with HTTP range support so seeking works in the browser.
 */
exports.streamVideo = (req, res) => {
  const { cameraId, file } = req.params;

  // Security: ensure no path traversal
  if ([cameraId, file].some((p) => p.includes('..'))) {
    return res.status(400).json({ error: 'Invalid path' });
  }

  const filePath = path.join(RECORDINGS_DIR, cameraId, file);
  console.log(filePath);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    let start, end;

    if (!parts[0] && parts[1]) {
      start = fileSize - parseInt(parts[1], 10);
      end = fileSize - 1;
    } else {
      start = parseInt(parts[0], 10);
      end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    }

    if (start >= fileSize || start < 0) {
      res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
      return res.end();
    }

    const chunkSize = end - start + 1;

    const fileStream = fs.createReadStream(filePath, { start, end });

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': 'video/mp4',
    });

    fileStream.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  }
};

/**
 * GET /api/download/:cameraId/:file
 * Sends MP4 file as a download attachment.
 */
exports.downloadVideo = (req, res) => {
  const { cameraId, file } = req.params;

  if ([cameraId, file].some((p) => p.includes('..'))) {
    return res.status(400).json({ error: 'Invalid path' });
  }

  const filePath = path.join(RECORDINGS_DIR, cameraId, file);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  res.download(filePath, `${cameraId}_${file}`);
};

/**
 * GET /api/recordings/dates/:cameraId
 * Scans flat directory for MediaMTX files (YYYY-MM-DD_*.mp4) and returns unique dates.
 */
exports.getAvailableDates = (req, res) => {
  const { cameraId } = req.params;
  const camDir = path.join(RECORDINGS_DIR, cameraId);

  if (!fs.existsSync(camDir)) {
    return res.json({ cameraId, dates: [] });
  }

  try {
    // Extract unique date prefixes from "YYYY-MM-DD_HH-MM-SS-ffffff.mp4"
    const dates = [...new Set(
      fs.readdirSync(camDir)
        .filter((f) => f.endsWith('.mp4') && /^\d{4}-\d{2}-\d{2}_/.test(f))
        .map((f) => f.slice(0, 10)) // "YYYY-MM-DD"
    )].sort().reverse();

    res.json({ cameraId, dates });
  } catch (err) {
    res.status(500).json({ error: 'Failed to read dates' });
  }
};
const { exec } = require('child_process');

/**
 * POST /api/video/clip
 * Trims a portion of a video file using ffmpeg and returns a download link.
 */
exports.clipVideo = (req, res) => {
  const { cameraId, file, startTime, duration } = req.body;

  if (!cameraId || !file || startTime === undefined || !duration) {
    return res.status(400).json({ error: 'Missing parameters (cameraId, file, startTime, duration)' });
  }

  // Security: ensure no path traversal
  if ([cameraId, file].some((p) => p.includes('..'))) {
    return res.status(400).json({ error: 'Invalid path' });
  }

  const inputPath = path.join(RECORDINGS_DIR, cameraId, file);
  
  // Ensure temp dir exists inside recordings
  const tempDir = path.join(RECORDINGS_DIR, 'clips');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const outputFileName = `clip_${cameraId}_${Date.now()}.mp4`;
  const outputPath = path.join(tempDir, outputFileName);

  if (!fs.existsSync(inputPath)) {
    return res.status(404).json({ error: 'Source file not found' });
  }

  // Use ffmpeg to trim. -ss before -i is faster. -c copy is fast but less precise on keyframes.
  // For precise trimming, we might need to re-encode, but let's try copy first for speed.
  const command = `ffmpeg -ss ${startTime} -t ${duration} -i "${inputPath}" -c copy "${outputPath}"`;

  exec(command, (error, stdout, stderr) => {
    if (error) {
      console.error(`ffmpeg error: ${error.message}`);
      return res.status(500).json({ error: 'ffmpeg failed to process clip' });
    }

    res.json({ 
      message: 'Clip created successfully', 
      downloadUrl: `/api/download/clips/${outputFileName}`,
      fileName: outputFileName
    });
  });
};

/**
 * POST /api/motion/snapshot
 * Saves a base64-encoded image captured from motion detection.
 * Body: { cameraId, image (base64 data URL) }
 */
exports.saveMotionSnapshot = (req, res) => {
  const { cameraId, image } = req.body;

  if (!cameraId || !image) {
    return res.status(400).json({ error: 'Missing cameraId or image' });
  }

  if (cameraId.includes('..')) {
    return res.status(400).json({ error: 'Invalid cameraId' });
  }

  // Extract base64 data from data URL
  const matches = image.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/);
  if (!matches) {
    return res.status(400).json({ error: 'Invalid image format. Expected base64 data URL.' });
  }

  const ext = matches[1] === 'png' ? 'png' : 'jpg';
  const data = Buffer.from(matches[2], 'base64');

  // Build path: motion/<cameraId>/<date>/
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toISOString().slice(11, 19).replace(/:/g, '-');
  const motionDir = path.join(RECORDINGS_DIR, 'motion', cameraId, dateStr);

  if (!fs.existsSync(motionDir)) {
    fs.mkdirSync(motionDir, { recursive: true });
  }

  const fileName = `motion_${timeStr}.${ext}`;
  const filePath = path.join(motionDir, fileName);

  fs.writeFileSync(filePath, data);

  console.log(`[Motion] Saved: ${filePath}`);
  res.json({ 
    message: 'Snapshot saved',
    path: `motion/${cameraId}/${dateStr}/${fileName}`,
    fileName
  });
};

/**
 * GET /api/motion/clips?cameraId=xxx&date=YYYY-MM-DD
 * Returns list of motion video clips for a given camera / date.
 * If no cameraId is supplied, returns clips for ALL cameras.
 * If no date is supplied, returns clips for ALL dates (most recent first).
 */
exports.getMotionClips = (req, res) => {
  const { cameraId, date } = req.query;
  const motionBase = path.join(RECORDINGS_DIR, 'motion');

  if (!fs.existsSync(motionBase)) {
    return res.json({ clips: [] });
  }

  try {
    const clips = [];

    // Determine which camera folders to scan
    const camFolders = cameraId
      ? [cameraId]
      : fs.readdirSync(motionBase).filter((f) => {
          const full = path.join(motionBase, f);
          return fs.statSync(full).isDirectory() && !f.includes('..');
        });

    for (const camId of camFolders) {
      const camDir = path.join(motionBase, camId);
      if (!fs.existsSync(camDir)) continue;

      // Determine which date folders to scan
      const dateFolders = date
        ? [date]
        : fs.readdirSync(camDir).filter((d) => {
            const full = path.join(camDir, d);
            return fs.statSync(full).isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(d);
          }).sort().reverse();

      for (const dateStr of dateFolders) {
        const dateDir = path.join(camDir, dateStr);
        if (!fs.existsSync(dateDir)) continue;

        const files = fs.readdirSync(dateDir)
          .filter((f) => f.endsWith('.mp4'))
          .sort()
          .reverse();

        for (const file of files) {
          const filePath = path.join(dateDir, file);
          const stat = fs.statSync(filePath);
          // Parse timestamp from filename: motion-2026-03-23T12-00-00-000Z.mp4
          const rawTime = file.replace('motion-', '').replace('.mp4', '');
          clips.push({
            cameraId: camId,
            date: dateStr,
            file,
            sizeBytes: stat.size,
            timestamp: rawTime,
          });
        }
      }
    }

    res.json({ clips });
  } catch (err) {
    console.error('[motionClips]', err);
    res.status(500).json({ error: 'Failed to list motion clips' });
  }
};

/**
 * GET /api/motion/video/:cameraId/:date/:file
 * Streams a motion clip MP4 with HTTP range support.
 */
exports.streamMotionClip = (req, res) => {
  const { cameraId, date, file } = req.params;

  if ([cameraId, date, file].some((p) => p.includes('..'))) {
    return res.status(400).json({ error: 'Invalid path' });
  }

  const filePath = path.join(RECORDINGS_DIR, 'motion', cameraId, date, file);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (start >= fileSize || start < 0) {
      res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
      return res.end();
    }

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': 'video/mp4',
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  }
};

/**
 * GET /api/motion/download/:cameraId/:date/:file
 * Sends a motion clip as a download attachment.
 */
exports.downloadMotionClip = (req, res) => {
  const { cameraId, date, file } = req.params;

  if ([cameraId, date, file].some((p) => p.includes('..'))) {
    return res.status(400).json({ error: 'Invalid path' });
  }

  const filePath = path.join(RECORDINGS_DIR, 'motion', cameraId, date, file);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  res.download(filePath, `motion_${cameraId}_${date}_${file}`);
};

/**
 * GET /api/motion/snapshots?cameraId=xxx&date=YYYY-MM-DD
 * Returns list of motion snapshots for a camera on a given date.
 */
exports.getMotionSnapshots = (req, res) => {
  const { cameraId, date } = req.query;

  if (!cameraId) {
    return res.status(400).json({ error: 'Missing cameraId query param' });
  }

  const dateStr = date || new Date().toISOString().slice(0, 10);
  const motionDir = path.join(RECORDINGS_DIR, 'motion', cameraId, dateStr);

  if (!fs.existsSync(motionDir)) {
    return res.json({ cameraId, date: dateStr, snapshots: [] });
  }

  try {
    const files = fs.readdirSync(motionDir)
      .filter(f => /\.(jpg|jpeg|png)$/i.test(f))
      .sort()
      .reverse();

    const snapshots = files.map(f => ({
      file: f,
      time: f.replace('motion_', '').replace(/\.(jpg|jpeg|png)$/i, '').replace(/-/g, ':'),
      url: `/api/motion/image/${cameraId}/${dateStr}/${f}`
    }));

    res.json({ cameraId, date: dateStr, snapshots });
  } catch (err) {
    res.status(500).json({ error: 'Failed to read snapshots' });
  }
};

/**
 * GET /api/snapshot/:cameraId
 * Captures a single JPEG frame from the camera's RTSP stream using ffmpeg.
 */
exports.captureFrame = async (req, res) => {
  const { cameraId } = req.params;

  try {
    const camera = await CameraService.getCameraById(cameraId);
    if (!camera) return res.status(404).json({ error: 'Camera not found' });

    // Temp file for the snapshot
    const tmpDir = path.join(RECORDINGS_DIR, 'tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
    const tmpFile = path.join(tmpDir, `snap_${cameraId}.jpg`);

    // Use ffmpeg to grab one frame — timeout after 5 seconds
    execSync(
      `ffmpeg -y -rtsp_transport tcp -i "${camera.url}" -frames:v 1 -q:v 2 "${tmpFile}"`,
      { timeout: 5000, stdio: 'ignore' }
    );

    if (!fs.existsSync(tmpFile)) {
      return res.status(500).json({ error: 'Failed to capture frame' });
    }

    const imageBuffer = fs.readFileSync(tmpFile);
    const base64 = imageBuffer.toString('base64');

    // Clean up tmp file
    try { fs.unlinkSync(tmpFile); } catch (e) {}

    res.json({
      image: `data:image/jpeg;base64,${base64}`,
      cameraId,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error(`[Snapshot] Error for ${cameraId}:`, err.message);
    res.status(500).json({ error: 'Failed to capture frame' });
  }
};
