# Testy

| Polecenie | Co sprawdza | Czas |
|---|---|---|
| `npm test` | Budowanie wersji web, Android i iPhone (PWA), składnia, numer wersji, `update.json`, brak kluczy i danych osobistych w repozytorium | kilka sekund |
| `npm run test:browser` | W prawdziwej przeglądarce: e1RM, drabinki rang wszystkich ćwiczeń, ranga partii (XP i różnorodność), ranga postaci, statystyki dla znajomych, import z Hevy, edycja treningu, przeklikanie aplikacji, konto i znajomi na atrapie serwera | ok. 1 minuty |
| `npm run test:db` | Na czystym PostgreSQL: oba pliki `supabase/*.sql` (każdy dwa razy) i ponad 50 prób obejścia: cudze dane, podmiana kodu, wstrzyknięcia SQL i HTML, zła forma statystyk, wzajemna zgoda, anti-cheat, limity, aktywność (posty, reakcje, komentarze, zdjęcia), usuwanie konta, dostęp bez logowania | kilka sekund |
| `npm run test:all` | `npm test` i testy w przeglądarce | |

Testy w przeglądarce wymagają Chromium z Playwright: `npx playwright install chromium`. Można też wskazać własną przeglądarkę zmienną `CHROMIUM_PATH`.

Na GitHubie wszystkie trzy zestawy uruchamiają się przy każdym PR i przy każdym wypchnięciu na `main` (`.github/workflows/ci.yml`).

Testy nie używają prawdziwego Supabase. Atrapa serwera (`test/mock-supabase.js`) odtwarza logowanie, synchronizację i znajomych w uproszczeniu. Zasady bezpieczeństwa samej bazy sprawdzają testy SQL (`test/db/`). Lokalnie potrzebują PostgreSQL i zmiennych `PGHOST`, `PGUSER`, `PGPASSWORD`. Na GitHubie baza startuje sama.
