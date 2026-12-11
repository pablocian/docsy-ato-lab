import { chromium } from 'playwright';

const APP_URL = process.env.APP_URL || 'http://app:3000';
const APP_PUBLIC_URL = process.env.APP_PUBLIC_URL || 'http://localhost:3000';
const HARNESS_URL = process.env.HARNESS_URL || 'http://harness:8080';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@docsy.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'V3ry-S3cure-Adm1n-Pass!';
const DWELL_MS = 15000;

async function visit(job) {
  const log = [];
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on('console', (msg) => log.push(`console.${msg.type()}: ${msg.text()}`));
    page.on('pageerror', (err) => log.push(`pageerror: ${err.message}`));

    await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Email').fill(ADMIN_EMAIL);
    await page.getByPlaceholder('Password').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 10000 });
    log.push('logged in as admin');

    const target = job.url.replace(APP_PUBLIC_URL, APP_URL);
    await page.goto(target, { waitUntil: 'load', timeout: 20000 });
    log.push(`visited ${target}`);
    await page.waitForTimeout(DWELL_MS);
    log.push(`dwelled ${DWELL_MS}ms, final url: ${page.url()}`);
    log.push(`frames: ${page.frames().map((f) => f.url()).join(' | ')}`);
    const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 300));
    log.push(`body text: ${bodyText}`);
    return { status: 'done', log };
  } catch (err) {
    log.push(`error: ${err.message}`);
    return { status: 'error', log };
  } finally {
    await browser.close();
  }
}

async function loop() {
  console.log('Bot worker started, polling harness…');
  for (;;) {
    try {
      const res = await fetch(`${HARNESS_URL}/api/next`);
      const { job } = await res.json();
      if (job) {
        console.log(`Visiting job ${job.id}: ${job.url}`);
        const result = await visit(job);
        await fetch(`${HARNESS_URL}/api/report`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: job.id, ...result }),
        });
        console.log(`Job ${job.id}: ${result.status}`);
      }
    } catch (err) {
      console.error('poll error:', err.message);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

loop();