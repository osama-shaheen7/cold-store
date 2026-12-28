# El-Tahan Cold Store

Windows desktop app for running a cold-storage facility (تبريد وتجميد وتخزين). It keeps one record per client company: what arrived, what left each day, and what the client owes at the end of the month. It runs on the machine it is installed on, with no internet connection and no server.

It was built for a real cold-storage business and is in use there on version 1.0.7.

## Demo data

The app opens on an empty store. To see it working, load the demo data set in `demo/`: 12 client companies, 20 consignments across five product types, daily outbound from September to December 2026, and a price per ton for each month. Every company name in it is invented, and it holds no real people, phone numbers or addresses.

To load it:

1. Open the app and set a password.
2. Go to الإعدادات والنسخ الاحتياطي (Settings) and press استرجاع.
3. Pick `demo/coldstore-demo-restore.json`. The app checks the file's checksum and asks before replacing anything.

`demo/coldstore-demo-state.json` is the same data as the raw document the app keeps under `coldstore.v2`, if you would rather seed it directly.

![Companies and clients](screenshots/01-companies.png)
![Daily outbound](screenshots/04-daily-outbound.png)
![Monthly invoice](screenshots/05-invoice.png)

## What it does

**Clients (العملاء).** Every client company has its own record: add, rename, delete. Everything else in the app hangs off a client.

**Inbound (الوارد).** Each consignment records the product type (النوع - الصنف), size grade (مقاس), production date, number of boxes, gross weight, and optional handling fees (مصاريف تعتيق وتنزيل) as a lump amount or a rate per box. Consignments can be edited, and each edit is written to the log.

**Daily outbound (الصرف).** One day sheet per client: opening balance, boxes issued that day, closing balance in boxes and tons. There is a shortcut for "nothing issued today", and any day can be opened and corrected later.

**Monthly invoice (فاتورة الشهر).** Pick a year and a price per ton. The app lists each client with the box count at the start of the cycle, total tons, the storage period, the price per ton and the amount due, then prints the invoice.

**Outbound report (جدول الصرف بالتفصيل).** Boxes, weight and tonnage per product and size over a date range: last 7 days, a whole month, or a custom range. Printable.

**Stock.** What is in the store right now, per client and in total, in boxes and tons. Printable per client.

**Settings.** Store name (shown on screen and on invoices), password, product types with their weight per box, size grades, and the backup folder.

**Audit log (سجل العمليات).** A record of every change: date, operation, product, size, boxes, weight.

The interface is Arabic, right to left, written in Egyptian Arabic.

## Tech stack

- **Electron 45** with a single `BrowserWindow`; `contextIsolation` on, `nodeIntegration` off, `sandbox` on.
- **Plain HTML, CSS and JavaScript** in one page (`src/index.html`), no framework and no bundler. Arabic font inlined as base64, so the app never touches the network.
- **Node's built-in test runner** (`node --test`) for the tests.
- **electron-builder 26** with an NSIS target for the Windows installer.
- **Data:** `localStorage`, one JSON document. **Automatic backup:** File System Access API writing to a folder the user picks; the folder handle is kept in IndexedDB. **Password:** PBKDF2-SHA256 through WebCrypto.

## Project structure

```
.
├── .gitignore               # node_modules, build output, logs, local backups
├── BUILD-WINDOWS.bat        # one-click Windows build (checks Node, installs, tests, builds)
├── build/
│   ├── icon.ico             # installer and exe icon
│   └── icon.png             # window icon
├── docs/
│   └── runbook.md           # installing a new version in the shop, and rolling back
├── src/
│   ├── index.html           # the application UI: styles, screens, storage, printing
│   ├── logic.js             # pure business logic: aging, tonnage, invoice amounts
│   ├── main.js              # Electron main process, window, save dialog, navigation locks
│   └── preload.js           # one narrow bridge: backup-finished event
├── demo/
│   ├── coldstore-demo-restore.json  # demo data set, loaded from Settings → استرجاع
│   └── coldstore-demo-state.json    # the same data as the raw coldstore.v2 document
├── screenshots/             # app screens used by this README
├── test/
│   └── app.test.js          # node:test suite: real calculations plus file checks
├── package.json
└── package-lock.json
```

## Running it in development

You need Node.js 22.12 or newer. Electron 45 is built against that Node version, and the test suite uses Node's own test runner.

```bash
npm ci
npm start
```

`npm test` runs the test suite. It needs Node only, no Electron and no display.

