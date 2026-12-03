# Testy

| Polecenie | Co sprawdza | Czas |
|---|---|---|
| `npm test` | Budowanie wersji web, Android i iPhone (PWA), składnia, numer wersji, `update.json`, brak kluczy i danych osobistych w repozytorium | kilka sekund |
| `npm run test:browser` | W prawdziwej przeglądarce: e1RM, drabinki rang wszystkich ćwiczeń, ranga partii (XP i różnorodność), ranga postaci, statystyki dla znajomych, import z Hevy, edycja treningu, przeklikanie aplikacji, konto i znajomi na atrapie serwera | ok. 1 minuty |
| `npm run test:all` | Wszystko powyżej | |

Testy w przeglądarce wymagają Chromium z Playwright: `npx playwright install chromium`. Można też wskazać własną przeglądarkę zmienną `CHROMIUM_PATH`.

Na GitHubie oba zestawy uruchamiają się przy każdym PR i przy każdym wypchnięciu na `main` (`.github/workflows/ci.yml`).

Testy nie używają prawdziwego Supabase. Atrapa serwera (`test/mock-supabase.js`) odtwarza logowanie, synchronizację i znajomych w uproszczeniu. Zasady bezpieczeństwa samej bazy sprawdzają osobne testy SQL.
