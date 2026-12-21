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
for (const p of ['POST_NOTIFICATIONS', 'SCHEDULE_EXACT_ALARM', 'VIBRATE', 'WAKE_LOCK', 'REQUEST_INSTALL_PACKAGES']) {
  const name = 'android.permission.' + p;
  if (!manifest.includes(name)) manifest = manifest.replace('</manifest>', `    <uses-permission android:name="${name}" />\n</manifest>`);
}
fs.writeFileSync(manifestPath, manifest);
console.log(`Android: uprawnienia i wersja ustawione (${pkg.version}, kod ${code})`);

// 4) własny kod natywny: minutnik przerwy na ekranie blokady (native/android/*.java)
const javaDir = path.join(androidDir, 'app', 'src', 'main', 'java', 'pl', 'forge', 'trening');
const srcDir = path.join(root, 'native', 'android');
for (const f of fs.readdirSync(srcDir).filter((x) => x.endsWith('.java'))) fs.copyFileSync(path.join(srcDir, f), path.join(javaDir, f));
// zasoby widżetu (layout, tło, opis) -> app/src/main/res
const resSrc = path.join(srcDir, 'res'), resDst = path.join(androidDir, 'app', 'src', 'main', 'res');
if (fs.existsSync(resSrc)) fs.cpSync(resSrc, resDst, { recursive: true });
const mainPath = path.join(javaDir, 'MainActivity.java');
let main = fs.readFileSync(mainPath, 'utf8');
if (!main.includes('ShareImgPlugin')) {
  main = `package pl.forge.trening;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RestTimerPlugin.class);
        registerPlugin(UpdaterPlugin.class);
        registerPlugin(ShareImgPlugin.class);
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
  fs.writeFileSync(mainPath, main);
}
manifest = fs.readFileSync(manifestPath, 'utf8');
if (!manifest.includes('.RestReceiver')) {
  manifest = manifest.replace('</application>', '        <receiver android:name=".RestReceiver" android:exported="false" />\n    </application>');
  fs.writeFileSync(manifestPath, manifest);
}
// widżety: mały (S), średni (dawny ForgeWidget, żeby postawione widżety zostały) i duży (L)
for (const [cls, info, label] of [['ForgeWidgetS', 'fw_s_info', 'fw_s_label'], ['ForgeWidget', 'forge_widget_info', 'fw_m_label'], ['ForgeWidgetL', 'fw_l_info', 'fw_l_label']]) {
  manifest = fs.readFileSync(manifestPath, 'utf8');
  if (manifest.includes(`android:name=".${cls}"`)) continue;
  manifest = manifest.replace('</application>', `        <receiver android:name=".${cls}" android:exported="false" android:label="@string/${label}">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/${info}" />
        </receiver>
    </application>`);
  fs.writeFileSync(manifestPath, manifest);
}
console.log('Android: minutnik przerwy (RestTimer) i widżet dodane');
