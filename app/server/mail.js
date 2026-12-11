import nodemailer from 'nodemailer';

export const APP_URL = process.env.APP_URL || 'http://localhost:3000';
export const BLACKHOLE_EMAIL = (process.env.BLACKHOLE_EMAIL || 'admin@docsy.local').toLowerCase();

export function assertMailConfig() {
  const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    throw new Error(
      `Missing SMTP configuration: ${missing.join(', ')}. ` +
        'Copy .env.example to .env and fill in your provider details (or set them in docker-compose.yml).'
    );
  }
}

const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: String(process.env.SMTP_SECURE || 'true') === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendMail(to, subject, html) {
  const address = String(to).toLowerCase().trim();
  if (address === BLACKHOLE_EMAIL) {
    console.log(`[mail] skipped blackhole recipient ${address}: "${subject}"`);
    return { skipped: true };
  }
  const info = await transport.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: address,
    subject,
    html,
  });
  console.log(`[mail] sent "${subject}" to ${address} (${info.messageId})`);
  return info;
}