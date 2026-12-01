# Podpisywanie APK

APK musi być podpisany **stałym kluczem**. Dzięki temu kolejne wersje instalują się „na wierzch" starej i nie kasują danych. Klucz jest tajny: nigdy nie trafia do repozytorium, tylko do GitHub Secrets.

Bez sekretów workflow zbuduje wersję **debug** (do własnych testów). Podpisane wydanie powstaje tylko wtedy, gdy wszystkie cztery sekrety są ustawione.

## 1. Wygeneruj klucz (raz, na własnym komputerze)

Potrzebujesz JDK 17+ (polecenie `keytool`). Wpisz własne, mocne hasło i trzymaj klucz w bezpiecznym miejscu (np. menedżer haseł). **Zrób jego kopię: utrata klucza oznacza, że użytkownicy nie zaktualizują aplikacji, tylko ją przeinstalują.**

```bash
keytool -genkeypair -v \
  -keystore forge-release.keystore \
  -alias forge \
  -keyalg RSA -keysize 4096 -validity 10000
```

## 2. Zakoduj plik do Base64

Linux / macOS:
```bash
base64 -w0 forge-release.keystore > keystore.b64    # macOS: base64 -i forge-release.keystore -o keystore.b64
```
Windows (PowerShell):
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("forge-release.keystore")) | Out-File -NoNewline keystore.b64
```

## 3. Dodaj sekrety w GitHubie

**Settings → Secrets and variables → Actions → New repository secret**

| Nazwa | Wartość |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | zawartość `keystore.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | hasło do keystore |
| `ANDROID_KEY_ALIAS` | `forge` (alias z kroku 1) |
| `ANDROID_KEY_PASSWORD` | hasło do klucza |

Po dodaniu usuń `keystore.b64` z dysku. Plik `.keystore` zostaw wyłącznie w bezpiecznej kopii poza repozytorium (`.gitignore` blokuje `*.keystore`, `*.jks` i `*.p12`).

## 4. Wydanie

Wydanie powstaje samo. Wystarczy podbić `version` w `package.json`, dopisać sekcję tej wersji w `CHANGELOG.md` i scalić to do `main`. Workflow **Build APK** zauważy, że wydania `vX.Y.Z` jeszcze nie ma, zbuduje podpisany plik i opublikuje go w **Releases** jako najnowsze, z opisem z changeloga.

Ręcznie nadal można: wypchnąć tag `v*` albo uruchomić **Actions → Build APK → Run workflow** (plik trafi wtedy tylko do Artifacts).

## Dobre praktyki

- Włącz ochronę gałęzi `main` i wymagaj przejścia CI przed scaleniem.
- Nie wklejaj sekretów do issues, pull requestów ani logów.
- Jeśli klucz mógł wyciec, wygeneruj nowy i wymień sekrety. Użytkownicy będą musieli przeinstalować aplikację (zrób wcześniej kopię danych).
