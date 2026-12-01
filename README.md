# Forge

Dziennik treningowy na telefon, który zamienia Twoje serie w rangi, rekordy i konkretne podpowiedzi. Działa bez konta i bez internetu, a dane zostają na Twoim urządzeniu.

*English: Forge is a mobile-first gym tracker with strength ranks, PR tracking and a research-based coach. Single-file web app, packaged as an Android APK with Capacitor. UI language: Polish.*

## Co potrafi

- **Trening:** serie, ciężary, powtórzenia, RIR, typy serii (rozgrzewka, do upadku, dropset), timer przerw z powiadomieniem, kalkulator talerzy, powtórzenie ostatniego treningu.
- **Rangi:** 10 poziomów (od Żelaza do Legendy) liczonych z szacowanego 1RM względem masy ciała, osobno dla każdej partii mięśniowej.
- **Rekordy:** biblioteka ponad 180 ćwiczeń, sortowanie po randze, filtry po grupach i partiach, historia ćwiczenia.
- **Postać:** model ciała z gotowością partii, objętością i rangami.
- **Coach:** podpowiedzi z objętości, częstotliwości i plateau, plan na tydzień.
- **Programy:** gotowe cykle (FBW 3×, PPL 3×, Góra/Dół 4×) z progresją i tygodniem deload, edytowalne.
- **Postęp:** wykresy z przewijaniem, kalendarz, serie, odznaki, zdjęcia sylwetki.
- **Dane:** import z Hevy (CSV), eksport do CSV, kopia zapasowa JSON, cofanie usunięć.

Zasady liczenia: ciężar hantli to suma obu rąk; ćwiczenia z masą ciała są liczone jako ×masa ciała (z dociążeniem) i nie wchodzą do e1RM.

## Uruchomienie

Wymagany jest Node.js 20 lub nowszy.

```bash
npm ci
npm run build      # dist/index.html: jeden samodzielny plik, otwórz w przeglądarce
npm test           # test dymny: składanie, składnia, brak sekretów i danych osobistych
```

Aplikacja jest jednym plikiem HTML. Źródło leży w `src/`, a `scripts/build.js` wbudowuje czcionki i dane pomocnicze.

## Android (APK)

APK budowany jest w GitHub Actions z użyciem [Capacitor](https://capacitorjs.com/). Szczegóły podpisywania i sekretów: [docs/SIGNING.md](docs/SIGNING.md).

1. Wejdź w **Actions → Build APK → Run workflow** (wersja debug) albo wypchnij tag `v*`, np. `v3.12.0` (podpisane wydanie).
2. Pobierz plik APK z artefaktów lub z zakładki **Releases**.
3. Zainstaluj na telefonie (Android poprosi o zgodę na instalację spoza sklepu).

Aktualizacje podpisane tym samym kluczem instalują się na istniejącą wersję i zachowują dane.

## Prywatność

Forge nie zbiera danych, nie ma analityki i nie wysyła niczego na serwery. Szczegóły: [PRIVACY.md](PRIVACY.md).

## Współpraca

Zgłoszenia i pull requesty są mile widziane. Zasady: [CONTRIBUTING.md](CONTRIBUTING.md). Luki bezpieczeństwa: [SECURITY.md](SECURITY.md).

## Licencja

[MIT](LICENSE). Czcionki Barlow na licencji SIL OFL, szczegóły w [THIRD_PARTY.md](THIRD_PARTY.md).

Normy rang pochodzą z publicznie dostępnych zestawień (Strength Level, ExRx) i są orientacyjne. Forge nie jest z nimi powiązany. To narzędzie do śledzenia treningów, a nie porada medyczna.
