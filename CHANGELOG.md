# Changelog

Format wg [Keep a Changelog](https://keepachangelog.com/pl/1.1.0/), wersjonowanie [SemVer](https://semver.org/lang/pl/).

## [Unreleased]
### Naprawione
- Wybór pliku przy imporcie CSV i JSON nie ukrywa już plików, które Android oznacza innym typem niż `.csv` / `.json` (np. eksport z Hevy).

## [3.12.0] - 2026-12-01
### Dodane
- Ekran powitalny dla nowego użytkownika (masa ciała, opcjonalny import z Hevy).
- RIR przy seriach (zapis, historia, eksport jako RPE).
- Edycja ćwiczeń w programach treningowych.
- Rekordy: zakładka Barki, filtry po partiach, sortowanie (ranga, ciężar, ostatnio, A–Z).
- Zwijana lista partii na widoku postaci.
- Nowa czcionka (Barlow), wbudowana w aplikację.

### Zmienione
- Okno po zakończonym treningu ma teraz własne tło i nie przepuszcza treści spod spodu.
- Czysta aplikacja startuje bez żadnych danych; usunięto stałe odniesienia do cudzych rekordów na wykresach.

### Bezpieczeństwo
- Podpis APK przeniesiony do GitHub Secrets; w repozytorium nie ma kluczy.

## Wcześniej
Wersje 3.0–3.11 rozwijane były poza repozytorium (rangi, programy, odznaki, zdjęcia, timer, kopie zapasowe, wykresy).
