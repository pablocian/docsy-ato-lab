import express from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { stripHtml } from '../sanitize.js';
import { sendMail, APP_URL } from '../mail.js';
import { requireAuth, currentUser, resetTarget } from '../helpers.js';

export const authRouter = express.Router();

const attempts = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const entry = attempts.get(key) || { count: 0, reset: now + windowMs };
  if (now > entry.reset) {
    entry.count = 0;
    entry.reset = now + windowMs;
  }
  entry.count += 1;
  attempts.set(key, entry);
  return entry.count <= max;
}

authRouter.post('/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password || password.length < 8) {
    return res.status(400).json({ error: 'Name, email and a password of at least 8 characters are required' });
  }
  const normalized = String(email).toLowerCase().trim();
  const taken = db.prepare('SELECT id FROM users WHERE email = ?').get(normalized);
  if (taken) return res.status(409).json({ error: 'Email already registered' });

  const hash = bcrypt.hashSync(password, 10);
  const token = crypto.randomBytes(32).toString('hex');
  const result = db
    .prepare(
      'INSERT INTO users (email, password_hash, name, verify_token, verify_expires) VALUES (?, ?, ?, ?, ?)'
    )
    .run(normalized, hash, stripHtml(name).slice(0, 80), token, Date.now() + 24 * 60 * 60 * 1000);
  const userId = result.lastInsertRowid;
  const ws = db.prepare('INSERT INTO workspaces (name, owner_id) VALUES (?, ?)').run('My Workspace', userId);
  db.prepare('INSERT INTO members (workspace_id, user_id, role) VALUES (?, ?, ?)').run(
    ws.lastInsertRowid,
    userId,
    'owner'
  );
  const link = `${APP_URL}/verify?token=${token}`;
  try {
    await sendMail(
      normalized,
      'Verify your Docsy email',
      `<p>Welcome to Docsy!</p><p>Confirm your email address to activate your account:</p><p><a href="${link}">Verify email</a></p><p>This link expires in 24 hours.</p>`
    );
  } catch (err) {
    console.error('[mail] verification send failed:', err.message);
    return res.status(502).json({
      error: 'Account created, but the verification email could not be sent. Use "Resend verification" on the login page.',
    });
  }
  res.json({ ok: true, verificationRequired: true });
});

authRouter.post('/verify', (req, res) => {
  const token = String((req.body || {}).token || '');
  const user = db.prepare('SELECT * FROM users WHERE verify_token = ?').get(token);
  if (!user || (user.verify_expires || 0) < Date.now()) {
    return res.status(400).json({ error: 'Invalid or expired verification link' });
  }
  db.prepare('UPDATE users SET verified = 1, verify_token = NULL, verify_expires = NULL WHERE id = ?').run(user.id);
  res.json({ ok: true });
});

authRouter.post('/resend-verification', async (req, res) => {
  const normalized = String((req.body || {}).email || '').toLowerCase().trim();
  if (!rateLimit(`resend:${normalized}:${req.ip}`, 5, 15 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many attempts, try again later' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalized);
  if (user && !user.verified) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('UPDATE users SET verify_token = ?, verify_expires = ? WHERE id = ?').run(
      token,
      Date.now() + 24 * 60 * 60 * 1000,
      user.id
    );
    const link = `${APP_URL}/verify?token=${token}`;
    try {
      await sendMail(
        normalized,
        'Verify your Docsy email',
        `<p>Confirm your email address to activate your account:</p><p><a href="${link}">Verify email</a></p><p>This link expires in 24 hours.</p>`
      );
    } catch (err) {
      console.error('[mail] verification resend failed:', err.message);
    }
  }
  res.json({ ok: true, message: 'If that account exists and is unverified, a new verification link has been sent.' });
});

authRouter.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const normalized = String(email || '').toLowerCase().trim();
  if (!rateLimit(`login:${normalized}:${req.ip}`, 20, 15 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many attempts, try again later' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalized);
  if (!user || !bcrypt.compareSync(String(password || ''), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (!user.verified) {
    return res.status(403).json({ error: 'Email not verified', needsVerification: true });
  }
  req.session.userId = user.id;
  req.session.elevatedUntil = 0;
  res.json({ ok: true, user: { id: user.id, email: user.email, name: user.name, is_admin: user.is_admin } });
});

authRouter.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

authRouter.get('/me', (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  res.json({ user: currentUser(req), elevated: (req.session.elevatedUntil || 0) > Date.now() });
});

authRouter.post('/confirm-password', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (!bcrypt.compareSync(String((req.body || {}).password || ''), user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect password' });
  }
  req.session.elevatedUntil = Date.now() + 10 * 60 * 1000;
  res.json({ ok: true });
});

authRouter.post('/forgot', async (req, res) => {
  const normalized = String((req.body || {}).email || '').toLowerCase().trim();
  if (!rateLimit(`forgot:${normalized}:${req.ip}`, 5, 15 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many attempts, try again later' });
  }
  const target = resetTarget(normalized);
  if (target) {
    const { user, recipient } = target;
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO reset_tokens (token, user_id, expires_at) VALUES (?, ?, ?)').run(
      token,
      user.id,
      Date.now() + 30 * 60 * 1000
    );
    const link = `${APP_URL}/reset?token=${token}`;
    try {
      await sendMail(
        recipient,
        'Docsy password reset',
        `<p>Hi ${user.name},</p><p>A password reset was requested for your Docsy account.</p><p><a href="${link}">Reset your password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`
      );
    } catch (err) {
      console.error(`[mail] reset send to ${recipient} failed:`, err.message);
    }
  }
  res.json({ ok: true, message: 'If that account exists, a reset link has been sent.' });
});

authRouter.post('/reset', (req, res) => {
  const { token, password } = req.body || {};
  if (!password || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  const row = db.prepare('SELECT * FROM reset_tokens WHERE token = ?').get(String(token || ''));
  if (!row || row.used || row.expires_at < Date.now()) {
    return res.status(400).json({ error: 'Invalid or expired reset token' });
  }
  db.prepare('UPDATE reset_tokens SET used = 1 WHERE token = ?').run(row.token);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(password, 10), row.user_id);
  res.json({ ok: true });
});