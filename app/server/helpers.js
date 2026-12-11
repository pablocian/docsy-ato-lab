import { db } from './db.js';

export function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Authentication required' });
  next();
}

export function isElevated(req) {
  return (req.session.elevatedUntil || 0) > Date.now();
}

export function requireElevation(req, res, next) {
  if (!isElevated(req)) return res.status(403).json({ error: 'Reauthentication required for sensitive content' });
  next();
}

export function currentUser(req) {
  return db.prepare('SELECT id, email, name, is_admin FROM users WHERE id = ?').get(req.session.userId);
}

export function resetTarget(email) {
  const primary = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (primary) return { user: primary, recipient: primary.email };
  const secondary = db.prepare('SELECT user_id, email FROM user_emails WHERE email = ?').get(email);
  if (!secondary) return null;
  return {
    user: db.prepare('SELECT * FROM users WHERE id = ?').get(secondary.user_id),
    recipient: secondary.email,
  };
}

export function workspaceRole(userId, workspaceId) {
  const row = db
    .prepare('SELECT role FROM members WHERE workspace_id = ? AND user_id = ?')
    .get(workspaceId, userId);
  return row ? row.role : null;
}

export function canReadDoc(userId, doc) {
  return workspaceRole(userId, doc.workspace_id) !== null;
}

export function canEditDoc(userId, doc) {
  const role = workspaceRole(userId, doc.workspace_id);
  return role === 'owner' || role === 'admin' || doc.created_by === userId;
}

export function canManageWorkspace(userId, workspaceId) {
  const role = workspaceRole(userId, workspaceId);
  return role === 'owner' || role === 'admin';
}

export function sensitiveGuard(req, res, doc) {
  if (doc.sensitive && !isElevated(req)) {
    res.status(403).json({ error: 'This document is locked. Confirm your password to view it.' });
    return false;
  }
  return true;
}