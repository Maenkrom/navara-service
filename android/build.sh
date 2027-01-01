#!/bin/bash
# Χτίζει το APK χωρίς Android Studio (Ubuntu: apt install aapt apksigner zipalign dalvik-exchange openjdk-21-jdk-headless).
# Χρήση: ANDROID_JAR=... KEYSTORE=... KEYPASS=... android/build.sh <έξοδος.apk>
# Το κλειδί υπογραφής δεν μπαίνει ποτέ στο αποθετήριο. Χωρίς το ίδιο κλειδί δεν γίνεται αναβάθμιση.
# ANDROID_JAR: repo.maven.apache.org/maven2/org/robolectric/android-all/12-robolectric-7732740/ (τα νεότερα δεν διαβάζονται από το aapt2 του Ubuntu)
export LC_ALL=C.UTF-8
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(realpath -m "$1"); w=$(mktemp -d); trap 'rm -rf "$w"' EXIT
v=$(sed -n 's/.*"version": "\(.*\)".*/\1/p' version.json); IFS=. read -r a b c <<<"$v"; code=$((a * 10000 + b * 100 + c))
mkdir -p "$w"/{classes,assets/www,gen}
# Μόνο αυτά τα αρχεία μπαίνουν μέσα
for f in index.html style.css core.js catalog.js bridge-code.js app.js manifest.webmanifest fonts/commissioner-greek.woff2 fonts/commissioner-latin.woff2 icons/icon-192.png icons/icon-512.png; do install -D -m644 "$f" "$w/assets/www/$f"; done
printf '{ "version": "%s" }\n' "$v" >"$w/assets/www/version.json"
javac -nowarn --release 8 -encoding UTF-8 -cp "$ANDROID_JAR" -d "$w/classes" android/src/gr/navara/service/*.java 2>&1 | grep -v '^warning: \|Picked up\|^[0-9] warning' || true
[ -f "$w/classes/gr/navara/service/Main.class" ]
(cd "$w/classes" && dalvik-exchange --dex --min-sdk-version=29 --output="$w/classes.dex" .)
aapt2 compile --dir android/res -o "$w/res.zip"
aapt2 link -o "$w/u.apk" --manifest android/AndroidManifest.xml -I "$ANDROID_JAR" -A "$w/assets" --version-code "$code" --version-name "$v" -0 woff2 "$w/res.zip"
(cd "$w" && aapt add u.apk classes.dex >/dev/null)
zipalign -f 4 "$w/u.apk" "$w/a.apk"
mkdir -p "$(dirname "$out")"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out "$out" "$w/a.apk"
rm -f "$out.idsig"; apksigner verify --min-sdk-version 29 "$out"; aapt dump badging "$out" | head -3
