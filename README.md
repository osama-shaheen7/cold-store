# Cold Store

Windows desktop app for running a cold-storage facility (تبريد وتجميد وتخزين). It keeps one record per client company: what arrived, what left each day, and what the client owes at the end of the month. It runs on the machine it is installed on, with no internet connection and no server. The one exception is an optional read-only manager view on the local network, described below.

It was built for a real cold-storage business, from that business's paper invoices. The current version is **1.0.19**. The program has been opened and tested with the client on site; final handover and payment are not confirmed yet, so this README does not claim production use.

## Demo data

The app opens on an empty store. To see it working, load the demo data set in `demo/`: 12 client companies, 20 consignments across five product types, daily outbound from September to December 2026, and a price per ton for each month. Every company name in it is invented, and it holds no real people, phone numbers or addresses.

To load it:

1. Open the app and set a password.
2. Go to الإعدادات والنسخ الاحتياطي (Settings) and press استرجاع.
3. Pick `demo/coldstore-demo-restore.json`. The app checks the file's checksum and asks before replacing anything.

`demo/coldstore-demo-state.json` is the same data as the raw document the app keeps under `coldstore.v2`, if you would rather seed it directly. A test keeps the demo data valid against the current logic.

![Companies and clients](screenshots/01-companies.png)
![Daily outbound](screenshots/04-daily-outbound.png)
![Monthly invoice](screenshots/05-invoice.png)

Screenshots are from an earlier version with demo data; the screens have since gained the manager view and small fixes, but the layout is the same.

## What it does

**Clients (العملاء).** Every client company has its own record: add, rename, delete. Deletion is blocked while the client still has stock or future-dated records. Everything else in the app hangs off a client.

**Inbound (الوارد).** Each consignment records the product type (النوع - الصنف), size grade (مقاس), entry date, production date (day optional, month and year are enough), number of boxes, gross weight per box (الوزن القائم), and optional handling fees (مصاريف تعتيق وتنزيل). Handling is a lump sum for the whole consignment — write 5,000 and it counts as 5,000 — charged once, on the entry month's invoice only. Consignments can be edited or deleted, and each change is written to the log.

**Daily outbound (الصرف).** One day sheet per client: opening balance, boxes issued that day, closing balance. Issues deduct oldest-first (FIFO). There is a shortcut for "nothing issued today" (مصرفش), any day can be opened and corrected later, and saving a second record for the same day asks before replacing the first.

**Stock (الموجود في التلاجة).** What is in the store right now, one row per consignment with its entry and production dates, plus a balance-as-of-a-day view (رصيد يوم) and a "arrived today" popup (وارد النهاردة). Printable per client.

**Monthly invoice (فاتورة الشهر).** Each consignment is billed a full monthly cycle from its entry date, even if it leaves the next day — there is no grace period. The quantity billed is the quantity at the start of the cycle. Cycles are computed from the original entry date and no calendar day falls in two cycles: a 31 January entry closes its first cycle on 28 February, the next runs 1–30 March, and the cycle day returns to 31 in March. A cycle line appears on the invoice of the month it starts in, matching the paper practice. Price per ton is written on each invoice and can be overridden per line. Amounts round to the nearest piaster. إجمالي الفاتورة is storage plus handling; المستحق للتلاجة is storage only. The printed sheet keeps the old paper layout, and «حتى تاريخ» at the bottom always equals the invoice date at the top (the last day of the invoice month). Totals never sit alone on a second page: with many lines the sheet shrinks gradually, verified in print PDFs at 20, 25, 32, 40 and 60 lines.

**Outbound report (جدول الصرف بالتفصيل).** Boxes per product and size over a date range: last 7 days, a whole month, or a custom range, each day in detail with a period summary. The report title matches the actual duration. Printable.

**Manager view (عرض المدير).** A second computer on the same premises can watch, read-only: Settings → عرض المدير sets a separate view password, and the manager opens the shown address in a browser — no install. The app serves the same screens from a small built-in HTTP server on port 8734 with one read endpoint (`GET /api/data`); every write request is rejected, editing controls are hidden and blocked, and the view refreshes itself every few seconds without losing the manager's place. The main machine must be on. The view password travels unencrypted on the local network, so this port must never be exposed to the internet; for two buildings, a private overlay such as Tailscale is the intended route. Tested locally against the real server (writes rejected, wrong password refused, no password hashes in the data, live updates); a run on two real Windows machines at a client site, including the Windows Firewall prompt, is still untested.

