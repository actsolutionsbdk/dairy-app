# Install Dairy Centre on a Windows server / PC

Takes about 20 minutes. You need internet during setup.

## 1. What you need
1. **MySQL 8** — you already have it. Keep your MySQL **root password** ready. The app makes its own database called `dairy`; your other databases are not touched.
2. **Node.js** (LTS version, free): https://nodejs.org → download the Windows installer → Next, Next, Finish (keep all defaults).

## 2. Get the app
1. Open https://github.com/actsolutionsbdk/dairy-app → green **Code** button → **Download ZIP**.
2. Unzip it to `C:\DairyCentre` (so you have `C:\DairyCentre\windows\1-setup.bat`).

## 3. Run setup
1. Open `C:\DairyCentre\windows`.
2. Right-click **1-setup.bat** → **Run as administrator**.
3. It asks for your MySQL port (just press Enter for 3306), the MySQL root password, and a new password for the app's **admin** login.
4. Wait until it says **Done**.

The app now runs in the background and starts by itself whenever the PC starts.

## 4. Open the app
- On the server PC: http://localhost:8080
- On phones / other computers on the same Wi-Fi: `http://SERVER-IP:8080`
  (find SERVER-IP: open Command Prompt, type `ipconfig`, look for **IPv4 Address**, e.g. 192.168.1.10).
  Tip: in your Wi-Fi router, reserve this IP for the server so it never changes.
- Log in as **admin** with the password you chose. Then go to **Settings** to add your centre name, payment cycle and staff logins.

**First things to set up:** Settings → Rate chart (cow and buffalo) → Farmers → Cattle feed items. Then start milk entry.

## Android app
- Install the APK (from GitHub → Actions → latest run → Artifacts → `dairy-centre-apk`), open it, and type the server address `http://SERVER-IP:8080` on the login screen.
- Or open the address in Chrome on the phone → ⋮ menu → **Add to Home screen / Install app**.
- Phones must be on the same Wi-Fi as the server. To use it from outside (mobile data), ask me and I'll help set up secure remote access.

## Everyday files (in `C:\DairyCentre\windows`)
| File | What it does |
|---|---|
| `start.bat` | Runs the app in a window (only if the background one is stopped) |
| `stop.bat` | Stops the background app |
| `backup.bat` | Makes a backup now (also runs automatically every night at 11 PM) |
| `update.bat` | After I send a new version: unzip it over the old folder, then run this as administrator |

**Backups** are saved in `C:\DairyCentre\backups` as `.sql` files. Copy this folder to a pen drive or Google Drive every week. Copies older than 60 days are deleted automatically.

**Problems?** Look at `C:\DairyCentre\server.log`, or run `start.bat` to see the error on screen, and send me a photo of it.
