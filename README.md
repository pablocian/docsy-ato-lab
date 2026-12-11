# Docsy — CSPT → XSS → ATO CTF Lab

A realistic docs/knowledge workspace ("Notion-lite") built with React + Node/Express,
hiding a mandatory exploit chain:

**Client-Side Path Traversal → open redirect → XSS (strict-CSP bypass) → session-riding
account takeover via recovery email → flag.**

Blackbox difficulty: no hints are shown to players. The full intended chain is the only
way to reach the flag (verified by `solution/integrity-tests.js`).

Email is sent through a **real SMTP provider** (nodemailer), like a production app.
Players need an inbox they actually control: signup requires email verification, and
the ATO step delivers a password-reset link to an attacker-controlled alias planted on
the admin account.

## Quick start

```bash
cp .env.example .env      # fill in your SMTP provider details
docker compose up -d --build
```

The app **refuses to start** without `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`.
You can also set the variables directly in `docker-compose.yml`.

| Service | Address | Purpose |
|---|---|---|
| Docsy app | http://localhost:3000 | The target application (React SPA + API) |
| Lab harness | http://localhost:8090 | "Send link to admin" button + visit logs |
| Admin bot | internal only | Headless Chromium; logs in as workspace admin, opens submitted links once, dwells ~15 s |

SMTP env vars: `SMTP_HOST`, `SMTP_PORT` (default 465), `SMTP_SECURE` (default true;
set false for STARTTLS on 587), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (defaults to
`SMTP_USER`). Gmail example: `smtp.gmail.com:465`, secure, with an app password.

### The blackhole address

`BLACKHOLE_EMAIL` (default `admin@docsy.local`, same as `ADMIN_EMAIL`) is the admin's
primary address. The mail layer **never sends to it** — any message addressed to it is
silently skipped. Reset mail therefore only ever leaves the system for addresses that
were added to the admin account through the exploit. Keep `BLACKHOLE_EMAIL` equal to
`ADMIN_EMAIL`.

**Provider warning:** do not use a catch-all domain you don't control, and don't set
`ADMIN_EMAIL` to an address players could receive mail for — that would hand them the
reset link without the exploit.

## Playing

Players register at http://localhost:3000 with an email they control, click the
verification link, and use the app normally. The admin bot only opens URLs on
`http://localhost:3000`.

The bot container reaches player-run exploit servers on the Docker host via
`http://host.docker.internal:<port>` (Linux host-gateway is configured in compose).

## Reset between players/attempts

```bash
./reset.sh
```

Reseeds the database (admin account — pre-verified, flag doc, demo content) and clears
sessions.

## Verification (organizer)

```bash
./reset.sh && node solution/integrity-tests.js   # chain-exclusivity checks
./reset.sh && ATTACKER_EMAIL=you@provider.com node solution/solve.js
```

`solution/solve.js` runs an attacker server on `0.0.0.0:9000`, fires the chain through
the admin bot, and pauses twice for you to paste links from your inbox (signup
verification, then the admin reset link). It finishes by logging in as admin and
printing the flag. The XSS plants `ATTACKER_RESET_EMAIL` — default a plus-alias
`you+reset@…` of `ATTACKER_EMAIL` — as the admin's secondary and requests the reset for
that alias (reset mail goes only to the matched address). If your provider doesn't
support plus-aliases, set `ATTACKER_RESET_EMAIL` to another inbox you control that is
not registered as any account's primary. Env overrides: `APP`, `HARNESS`,
`EXPLOIT_HOST`, `EXPLOIT_PORT`, `ADMIN_EMAIL`, `ATTACKER_PASSWORD`,
`ATTACKER_RESET_EMAIL`.

Note: the integrity tests register throwaway `@example.com` accounts, so a few real
verification messages go out through your configured provider.

## Distribution notes

- **Do not hand players this repository.** `docker-compose.yml`, `.env`, and
  `server/seed.js` contain the admin password, SMTP credentials, and the flag. Give
  players only the two URLs.
- Change `SESSION_SECRET`, `ADMIN_PASSWORD`, and `FLAG` before running an event; the
  bot picks up the same admin credentials automatically.
- The flag lives in a *locked* document in the admin's private "Executive" workspace.
  Locked docs require password confirmation (elevation) on every content path: view,
  preview API, export, search. They cannot be share-linked.

## Layout

```
app/       React client (client/) + Express API (server/), one container
bot/       Playwright admin-bot worker
harness/   Link-submission queue + UI
solution/  solve.js (full chain, manual mail paste), integrity-tests.js
WRITEUP.md Complete intended solution + design rationale
```

See [WRITEUP.md](WRITEUP.md) for the full chain, every planted bug, and why alternative
paths fail.