**Settings.** Store name (shown on screen and on invoices), password, product types, size grades, backup folder, and the manager view.

**Audit log (سجل العمليات).** Every movement derived from the records, searchable by day, with issue tonnage computed FIFO so it matches the issue table.

The interface is Arabic, right to left, written in Egyptian Arabic, with keyboard helpers throughout: Enter and arrow keys move between fields, Esc closes dialogs, and dates are entered as segmented day/month/year fields.

## Tech stack

- **Electron 45** with a single `BrowserWindow`; `contextIsolation` on, `nodeIntegration` off, `sandbox` on.
- **Plain HTML, CSS and JavaScript**, no framework and no bundler. The UI is `src/index.html`; the money logic is separate in `src/logic.js` so tests run it directly. Arabic font inlined as base64, so the app never touches the network except the optional manager view on the LAN.
- **Manager view server:** Node's built-in `http` in the Electron main process (`src/manager-server.js`), no extra dependencies.
- **Node's built-in test runner** (`node --test`) for the tests.
- **electron-builder 26** with NSIS installer and single-file portable targets for Windows.
- **Data:** `localStorage`, one JSON document. **Automatic backup:** File System Access API writing to a folder the user picks; the folder handle is kept in IndexedDB. **Passwords:** PBKDF2-SHA256 through WebCrypto, one password for the app and a separate one for the manager view. There are no named users.

## Project structure

```
.
├── .github/workflows/       # CI (tests on push/PR) and release (tag → Windows build + SHA256)
├── BUILD-WINDOWS.bat        # one-click Windows build (checks Node, installs, tests, builds)
├── build/
│   ├── icon.ico             # installer and exe icon
│   └── icon.png             # window icon
├── docs/
│   └── runbook.md           # installing a new version in the shop, rolling back, manager view
├── src/
│   ├── index.html           # the application UI: styles, screens, storage, printing
│   ├── logic.js             # pure business logic: cycles, FIFO, tonnage, invoice amounts
│   ├── main.js              # Electron main process, window, save dialog, navigation locks
│   ├── manager-server.js    # read-only manager view server (port 8734)
│   └── preload.js           # narrow bridges: backup result, state push, LAN info
├── demo/
│   ├── coldstore-demo-restore.json  # demo data set, loaded from Settings → استرجاع
│   └── coldstore-demo-state.json    # the same data as the raw coldstore.v2 document
├── screenshots/             # app screens used by this README (demo data)
├── test/
│   ├── calc.test.js         # 109 calculation cases against src/logic.js
│   ├── app.test.js          # file/security checks plus money-path cases
│   ├── manager-server.test.js  # read-only server: writes, passwords, busy port
│   └── demo.test.js         # demo data stays valid against current logic
├── package.json
└── package-lock.json
```

## Running it in development

You need Node.js 22.12 or newer. Electron 45 is built against that Node version, and the test suite uses Node's own test runner.

```bash
npm ci
npm start
```

`npm test` runs the whole suite. It needs Node only, no Electron and no display: 42 tests, including 109 calculation cases.

The calculations that decide the client's money live in `src/logic.js`, separate from the screen code, so the tests check results instead of looking for text in a file:

- **Cycles**: a full month from the entry date, no grace period, no day counted in two cycles (entry days 29–31 and leap years covered).
- **FIFO**: an issue takes from the oldest consignment first, in the balance, the invoice and the log alike.
- **Invoice**: quantity at cycle start, tons × price per ton rounded to the piaster, handling as a lump sum in the entry month only, إجمالي includes it and المستحق excludes it.
- **Corrupt input** fails instead of producing a number; a damaged stored document opens a recovery screen.

CI runs the same suite on every push to `main` and on pull requests (Node 22). The release workflow builds the Windows installer on a tag and publishes it with SHA256 checksums.

## Building the Windows app

On a Windows machine with Node.js 22.12 or newer installed, double-click `BUILD-WINDOWS.bat`. It checks that Node and npm are there and that Node is new enough, installs dependencies, runs the tests, builds, and opens the `dist` folder when it is done. If a test fails it stops before building.

The install itself, the check after it and the way back are written down in
[docs/runbook.md](docs/runbook.md).

The same thing from a terminal:

