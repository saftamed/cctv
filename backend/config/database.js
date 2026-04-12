'use strict';

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.resolve(__dirname, '../../cameras.db');

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('Error opening database', err.message);
  } else {
    console.log('Connected to the SQLite database.');

    // ── Users table ──────────────────────────────────────────────────────────
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        username   TEXT    NOT NULL UNIQUE,
        email      TEXT    NOT NULL UNIQUE,
        password   TEXT    NOT NULL,
        role       TEXT    NOT NULL CHECK(role IN ('admin','viewer')) DEFAULT 'viewer',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `, (err) => {
      if (err) return console.error('Error creating users table', err.message);
      // Seed default admin if none exists
      db.get("SELECT id FROM users WHERE role='admin' LIMIT 1", (err, row) => {
        if (!row) {
          const hash = bcrypt.hashSync('admin123', 10);
          db.run(
            "INSERT INTO users (username, email, password, role) VALUES (?,?,?,?)",
            ['admin', 'admin@cctv.local', hash, 'admin'],
            () => console.log('✅ Default admin created  →  user: admin | pass: admin123')
          );
        }
      });
    });

    // ── Cameras table ─────────────────────────────────────────────────────────
    db.run(
      `CREATE TABLE IF NOT EXISTS cameras (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'h264',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      (err) => {
        if (err) {
          console.error('Error creating table', err.message);
        } else {
          console.log('Cameras table created or successfully checked.');
          db.run(`ALTER TABLE cameras ADD COLUMN motion_enabled BOOLEAN DEFAULT 0`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding motion_enabled column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN telegram_enabled BOOLEAN DEFAULT 0`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding telegram_enabled column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN motion_schedule_enabled BOOLEAN DEFAULT 0`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding motion_schedule_enabled column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN motion_time_from TEXT DEFAULT '00:00'`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding motion_time_from column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN motion_time_to TEXT DEFAULT '23:59'`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding motion_time_to column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN motion_clip_duration INTEGER DEFAULT 10`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding motion_clip_duration column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN substream_enabled BOOLEAN DEFAULT 0`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding substream_enabled column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN substream_url TEXT DEFAULT ''`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding substream_url column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN motion_scene_threshold REAL DEFAULT 0.1`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding motion_scene_threshold column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN motion_threshold REAL DEFAULT 0.1`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding motion_threshold column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN motion_threshold REAL DEFAULT 0.1`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding motion_threshold column', alterErr.message);
            }
          });
          db.run(`ALTER TABLE cameras ADD COLUMN motion_cooldown INTEGER DEFAULT 10`, (alterErr) => {
            if (alterErr && !alterErr.message.includes('duplicate column name')) {
              console.error('Error adding motion_cooldown column', alterErr.message);
            }
          });
        }
      }
    );
  }
});

module.exports = db;
