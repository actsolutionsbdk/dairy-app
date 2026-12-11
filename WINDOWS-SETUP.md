# Install Dairy Centre on your Windows server (IIS + PHP + MySQL)

The app runs like your other PHP sites in IIS. No extra programs to run.

## What you need (you already have most of it)
- **IIS with PHP 8.0 or newer** (same as your other PHP sites). In `php.ini`, `extension=pdo_mysql` must be on.
- **MySQL 5.7 or 8**, with your MySQL root password.
- **IIS URL Rewrite** module. If it's missing: https://www.iis.net/downloads/microsoft/url-rewrite

## Steps
1. Download the code: https://github.com/actsolutionsbdk/dairy-app → green **Code** button → **Download ZIP**, and unzip it.
2. Empty `D:\ACT_Server\www\dairy`, then copy **everything inside the `php` folder** of the ZIP into it.
   You should now have `D:\ACT_Server\www\dairy\index.html`, `setup.php`, `web.config` and the `api` and `assets` folders.
3. In IIS Manager → site **dairy** → **Basic Settings**: Physical path = `D:\ACT_Server\www\dairy`.
4. Open **https://dairy.actsolutions.co.in/setup.php** in a browser.
   Fill in the MySQL root password and choose a password for the app login **admin**, then click **Set up**.
   (It creates a new database called `dairy`; your other databases are not touched.)
5. Click **Open the app** and log in as **admin**.

First things to set up in the app: Settings (centre name, payment cycle, staff logins) → Rate chart (cow and buffalo) → Farmers → Cattle feed items.

## If something doesn't work
- **setup.php says config.php could not be saved**: copy the text it shows into a new file `config.php` in the same folder (or give the IIS user write permission to the folder and try again).
- **Page shows a 500 error**: check that PHP works for this site (other PHP sites on the same server use the same PHP), and that `pdo_mysql` is enabled.
- **HTTPS / certificate warning**: in IIS → dairy → Bindings → https → pick the SSL certificate for dairy.actsolutions.co.in (create one the same way as for crm.actsolutions.co.in).
- **Site doesn't open from outside**: at your domain provider, make sure `dairy` points to the same IP as `crm`.

## Android app
Install the APK (GitHub → Actions → latest run → Artifacts → `dairy-centre-apk`), open it, and enter `https://dairy.actsolutions.co.in` as the server address. Or open the site in Chrome on the phone → ⋮ → **Install app**.

## Backups
Back up the `dairy` database the same way as your other MySQL databases (for example MySQL Workbench → Data Export, or `mysqldump -u root -p dairy > dairy-backup.sql`). Do it daily and keep copies off the server.

## Updating to a new version
Copy the new `php` folder contents over the old ones, but **keep your `config.php`**.
