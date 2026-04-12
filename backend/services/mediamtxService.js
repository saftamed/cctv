'use strict';

const fs           = require('fs');
const path         = require('path');
const yaml         = require('js-yaml');
const cameraService= require('./cameraService');

const MEDIAMTX_YML_PATH = path.resolve(__dirname, '../../mediamtx.yml');
const GO2RTC_YAML_PATH  = path.resolve(__dirname, '../../go2rtc.yaml');

/**
 * Auto-derives a substream URL from a main-stream RTSP URL using
 * common IP-camera conventions.
 *
 * Handles:
 *   Hikvision  …/main/av_stream  →  …/sub/av_stream
 *   Dahua      …subtype=0        →  …subtype=1
 *   Amcrest    …subtype=0        →  …subtype=1
 *   Generic    …/stream1         →  …/stream2
 *   Generic    …/ch0/…           →  …/ch1/…   (some brands last digit +1)
 *   Onvif      …/onvif1          →  …/onvif2
 *   Fallback   append ?subtype=1 if none of the above match
 */
function deriveSubstreamUrl(mainUrl) {
  if (!mainUrl) return '';

  // Hikvision: /main/ → /sub/
  if (mainUrl.includes('/main/')) return mainUrl.replace('/main/', '/sub/');

  // Dahua / Amcrest: subtype=0 → subtype=1
  if (/subtype=0/i.test(mainUrl)) return mainUrl.replace(/subtype=0/i, 'subtype=1');

  // Generic /stream1 → /stream2  (or /stream0 → /stream1)
  if (/\/stream(\d+)/i.test(mainUrl))
    return mainUrl.replace(/\/stream(\d+)/i, (_, n) => `/stream${Number(n) + 1}`);

  // Generic /onvif1 → /onvif2
  if (/\/onvif(\d+)/i.test(mainUrl))
    return mainUrl.replace(/\/onvif(\d+)/i, (_, n) => `/onvif${Number(n) + 1}`);

  // Last resort — add subtype=1 query param
  const sep = mainUrl.includes('?') ? '&' : '?';
  return `${mainUrl}${sep}subtype=1`;
}

const MediaMtxService = {
  syncCameras: async () => {
    try {
      const cameras = await cameraService.getAllCameras();

      if (!fs.existsSync(MEDIAMTX_YML_PATH)) {
        console.error('mediamtx.yml not found at', MEDIAMTX_YML_PATH);
        return;
      }

      let mediamtxContents = fs.readFileSync(MEDIAMTX_YML_PATH, 'utf8');

      let go2rtcExists = fs.existsSync(GO2RTC_YAML_PATH);
      let go2rtcDoc = { streams: {}, webrtc: { candidates: ['stun:stun.l.google.com:19302'] } };
      if (go2rtcExists) {
        const go2rtcContents = fs.readFileSync(GO2RTC_YAML_PATH, 'utf8');
        go2rtcDoc = yaml.load(go2rtcContents) || go2rtcDoc;
      }

      const go2rtcStreams   = {};
      let mediamtxPathsSection = '\npaths:\n';

      for (const cam of cameras) {
        // ── Resolve substream URL ─────────────────────────────────────────
        const subEnabled = cam.substream_enabled === 1 || cam.substream_enabled === true;
        const subUrl     = subEnabled
          ? (cam.substream_url && cam.substream_url.trim()
              ? cam.substream_url.trim()
              : deriveSubstreamUrl(cam.url))
          : null;

        // ── Main stream ───────────────────────────────────────────────────
        if (cam.type === 'h265') {
          go2rtcStreams[cam.id] = [cam.url];
          mediamtxPathsSection += `  ${cam.id}:\n`;
          mediamtxPathsSection += `    source: rtsp://localhost:8554/${cam.id}\n`;
          mediamtxPathsSection += `    sourceOnDemand: no\n`;
        } else {
          mediamtxPathsSection += `  ${cam.id}:\n`;
          mediamtxPathsSection += `    source: ${cam.url}\n`;
          mediamtxPathsSection += `    sourceOnDemand: no\n`;
        }

        // ── Substream  (registered as  {id}_sub  in MediaMTX) ────────────
        if (subUrl) {
          if (cam.type === 'h265') {
            go2rtcStreams[`${cam.id}_sub`] = [subUrl];
            mediamtxPathsSection += `  ${cam.id}_sub:\n`;
            mediamtxPathsSection += `    source: rtsp://localhost:8554/${cam.id}_sub\n`;
            mediamtxPathsSection += `    sourceOnDemand: no\n`;
          } else {
            mediamtxPathsSection += `  ${cam.id}_sub:\n`;
            mediamtxPathsSection += `    source: ${subUrl}\n`;
            mediamtxPathsSection += `    sourceOnDemand: no\n`;
          }
        }
      }

      go2rtcDoc.streams = go2rtcStreams;

      // Surgically replace the paths section
      const pathsIndex = mediamtxContents.indexOf('\npaths:');
      if (pathsIndex !== -1) {
        mediamtxContents = mediamtxContents.substring(0, pathsIndex);
      } else if (mediamtxContents.startsWith('paths:')) {
        mediamtxContents = '';
      }
      mediamtxContents += mediamtxPathsSection;

      fs.writeFileSync(MEDIAMTX_YML_PATH, mediamtxContents, 'utf8');
      fs.writeFileSync(GO2RTC_YAML_PATH, yaml.dump(go2rtcDoc, { indent: 2, lineWidth: -1 }), 'utf8');

      console.log('Successfully synced config files (main + substreams).');

      // Reload go2rtc
      if (go2rtcExists) {
        const http = require('http');
        const req = http.request('http://localhost:1984/api/restart', { method: 'POST' }, (res) => {
          console.log(`go2rtc reload responded: ${res.statusCode}`);
        });
        req.on('error', (e) => {
          console.warn('Failed to reload go2rtc (is it running?):', e.message);
        });
        req.end();
      }
    } catch (err) {
      console.error('Error syncing config files:', err);
    }
  },

  /**
   * Utility exported so motionService can call it without duplicating logic.
   * Returns the effective substream RTSP URL that MediaMTX is proxying.
   *   → rtsp://localhost:8558/{id}_sub   (if substream enabled)
   *   → rtsp://localhost:8558/{id}       (fallback — main stream)
   */
  getMotionStreamPath(cam) {
    const subEnabled = cam.substream_enabled === 1 || cam.substream_enabled === true;
    if (subEnabled) return `rtsp://localhost:8558/${cam.id}_sub`;
    return `rtsp://localhost:8558/${cam.id}`;
  },
};

module.exports = MediaMtxService;
