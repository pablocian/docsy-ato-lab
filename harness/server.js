import express from 'express';
import crypto from 'node:crypto';

const app = express();
app.use(express.json());
app.use(express.static('public'));

const APP_PUBLIC_URL = process.env.APP_PUBLIC_URL || 'http://localhost:3000';
const jobs = new Map();

app.post('/api/submit', (req, res) => {
  const url = String((req.body || {}).url || '');
  if (!url.startsWith(APP_PUBLIC_URL + '/')) {
    return res.status(400).json({ error: `The admin only opens links on ${APP_PUBLIC_URL}` });
  }
  const id = crypto.randomBytes(6).toString('hex');
  jobs.set(id, { id, url, status: 'queued', log: [], created: Date.now() });
  res.json({ id });
});

app.get('/api/jobs', (req, res) => {
  res.json({ jobs: [...jobs.values()].sort((a, b) => b.created - a.created).slice(0, 30) });
});

app.get('/api/jobs/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Unknown job' });
  res.json(job);
});

app.get('/api/next', (req, res) => {
  for (const job of jobs.values()) {
    if (job.status === 'queued') {
      job.status = 'running';
      return res.json({ job });
    }
  }
  res.json({ job: null });
});

app.post('/api/report', (req, res) => {
  const { id, status, log } = req.body || {};
  const job = jobs.get(id);
  if (!job) return res.status(404).json({ error: 'Unknown job' });
  job.status = status;
  job.log = log || [];
  job.finished = Date.now();
  res.json({ ok: true });
});

app.listen(8080, () => console.log('Harness listening on :8080'));