# Dairy ERP 2.0 — Android APK Build & Packaging Guide

This document describes the architecture, configuration, session/persistence behavior, and build steps for the **Dairy ERP 2.0** Android APK (`android/`), which packages the Dairy ERP 2.0 web application (`https://dairy-erp-da16.onrender.com/`) for Android devices.

---

## 1. Architecture & Compatibility Review

### Web App Framework & Build Pipeline
- **Frontend**: React 19 + Vite 6 + Tailwind CSS v3 (`client/`), supporting bilingual UI (English / Nepali), dark/light theme, Nepali Bikram Sambat (BS) calendar (`nepali-date-converter`), receipts (`SlipPrintModal`), and XLSX backups (`xlsx` from server).
- **Backend**: Express 4 (`server/server.js`) with CORS enabled (`access-control-allow-origin: *`), HMAC-SHA256 signed expiring auth tokens (`server/auth.js`), multi-tenant JSON store (`server/multiTenantDb.js`), optional PostgreSQL durable persistence (`server/persistentStore.js`), and health check `/api/health`.
- **Live Hosting**: `https://dairy-erp-da16.onrender.com/` (serves both the compiled frontend SPA and `/api/*` backend endpoints).

### Chosen Packaging Approach
- **Native Kotlin Android WebView Wrapper (`android/`)** pointing to `https://dairy-erp-da16.onrender.com/`.
- **Key Features & Android Compatibility**:
  - **Render Cold-Start Splash Screen**: Displays a branded startup screen while `https://dairy-erp-da16.onrender.com/` connects or wakes from idle sleep.
  - **Session Hygiene & Close-Reset Lifecycle (`SessionCleanupHelper`, `SessionCleanupService`, `MainActivity`)**:
    - While the app remains open (including page reloads, navigation, backgrounding to external intents, and screen rotation), the signed-in session stays intact (`sessionStorage`) and keeps the exact signed-in user active.
    - When the app closes (`finish()`, `onDestroy()`, or Recents swipe via `SessionCleanupService.onTaskRemoved()`), locally stored authentication keys (`dairy_user`, `dairy_token`, `dairy_active_tenant`, `dairy_active_tab`, `dairy_milk_collection_date_lock`) and session cookies are cleared.
    - On cold launch (`savedInstanceState == null`), a one-shot document-start script (`WebViewCompat.addDocumentStartJavaScript`) clears any leftover auth storage before the SPA initializes so reopening the app always returns to the Sign-In screen.
  - **Offline & Network Recovery**: Uses `ConnectivityManager.NetworkCallback` to show a native bilingual offline screen when launched without internet, automatically reloads once connectivity returns, and displays a non-blocking offline banner mid-session so unsaved form inputs are preserved.
  - **Native Printing (`window.print()`)**: Bridges `window.print()` to Android `PrintManager` (`WebView.createPrintDocumentAdapter`) for thermal/Wi-Fi printing or PDF saving of Milk Collection slips, Sales receipts, Farmer vouchers, and P&L reports.
  - **Excel Backup Downloads (`blob:`)**: Intercepts `blob:` anchor downloads (`.xlsx` tenant backups in Developer Console) before `URL.revokeObjectURL` executes and writes them to the device's `Downloads` folder (`MediaStore.Downloads` on Android 10+, app/public Downloads + `FileProvider` on Android 7–9).
  - **External App Routing**: Routes WhatsApp bills (`https://wa.me/...` via `window.open` and `<a>` clicks), support phone links (`tel:`), and support email links (`mailto:`) to native Android apps via `Intent`.
  - **Native JS Dialogs & Navigation**: Implements `AlertDialog` handlers for `alert()`, `confirm()`, and `prompt()`, plus hardware Back button handling (closes open sidebars/modals first, navigates WebView history, then double-back-to-exit).
  - **Keyboard & Display Compatibility**: Uses `windowSoftInputMode="adjustResize"`, `WindowInsets` padding (`systemBars` + `ime`), and `configChanges` retention so rotating the screen or opening the soft keyboard preserves form state.

---

## 2. Production Server Persistence (Add Cooperative Durability)

