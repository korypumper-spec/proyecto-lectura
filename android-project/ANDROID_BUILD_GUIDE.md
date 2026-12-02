# Guía de compilación, firma y publicación — Un Respiro Lector (Android)

## 1. Requisitos previos
- **Android Studio Ladybug (2024.2)** o superior.
- **JDK 17** configurado en *Settings > Build, Execution, Deployment > Build Tools > Gradle*.
- **Android SDK Platform 35** y **Build-Tools 35.0.0**.

## 2. Compilar y ejecutar en Android Studio
1. Abre la carpeta `/android-project` desde **File > Open...**.
2. Espera a que Gradle sincronice las dependencias definidas en `gradle/libs.versions.toml`.
3. Conecta un dispositivo Android (API 26+) con depuración USB o inicia un emulador.
4. Pulsa **Run 'app'** (`Shift + F10`).

## 3. Generar APK de prueba (Debug)
Desde Android Studio:
- Menú **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
- El archivo resultante se genera en: `app/build/outputs/apk/debug/app-debug.apk`.

Desde terminal:
```bash
./gradlew assembleDebug
```

## 4. Crear clave de firma (Keystore)
Ejecuta una sola vez en una ubicación segura (nunca subas el `.jks` ni sus contraseñas al repositorio):
```bash
keytool -genkeypair -v \
  -keystore un-respiro-lector-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias unrespiro
```

## 5. Configurar firma y generar AAB de publicación
En `app/build.gradle.kts`, añade el bloque `signingConfigs` leyendo variables de entorno o `keystore.properties` fuera de Git:
```kotlin
signingConfigs {
    create("release") {
        storeFile = file(System.getenv("ANDROID_KEYSTORE_PATH") ?: "un-respiro-lector-release.jks")
        storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
        keyAlias = System.getenv("ANDROID_KEY_ALIAS")
        keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
    }
}
```
Luego compila el paquete Android App Bundle (`.aab`):
- Menú **Build > Generate Signed App Bundle / APK... > Android App Bundle** o:
```bash
./gradlew bundleRelease
```
Archivo generado: `app/build/outputs/bundle/release/app-release.aab`.

## 6. Ejecutar pruebas unitarias y de interfaz
```bash
./gradlew testDebugUnitTest
./gradlew connectedDebugAndroidTest
```
