# Telegram Setup

## Current State

The project has Telegram integration code, but no real bot is connected until
`TELEGRAM_BOT_TOKEN` is set.

## Option A: Regular Bot

1. Open `@BotFather` in Telegram.
2. Create a bot with `/newbot`.
3. Copy the token into `backend/.env`:

```env
TELEGRAM_BOT_TOKEN="123456:token-from-botfather"
TELEGRAM_WEBHOOK_SECRET="long-random-secret"
```

4. Restart backend.
5. For local webhook testing, expose backend with a tunnel such as ngrok/cloudflared.
6. Set webhook:

```bash
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  -d "url=https://your-public-url/api/telegram/webhook" \
  -d "secret_token=$TELEGRAM_WEBHOOK_SECRET"
```

Regular bots can receive private messages and group messages according to Telegram bot
privacy settings. For full group monitoring, the bot must be added to the group and privacy
settings/admin permissions must be configured by the group owner.

### Link Your Own Telegram Profile Without Premium

1. Start the bot in Telegram.
2. Send `/id`.
3. Copy the returned Telegram user ID.
4. Add it to `backend/.env`:

```env
TELEGRAM_OWNER_USER_ID="your-telegram-user-id"
```

5. Restart backend.

Now CRM can recognize your Telegram profile and send lead notifications to you through the bot.

## Option B: Telegram Business / Profile Connection

For "profilga ulash", the safer product direction is Telegram Business Secretary Mode.
The user connects the bot to their Telegram Business account and chooses which chats the bot
can access. This keeps consent explicit and avoids asking for Telegram passwords or OTP codes.

Important rules:

- Do not ask users for Telegram OTP or password in this CRM.
- Store tokens/secrets encrypted.
- Show what data is collected and let the user disconnect/delete data.
- Do not scrape public groups/channels at scale.
