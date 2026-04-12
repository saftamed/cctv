'use strict';

const bcrypt = require('bcryptjs');
const db = require('../config/database');

const safe = (u) => ({ id: u.id, username: u.username, email: u.email, role: u.role, created_at: u.created_at });

// GET /api/users
exports.list = (req, res) => {
  db.all('SELECT id, username, email, role, created_at FROM users ORDER BY id', [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json({ users: rows });
  });
};

// POST /api/users
exports.create = (req, res) => {
  const { username, email, password, role } = req.body;
  if (!username || !email || !password || !role)
    return res.status(400).json({ error: 'All fields are required' });
  if (!['admin', 'viewer'].includes(role))
    return res.status(400).json({ error: 'Role must be admin or viewer' });

  db.get('SELECT id FROM users WHERE username = ? OR email = ?', [username, email], (err, row) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    if (row) return res.status(409).json({ error: 'Username or email already exists' });

    const hash = bcrypt.hashSync(password, 10);
    db.run(
      'INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, ?)',
      [username, email, hash, role],
      function (err) {
        if (err) return res.status(500).json({ error: 'Failed to create user' });
        db.get('SELECT * FROM users WHERE id = ?', [this.lastID], (err, user) => {
          res.status(201).json({ user: safe(user) });
        });
      }
    );
  });
};

// PATCH /api/users/:id
exports.update = (req, res) => {
  const { id } = req.params;
  const { username, email, password, role } = req.body;

  db.get('SELECT * FROM users WHERE id = ?', [id], (err, user) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Guard: cannot demote last admin
    if (role === 'viewer' && user.role === 'admin') {
      db.get("SELECT COUNT(*) as c FROM users WHERE role='admin'", [], (err, row) => {
        if (row.c <= 1)
          return res.status(400).json({ error: 'Cannot demote the last admin' });
        doUpdate();
      });
    } else {
      doUpdate();
    }

    function doUpdate() {
      const fields = [];
      const values = [];
      if (username) { fields.push('username = ?'); values.push(username); }
      if (email)    { fields.push('email = ?');    values.push(email); }
      if (role)     { fields.push('role = ?');     values.push(role); }
      if (password) { fields.push('password = ?'); values.push(bcrypt.hashSync(password, 10)); }

      if (!fields.length) return res.status(400).json({ error: 'Nothing to update' });

      values.push(id);
      db.run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values, (err) => {
        if (err) return res.status(500).json({ error: 'Failed to update user' });
        db.get('SELECT * FROM users WHERE id = ?', [id], (err, updated) => {
          res.json({ user: safe(updated) });
        });
      });
    }
  });
};

// DELETE /api/users/:id
exports.remove = (req, res) => {
  const { id } = req.params;

  if (parseInt(id) === req.user.id)
    return res.status(400).json({ error: 'Cannot delete your own account' });

  db.get('SELECT * FROM users WHERE id = ?', [id], (err, user) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (user.role === 'admin') {
      db.get("SELECT COUNT(*) as c FROM users WHERE role='admin'", [], (err, row) => {
        if (row.c <= 1)
          return res.status(400).json({ error: 'Cannot delete the last admin' });
        doDelete();
      });
    } else {
      doDelete();
    }

    function doDelete() {
      db.run('DELETE FROM users WHERE id = ?', [id], (err) => {
        if (err) return res.status(500).json({ error: 'Failed to delete user' });
        res.json({ message: 'User deleted successfully' });
      });
    }
  });
};
