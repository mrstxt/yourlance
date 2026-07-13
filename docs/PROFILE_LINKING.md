# Telegram Profile Linking Without Premium

Premium is not required for simple owner profile linking.

This app supports a safe linking mode:

1. Open your bot in Telegram.
2. Send `/start` or `/id`.
3. The bot replies with your Telegram user ID.
4. Save that ID in `backend/.env` as `TELEGRAM_OWNER_USER_ID`.
5. Restart backend.

```env
TELEGRAM_BOT_TOKEN="token-from-botfather"
TELEGRAM_WEBHOOK_SECRET="long-random-secret"
TELEGRAM_OWNER_USER_ID="your-telegram-user-id"
```

After this, CRM recognizes your Telegram profile and sends new lead notifications to you.

## What Works

- The bot can identify the CRM owner after `/start`.
- The bot can send lead notifications to the owner profile.
- The bot can monitor groups where it has been added.
- The bot can receive messages users send directly to the bot.

## What Does Not Work

- The bot cannot read all private chats from your personal Telegram account.
- The bot cannot write as your personal account.
- The bot cannot connect to a profile by ID unless that profile starts the bot first.

For real personal-account chat automation, Telegram Business chatbot access is the official route.

