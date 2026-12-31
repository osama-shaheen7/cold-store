# Runbook: installing a new version in the shop

For the Windows machine in the shop that runs the app for real. It covers the
whole job: back up first, install the new version over the old one, check one
invoice, and roll back if something is wrong.

The app keeps everything on that machine. Nothing is stored online, so the
backup file is the only copy that survives a broken install.

## 1. Back up before touching anything

1. Open the app and unlock it.
2. Go to **الإعدادات** (Settings).
3. Press **نسخة احتياطية الآن** and save the file somewhere you can find it
   again, a USB stick for example.
4. Note the file name. It looks like `نسخة-التلاجة-2026-12-28-0930.json`.
5. Copy it off the machine.

Do not skip this because the install usually works. It takes ten seconds and
it is the only way back.

## 2. Install the new version

1. Open the releases page on GitHub and download
   `Cold-Store-Setup-<version>.exe` from the newest release.
2. To check the download, compare its SHA256 with the line in `SHA256SUMS.txt`
   from the same release. On Windows:
   `certutil -hashfile Cold-Store-Setup-<version>.exe SHA256`
3. Close the app on the shop machine.
4. Run the installer, into the same folder as before, so the desktop shortcut
   keeps working.
5. Windows will warn that the app is not signed. Choose **More info**, then
   **Run anyway**.
6. Open the app. It asks for the same password as before.

## 3. Check that the data came through

1. Open one client.
2. Open that client's invoice for last month (**إصدار فاتورة**).
3. Compare the total with last month's paper invoice. It has to match to the
   pound.
4. Count the clients: the list has to be the same length as before.

If both match, the upgrade is done.

## 4. If something is wrong, roll back

1. Close the app.
2. Windows Settings, Apps, the app, Uninstall. This removes the program, not
   the data.
3. Install the previous version's setup file. Keep the old one somewhere.
4. Open the app. If the data is there and correct, stop here.
5. If the data looks wrong, or the app opens on the recovery screen, choose
   **استرجاع** and pick the backup file from step 1.

A restore keeps the password of the machine doing the restore and ignores the
password inside the backup file, so nobody has to remember the old one to
recover. There is no password reset inside the app: if the password is lost,
the way back is a fresh install with a new password and then a restore.

## What has been tested, and what has not

Tested:

- The backup, wipe and restore cycle, in the real app in Electron: a backup was
  taken from loaded data, the stored data was wiped, the backup was restored,
  and the stored data and the balance and invoice screens came back identical,
  down to the pound. The password behaved as documented: the restored data
  opened with the new machine password and the old one was refused.
- The installer builds on GitHub's Windows runner from a tag, and the SHA256 in
  the release matches the published file.
- Installing a new version's files over the previous version's with sample shop
  data in place: two companies and one client, six inbound messages, six daily
  outbound records, one day recorded as "no outbound", and a November invoice
  recorded as delivered for 6,214.40. The stored data record was byte-identical
  after the upgrade and every figure matched to the piaster, including the
  1,214.40 due and the two line amounts, 770.40 and 444.00. The password kept
  working and a wrong one was still refused. Putting the previous version's
  files back over the new ones left the same figures, and data written by the
  oldest build in the repository also opened in 1.0.7 with identical figures.
  This was done with the same app code on Linux, replacing the program files by
  hand; running the Windows installer itself is still untested, as below.

The data is not stored next to the program. It lives in
`%APPDATA%\ثلاجة التبريد - برنامج التلاجة`, which the installer does not touch, so
replacing the program files leaves it alone. That folder is also why an
uninstall keeps the data.

Not tested, and this runbook does not claim otherwise:

- Running the installer itself on a Windows machine: replacing files under
  Program Files, the UAC prompt, the unsigned-app warning, the uninstall entry
  and the shortcut. What has been carried out is the app-level upgrade above,
  not the installer.
- The paper comparison in step 3: the figures were compared between versions,
  not against a paper invoice.
- The uninstall and reinstall route in step 4 on Windows. Rolling back by
  putting the previous version's files back has been carried out; going through
  Windows Settings, Apps, Uninstall has not.
- The installer is not code-signed, so Windows will keep warning on every
  install until it is.

## Manager view on the local network

From 1.0.16 the app can show a read-only view to a second computer on the
same premises: Settings → عرض المدير, set a separate view password, and the
manager opens the address shown there in a browser. The view can look and
print, it cannot change anything: the built-in server only answers GET
requests and rejects every write. It listens on port 8734, so Windows may ask
once to allow the app on the private network. The view password travels
unencrypted on the local network, so never expose this port to the internet;
for a second building, put both machines on a private overlay network such
as Tailscale instead. If port 8734 is already busy, the settings card says
the view is not running instead of showing a dead address. Tested locally
against the real server; a two-Windows-machines run at a client site is still
untested.
