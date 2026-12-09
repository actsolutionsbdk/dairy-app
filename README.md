# Dairy Centre app

Web app + Android app for a dairy farm with a milk collection centre.

**What it does**
- **Farmers**: code, name, village, phone, bank / UPI, opening balance.
- **Milk entry**: morning / evening, cow / buffalo, litres, fat, SNF. The rate comes from the rate chart; amount is calculated. Print a slip or send it on WhatsApp. Shows who has not given milk yet.
- **Rate chart**: formula (₹ per fat point + ₹ per SNF point) or a full fat × SNF table (can paste from Excel). Charts have a start date, so price changes keep old entries correct.
- **Cattle feed**: feed items, purchases (stock in), feed given to farmers on credit. Stock updates by itself; the amount is cut from the farmer's milk payment.
- **Payments**: bills for each payment cycle (7 / 10 / 15 / 30 days): previous balance + milk − feed − advance. Print all bills, WhatsApp a bill, download a bank / UPI payment list, mark all as paid. Advances and payments.
- **My cattle**: each animal, daily yield, vaccination, insemination, pregnancy check, calving, treatment, deworming, with reminders for next due dates.
- **Sales & expenses**: milk sent to the dairy plant / local buyers, money received, expenses.
- **Reports**: daily sheet, farmer-wise totals (Excel/CSV download, print), profit & loss.
- **Logins**: Owner sees everything. Staff can enter milk, farmers, feed given and cattle records, and can only edit today's milk entries.
- **Languages**: English and Hindi (switch at the top).

## Put it on your server

**Windows server: follow [WINDOWS-SETUP.md](WINDOWS-SETUP.md)** (one-click setup, auto-start, nightly backup).

### Option A — with Docker (easiest)
1. Install Docker on the server.
2. Copy this folder to the server.
3. Copy `.env.example` to `.env` and change the passwords.
4. Run: `docker compose up -d --build`
5. Open `http://<server-ip>:8080` and log in as **admin** with your `ADMIN_PASSWORD`. Change it under Settings.

### Option B — without Docker
1. Install Node.js 22 and PostgreSQL 16.
2. Create a database: `CREATE USER dairy WITH PASSWORD '...'; CREATE DATABASE dairy OWNER dairy;`
3. Build the website: `cd web && npm ci && npx vite build`
4. Start the server: `cd ../server && npm ci --omit=dev`, then
   `DATABASE_URL=postgres://dairy:PASSWORD@localhost:5432/dairy JWT_SECRET=some-long-secret ADMIN_PASSWORD=yourpass npm start`
5. Keep it running after restarts with `pm2` or a systemd service.

To use it from outside the centre (phone on mobile data), open port 8080 on your router, or better, put it behind a domain with HTTPS (e.g. Caddy or Nginx).

**Backups**: back up the database every day, e.g. `pg_dump dairy > backup-$(date +%F).sql` (Docker: `docker compose exec db pg_dump -U dairy dairy > backup.sql`).

**Try with sample data** (on a fresh, empty database only): `cd server && npm run seed-demo`

## Android app
- **Quickest**: open the website in Chrome on the phone → menu → **Install app / Add to Home screen**.
- **APK**: GitHub builds it automatically (Actions → latest run → Artifacts → `dairy-centre-apk`). Install it on the phone, then enter your server address on the login screen (e.g. `http://192.168.1.10:8080`).
- To build it yourself: install Android Studio, then `cd web && npm ci && npx vite build && npx cap sync android && npx cap open android`.
- Printing slips works from the website on a PC; on the phone use the WhatsApp button.

## For developers
- `server/` Node.js + Express + PostgreSQL. Tables are created automatically on start (`server/src/schema.sql`). Tests: `cd server && npm test` (needs a `dairy_test` database).
- `web/` React + Vite. Dev: run the server on 8080, then `cd web && npm run dev`.
- `web/android/` Capacitor Android project (needs Node 24 for the Capacitor CLI).
- Translations: `web/src/i18n.jsx`.
