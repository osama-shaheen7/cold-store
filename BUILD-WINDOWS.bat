@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title بناء ملف تثبيت برنامج الطحان - التلاجة

echo ============================================
echo   بناء ملف تثبيت برنامج الطحان - التلاجة
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js مش متثبت على الجهاز ده.
  echo هفتحلك موقع تنزيله دلوقتي. نزّل نسخة LTS وثبتها بالإعدادات العادية،
  echo وبعدين اقفل النافذة دي ودوس على الملف ده مرتين تاني.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)

rem إلكترون 45 بيحتاج Node 22.12 أو أحدث، فبنقولها من الأول بدل ما تفشل في النص
set "NODE_OK="
for /f "tokens=1,2 delims=." %%a in ('node -p "process.versions.node"') do (
  if %%a GEQ 22 set "NODE_OK=1"
  if %%a EQU 22 if %%b LSS 12 set "NODE_OK="
)
if not defined NODE_OK (
  for /f "delims=" %%v in ('node -v') do echo نسخة Node.js اللي عندك %%v قديمة.
  echo البرنامج محتاج Node 22.12 أو أحدث عشان إلكترون 45 يشتغل.
  echo هفتحلك موقع تنزيله دلوقتي. نزّل نسخة LTS وثبتها بالإعدادات العادية،
  echo وبعدين اقفل النافذة دي ودوس على الملف ده مرتين تاني.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo npm مش موجود. ثبّت Node.js نسخة LTS من جديد وبعدين شغّل الملف ده تاني.
  pause
  exit /b 1
)

echo [1 من 3] تجهيز ملفات البرنامج... دي محتاجة إنترنت مرة واحدة بس وممكن تاخد شوية.
if exist package-lock.json (call npm ci) else (call npm install)
if errorlevel 1 (
  echo.
  echo حصلت مشكلة في خطوة التجهيز. صوّر النافذة دي وابعتها لأسامة.
  pause
  exit /b 1
)

echo.
echo [2 من 3] تشغيل الاختبارات للتأكد إن البرنامج سليم...
call npm test
if errorlevel 1 (
  echo.
  echo فيه اختبار فشل، فوقفنا قبل بناء ملف التثبيت. صوّر النافذة دي وابعتها.
  pause
  exit /b 1
)

echo.
echo [3 من 3] بناء ملف التثبيت...
call npm run dist
if errorlevel 1 (
  echo.
  echo حصلت مشكلة في بناء ملف التثبيت. صوّر النافذة دي وابعتها.
  pause
  exit /b 1
)

echo.
echo ============================================
echo   خلصنا. ملف التثبيت جوه مجلد dist
echo   هفتحهولك دلوقتي. دوس على ملف التثبيت مرتين.
echo   لو ظهر تحذير ويندوز اختار: مزيد من المعلومات ثم التشغيل على أي حال.
echo ============================================
if exist dist start "" dist
pause
endlocal
