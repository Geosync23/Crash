#!/bin/bash
# Builds a self-contained APK: ./android/build.sh <version name> <version code>. Needs aapt, dalvik-exchange, zipalign,
# apksigner, a JDK and an android.jar, plus node_modules/three. The signing key lives outside the repository in $KEY.
set -e; cd "$(dirname "$0")/.."; VN=${1:-0.1}; VC=${2:-1}; B=${BUILD:-/tmp/apk}; J=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; KEY=${KEY:-$HOME/total-loss-signing.jks}
rm -rf "$B"; mkdir -p "$B/assets/www/lib" "$B/obj" "$B/dex"; cp -r index.html style.css src "$B/assets/www/"
node android/offline.mjs "$B/assets/www"
sed "s/@VC@/$VC/;s/@VN@/$VN/" android/AndroidManifest.xml > "$B/AndroidManifest.xml"
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass totalloss -keypass totalloss -alias totalloss -keyalg RSA -keysize 2048 -validity 12000 -dname "CN=Total Loss" 2>/dev/null
javac -nowarn -source 8 -target 8 -bootclasspath "$J" -classpath "$J" -d "$B/obj" android/java/lab/totalloss/*.java 2>&1 | grep -v "warning\|JAVA_TOOL" || true
dalvik-exchange --dex --min-sdk-version=24 --output="$B/dex/classes.dex" "$B/obj"
aapt package -f -M "$B/AndroidManifest.xml" -S android/res -A "$B/assets" -I "$J" -F "$B/raw.apk"; (cd "$B/dex" && aapt add ../raw.apk classes.dex > /dev/null)
zipalign -f -p 4 "$B/raw.apk" "$B/total-loss-$VN.apk"; apksigner sign --ks "$KEY" --ks-pass pass:totalloss --min-sdk-version 24 "$B/total-loss-$VN.apk"; apksigner verify --verbose "$B/total-loss-$VN.apk" | head -5; ls -la "$B/total-loss-$VN.apk"
