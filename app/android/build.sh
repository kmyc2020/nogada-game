#!/usr/bin/env bash
# dist/를 싸서 APK를 만든다. 쓰는 법: app/android/build.sh <나올 파일>  (먼저 npm run build)
set -euo pipefail
OUT=$(realpath -m "$1")
cd "$(dirname "$0")"
ROOT=$(cd ../.. && pwd)
API=34
TOOLS=$(ls -d "$ANDROID_HOME"/build-tools/3[4-9].*[0-9] | sort -V | tail -1)
JAR="$ANDROID_HOME/platforms/android-$API/android.jar"
VERSION=$(node -p "require('$ROOT/package.json').version")
CODE=$(node -p "const [a,b,c]='$VERSION'.split('.').map(Number); a*10000+b*100+c")
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT

mkdir -p "$W/assets" "$W/classes" "$W/gen" "$W/res/drawable"
cp -r res/. "$W/res"
cp "$ROOT/public/icon-maskable-512.png" "$W/res/drawable/face.png"
cp -r "$ROOT/dist" "$W/assets/www"
# 앱에는 서비스 워커와 소스맵이 필요 없다
rm -f "$W/assets/www/sw.js"
find "$W/assets/www" -name '*.map' -delete

"$TOOLS/aapt2" compile --dir "$W/res" -o "$W/res.zip"
"$TOOLS/aapt2" link "$W/res.zip" -I "$JAR" --manifest AndroidManifest.xml -A "$W/assets" \
  --min-sdk-version 26 --target-sdk-version $API \
  --version-code "$CODE" --version-name "$VERSION" --java "$W/gen" -o "$W/raw.apk"
javac -Xlint:-options -source 11 -target 11 -classpath "$JAR" -d "$W/classes" \
  $(find src "$W/gen" -name '*.java')
"$TOOLS/d8" --release --min-api 26 --lib "$JAR" --output "$W" $(find "$W/classes" -name '*.class')
(cd "$W" && zip -q raw.apk classes.dex)
"$TOOLS/zipalign" -f 4 "$W/raw.apk" "$W/aligned.apk"
"$TOOLS/apksigner" sign --ks signing.p12 --ks-type PKCS12 --ks-pass pass:nogada \
  --out "$OUT" "$W/aligned.apk"
"$TOOLS/apksigner" verify "$OUT"
rm -f "$OUT.idsig"
echo "$OUT ($VERSION, $(du -h "$OUT" | cut -f1))"
