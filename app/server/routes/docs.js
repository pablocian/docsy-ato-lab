import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { stripHtml } from '../sanitize.js';
import {
  requireAuth,
  workspaceRole,
  canReadDoc,
  canEditDoc,
  canManageWorkspace,
  sensitiveGuard,
  isElevated,
} from '../helpers.js';

export const docsRouter = express.Router();
docsRouter.use(requireAuth);

function getDoc(id) {
  return db.prepare('SELECT * FROM docs WHERE id = ?').get(id);
}

docsRouter.get('/workspaces', (req, res) => {
  const rows = db
    .prepare(
      `SELECT w.id, w.name, w.owner_id, m.role FROM workspaces w
       JOIN members m ON m.workspace_id = w.id WHERE m.user_id = ?`
    )
    .all(req.session.userId);
  res.json({ workspaces: rows });
});

docsRouter.post('/workspaces', (req, res) => {
  const name = stripHtml((req.body || {}).name).trim().slice(0, 80);
  if (!name) return res.status(400).json({ error: 'Name required' });
  const ws = db.prepare('INSERT INTO workspaces (name, owner_id) VALUES (?, ?)').run(name, req.session.userId);
  db.prepare('INSERT INTO members (workspace_id, user_id, role) VALUES (?, ?, ?)').run(
    ws.lastInsertRowid,
    req.session.userId,
    'owner'
  );
  res.json({ ok: true, id: ws.lastInsertRowid });
});

docsRouter.get('/workspaces/:id', (req, res) => {
  const role = workspaceRole(req.session.userId, req.params.id);
  if (!role) return res.status(403).json({ error: 'Not a member of this workspace' });
  const workspace = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(req.params.id);
  const docs = db
    .prepare('SELECT id, title, sensitive, created_by, updated_at FROM docs WHERE workspace_id = ? AND deleted = 0')
    .all(req.params.id);
  const members = db
    .prepare(
      `SELECT u.id, u.name, u.email, m.role FROM members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ?`
    )
    .all(req.params.id);
  res.json({ workspace, role, docs, members });
});

docsRouter.post('/workspaces/:id/members', (req, res) => {
  if (!canManageWorkspace(req.session.userId, req.params.id)) {
    return res.status(403).json({ error: 'Only workspace owners/admins can manage members' });
  }
  const email = String((req.body || {}).email || '').toLowerCase().trim();
  const role = ['admin', 'member'].includes((req.body || {}).role) ? req.body.role : 'member';
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: 'No user with that email' });
  db.prepare('INSERT OR REPLACE INTO members (workspace_id, user_id, role) VALUES (?, ?, ?)').run(
    req.params.id,
    user.id,
    role
  );
  res.json({ ok: true });
});

docsRouter.delete('/workspaces/:id/members/:userId', (req, res) => {
  if (!canManageWorkspace(req.session.userId, req.params.id)) {
    return res.status(403).json({ error: 'Only workspace owners/admins can manage members' });
  }
  db.prepare('DELETE FROM members WHERE workspace_id = ? AND user_id = ?').run(req.params.id, req.params.userId);
  res.json({ ok: true });
});

docsRouter.post('/workspaces/:id/docs', (req, res) => {
  const role = workspaceRole(req.session.userId, req.params.id);
  if (!role) return res.status(403).json({ error: 'Not a member of this workspace' });
  const title = stripHtml((req.body || {}).title).trim().slice(0, 200) || 'Untitled';
  const content = stripHtml((req.body || {}).content);
  const result = db
    .prepare('INSERT INTO docs (workspace_id, title, content, created_by) VALUES (?, ?, ?, ?)')
    .run(req.params.id, title, content, req.session.userId);
  res.json({ ok: true, id: result.lastInsertRowid });
});

docsRouter.get('/docs/:id', (req, res) => {
  const doc = getDoc(req.params.id);
  if (!doc || doc.deleted) return res.status(404).json({ error: 'Not found' });
  if (!canReadDoc(req.session.userId, doc)) return res.status(403).json({ error: 'No access to this document' });
  if (!sensitiveGuard(req, res, doc)) return;
  res.json({ doc });
});

docsRouter.put('/docs/:id', (req, res) => {
  const doc = getDoc(req.params.id);
  if (!doc || doc.deleted) return res.status(404).json({ error: 'Not found' });
  if (!canEditDoc(req.session.userId, doc)) return res.status(403).json({ error: 'No edit access' });
  if (doc.sensitive) return res.status(403).json({ error: 'Locked documents cannot be edited here' });
  const title = stripHtml((req.body || {}).title ?? doc.title).trim().slice(0, 200) || 'Untitled';
  const content = stripHtml((req.body || {}).content ?? doc.content);
  db.prepare("UPDATE docs SET title = ?, content = ?, updated_at = datetime('now') WHERE id = ?").run(
    title,
    content,
    doc.id
  );
  res.json({ ok: true });
});

docsRouter.delete('/docs/:id', (req, res) => {
  const doc = getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Not found' });
  if (!canEditDoc(req.session.userId, doc)) return res.status(403).json({ error: 'No edit access' });
  db.prepare('UPDATE docs SET deleted = 1 WHERE id = ?').run(doc.id);
  res.json({ ok: true });
});

