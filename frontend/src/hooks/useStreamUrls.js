/**
 * useStreamUrls
 *
 * Derives the correct live-stream URL for a camera based on:
 *  - The active backend URL stored in localStorage (so it follows server switches)
 *  - Camera type: h264 → MediaMTX WebRTC (port 8889)
 *                 h265 → go2rtc player   (port 1984)
 *
 * Returns:
 *   streamUrl  – the iframe src to embed for live view
 *   streamHost – just "http://IP" with no port (for display)
 */

const DEFAULT_BACKEND = 'http://192.168.1.17:3001';

function getBackendHost() {
  const raw = localStorage.getItem('backendUrl') || DEFAULT_BACKEND;
  try {
    return new URL(raw).hostname;
  } catch {
    return 'localhost';
  }
}

export function getStreamUrl(camera) {
  if (!camera) return '';
  const host = getBackendHost();
  if (camera.type === 'h265') {
    // go2rtc player — port 1984
    return `http://${host}:1984/stream.html?src=${camera.id}`;
  }
  // h264 — MediaMTX built-in WebRTC player — port 8889
  return `http://${host}:8889/${camera.id}/`;
}

export function getSubstreamPreviewUrl(camera) {
  if (!camera) return '';
  const subEnabled = camera.substream_enabled === 1 || camera.substream_enabled === true;
  if (!subEnabled) return '';
  const host = getBackendHost();
  // Substream is registered as {id}_sub in MediaMTX
  if (camera.type === 'h265') {
    return `http://${host}:1984/stream.html?src=${camera.id}_sub`;
  }
  return `http://${host}:8889/${camera.id}_sub/`;
}

export function getBackendOrigin() {
  const raw = localStorage.getItem('backendUrl') || DEFAULT_BACKEND;
  try {
    const u = new URL(raw);
    return `${u.protocol}//${u.hostname}`;
  } catch {
    return 'http://localhost';
  }
}
