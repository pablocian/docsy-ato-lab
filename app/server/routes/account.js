import express from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { requireAuth, currentUser } from '../helpers.js';

export const accountRouter = express.Router();
accountRouter.use(requireAuth);

accountRouter.get('/', (req, res) => {
  const emails = db
    .prepare('SELECT id, email, created_at FROM user_emails WHERE user_id = ?')
    .all(req.session.userId);
  res.json({ user: currentUser(req), secondaryEmails: emails });
});

accountRouter.post('/emails', (req, res) => {
  const email = String((req.body || {}).email || '').toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Invalid email address' });
  }
  const taken = db
    .prepare('SELECT id FROM user_emails WHERE user_id = ? AND email = ?')
    .get(req.session.userId, email);
  if (taken) return res.status(409).json({ error: 'Email already on your account' });

  const result = db
    .prepare('INSERT INTO user_emails (user_id, email) VALUES (?, ?)')
    .run(req.session.userId, email);
  res.json({ ok: true, id: result.lastInsertRowid });
});

accountRouter.delete('/emails/:id', (req, res) => {
  const row = db
    .prepare('SELECT * FROM user_emails WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.session.userId);
  if (!row) return res.status(404).json({ error: 'Not found' });
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (!bcrypt.compareSync(String((req.body || {}).password || ''), user.password_hash)) {
    return res.status(401).json({ error: 'Password required to remove an email' });
  }
  db.prepare('DELETE FROM user_emails WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

accountRouter.post('/email', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (!bcrypt.compareSync(String(password || ''), user.password_hash)) {
    return res.status(401).json({ error: 'Password required to change your primary email' });
  }
  const normalized = String(email || '').toLowerCase().trim();
  const taken =
    db.prepare('SELECT id FROM users WHERE email = ?').get(normalized) ||
    db.prepare('SELECT id FROM user_emails WHERE email = ?').get(normalized);
  if (taken) return res.status(409).json({ error: 'Email already in use' });
  db.prepare('UPDATE users SET email = ? WHERE id = ?').run(normalized, user.id);
  res.json({ ok: true });
});

accountRouter.post('/password', (req, res) => {
  const { current, next } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (!bcrypt.compareSync(String(current || ''), user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  if (!next || next.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(next, 10), user.id);
  res.json({ ok: true });
});