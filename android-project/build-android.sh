#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f "./gradlew" ]; then
  if command -v gradle >/dev/null 2>&1; then
    echo "Generando Gradle Wrapper 8.10.2..."
    gradle wrapper --gradle-version 8.10.2
  else
    echo "ERROR: No se encontró './gradlew' ni 'gradle' en PATH."
    echo "Abre la carpeta android-project en Android Studio para sincronizar Gradle o instala Gradle 8.10.2."
    exit 1
  fi
fi

chmod +x ./gradlew

echo "1/4 Ejecutando pruebas unitarias..."
./gradlew testDebugUnitTest

echo "2/4 Ejecutando Android Lint..."
./gradlew lintDebug

echo "3/4 Compilando APK de prueba (Debug)..."
./gradlew assembleDebug

echo "4/4 Compilando Android App Bundle (Release)..."
./gradlew bundleRelease

echo "Compilación completada:"
echo "  APK Debug : app/build/outputs/apk/debug/app-debug.apk"
echo "  AAB Release: app/build/outputs/bundle/release/app-release.aab"
