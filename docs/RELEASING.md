# Wydawanie wersji

Każda zmiana wersji w `package.json` na `main` buduje nowe APK (Releases) i nową wersję strony (iPhone/PWA).

## Kiedy aplikacja pyta o aktualizację

Aplikacja na Androidzie przy uruchomieniu sprawdza plik `update.json` (publikowany na GitHub Pages). Okno „Nowa wersja” pojawia się **tylko wtedy, gdy `v` w `update.json` jest nowsza** od zainstalowanej wersji. Dzięki temu drobne poprawki nie zmuszają nikogo do pobierania APK, a o ważnych wydaniach użytkownik dowiaduje się przy pierwszym uruchomieniu.

- Drobne wydanie: zmień tylko `package.json` i `CHANGELOG.md`. `update.json` zostaw bez zmian.
- Ważne wydanie: dodatkowo ustaw w `update.json` pola `v`, `apk` (link do pliku z Releases) i `notes` (2–5 krótkich punktów).
- Wymagane wydanie (np. zmiana w bazie, bez której stara wersja nie działa): ustaw też `min` na najniższą wersję, która jeszcze działa. Starsze wersje nie dostaną przycisku „Pomiń tę wersję”.

Użytkownik może wybrać „Później” (zapyta przy następnym uruchomieniu) albo „Pomiń tę wersję” (nie zapyta, aż do kolejnego ważnego wydania).

Wersja na iPhone'a (strona) aktualizuje się sama przy następnym uruchomieniu z internetem.