The calculations that decide the client's money live in `src/logic.js`, separate from the screen code, so the tests run them directly and check results instead of looking for text in a file:

- **Aging**: days a container has been in store, and the monthly billing cycle that starts on its entry date and crosses into the next month.
- **Tonnage**: cartons × weight per carton ÷ 1000, including a zero-weight product.
- **Invoice amount**: tons × price per ton, rounded to the piaster (half a piaster rounds up), plus the handling charge, and the FIFO rule that an issue takes from the oldest container first.

Edge cases covered: a container entered today, a leap-year entry date (29 February 2024) and the same date in a normal year, a month boundary, a 31st entry in a shorter month, and corrupt input that must fail instead of producing a number. A few file checks stay as a smoke test: the app file, the icon, the CSP, and the Electron security settings are all still there.

## Building the Windows installer

On a Windows machine with Node.js 22.12 or newer installed, double-click `BUILD-WINDOWS.bat`. It checks that Node and npm are there and that Node is new enough, installs dependencies, runs the tests, builds, and opens the `dist` folder when it is done. If a test fails it stops before building.

The install itself, the check after it and the way back are written down in
[docs/runbook.md](docs/runbook.md).

The same thing from a terminal:

```bash
npm ci
npm run dist:win
```

The installer is written to `dist/El-Tahan-Cold-Store-Setup-<version>.exe`. The build is not code-signed, so Windows SmartScreen may warn on first run: the user clicks **More info**, then **Run anyway**. The installer lets the user choose the install folder and creates a desktop and Start menu shortcut named «الطحان - برنامج التلاجة».

## Data, backups and recovery

- **Where the data lives.** Everything is one JSON document in the Electron profile's `localStorage` under the key `coldstore.v2`. There is no database server and no cloud sync.
- **Password.** The first time the app opens it asks for a password. Only a PBKDF2-SHA256 hash with a random salt is stored, never the password itself. Repeated wrong attempts are slowed down and then locked out for a while. The password locks the app; it does not encrypt the file, so the stored data and the backup JSON are plain text. There is no reset inside the app: a restore ignores the password stored in the backup and keeps the password of the machine doing the restore, so recovery means a fresh install, a new password, and a restore there.
- **Manual backup.** Settings → نسخة احتياطية الآن writes a JSON file named `نسخة-التلاجة-<date>-<time>.json` with a checksum inside it.
- **Automatic backup.** Settings → اختيار مجلد lets the user pick a folder (a USB stick or a second drive is the point). While the app is open it writes one backup per day to that folder. If the folder permission is lost, the app shows a banner asking for it again instead of failing silently.
- **Restore.** Settings → استرجاع reads a backup file, verifies the checksum, and asks before replacing the current data.
- **Damaged data.** If the stored document cannot be parsed, the app opens a recovery screen instead of a blank app: restore a backup, download the damaged data as it is, or start fresh.

## Security notes

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. The preload exposes one function, for the backup-finished event.
- Content Security Policy: `default-src 'none'`, no remote scripts, styles, fonts or connections. Fonts and styles are inlined.
- Every permission request from the page is denied, navigation away from the app page is blocked, and new windows are refused.
- The app makes no network requests at all.

## Status

Version 1.0.7, in use at a real cold-storage business. The source is public here.

## دليل المستخدم (بالعربي)

### التثبيت

دوس مرتين على ملف التثبيت `El-Tahan-Cold-Store-Setup-1.0.7.exe` وكمّل الخطوات.
لو ظهر تحذير ويندوز اختار: مزيد من المعلومات، ثم التشغيل على أي حال.
هيتعمل اختصار على سطح المكتب باسم «الطحان - برنامج التلاجة».

أول مرة تفتح البرنامج هيطلب منك تحدد كلمة مرور. احفظها كويس، لأن البرنامج هيطلبها كل مرة يفتح ومفيش استرجاع ليها من جوه البرنامج.

### البيانات والنسخ الاحتياطي

البيانات بتتخزن على الجهاز نفسه. من الإعدادات اعمل نسخة احتياطية بانتظام، واختار مجلد للنسخ التلقائي على فلاشة أو هارد تاني.

لو حصلت مشكلة في البيانات، البرنامج هيفتحلك شاشة استرجاع: تختار منها نسخة احتياطية، أو تنزّل البيانات زي ما هي، أو تبدأ من الصفر.

### بناء ملف التثبيت من المصدر

على جهاز ويندوز فيه Node.js 22.12 أو أحدث، دوس مرتين على `BUILD-WINDOWS.bat`.
