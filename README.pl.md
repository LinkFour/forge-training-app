# Forge

[English](README.md) · **Polski**

Dziennik treningowy na telefon, który zamienia Twoje serie w rangi, rekordy i konkretne podpowiedzi. Działa bez konta i bez internetu, a dane zostają na Twoim urządzeniu. Konto jest opcjonalne: daje synchronizację między telefonami i rankingi ze znajomymi.

## Co potrafi

- **Trening:** serie, ciężary, powtórzenia, RIR, typy serii (rozgrzewka, do upadku, dropset), timer przerw z powiadomieniem, kalkulator talerzy, powtórzenie ostatniego treningu.
- **Rangi:** 10 poziomów (od Żelaza do Legendy) dla wszystkich ponad 200 ćwiczeń, liczonych z szacowanego 1RM względem masy ciała (normy Strength Level). Ranga partii działa jak punkty doświadczenia: każde ćwiczenie dokłada punkty, a różne ruchy na dobrym poziomie podnoszą ją najbardziej.
- **Nawigacja:** pięć zakładek: Postać, Trening, Postęp (z podzakładkami Wykresy, Rekordy i Coach), Znajomi, Więcej.
- **Rekordy** (w zakładce Postęp): biblioteka ponad 200 ćwiczeń z animacjami, sortowanie po randze, filtry po grupach i partiach, historia ćwiczenia.
- **Postać:** model ciała z gotowością partii, objętością i rangami, karta „Ten tydzień” z celem i kalendarzem.
- **Coach** (w zakładce Postęp): podpowiedzi z objętości, częstotliwości i plateau, plan na tydzień.
- **Programy:** gotowe cykle (FBW 3×, PPL 3×, Góra/Dół 4×) z progresją i tygodniem deload, edytowalne.
- **Postęp:** liczniki treningów i rekordów, wykresy z przewijaniem, serie, odznaki, zdjęcia sylwetki.
- **Znajomi (z kontem):** zaproszenia kodem, ranking w ćwiczeniach i porównanie rang. Statystyki widać tylko przy wzajemnej zgodzie, bez masy ciała, pomiarów i historii. Unikalne nicki, a baza pilnuje uczciwości: sprawdza dane i wstrzymuje nierealne skoki wyników.
- **Konto (opcjonalne):** synchronizacja między telefonami.
- **Historia:** edycja zapisanych treningów (serie, ćwiczenia, data).
- **Aktualizacje:** aplikacja na Androidzie podpowiada tylko ważne aktualizacje (zasady w [docs/RELEASING.md](docs/RELEASING.md)).
- **Dane:** import z Hevy (CSV), eksport do CSV, kopia zapasowa JSON, cofanie usunięć.

Zasady liczenia: ciężar hantli to suma obu rąk; ćwiczenia z masą ciała są liczone jako ×masa ciała (z dociążeniem) i nie wchodzą do e1RM.

## Uruchomienie

Wymagany jest Node.js 20 lub nowszy.

```bash
npm ci
npm run build      # dist/index.html: jeden samodzielny plik, otwórz w przeglądarce
npm test           # szybki test: budowanie wszystkich wersji, składnia, brak sekretów i danych osobistych
npm run test:browser  # testy w przeglądarce: rangi, przeklikanie, konto i znajomi (docs/TESTING.md)
```

Aplikacja jest jednym plikiem HTML. Źródło leży w `src/`, a `scripts/build.js` wbudowuje czcionki i dane pomocnicze.

## Android (APK)

APK budowany jest w GitHub Actions z użyciem [Capacitor](https://capacitorjs.com/). Szczegóły podpisywania i sekretów: [docs/SIGNING.md](docs/SIGNING.md) (po polsku).

1. Wejdź w **Actions → Build APK → Run workflow** (wersja debug) (plik w Artifacts). Podpisane wydanie powstaje samo po podbiciu wersji w `package.json` na `main`.
2. Pobierz plik APK z artefaktów lub z zakładki **Releases**.
3. Zainstaluj na telefonie (Android poprosi o zgodę na instalację spoza sklepu).

Aktualizacje podpisane tym samym kluczem instalują się na istniejącą wersję i zachowują dane.

## iPhone i przeglądarka

Aplikacja webowa jest pod adresem https://linkfour.github.io/forge-training-app/ i działa także bez internetu.

Na iPhonie otwórz ją w Safari, dotknij **Udostępnij**, a potem **Do ekranu początkowego**. Forge uruchomi się jak zwykła aplikacja, na pełnym ekranie. Bez konta dane są zapisane tylko na tym telefonie, więc warto założyć konto albo co jakiś czas pobrać kopię (Więcej → Kopia zapasowa i import).

Ograniczenie iOS: gdy ekran jest zablokowany, powiadomienie o końcu przerwy może nie przyjść. Minutnik nadal liczy czas poprawnie po powrocie do aplikacji.

Budowanie lokalnie: `npm run build:pwa` tworzy folder `site/`.

## Prywatność

Forge nie ma reklam ani analityki. Bez konta nic nie opuszcza telefonu. Z kontem dane są w bazie w UE i widzi je tylko właściciel, a znajomi widzą wyłącznie rangi, i to tylko za wzajemną zgodą. Szczegóły: [PRIVACY.md](PRIVACY.md).

## Współpraca

Zgłoszenia i pull requesty są mile widziane. Zasady: [CONTRIBUTING.md](CONTRIBUTING.md). Luki bezpieczeństwa: [SECURITY.md](SECURITY.md).

## Licencja

[MIT](LICENSE). Czcionki Barlow na licencji SIL OFL, szczegóły w [THIRD_PARTY.md](THIRD_PARTY.md).

Normy rang pochodzą z publicznie dostępnych zestawień (Strength Level, ExRx) i są orientacyjne. Forge nie jest z nimi powiązany. To narzędzie do śledzenia treningów, a nie porada medyczna.
