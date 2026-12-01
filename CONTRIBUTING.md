# Współpraca

Dziękuję za chęć pomocy.

## Zgłaszanie błędów i pomysłów

Użyj zakładki **Issues** i szablonu. Przy błędzie podaj urządzenie, wersję Androida i kroki do powtórzenia. Nie dołączaj kopii zapasowych ani zrzutów z danymi osobistymi.

## Zmiany w kodzie

1. Zrób fork i utwórz gałąź od `main`: `feat/...`, `fix/...`, `docs/...`.
2. Wprowadź zmianę w `src/`. Aplikacja jest jednym plikiem HTML bez frameworka.
3. Uruchom `npm ci && npm test`.
4. Sprawdź zmianę na wąskim ekranie (ok. 390 px) w trybie ciemnym i jasnym.
5. Otwórz pull request z opisem po polsku lub angielsku.

## Zasady

- Commity w formie [Conventional Commits](https://www.conventionalcommits.org/): `feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`.
- Teksty w interfejsie po polsku, krótko i konkretnie.
- Ciężar hantli to zawsze suma obu rąk. Ćwiczenia z masą ciała wyświetlamy jako ×MC (+dodany ciężar) i nie wliczamy do e1RM.
- Żadnych sekretów, kluczy, tokenów ani danych osobistych w repozytorium. Dotyczy też historii treningów, kopii zapasowych i zdjęć.
- Aplikacja nie łączy się z zewnętrznymi serwerami. Nowe zależności i zasoby zewnętrzne wymagają uzasadnienia.
- Zmiany widoczne dla użytkownika dopisuj do [CHANGELOG.md](CHANGELOG.md).
