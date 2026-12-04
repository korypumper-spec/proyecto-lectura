# Compilación en GitHub Actions — Un Respiro Lector

Este repositorio incluye el flujo listo en `.github/workflows/android-build.yml` en la raíz del proyecto para que GitHub Actions compile automáticamente la aplicación Android al hacer `push` o manualmente desde la pestaña **Actions**.

## 1. Subir el proyecto a GitHub
```bash
git init
git add .
git commit -m "Un Respiro Lector: proyecto web y Android nativo"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/un-respiro-lector.git
git push -u origin main
```

## 2. Ejecutar la compilación en GitHub
1. Abre tu repositorio en GitHub y entra a la pestaña **Actions**.
2. Selecciona **Compilar Un Respiro Lector (Web y Android APK/AAB)**.
3. Pulsa **Run workflow** (o haz un push con cambios en `android-project/` o `src/`).
4. Al terminar, descarga desde la sección **Artifacts**:
   - `un-respiro-lector-debug-apk` (APK listo para instalar en tu teléfono Android).
   - `un-respiro-lector-release-apk` y `un-respiro-lector-release-aab` (para publicación en Google Play).
   - `un-respiro-lector-reportes` (resultados de JUnit y Android Lint).

## 3. Firma automática de Release en GitHub (Opcional)
Si deseas que el `.aab` y el `.apk` de `release` salgan firmados desde GitHub Actions:
1. Convierte tu archivo `.jks` a Base64 en tu computadora:
   - Linux/macOS: `base64 -w 0 un-respiro-lector-release.jks`
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("un-respiro-lector-release.jks"))`
2. En GitHub, ve a **Settings > Secrets and variables > Actions > New repository secret** y agrega:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
