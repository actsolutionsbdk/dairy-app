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
- **Languages**: English, Hindi and Odia (switch at the top).

## Put it on your server

**Windows IIS + PHP + MySQL: follow [WINDOWS-SETUP.md](WINDOWS-SETUP.md).** The `php/` folder is the complete site (PHP API + built web app); copy it into the IIS site folder and open `/setup.php`.

The options below use the Node.js server in `server/` instead.

### Option A — with Docker (easiest)
1. Install Docker on the server.
2. Copy this folder to the server.
3. Copy `.env.example` to `.env` and change the passwords.
4. Run: `docker compose up -d --build`
5. Open `http://<server-ip>:8080` and log in as **admin** with your `ADMIN_PASSWORD`. Change it under Settings.

### Option B — without Docker
1. Install Node.js 22 and MySQL 8.
2. Create a database: `CREATE DATABASE dairy CHARACTER SET utf8mb4; CREATE USER 'dairy'@'localhost' IDENTIFIED BY '...'; GRANT ALL ON dairy.* TO 'dairy'@'localhost';`
3. Build the website: `cd web && npm ci && npx vite build`
4. Start the server: `cd ../server && npm ci --omit=dev`, then
   `DATABASE_URL=mysql://dairy:PASSWORD@localhost:3306/dairy JWT_SECRET=some-long-secret ADMIN_PASSWORD=yourpass npm start`
5. Keep it running after restarts with `pm2` or a systemd service.

To use it from outside the centre (phone on mobile data), open port 8080 on your router, or better, put it behind a domain with HTTPS (e.g. Caddy or Nginx).

**Backups**: `cd server && node scripts/backup.js` saves a copy to `backups/` (needs `mysqldump`). Docker: `docker compose exec db mysqldump -u root -p dairy > backup.sql`.

**Try with sample data** (on a fresh, empty database only): `cd server && npm run seed-demo`

## Android app
- **Quickest**: open the website in Chrome on the phone → menu → **Install app / Add to Home screen**.
- **APK**: GitHub builds it automatically (Actions → latest run → Artifacts → `dairy-centre-apk`). Install it on the phone, then log in. The server address is already filled in and can be changed on the login screen.
- Works on Android 6 and up. If the phone's Android System WebView is older than version 60, the app asks for that update first.
- Set `DAIRY_KEY_PROPERTIES` to the path of `key.properties` to sign with the real key (kept outside this repository). GitHub builds have a test signature, so they can't update an app that was installed with the real one.
- To build it yourself: install Android Studio, then `cd web && npm ci && npm run build:android && npx cap sync android && npx cap open android`.
- Printing slips works from the website on a PC; on the phone use the WhatsApp button.

## For developers
- `php/` PHP 8 + PDO MySQL version of the API (`php/api/`), with the built web app copied in. After changing the web app run `cd web && npm run build:php`. The same tests run against it: start `php -S 127.0.0.1:8091 -t php scripts/php-dev-router.php`, then `cd server && API_BASE=http://127.0.0.1:8091/api npm test`.
- `server/` Node.js + Express + MySQL 8. Tables are created automatically on start (`server/src/schema.sql`). Tests: `cd server && npm test` (needs a `dairy_test` MySQL database the `dairy` user can use; wipes it).
- `web/` React + Vite. Dev: run the server on 8080, then `cd web && npm run dev`.
- `web/android/` Capacitor Android project (needs Node 24 for the Capacitor CLI).
- Translations: `web/src/i18n.jsx`.