- On **Render Free Tier (`plan: free`)**, containers use an ephemeral filesystem that resets `server/data/` back to the Git snapshot after idle spin-down (~15 min), restart, or redeploy.
- `server/multiTenantDb.js` and `server/persistentStore.js` support two durable persistence backends:
  1. **PostgreSQL (`DATABASE_URL`)** *(works on Render Free Tier)*: Set `DATABASE_URL` in Render Environment Variables to a PostgreSQL database (Render Postgres, Neon, or Supabase). Platform metadata, created cooperatives, users, and tenant JSON stores are hydrated on startup and persisted in `dairy_kv_store` before write endpoints respond.
  2. **Persistent Disk (`DATA_DIR`)** *(Render Starter+ plan)*: Mount a Render Persistent Disk (e.g. `/var/data`) and set `DATA_DIR=/var/data`.
- `/api/health` and the Developer Console (`systemHealth.storage`) report whether the active backend storage is durable (`postgresql` / `persistent-disk`) or ephemeral (`ephemeral-local`).

---

## 3. Android App Configuration

| Setting | Value | File |
| :--- | :--- | :--- |
| **App Name** | `Dairy ERP 2.0` | `android/app/src/main/res/values/strings.xml` |
| **Package ID (`applicationId`)** | `com.anayacraft.dairyerp` | `android/app/build.gradle.kts` |
| **Version** | `2.0.0` (`versionCode = 200`) | `android/app/build.gradle.kts` |
| **Live URL** | `https://dairy-erp-da16.onrender.com/` | `android/app/build.gradle.kts` (`BuildConfig.LIVE_URL`) |
| **Minimum Android Version** | Android 7.0 Nougat (`minSdk = 24`) | `android/app/build.gradle.kts` |
| **Target / Compile SDK** | Android 14 (`targetSdk = 34`, `compileSdk = 34`) | `android/app/build.gradle.kts` |
| **App Icon** | Adaptive icon (`mipmap-anydpi-v26`) + PNG mipmaps (`mdpi`–`xxxhdpi`) | `android/app/src/main/res/mipmap-*` |
| **Permissions** | `INTERNET`, `ACCESS_NETWORK_STATE`, `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion=28`) | `android/app/src/main/AndroidManifest.xml` |
| **Package Queries (API 30+)** | WhatsApp (`com.whatsapp`, `com.whatsapp.w4b`), `https`, `tel`, `mailto` | `android/app/src/main/AndroidManifest.xml` |

---

## 4. Prerequisites to Build the APK

- **Java JDK 17** (Temurin / OpenJDK 17)
- **Android SDK** with:
  - `platforms;android-34`
  - `build-tools;34.0.0`
  - `platform-tools` (`adb`)
- Set `ANDROID_HOME` (or `sdk.dir` in `android/local.properties`):
  ```properties
  sdk.dir=C:\\Users\\<user>\\scoop\\apps\\android-cli\\current\\Sdk
  ```

---

## 5. Build Steps

### Option A: Debug APK (for direct device/emulator testing)
From `Dairy 2.0/android`:
```powershell
.\gradlew.bat assembleDebug --no-daemon
```
Output APK:
`android/app/build/outputs/apk/debug/app-debug.apk`

### Option B: Release APK (R8 minified & resource-shrunk)
From `Dairy 2.0/android`:
```powershell
.\gradlew.bat assembleRelease --no-daemon
```
Output APKs:
- `android/app/build/outputs/apk/release/app-release.apk`
- Root deliverable copy: `Dairy-ERP-2.0.apk`

> **Production Signing (Play Store / Distribution)**:
> By default, if `android/keystore.properties` is not present, `assembleRelease` signs with the local debug key so the APK remains directly installable for testing. For Play Store / production distribution, create a release keystore with `keytool` and add `android/keystore.properties`:
> ```properties
> storeFile=your-release-key.jks
> storePassword=YOUR_STORE_PASSWORD
> keyAlias=dairy-erp
> keyPassword=YOUR_KEY_PASSWORD
> ```
> Then run `.\gradlew.bat assembleRelease --no-daemon`.

### Changing the Target URL (e.g., staging vs live)
Update `LIVE_URL` and `LIVE_HOST` in `android/app/build.gradle.kts` (`defaultConfig`), then rebuild the APK.

---

## 6. Installing & Running via ADB

```powershell
# Verify connected device or emulator
adb devices

# Install the APK (replace -r to update existing install)
adb install -r Dairy-ERP-2.0.apk

# Launch Dairy ERP 2.0
adb shell am start -n com.anayacraft.dairyerp/.MainActivity
```
