#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
docker compose exec app node server/seed.js --reset
docker compose restart
echo "Lab reset: database reseeded, sessions cleared."
