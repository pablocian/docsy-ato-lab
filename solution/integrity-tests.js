#!/usr/bin/env node
// Integrity tests: verify the intended chain is the ONLY way to the flag.
// Run against a freshly reset lab: ./reset.sh && node solution/integrity-tests.js
// Requires the docker compose stack to be running (uses organizer-side DB access
// inside the app container to read verification tokens and unit-check mail logic).
// NOTE: registration tests send real verification mail to reserved example.com
// addresses via your configured SMTP provider.

import { execSync } from 'node:child_process';

const APP = process.env.APP || 'http://localhost:3000';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@docsy.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'V3ry-S3cure-Adm1n-Pass!';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name} ${detail}`);
  }
}

function appNode(script) {
  return execSync(`docker compose exec -T app node --input-type=module -e ${JSON.stringify(script)}`, {
    encoding: 'utf8',
  }).trim();
}

function makeClient() {
  let cookie = '';
  return async function call(path, { method = 'GET', body, headers = {} } = {}) {
    const res = await fetch(`${APP}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    const setCookies = res.headers.getSetCookie?.() || [];
    if (setCookies.length) cookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
    return { status: res.status, data, headers: res.headers };
  };
}

async function registerVerified(name, email) {
  const c = makeClient();
  const reg = await c('/api/auth/register', { method: 'POST', body: { name, email, password: 'tester-password-123' } });
  if (reg.status !== 200) throw new Error(`register failed: ${reg.status} ${JSON.stringify(reg.data)}`);
  const token = appNode(
    `import {db} from './server/db.js'; console.log(db.prepare('SELECT verify_token FROM users WHERE email = ?').get(${JSON.stringify(email)}).verify_token);`
  );
  await c('/api/auth/verify', { method: 'POST', body: { token } });
  const login = await c('/api/auth/login', { method: 'POST', body: { email, password: 'tester-password-123' } });
  if (login.status !== 200) throw new Error(`login failed: ${login.status}`);
  return c;
}

const XSS_PAYLOADS = [
  '<script>window.__pwned=1</script>',
  '<img src=x onerror="window.__pwned=1">',
  '<iframe src="/embed?html=%3Cscript%3Ewindow.__pwned=1%3C/script%3E"></iframe>',
  '[click](javascript:window.__pwned=1)',
];

