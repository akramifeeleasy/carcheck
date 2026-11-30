#!/usr/bin/env bash
# ساخت APK «کار چک» بدون Gradle: aapt2 + javac + d8 + apksigner
# استفاده: bash android/build.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export JAVA_HOME="$ROOT/tools/jdk-17.0.21+9"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$ROOT/tools/sdk/build-tools/34.0.0"
AJ="$ROOT/tools/sdk/platforms/android-34/android.jar"
APP="$ROOT/android/app"
OUT="$ROOT/files/carcheck.apk"

cd "$APP"
rm -rf build
mkdir -p build/gen build/classes build/dex

# ۱) صفحهٔ وب داخل اپ (همان فایل نسخهٔ وب)
# کلید فعال‌سازی از فایل HTML حذف می‌شود؛ بررسی کد فقط در کد نیتیو انجام می‌شود.
python3 - "$ROOT/files/index.html" "src/main/assets/index.html" <<'PY'
import re, sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
s = re.sub(r'const ACTIVATION_SECRET = "[^"]*";', 'const ACTIVATION_SECRET = "";', s)
open(dst, 'w', encoding='utf-8').write(s)
print('secret stripped from asset:', 'const ACTIVATION_SECRET = "";' in s)
PY
cp "$ROOT/files/icon.png" src/main/assets/icon.png

# ۲) منابع و مانیفست
"$BT/aapt2" compile --dir src/main/res -o build/res.zip
"$BT/aapt2" link -o build/base.apk -I "$AJ" \
  --manifest AndroidManifest.xml -A src/main/assets \
  build/res.zip --java build/gen --auto-add-overlay

# ۳) کد جاوا
find src/main/java build/gen -name '*.java' > build/sources.txt
javac -source 8 -target 8 -bootclasspath "$AJ" -d build/classes @build/sources.txt

# ۴) dex
(cd build/classes && jar cf ../classes.jar .)
"$BT/d8" --lib "$AJ" --min-api 23 --output build/dex build/classes.jar

# ۵) بسته‌بندی
cp build/base.apk build/unsigned.apk
python3 - <<'PY'
import zipfile
z = zipfile.ZipFile('build/unsigned.apk', 'a', zipfile.ZIP_DEFLATED)
z.write('build/dex/classes.dex', 'classes.dex')
z.close()
PY
"$BT/zipalign" -f 4 build/unsigned.apk build/aligned.apk

# ۶) امضا — کلید امضا بیرون از build/ نگه داشته می‌شود تا با هر ساخت عوض نشود
KEYSTORE="$APP/keystore/carcheck.keystore"
mkdir -p "$APP/keystore"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -keystore "$KEYSTORE" -storepass android -keypass android \
    -alias carcheck -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Car Check, O=Car Check, L=Tehran, C=IR"
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --v4-signing-enabled false \
  --min-sdk-version 23 --max-sdk-version 34 --out "$OUT" build/aligned.apk

"$BT/apksigner" verify "$OUT"
echo "OK -> $OUT"
ls -la "$OUT"
