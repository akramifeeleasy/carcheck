# ساخت و توسعه

## پیش‌نیازها

- پایتون ۳ (برای سرور پیش‌نمایش و اسکریپت ساخت)
- Node.js (فقط برای تست‌های خودکار)
- JDK 17 و Android SDK (build-tools 34 و android-34) — فقط برای ساخت APK

این ابزارها در پوشهٔ `tools/` نگه داشته می‌شوند و داخل مخزن قرار نمی‌گیرند.

## اجرای نسخهٔ وب

```bash
python3 -m http.server 3000 --directory files
```

سپس `http://localhost:3000/index.html` را باز کن. برنامه بدون سرور هم کار می‌کند؛ کافی است `files/index.html` را مستقیم در مرورگر باز کنی.

## تست‌های خودکار

```bash
mkdir -p /tmp/t && cd /tmp/t && npm i jsdom && cd -
NODE_PATH=/tmp/t/node_modules node dev-tests/broadcast-group.js
NODE_PATH=/tmp/t/node_modules node dev-tests/invoice-preview.js
NODE_PATH=/tmp/t/node_modules node dev-tests/cost-check.js
NODE_PATH=/tmp/t/node_modules node dev-tests/t103.js
```

## ساخت APK

```bash
bash android/build.sh
```

خروجی در `files/carcheck.apk` ساخته می‌شود. اسکریپت بدون Gradle کار می‌کند: `aapt2` برای منابع، `javac` برای کد، `d8` برای dex، `zipalign` و `apksigner` برای بسته‌بندی و امضا.

نکته‌ها:

- صفحهٔ وب از `files/index.html` کپی می‌شود و **کلید فعال‌سازی قبل از کپی حذف می‌شود**؛ بررسی کد فعال‌سازی فقط در کد نیتیو (`MainActivity.java`) انجام می‌شود.
- کلید امضا در `android/app/keystore/` است و **نباید منتشر شود**؛ اگر عوض شود، نسخهٔ جدید روی نسخهٔ نصب‌شده به‌روزرسانی نمی‌شود.
- شمارهٔ نسخه در `android/app/AndroidManifest.xml` (`versionCode` و `versionName`) تنظیم می‌شود.

## انتشار نسخه

1. `versionCode` را یکی زیاد و `versionName` را به‌روز کن.
2. `bash android/build.sh`
3. فایل را با نام نسخه کپی کن: `cp files/carcheck.apk releases/carcheck-<version>.apk`
4. `docs/CHANGELOG.md` را به‌روز کن و نسخه را تگ بزن:

```bash
git tag v1.0X
git push origin main --tags
```

## ساختار کد اندروید

| فایل | کار |
| --- | --- |
| `MainActivity.java` | WebView، پل `AndroidSms` (ارسال پیامک، ارسال گروهی، پشتیبان، انتخاب فایل) |
| `Reminders.java` | زمان‌بندی یادآوری‌ها با `AlarmManager` |
| `ReminderReceiver.java` | ارسال پیامک یادآوری در زمان مقرر |
| `BootReceiver.java` | بازسازی زمان‌بندی‌ها پس از راه‌اندازی دوبارهٔ گوشی |
| `AppStore.java` | ذخیره و بازیابی پشتیبان در حافظهٔ گوشی |