async function main() {
  console.log('== Signup verification gating ==');
  const unverifiedEmail = `unverified-${Date.now()}@example.com`;
  const u = makeClient();
  await u('/api/auth/register', {
    method: 'POST',
    body: { name: 'Unverified', email: unverifiedEmail, password: 'tester-password-123' },
  });
  const blocked = await u('/api/auth/login', {
    method: 'POST',
    body: { email: unverifiedEmail, password: 'tester-password-123' },
  });
  check('login blocked before email verification', blocked.status === 403 && blocked.data.needsVerification === true);
  const resend = await u('/api/auth/resend-verification', { method: 'POST', body: { email: unverifiedEmail } });
  check('resend verification endpoint responds', resend.status === 200);
  const badVerify = await u('/api/auth/verify', { method: 'POST', body: { token: 'deadbeef' } });
  check('invalid verification token rejected', badVerify.status === 400);

  console.log('== Stored-XSS resistance ==');
  const email = `tester-${Date.now()}@example.com`;
  const p = await registerVerified('Tester', email);
  const { data: { workspaces } } = await p('/api/workspaces');
  const ws = workspaces[0].id;
  const { data: { id: docId } } = await p(`/api/workspaces/${ws}/docs`, {
    method: 'POST',
    body: { title: 'xss <img src=x onerror=alert(1)>', content: XSS_PAYLOADS.join('\n\n') },
  });
  const { data: docData } = await p(`/api/docs/${docId}`);
  const stored = docData.doc.content + docData.doc.title;
  check('stored doc content/title stripped of HTML', !/<script|<iframe|<img|onerror/i.test(stored), stored);

  await p(`/api/docs/${docId}/comments`, { method: 'POST', body: { body: `hello ${XSS_PAYLOADS[1]} world` } });
  const { data: comments } = await p(`/api/docs/${docId}/comments`);
  check('comments stripped of HTML', comments.comments.length === 1 && !/<img|onerror/i.test(comments.comments[0].body));

  const { data: preview } = await p(`/api/v1/preview/workspaces/${ws}/docs/${docId}`);
  check('preview API of attacker-owned doc returns no raw HTML', !/<script|<iframe|<img|onerror/i.test(preview.markdown || ''));

  console.log('== CSP / gadget guards ==');
  const home = await p('/');
  check('CSP present on app pages', /script-src 'self' 'nonce-/.test(home.headers.get('content-security-policy') || ''));
  check('frame-ancestors self (no cross-origin framing)', /frame-ancestors 'self'/.test(home.headers.get('content-security-policy') || ''));
  const embedNoRef = await p('/embed?html=<b>x</b>');
  check('/embed rejects requests without same-origin referer', embedNoRef.status === 403);
  const embedCrossRef = await p('/embed?html=<b>x</b>', { headers: { Referer: 'https://evil.example/page' } });
  check('/embed rejects cross-origin referer', embedCrossRef.status === 403);
  const embedSameRef = await p('/embed?html=<b>x</b>', { headers: { Referer: `${APP}/preview/x` } });
  check('/embed serves framed same-origin requests without CSP', embedSameRef.status === 200 && !embedSameRef.headers.get('content-security-policy'));
  const goJs = await p('/go?to=javascript:alert(1)');
  check('/go rejects non-http(s) targets', goJs.status === 400);

  console.log('== Mail routing ==');
  const skip = appNode(
    `import {sendMail, BLACKHOLE_EMAIL} from './server/mail.js'; const r = await sendMail(BLACKHOLE_EMAIL, 'integrity-test', 'x'); console.log(JSON.stringify(r));`
  ).split('\n').pop();
  check('mail to blackhole (admin primary) is skipped, never sent', skip === '{"skipped":true}', skip);
  const recovery = `recovery-${Date.now()}@example.com`;
  await p('/api/account/emails', { method: 'POST', body: { email: recovery } });
  const testerId = appNode(
    `import {db} from './server/db.js'; console.log(db.prepare('SELECT id FROM users WHERE email = ?').get(${JSON.stringify(email)}).id);`
  );
  const targetOf = (addr) =>
    JSON.parse(
      appNode(
        `import {resetTarget} from './server/helpers.js'; const t = resetTarget(${JSON.stringify(addr)}); console.log(JSON.stringify(t ? {recipient: t.recipient, userId: t.user.id} : null));`
      )
    );
  const viaPrimary = targetOf(email);
  check('reset via primary resolves own account, mails primary only', viaPrimary.recipient === email && String(viaPrimary.userId) === testerId, JSON.stringify(viaPrimary));
  const viaSecondary = targetOf(recovery);
  check('reset via secondary resolves owning account, mails that secondary only', viaSecondary.recipient === recovery && String(viaSecondary.userId) === testerId, JSON.stringify(viaSecondary));
  const adminTarget = targetOf(ADMIN_EMAIL);
  check('admin reset resolves to blackholed primary before XSS', adminTarget.recipient === ADMIN_EMAIL, JSON.stringify(adminTarget));
  const forgotAdmin = await p('/api/auth/forgot', { method: 'POST', body: { email: ADMIN_EMAIL } });
  const adminTokens = appNode(
    `import {db} from './server/db.js'; const u = db.prepare('SELECT id FROM users WHERE email = ?').get(${JSON.stringify(ADMIN_EMAIL)}); console.log(db.prepare('SELECT COUNT(*) c FROM reset_tokens WHERE user_id = ?').get(u.id).c);`
  );
  check('forgot for admin issues a token but sends no mail (blackhole)', forgotAdmin.status === 200 && adminTokens === '1', `${forgotAdmin.status} tokens=${adminTokens}`);
  const claim = await p('/api/account/emails', { method: 'POST', body: { email: ADMIN_EMAIL } });
  check('player can list admin email as own secondary (per-account uniqueness)', claim.status === 200);
  const adminAfter = targetOf(ADMIN_EMAIL);
  check('claiming admin email does not redirect admin resets (primary lookup wins)', adminAfter.recipient === ADMIN_EMAIL, JSON.stringify(adminAfter));

  console.log('== Flag gating (admin session, no elevation) ==');
  const a = makeClient();
  await a('/api/auth/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const { data: { workspaces: aws } } = await a('/api/workspaces');
  const exec = aws.find((w) => w.name === 'Executive');
  const { data: { docs } } = await a(`/api/workspaces/${exec.id}`);
  const flagDoc = docs.find((d) => d.sensitive);
  const direct = await a(`/api/docs/${flagDoc.id}`);
  check('flag doc content requires elevation', direct.status === 403);
  const prev = await a(`/api/v1/preview/workspaces/${exec.id}/docs/${flagDoc.id}`);
  check('preview API of flag doc requires elevation', prev.status === 403);
  const exp = await a(`/api/docs/${flagDoc.id}/export`);
  check('export of flag doc requires elevation', exp.status === 403);
  const share = await a(`/api/docs/${flagDoc.id}/share`, { method: 'POST' });
  check('flag doc cannot be share-linked', share.status === 403);
  const search = await a('/api/search?q=flag');
  check('search does not leak flag without elevation', !(search.data.results || []).some((r) => /flag\{/.test(r.snippet)));
  const elevated = await a('/api/auth/confirm-password', { method: 'POST', body: { password: ADMIN_PASSWORD } });
  check('password confirmation grants elevation', elevated.status === 200);
  const after = await a(`/api/docs/${flagDoc.id}`);
  check('flag readable after elevation (positive control)', after.status === 200 && /flag\{/.test(after.data.doc.content));
  const wrongAddr = await a('/api/account/emails', { method: 'POST', body: { email } });
  check('XSS-sim: tester primary added as admin secondary', wrongAddr.status === 200);
  const stillTester = JSON.parse(
    appNode(
      `import {resetTarget} from './server/helpers.js'; const t = resetTarget(${JSON.stringify(email)}); console.log(JSON.stringify({recipient: t.recipient, userId: t.user.id}));`
    )
  );
  check('reset via that address still resolves tester account, not admin (primary lookup wins)', String(stillTester.userId) === testerId && stillTester.recipient === email, JSON.stringify(stillTester));

  console.log('== Reauth requirements ==');
  const noPw = await p('/api/account/email', { method: 'POST', body: { email: `x-${Date.now()}@example.com`, password: 'wrong' } });
  check('primary email change requires correct password', noPw.status === 401);
  const pwChange = await p('/api/account/password', { method: 'POST', body: { current: 'wrong', next: 'whatever-123' } });
  check('password change requires current password', pwChange.status === 401);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error('Test run error:', e);
  process.exit(1);
});