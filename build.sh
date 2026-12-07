#!/bin/bash
# Build, sign and optionally install Auntie.   Usage: ./build.sh [install]
#
# Settings come from the environment, or from an optional `auntie.local` file next to this script
# (not committed; see README.md):
#   AUNTIE_TV                  TV's adb address, e.g. 192.168.1.50:5555 (needed for `install`)
#   AUNTIE_KEYSTORE            signing keystore            (default ../auntie-signing.jks)
#   AUNTIE_KEYSTORE_PASS_FILE  file holding its password   (default ../auntie-signing.pass)
#   ANDROID_SDK                Android command-line tools  (default: Homebrew's location)
#   ANDROID_BUILD_TOOLS        build-tools version         (default 36.1.0)
#   JAVA_HOME                  JDK 17 or newer             (default: Homebrew's openjdk)
set -euo pipefail
cd "$(dirname "$0")"

if [ -f auntie.local ]; then
  # shellcheck disable=SC1091
  . ./auntie.local
fi

export JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk}
SDK=${ANDROID_SDK:-/opt/homebrew/share/android-commandlinetools}
BT=$SDK/build-tools/${ANDROID_BUILD_TOOLS:-36.1.0}
JAR=$SDK/platforms/android-34/android.jar
KEY=${AUNTIE_KEYSTORE:-../auntie-signing.jks}
PASS=${AUNTIE_KEYSTORE_PASS_FILE:-../auntie-signing.pass}

for need in "$JAVA_HOME/bin/javac" "$BT/aapt2" "$JAR" "$KEY" "$PASS"; do
  if [ ! -e "$need" ]; then
    echo "Missing: $need (see README.md, Building)" >&2
    exit 1
  fi
done

rm -rf build && mkdir -p build/classes build/gen
python3 -I make_banner.py res/drawable-xhdpi/banner.png

"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -A assets \
  --min-sdk-version 26 --target-sdk-version 34 \
  --java build/gen -o build/base.apk build/res.zip

"$JAVA_HOME/bin/javac" -nowarn -source 11 -target 11 -classpath "$JAR" -d build/classes \
  $(find src build/gen -name '*.java') 2>&1 | grep -v '^warning\|^Note\|^[0-9]* warning' || true

"$BT/d8" --min-api 26 --lib "$JAR" --output build $(find build/classes -name '*.class')
cp build/base.apk build/unsigned.apk
(cd build && zip -qj unsigned.apk classes.dex)
"$BT/zipalign" -f 4 build/unsigned.apk build/aligned.apk
"$BT/apksigner" sign --ks "$KEY" --ks-pass "file:$PASS" --out auntie.apk build/aligned.apk 2>/dev/null
rm -f auntie.apk.idsig
echo "Built $(pwd)/auntie.apk"

if [ "${1:-}" = "install" ]; then
  if [ -z "${AUNTIE_TV:-}" ]; then
    echo "Set AUNTIE_TV to your TV's adb address (e.g. 192.168.1.50:5555), in the environment or auntie.local" >&2
    exit 1
  fi
  adb connect "$AUNTIE_TV" >/dev/null
  adb -s "$AUNTIE_TV" install -r auntie.apk
  adb -s "$AUNTIE_TV" shell am start -n net.schumo.auntie/.MainActivity >/dev/null
fi
