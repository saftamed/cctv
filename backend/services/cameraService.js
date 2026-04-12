'use strict';

const db     = require('../config/database');
const crypto = require('crypto');

const CameraService = {
  getAllCameras: () => new Promise((resolve, reject) => {
    db.all('SELECT * FROM cameras', [], (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  }),

  getCameraById: (id) => new Promise((resolve, reject) => {
    db.get('SELECT * FROM cameras WHERE id = ?', [id], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  }),

  createCamera: (data) => new Promise((resolve, reject) => {
    const id = 'cam_' + crypto.randomBytes(4).toString('hex');
    const {
      name, url, type,
      motion_enabled, telegram_enabled,
      motion_schedule_enabled,
      motion_time_from, motion_time_to,
      motion_clip_duration,
      motion_scene_threshold,
      substream_enabled, substream_url,
    } = data;

    const mEnabled    = motion_enabled           ? 1 : 0;
    const tEnabled    = telegram_enabled          ? 1 : 0;
    const sEnabled    = motion_schedule_enabled   ? 1 : 0;
    const timeFrom    = motion_time_from   || '00:00';
    const timeTo      = motion_time_to     || '23:59';
    const clipDur     = Number(motion_clip_duration) || 10;
    const threshold   = motion_scene_threshold != null ? Number(motion_scene_threshold) : 0.1;
    const subEn       = substream_enabled   ? 1 : 0;
    const subUrl      = substream_url       || '';

    db.run(
      `INSERT INTO cameras
         (id, name, url, type, motion_enabled, telegram_enabled,
          motion_schedule_enabled, motion_time_from, motion_time_to, motion_clip_duration,
          motion_scene_threshold, substream_enabled, substream_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, url, type || 'h264', mEnabled, tEnabled,
       sEnabled, timeFrom, timeTo, clipDur, threshold, subEn, subUrl],
      function (err) {
        if (err) reject(err);
        else resolve({
          id, name, url, type: type || 'h264',
          motion_enabled: mEnabled, telegram_enabled: tEnabled,
          motion_schedule_enabled: sEnabled,
          motion_time_from: timeFrom, motion_time_to: timeTo,
          motion_clip_duration: clipDur,
          motion_scene_threshold: threshold,
          substream_enabled: subEn, substream_url: subUrl,
        });
      }
    );
  }),

  updateCamera: (id, data) => new Promise((resolve, reject) => {
    const {
      name, url, type,
      motion_enabled, telegram_enabled,
      motion_schedule_enabled,
      motion_time_from, motion_time_to,
      motion_clip_duration,
      motion_scene_threshold,
      substream_enabled, substream_url,
    } = data;

    const mEnabled  = motion_enabled           ? 1 : 0;
    const tEnabled  = telegram_enabled          ? 1 : 0;
    const sEnabled  = motion_schedule_enabled   ? 1 : 0;
    const timeFrom  = motion_time_from  != null ? motion_time_from  : '00:00';
    const timeTo    = motion_time_to    != null ? motion_time_to    : '23:59';
    const clipDur   = Number(motion_clip_duration) || 10;
    const threshold = motion_scene_threshold != null ? Number(motion_scene_threshold) : 0.1;
    const subEn     = substream_enabled   ? 1 : 0;
    const subUrl    = substream_url       || '';

    db.run(
      `UPDATE cameras SET
         name = ?, url = ?, type = ?,
         motion_enabled = ?, telegram_enabled = ?,
         motion_schedule_enabled = ?,
         motion_time_from = ?, motion_time_to = ?,
         motion_clip_duration = ?,
         motion_scene_threshold = ?,
         substream_enabled = ?, substream_url = ?
       WHERE id = ?`,
      [name, url, type, mEnabled, tEnabled,
       sEnabled, timeFrom, timeTo, clipDur, threshold,
       subEn, subUrl, id],
      function (err) {
        if (err) reject(err);
        else resolve({
          id, name, url, type,
          motion_enabled: mEnabled, telegram_enabled: tEnabled,
          motion_schedule_enabled: sEnabled,
          motion_time_from: timeFrom, motion_time_to: timeTo,
          motion_clip_duration: clipDur,
          motion_scene_threshold: threshold,
          substream_enabled: subEn, substream_url: subUrl,
          changes: this.changes,
        });
      }
    );
  }),

  deleteCamera: (id) => new Promise((resolve, reject) => {
    db.run('DELETE FROM cameras WHERE id = ?', [id], function (err) {
      if (err) reject(err);
      else resolve({ deleted: this.changes > 0 });
    });
  }),
};

module.exports = CameraService;
