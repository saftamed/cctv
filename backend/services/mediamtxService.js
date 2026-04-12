'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const cameraService = require('./cameraService');

// Paths one level up
const MEDIAMTX_YML_PATH = path.resolve(__dirname, '../../mediamtx.yml');
const GO2RTC_YAML_PATH = path.resolve(__dirname, '../../go2rtc.yaml');

const MediaMtxService = {
  syncCameras: async () => {
    try {
      // 1. Fetch all cameras from database
      const cameras = await cameraService.getAllCameras();

      // 2. Read configs
      if (!fs.existsSync(MEDIAMTX_YML_PATH)) {
        console.error('mediamtx.yml not found at', MEDIAMTX_YML_PATH);
        return;
      }

      let mediamtxContents = fs.readFileSync(MEDIAMTX_YML_PATH, 'utf8');

      // Setup go2rtc.yaml
      let go2rtcExists = fs.existsSync(GO2RTC_YAML_PATH);
      let go2rtcDoc = { streams: {}, webrtc: { candidates: ['stun:stun.l.google.com:19302'] } };
      if (go2rtcExists) {
        const go2rtcContents = fs.readFileSync(GO2RTC_YAML_PATH, 'utf8');
        go2rtcDoc = yaml.load(go2rtcContents) || go2rtcDoc;
      }

      // 3. Rebuild go2rtc streams
      const go2rtcStreams = {};
      let mediamtxPathsSection = '\npaths:\n';

      for (const cam of cameras) {
        if (cam.type === 'h265') {
          // Add to go2rtc for transcoding
          go2rtcStreams[cam.id] = [
            cam.url,
            // `ffmpeg:${cam.url}#video=h264#hardware#audio=copy`
          ];
          // Point MediaMTX to go2rtc
          mediamtxPathsSection += `  ${cam.id}:\n`;
          mediamtxPathsSection += `    source: rtsp://localhost:8554/${cam.id}\n`;
          mediamtxPathsSection += `    sourceOnDemand: no\n`;
        } else {
          // H264 goes directly to MediaMTX
          mediamtxPathsSection += `  ${cam.id}:\n`;
          mediamtxPathsSection += `    source: ${cam.url}\n`;
          mediamtxPathsSection += `    sourceOnDemand: no\n`;
        }
      }

      go2rtcDoc.streams = go2rtcStreams;

      // For mediamtx.yml, surgically replace the paths section to avoid YAML quoting issues
      // Find where "paths:" starts
      const pathsIndex = mediamtxContents.indexOf('\npaths:');
      if (pathsIndex !== -1) {
        mediamtxContents = mediamtxContents.substring(0, pathsIndex);
      } else if (mediamtxContents.startsWith('paths:')) {
        mediamtxContents = '';
      }

      mediamtxContents += mediamtxPathsSection;

      // 4. Write back
      fs.writeFileSync(MEDIAMTX_YML_PATH, mediamtxContents, 'utf8');
      fs.writeFileSync(GO2RTC_YAML_PATH, yaml.dump(go2rtcDoc, { indent: 2, lineWidth: -1 }), 'utf8');

      console.log('Successfully synced config files.');

      // 5. Reload go2rtc via API
      if (go2rtcExists) {
        const http = require('http');
        const req = http.request('http://localhost:1984/api/restart', { method: 'POST' }, (res) => {
          console.log(`go2rtc reload API responded with status: ${res.statusCode}`);
        });
        req.on('error', (e) => {
          console.warn('Failed to reload go2rtc via API (is it running?):', e.message);
        });
        req.end();
      }

    } catch (err) {
      console.error('Error syncing config files:', err);
    }
  }
};

module.exports = MediaMtxService;
