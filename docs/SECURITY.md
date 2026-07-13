# Security Checklist

- Use official Telegram integrations first.
- Require clear consent before connecting any Telegram account.
- Never ask for Telegram passwords or OTP codes inside this app.
- Encrypt Telegram tokens and session references at rest.
- Keep encryption keys outside the database and outside git.
- Apply per-user rate limits for outgoing Telegram messages.
- Store only data required for CRM functionality.
- Add export and deletion controls for user data.
- Log access to sensitive integration settings.
- Do not scrape public groups or channels at scale.
- Do not use Telegram message content for AI training without separate consent.
- Add production CORS allowlist and secure cookies before launch.

