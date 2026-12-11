import express from 'express';
import session from 'express-session';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { csp } from './csp.js';
import { seed } from './seed.js';
import { assertMailConfig } from './mail.js';
import { authRouter } from './routes/auth.js';
import { accountRouter } from './routes/account.js';
import { docsRouter, previewRouter, shareRouter } from './routes/docs.js';
import { miscRouter } from './routes/misc.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', true);

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'docsy-lab-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);
app.use(csp);

app.use('/api/auth', authRouter);
app.use('/api/account', accountRouter);
app.use('/api/v1/preview', previewRouter);
app.use('/api/share', shareRouter);
app.use('/api', docsRouter);
app.use('/', miscRouter);

const dist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(dist));
app.get('*', (req, res) => {
  const index = path.join(dist, 'index.html');
  if (!fs.existsSync(index)) return res.status(500).send('Client not built. Run npm run build.');
  res.sendFile(index);
});

assertMailConfig();
seed();

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Docsy listening on :${port}`));