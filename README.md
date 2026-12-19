# Craneworx Yard

The live CRM for Craneworx crane hire (Wingfield, Adelaide), built by Lumen. Office staff run enquiries, quotes, the dispatch board, jobs, dockets, invoices, fleet, crew and compliance; operators sign in on their phone and see only their own jobs.

Live at https://craneworxcrm.vercel.app (Vercel project `craneworxcrm`, deployed from this repo's source).

## What's here

- **`src/`, `index.html`**: the app. React + Vite. `src/supa.js` is the connection to the database, `src/store.jsx` loads and saves records and keeps screens in step in real time, `src/Auth.jsx` is sign-in and first-time setup.
- **`supabase/migrations/`**: the database (Supabase project `craneworx`, Sydney). Records, logins, access rules, numbering and the private photo store.
- **`supabase/functions/api/`**: server function for first-time setup, logins, website enquiry intake, and sending texts and emails.
- **`supabase/functions/xero/`**: server function for the Xero connection (send invoices across, pull payments back).
- **`supabase/functions/assistant/`**: the Ask assistant. Reads the records (never changes them) and answers office questions through the Claude API. `src/Assistant.jsx` is the chat panel.
- **`supabase/functions/automations/`**: the Automations tab's engine. A database timer (`pg_cron`, every five minutes, set up in `0005_automations.sql`) calls it; it sends whatever the switched-on automations are due to send and records each one in `automation_runs`, so nothing goes twice. Everything is off by default and waits if email or SMS isn't connected. `src/screens/Automations.jsx` is the screen.
- **`src/three/`**: the 3D fleet models (built in code with three.js, no model files). **`src/screens/LiveMap.jsx`**: the 3D live map (MapLibre with OpenFreeMap tiles, no key needed). **`src/tracking.js`**: the crew phone app reports its position to the `positions` table from Start travel until the docket is signed, while the app is open on screen.
- **`versions/astryx/`, `preview/`, `research/`, `video/`**: the earlier demo material. Not part of the live app.

## Access

- **Office** logins see everything. **Crew** logins open the phone app and can only read and update jobs they are on.
- The first office login is made on the setup screen with a one-time setup code. Everyone else is added in Settings → Logins, where the office also resets passwords.

## Connections

Keys live in Supabase → Edge Functions → Secrets, never in this repo. Anything without keys shows as "Not connected" in Settings and sends nothing.

| Connection | Secrets |
| --- | --- |
| Email (Resend) | `RESEND_API_KEY`, `EMAIL_FROM` |
| SMS (Twilio or ClickSend) | `TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN`, or `CLICKSEND_USERNAME` + `CLICKSEND_API_KEY`; plus `SMS_FROM` |
| Xero | `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET`; redirect URI `https://zgycuxfpiphybgoabrrl.supabase.co/functions/v1/xero` |
| Assistant | `ANTHROPIC_API_KEY` (billed per question to that Anthropic account) |
| Website enquiries | The website's `api/enquiry.js` posts here with `CRM_ENQUIRY_URL` and `CRM_ENQUIRY_SECRET` set on the website's Vercel project |

## Run it

```bash
npm install
npm run dev      # local dev server, talks to the live database
npm run build    # static site in dist/
```
