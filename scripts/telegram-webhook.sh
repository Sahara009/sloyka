#!/usr/bin/env bash
# Включить кнопки чек-листа в Telegram (один раз, после того как прописаны TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID):
#   bash /var/www/sloyka/scripts/telegram-webhook.sh
set -euo pipefail
ENVF=/var/www/sloyka/.env.local
TOKEN=$(grep '^TELEGRAM_BOT_TOKEN=' "$ENVF" | head -n1 | cut -d= -f2-)
[ -n "$TOKEN" ] || { echo "Нет TELEGRAM_BOT_TOKEN в $ENVF"; exit 1; }
SECRET=$(grep '^TELEGRAM_WEBHOOK_SECRET=' "$ENVF" | head -n1 | cut -d= -f2- || true)
if [ -z "$SECRET" ]; then
  SECRET=$(openssl rand -hex 24)
  sed -i '/^TELEGRAM_WEBHOOK_SECRET=/d' "$ENVF"
  echo "TELEGRAM_WEBHOOK_SECRET=$SECRET" >> "$ENVF"
  systemctl restart sloyka
  sleep 5
fi
# если Telegram с сервера недоступен — всё через посредника Cloudflare (TELEGRAM_API_BASE), нажатия кнопок тоже
BASE=$(grep '^TELEGRAM_API_BASE=' "$ENVF" | head -n1 | cut -d= -f2- || true)
if [ -n "$BASE" ]; then API="${BASE%/}"; HOOK="${BASE%/}/hook"; else API="https://api.telegram.org"; HOOK="https://sloyka-home.ru/api/telegram/webhook"; fi
curl -sS --max-time 20 "$API/bot$TOKEN/setWebhook" \
  --data-urlencode "url=$HOOK" \
  --data-urlencode "secret_token=$SECRET" \
  --data-urlencode 'allowed_updates=["callback_query"]'
echo
echo "Готово: кнопки чек-листа в Telegram включены"
