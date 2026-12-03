# Współpraca

Dziękuję za chęć pomocy.

## Zgłaszanie błędów i pomysłów

Użyj zakładki **Issues** i szablonu. Przy błędzie podaj urządzenie, wersję systemu, wersję Forge (na dole zakładki Więcej) i kroki do powtórzenia. Nie dołączaj kopii zapasowych ani zrzutów z danymi osobistymi.

## Zmiany w kodzie

1. Zrób fork i utwórz gałąź od `main`: `feat/...`, `fix/...`, `docs/...`.
2. Wprowadź zmianę w `src/`. Aplikacja jest jednym plikiem HTML bez frameworka.
3. Uruchom `npm ci && npm run test:all` (szczegóły w [docs/TESTING.md](docs/TESTING.md)). Zmiany w bazie dopisuj do `supabase/*.sql` tak, żeby plik dało się uruchomić wielokrotnie.
4. Sprawdź zmianę na wąskim ekranie (ok. 390 px) w trybie ciemnym i jasnym.
5. Otwórz pull request z opisem po polsku lub angielsku.

## Zasady

- Commity w formie [Conventional Commits](https://www.conventionalcommits.org/): `feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`.
- Teksty w interfejsie po polsku, krótko i konkretnie.
- Ciężar hantli to zawsze suma obu rąk. Ćwiczenia z masą ciała wyświetlamy jako ×MC (+dodany ciężar) i nie wliczamy do e1RM.
- Żadnych sekretów, kluczy, tokenów ani danych osobistych w repozytorium. Dotyczy też historii treningów, kopii zapasowych i zdjęć.
- Bez konta aplikacja nie łączy się z żadnym serwerem. Z kontem łączy się tylko z Supabase, a do sprawdzania aktualizacji z GitHub Pages. Nowe zależności, usługi i zasoby zewnętrzne wymagają uzasadnienia i wpisu w [PRIVACY.md](PRIVACY.md).
- Do aplikacji trafia tylko publiczny klucz Supabase. Nigdy `service_role` ani `sb_secret_…`.
- Zmiany widoczne dla użytkownika dopisuj do [CHANGELOG.md](CHANGELOG.md). Zasady wydawania i powiadamiania o aktualizacjach: [docs/RELEASING.md](docs/RELEASING.md).
