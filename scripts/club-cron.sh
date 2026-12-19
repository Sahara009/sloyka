#!/usr/bin/env bash
# Ежедневные задачи клуба (письма о продлении подписки за 3 дня). Ставится в cron один раз:
#   crontab -e   →   строка:   17 9 * * * bash /var/www/sloyka/scripts/club-cron.sh >> /var/log/sloyka-club-cron.log 2>&1
# Ключ берётся из .env.local (CLUB_CRON_KEY), сайт — локально, мимо интернета.
set -euo pipefail
cd /var/www/sloyka
KEY=$(grep -E '^CLUB_CRON_KEY=' .env.local | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'")
if [ -z "$KEY" ]; then echo "$(date -Is) нет CLUB_CRON_KEY в .env.local"; exit 1; fi
echo -n "$(date -Is) "
curl -sS -m 300 -X POST -H "x-cron-key: $KEY" http://127.0.0.1:3000/api/club/cron
echo
