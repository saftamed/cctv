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
        }
      }
    );
  }
});

module.exports = db;
