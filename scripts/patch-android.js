#!/usr/bin/env node
/*
 * Uruchamiane po `npx cap add android`. Ustawia uprawnienia, numer wersji i (opcjonalnie) podpis wydania.
 *
 * Podpis jest włączany tylko, gdy w środowisku są zmienne (w CI pochodzą z GitHub Secrets):
 *   FORGE_KEYSTORE            ścieżka do pliku keystore
 *   FORGE_KEYSTORE_PASSWORD   hasło do keystore
 *   FORGE_KEY_ALIAS           alias klucza
 *   FORGE_KEY_PASSWORD        hasło do klucza
 * Hasła NIE są zapisywane w plikach: Gradle czyta je ze zmiennych środowiskowych w trakcie budowania.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const androidDir = path.join(root, 'android');
const gradlePath = path.join(androidDir, 'app', 'build.gradle');
let gradle = fs.readFileSync(gradlePath, 'utf8');

// 1) podpis wydania
if (process.env.FORGE_KEYSTORE && !gradle.includes('FORGE_KEYSTORE')) {
  const signing = `    signingConfigs {
        release {
            storeFile file(System.getenv("FORGE_KEYSTORE"))
            storePassword System.getenv("FORGE_KEYSTORE_PASSWORD")
            keyAlias System.getenv("FORGE_KEY_ALIAS")
            keyPassword System.getenv("FORGE_KEY_PASSWORD")
        }
    }
`;
  gradle = gradle.replace(/(\n\s*buildTypes\s*\{)/, '\n' + signing + '$1');
  gradle = gradle.replace(/(release\s*\{)(?![^}]*storeFile)/, '$1\n            signingConfig signingConfigs.release');
  console.log('Android: podpis wydania włączony');
} else if (!process.env.FORGE_KEYSTORE) {
  console.log('Android: brak danych podpisu, budowanie tylko wersji debug');
}

// 2) numer wersji z package.json
const pkg = require(path.join(root, 'package.json'));
const [major, minor, patch = 0] = pkg.version.split('.').map(Number);
const code = major * 10000 + minor * 100 + patch;
gradle = gradle.replace(/versionCode\s+\d+/, 'versionCode ' + code).replace(/versionName\s+"[^"]*"/, 'versionName "' + pkg.version + '"');
fs.writeFileSync(gradlePath, gradle);

// 3) manifest: powiadomienia, dokładne alarmy, wibracja, blokada uśpienia
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
for (const p of ['POST_NOTIFICATIONS', 'SCHEDULE_EXACT_ALARM', 'VIBRATE', 'WAKE_LOCK']) {
  const name = 'android.permission.' + p;
  if (!manifest.includes(name)) manifest = manifest.replace('</manifest>', `    <uses-permission android:name="${name}" />\n</manifest>`);
}
fs.writeFileSync(manifestPath, manifest);
console.log(`Android: uprawnienia i wersja ustawione (${pkg.version}, kod ${code})`);
