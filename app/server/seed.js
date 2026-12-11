import bcrypt from 'bcryptjs';
import { db } from './db.js';
import { stripHtml } from './sanitize.js';

export const FLAG = process.env.FLAG || 'flag{cspt_0p3n_r3d1r3ct_r3c0v3ry_3m4il_at0}';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@docsy.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'V3ry-S3cure-Adm1n-Pass!';

export function seed() {
  const existing = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  if (existing.n > 0) return false;

  const hash = bcrypt.hashSync(ADMIN_PASSWORD, 10);
  const admin = db
    .prepare('INSERT INTO users (email, password_hash, name, is_admin, verified) VALUES (?, ?, ?, 1, 1)')
    .run(ADMIN_EMAIL, hash, 'Alex Rivera');

  const exec = db
    .prepare('INSERT INTO workspaces (name, owner_id) VALUES (?, ?)')
    .run('Executive', admin.lastInsertRowid);
  db.prepare('INSERT INTO members (workspace_id, user_id, role) VALUES (?, ?, ?)').run(
    exec.lastInsertRowid,
    admin.lastInsertRowid,
    'owner'
  );

  const wiki = db
    .prepare('INSERT INTO workspaces (name, owner_id) VALUES (?, ?)')
    .run('Company Wiki', admin.lastInsertRowid);
  db.prepare('INSERT INTO members (workspace_id, user_id, role) VALUES (?, ?, ?)').run(
    wiki.lastInsertRowid,
    admin.lastInsertRowid,
    'owner'
  );

  const insertDoc = db.prepare(
    'INSERT INTO docs (workspace_id, title, content, sensitive, created_by) VALUES (?, ?, ?, ?, ?)'
  );

  insertDoc.run(
    exec.lastInsertRowid,
    'Board compensation — Q4',
    `# Board compensation — Q4\n\nConfidential. Do not distribute.\n\n${FLAG}\n`,
    1,
    admin.lastInsertRowid
  );
  insertDoc.run(
    exec.lastInsertRowid,
    'Acquisition targets 2027',
    '# Acquisition targets 2027\n\n- Northwind Analytics\n- Beacon Labs\n\nSee legal for NDAs.',
    0,
    admin.lastInsertRowid
  );
  insertDoc.run(
    wiki.lastInsertRowid,
    'Welcome to Docsy',
    '# Welcome to Docsy\n\nDocsy is our internal knowledge workspace.\n\n- Create docs in **Markdown**\n- Use the live editor preview while writing\n- The standalone *Preview* page renders a doc exactly as the API serves it\n- External links are wrapped through our link tracker for analytics\n\nQuestions? Ping #docsy on Slack.',
    0,
    admin.lastInsertRowid
  );
  insertDoc.run(
    wiki.lastInsertRowid,
    'Engineering onboarding',
    '# Engineering onboarding\n\n1. Request repo access\n2. Read the [style guide](https://example.com/styleguide)\n3. Ship something small in week one\n\n## Local setup\n\nRun `npm install` then `npm run dev`.',
    0,
    admin.lastInsertRowid
  );
  insertDoc.run(
    wiki.lastInsertRowid,
    'Expense policy',
    '# Expense policy\n\nMeals under $40 need no approval. Anything above goes through your manager.\n\n> Receipts must be attached within 30 days.',
    0,
    admin.lastInsertRowid
  );

  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  if (process.argv.includes('--reset')) {
    db.exec(
      'DELETE FROM share_links; DELETE FROM comments; DELETE FROM docs; DELETE FROM members; DELETE FROM workspaces; DELETE FROM reset_tokens; DELETE FROM user_emails; DELETE FROM users;'
    );
    console.log('Database cleared.');
  }
  const seeded = seed();
  console.log(seeded ? `Seeded. Admin: ${ADMIN_EMAIL}` : 'Database already populated, nothing to do.');
}