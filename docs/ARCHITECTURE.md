# Architecture

## Product Modules

1. Lead capture: keyword matching, source chat metadata, sender profile fields.
2. Omnichannel chat: web inbox that sends replies through a Telegram gateway.
3. CRM pipeline: lead and project statuses, deadlines, reminders.
4. Finance: income, expenses, unpaid amounts, savings goals.
5. Analytics: hourly income, service profitability, AI-ready recommendations.

## Telegram Integration Strategy

Use official Telegram Bot API and Telegram Business flows first. This keeps consent,
permissions, and data access explicit. A user-client adapter such as Telethon/Pyrogram can
be added only for accounts that knowingly connect their own account, with encryption,
revocable consent, rate limits, and no credential/OTP collection inside this application.

## Security Requirements

- Hash passwords with bcrypt or Argon2.
- Store tokens and session secrets encrypted at rest.
- Keep encryption keys outside the database.
- Log integration consent version and connection timestamps.
- Provide data export and deletion controls.
- Never train AI models on Telegram message content without separate explicit consent.
- Avoid large-scale public group/channel scraping.

