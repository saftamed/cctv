'use strict';

/**
 * telegramService.js
 * Sends motion-clip MP4 files to a Telegram chat via Bot API.
 *
 * Required env vars:
 *   TELEGRAM_BOT_TOKEN  – e.g. 123456:ABCdef...
 *   TELEGRAM_CHAT_ID    – e.g. -100123456789  (group/channel) or 123456789 (user)
 *
 * Optional:
 *   TELEGRAM_ENABLED    – set to "false" to disable without removing the token
 */

const https = require('https');
const fs    = require('fs');
const path  = require('path');

const BOT_TOKEN  = process.env.TELEGRAM_BOT_TOKEN  || '';
const CHAT_ID    = process.env.TELEGRAM_CHAT_ID    || '';
const ENABLED    = process.env.TELEGRAM_ENABLED !== 'false';

// ── Internal: raw multipart POST to Telegram ─────────────────────────────────
function postToTelegram(method, fields, fileField, filePath, fileName) {
  return new Promise((resolve, reject) => {
    const BOUNDARY = `----TGBoundary${Date.now()}`;
    const fileBuffer = fs.readFileSync(filePath);

    // Build multipart body
    const parts = [];

    // Text fields
    for (const [key, value] of Object.entries(fields)) {
      parts.push(
        Buffer.from(
          `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`
        )
      );
    }

    // File field
    parts.push(
      Buffer.from(
        `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${fileField}"; filename="${fileName}"\r\nContent-Type: video/mp4\r\n\r\n`
      )
    );
    parts.push(fileBuffer);
    parts.push(Buffer.from(`\r\n--${BOUNDARY}--\r\n`));

    const body = Buffer.concat(parts);

    const options = {
      hostname: 'api.telegram.org',
      path: `/bot${BOT_TOKEN}/${method}`,
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${BOUNDARY}`,
        'Content-Length': body.length,
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.ok) {
            resolve(json);
          } else {
            reject(new Error(`Telegram API error: ${json.description}`));
          }
        } catch (e) {
          reject(new Error(`Failed to parse Telegram response: ${data}`));
        }
      });
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * sendMotionClip(cameraName, clipPath)
 * Sends a caption + the MP4 video file to the configured Telegram chat.
 *
 * @param {string} cameraName  - Human-readable camera label
 * @param {string} clipPath    - Absolute path to the .mp4 file
 * @returns {Promise<void>}
 */
async function sendMotionClip(cameraName, clipPath) {
  if (!ENABLED) return;

  if (!BOT_TOKEN || !CHAT_ID) {
    console.warn('[Telegram] Skipping — TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set.');
    return;
  }

  if (!fs.existsSync(clipPath)) {
    console.error('[Telegram] Clip file not found:', clipPath);
    return;
  }

  const fileName  = path.basename(clipPath);
  const now       = new Date().toLocaleString('en-GB', { hour12: false });
  const caption   = `🚨 *Motion Detected*\n📷 Camera: ${cameraName}\n🕐 Time: ${now}\n📁 File: ${fileName}`;

  console.log(`[Telegram] Sending clip for ${cameraName}…`);

  try {
    await postToTelegram(
      'sendVideo',
      {
        chat_id:              CHAT_ID,
        caption,
        parse_mode:           'Markdown',
        supports_streaming:   'true',
      },
      'video',
      clipPath,
      fileName
    );
    console.log(`[Telegram] ✅ Clip sent for ${cameraName}`);
  } catch (err) {
    console.error(`[Telegram] ❌ Failed to send clip: ${err.message}`);
  }
}

/**
 * sendMotionAlert(cameraName)
 * Sends a plain text alert (no video) — useful for a quick ping.
 */
async function sendMotionAlert(cameraName) {
  if (!ENABLED || !BOT_TOKEN || !CHAT_ID) return;

  const now  = new Date().toLocaleString('en-GB', { hour12: false });
  const text = `🚨 *Motion Detected*\n📷 Camera: ${cameraName}\n🕐 ${now}`;

  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ chat_id: CHAT_ID, text, parse_mode: 'Markdown' });
    const options = {
      hostname: 'api.telegram.org',
      path: `/bot${BOT_TOKEN}/sendMessage`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve());
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

module.exports = { sendMotionClip, sendMotionAlert };
