'use strict';

const db = require('../config/database');
const crypto = require('crypto');

const CameraService = {
  getAllCameras: () => {
    return new Promise((resolve, reject) => {
      db.all('SELECT * FROM cameras', [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  },

  getCameraById: (id) => {
    return new Promise((resolve, reject) => {
      db.get('SELECT * FROM cameras WHERE id = ?', [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  },

  createCamera: (cameraData) => {
    return new Promise((resolve, reject) => {
      const id = 'cam_' + crypto.randomBytes(4).toString('hex');
      const { name, url, type, motion_enabled, telegram_enabled } = cameraData;
      const isMotionEnabled = motion_enabled ? 1 : 0;
      const isTelegramEnabled = telegram_enabled ? 1 : 0;
      db.run(
        'INSERT INTO cameras (id, name, url, type, motion_enabled, telegram_enabled) VALUES (?, ?, ?, ?, ?, ?)',
        [id, name, url, type || 'h264', isMotionEnabled, isTelegramEnabled],
        function (err) {
          if (err) reject(err);
          else resolve({ id, name, url, type: type || 'h264', motion_enabled: isMotionEnabled, telegram_enabled: isTelegramEnabled });
        }
      );
    });
  },

  updateCamera: (id, cameraData) => {
    return new Promise((resolve, reject) => {
      const { name, url, type, motion_enabled, telegram_enabled } = cameraData;
      const isMotionEnabled = motion_enabled ? 1 : 0;
      const isTelegramEnabled = telegram_enabled ? 1 : 0;
      db.run(
        'UPDATE cameras SET name = ?, url = ?, type = ?, motion_enabled = ?, telegram_enabled = ? WHERE id = ?',
        [name, url, type, isMotionEnabled, isTelegramEnabled, id],
        function (err) {
          if (err) reject(err);
          else resolve({ id, name, url, type, motion_enabled: isMotionEnabled, telegram_enabled: isTelegramEnabled, changes: this.changes });
        }
      );
    });
  },

  deleteCamera: (id) => {
    return new Promise((resolve, reject) => {
      db.run('DELETE FROM cameras WHERE id = ?', [id], function (err) {
        if (err) reject(err);
        else resolve({ deleted: this.changes > 0 });
      });
    });
  }
};

module.exports = CameraService;