docsRouter.get('/trash', (req, res) => {
  const rows = db
    .prepare(
      `SELECT d.id, d.title, d.sensitive, d.workspace_id, d.updated_at FROM docs d
       JOIN members m ON m.workspace_id = d.workspace_id
       WHERE m.user_id = ? AND d.deleted = 1`
    )
    .all(req.session.userId);
  res.json({ docs: rows });
});

docsRouter.post('/docs/:id/restore', (req, res) => {
  const doc = getDoc(req.params.id);
  if (!doc || !doc.deleted) return res.status(404).json({ error: 'Not found' });
  if (!canEditDoc(req.session.userId, doc)) return res.status(403).json({ error: 'No edit access' });
  db.prepare('UPDATE docs SET deleted = 0 WHERE id = ?').run(doc.id);
  res.json({ ok: true });
});

docsRouter.get('/docs/:id/export', (req, res) => {
  const doc = getDoc(req.params.id);
  if (!doc || doc.deleted) return res.status(404).json({ error: 'Not found' });
  if (!canReadDoc(req.session.userId, doc)) return res.status(403).json({ error: 'No access' });
  if (!sensitiveGuard(req, res, doc)) return;
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="doc-${doc.id}.md"`);
  res.send(doc.content);
});

docsRouter.get('/docs/:id/comments', (req, res) => {
  const doc = getDoc(req.params.id);
  if (!doc || doc.deleted) return res.status(404).json({ error: 'Not found' });
  if (!canReadDoc(req.session.userId, doc)) return res.status(403).json({ error: 'No access' });
  const comments = db
    .prepare(
      `SELECT c.id, c.body, c.created_at, u.name FROM comments c JOIN users u ON u.id = c.user_id WHERE c.doc_id = ? ORDER BY c.id`
    )
    .all(doc.id);
  res.json({ comments });
});

docsRouter.post('/docs/:id/comments', (req, res) => {
  const doc = getDoc(req.params.id);
  if (!doc || doc.deleted) return res.status(404).json({ error: 'Not found' });
  if (!canReadDoc(req.session.userId, doc)) return res.status(403).json({ error: 'No access' });
  const body = stripHtml((req.body || {}).body).trim();
  if (!body) return res.status(400).json({ error: 'Comment cannot be empty' });
  db.prepare('INSERT INTO comments (doc_id, user_id, body) VALUES (?, ?, ?)').run(
    doc.id,
    req.session.userId,
    body.slice(0, 2000)
  );
  res.json({ ok: true });
});

docsRouter.post('/docs/:id/share', (req, res) => {
  const doc = getDoc(req.params.id);
  if (!doc || doc.deleted) return res.status(404).json({ error: 'Not found' });
  if (!canEditDoc(req.session.userId, doc)) return res.status(403).json({ error: 'No edit access' });
  if (doc.sensitive) return res.status(403).json({ error: 'Locked documents cannot be shared' });
  const existing = db.prepare('SELECT token FROM share_links WHERE doc_id = ?').get(doc.id);
  if (existing) return res.json({ ok: true, token: existing.token });
  const token = crypto.randomBytes(16).toString('hex');
  db.prepare('INSERT INTO share_links (token, doc_id, created_by) VALUES (?, ?, ?)').run(
    token,
    doc.id,
    req.session.userId
  );
  res.json({ ok: true, token });
});

docsRouter.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ results: [] });
  const like = `%${q}%`;
  const rows = db
    .prepare(
      `SELECT d.id, d.title, d.content, d.sensitive, d.workspace_id FROM docs d
       JOIN members m ON m.workspace_id = d.workspace_id
       WHERE m.user_id = ? AND d.deleted = 0 AND (d.title LIKE ? OR d.content LIKE ?)`
    )
    .all(req.session.userId, like, like);
  const results = rows
    .filter((d) => !d.sensitive || isElevated(req))
    .map((d) => {
      const idx = d.content.toLowerCase().indexOf(q.toLowerCase());
      const snippet = idx >= 0 ? d.content.slice(Math.max(0, idx - 60), idx + 120) : d.content.slice(0, 160);
      return { id: d.id, title: d.title, workspace_id: d.workspace_id, snippet };
    });
  res.json({ results });
});

export const previewRouter = express.Router();
previewRouter.use(requireAuth);

previewRouter.get('/*', (req, res) => {
  const path = req.params[0] || '';
  const match = path.match(/^workspaces\/(\d+)\/docs\/(\d+)$/);
  if (!match) return res.status(400).json({ error: 'Expected path workspaces/<id>/docs/<id>' });
  const doc = db.prepare('SELECT * FROM docs WHERE id = ? AND workspace_id = ?').get(match[2], match[1]);
  if (!doc || doc.deleted) return res.status(404).json({ error: 'Not found' });
  if (!canReadDoc(req.session.userId, doc)) return res.status(403).json({ error: 'No access to this document' });
  if (!sensitiveGuard(req, res, doc)) return;
  res.json({ title: doc.title, markdown: doc.content });
});

export const shareRouter = express.Router();

shareRouter.get('/:token', (req, res) => {
  const link = db.prepare('SELECT * FROM share_links WHERE token = ?').get(req.params.token);
  if (!link) return res.status(404).json({ error: 'Invalid share link' });
  const doc = getDoc(link.doc_id);
  if (!doc || doc.deleted || doc.sensitive) return res.status(404).json({ error: 'Not found' });
  res.json({ title: doc.title, markdown: doc.content });
});