```bash
npm ci
npm run dist:win        # NSIS installer
npm run dist:portable   # single-file portable exe, runs from anywhere
```

Outputs land in `dist/`: `Cold-Store-Setup-<version>.exe` and `Cold-Store-<version>.exe`. The build is not code-signed, so Windows SmartScreen may warn on first run: the user clicks **More info**, then **Run anyway**. Data lives in the Electron profile under `%APPDATA%`, so replacing the program file keeps the data and password.

## Data, backups and recovery

- **Where the data lives.** Everything is one JSON document in the Electron profile's `localStorage` under the key `coldstore.v2`. There is no database server and no cloud sync.
- **Password.** The first time the app opens it asks for a password. Only a PBKDF2-SHA256 hash with a random salt is stored, never the password itself. The password locks the app; it does not encrypt the file, so the stored data and the backup JSON are plain text. There is no reset inside the app: a restore ignores the password stored in the backup and keeps the password of the machine doing the restore, so recovery means a fresh install, a new password, and a restore there.
- **Manual backup.** Settings → نسخة احتياطية الآن writes a JSON file named `نسخة-التلاجة-<date>-<time>.json` with a checksum inside it.
- **Automatic backup.** Settings → اختيار مجلد lets the user pick a folder (a USB stick or a second drive is the point). While the app is open it writes one backup per day to that folder. If the folder permission is lost, the app shows a banner asking for it again instead of failing silently.
- **Restore.** Settings → استرجاع reads a backup file, verifies the checksum, and asks before replacing the current data. Backups carry no password hashes.
- **Damaged data.** If the stored document cannot be parsed, the app opens a recovery screen instead of a blank app: restore a backup, download the damaged data as it is, or start fresh.

## Security notes

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. The preload exposes three narrow functions: backup result, pushing the latest state to the manager view, and asking for the LAN address.
- Content Security Policy: `default-src 'none'`, no remote scripts, styles, fonts or connections. The only script file allowed is the app's own `logic.js`; in manager view the page may connect back to the same local server and nowhere else.
- Every permission request from the page is denied, navigation away from the app page is blocked, and new windows are refused.
- Manager view: separate hashed view password, repeated wrong attempts are progressively delayed, the data sent contains no password hashes, and there is no write endpoint at all. Keep it on the local network or a private overlay; never port-forward it.
- Apart from the manager view, the app makes no network requests.

## Status

Version 1.0.19. Built for a real cold-storage business from its paper invoices and tested with the client on site; final handover, payment, real-printer printing and the two-machine manager view at the client site are not confirmed yet. The source is public here with the client's agreement, under a neutral store name, and contains no real client data.

## دليل المستخدم (بالعربي)

### التثبيت

دوس مرتين على ملف التثبيت `Cold-Store-Setup-1.0.19.exe` وكمّل الخطوات، أو شغّل النسخة المحمولة `Cold-Store-1.0.19.exe` من أي مكان من غير تثبيت.
لو ظهر تحذير ويندوز اختار: مزيد من المعلومات، ثم التشغيل على أي حال.
هيتعمل اختصار على سطح المكتب باسم «ثلاجة التبريد - برنامج التلاجة».

أول مرة تفتح البرنامج هيطلب منك تحدد كلمة مرور. احفظها كويس، لأن البرنامج هيطلبها كل مرة يفتح ومفيش استرجاع ليها من جوه البرنامج.

### البيانات والنسخ الاحتياطي

البيانات بتتخزن على الجهاز نفسه. من الإعدادات اعمل نسخة احتياطية بانتظام، واختار مجلد للنسخ التلقائي على فلاشة أو هارد تاني.

لو حصلت مشكلة في البيانات، البرنامج هيفتحلك شاشة استرجاع: تختار منها نسخة احتياطية، أو تنزّل البيانات زي ما هي، أو تبدأ من الصفر.

### عرض المدير

من الإعدادات فعّل «عرض المدير» وحدد كلمة سر للعرض غير كلمة سر البرنامج. المدير يفتح العنوان اللي هيظهر في المتصفح من جهاز تاني على نفس الشبكة، وهيشوف كل حاجة ويقدر يطبع، بس مش هيقدر يعدّل أي حاجة. الجهاز الأساسي لازم يكون شغال.

### بناء ملف التثبيت من المصدر

على جهاز ويندوز فيه Node.js 22.12 أو أحدث، دوس مرتين على `BUILD-WINDOWS.bat`.
