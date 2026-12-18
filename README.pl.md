# Forge

[English](README.md) · **Polski**

Dziennik treningowy na telefon, który zamienia Twoje serie w rangi, rekordy i konkretne podpowiedzi. Działa bez konta i bez internetu, a dane zostają na Twoim urządzeniu. Konto jest opcjonalne: daje synchronizację między telefonami i rankingi ze znajomymi.

## Co potrafi

- **Trening:** serie, ciężary, powtórzenia, typy serii (rozgrzewka, do upadku, dropset), timer przerw z powiadomieniem, kalkulator talerzy, powtórzenie treningu. Przy serii widać, ile brakuje do następnej rangi, a przycisk Mięśnie pokazuje rozkład serii na modelu ciała (ruchy pomocnicze liczą się po połowie). Pasek na dole prowadzi z powrotem do trwającego treningu z każdej zakładki.
- **Rangi:** 10 poziomów (od Żelaza do Legendy) dla ponad 200 ćwiczeń, liczonych z szacowanego 1RM względem masy ciała (normy Strength Level). Wersja na stos i na talerze tej samej maszyny dzieli jedną rangę. Ranga partii działa jak punkty doświadczenia: każde ćwiczenie dokłada punkty, a różne ruchy na dobrym poziomie podnoszą ją najbardziej.
- **Nawigacja:** cztery zakładki: Postać, Trening, Ćwiczenia (z podzakładkami Ćwiczenia, Wykresy i Plan) i Znajomi. Ustawienia są pod zębatką na Postaci.
- **Ćwiczenia:** biblioteka ponad 200 ćwiczeń z animacjami, sortowanie po randze, filtry po grupach i partiach, historia ćwiczenia. Wyszukiwarka zna też nazwy angielskie i potoczne (z MoveKit). Przy ćwiczeniu widać, którą część mięśnia akcentuje najbardziej (np. górna klatka, długa głowa tricepsa), na podstawie badań, a notatka przypięta do ćwiczenia (np. „siedzisko na 4”) pokazuje się w każdym treningu.
- **Postać:** model ciała z gotowością partii, objętością i rangami, poziom z XP w kolorze poziomu, karta tygodnia z celem i płomieniem serii, odznaki i wyzwanie miesiąca.
- **Po treningu:** podsumowanie na kilku stronach: XP i poziom, rekordy, nowe rangi z ikonami, mięśnie, które pracowały, i postęp w ćwiczeniach. Grafiki do udostępnienia.
- **Plan i podpowiedzi trenera (opcjonalnie):** gotowe cykle (FBW 3×, PPL 3×, Góra/Dół 4×) z progresją i tygodniem deload, podpowiedzi z objętości i plateau. Domyślnie ukryte, włącza się w Ustawieniach.
- **Znajomi (z kontem):** zaproszenia kodem, ranking w ćwiczeniach, porównanie rang, aktywność z reakcjami i komentarzami, status „na siłowni” na żywo z dopingiem. Na Androidzie powiadomienia o zaproszeniach, komentarzach, reakcjach i dopingu także przy zamkniętej aplikacji. Statystyki widać tylko przy wzajemnej zgodzie, bez masy ciała, pomiarów i historii. Baza pilnuje uczciwości rankingu.
- **Konto (opcjonalne):** synchronizacja między telefonami. Usunięcie konta w aplikacji albo na stronie `usun-konto.html`, z opisem, co znika.
- **Historia:** edycja zapisanych treningów (serie, ćwiczenia, data) i zamiana ćwiczenia, gdy pomyliła się maszyna.
- **Aktualizacje:** aplikacja na Androidzie podpowiada tylko ważne aktualizacje (zasady w [docs/RELEASING.md](docs/RELEASING.md)).
- **Dane:** import z Hevy i Strong (CSV), eksport do CSV, kopia zapasowa JSON, cofanie usunięć.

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

1. Wejdź w **Actions, Build APK, Run workflow** (wersja debug) (plik w Artifacts). Podpisane wydanie powstaje samo po podbiciu wersji w `package.json` na `main`.
2. Pobierz plik APK z artefaktów lub z zakładki **Releases**.
3. Zainstaluj na telefonie (Android poprosi o zgodę na instalację spoza sklepu).

Aktualizacje podpisane tym samym kluczem instalują się na istniejącą wersję i zachowują dane.

## iPhone i przeglądarka

Aplikacja webowa jest pod adresem https://linkfour.github.io/forge-training-app/ i działa także bez internetu.

Na iPhonie otwórz ją w Safari, dotknij **Udostępnij**, a potem **Do ekranu początkowego**. Forge uruchomi się jak zwykła aplikacja, na pełnym ekranie. Bez konta dane są zapisane tylko na tym telefonie, więc warto założyć konto albo co jakiś czas pobrać kopię (Ustawienia, Kopia zapasowa i import).

Ograniczenie iOS: gdy ekran jest zablokowany, powiadomienie o końcu przerwy może nie przyjść. Minutnik nadal liczy czas poprawnie po powrocie do aplikacji.

Budowanie lokalnie: `npm run build:pwa` tworzy folder `site/`.

## Prywatność

Forge nie ma reklam ani analityki. Bez konta nic nie opuszcza telefonu. Z kontem dane są w bazie w UE i widzi je tylko właściciel, a znajomi widzą wyłącznie rangi, i to tylko za wzajemną zgodą. Szczegóły: [PRIVACY.md](PRIVACY.md).

## Dokumentacja

- [docs/BRAND.md](docs/BRAND.md): kolory, pismo, nagrody, język i grafiki w skrócie.
- [docs/push.md](docs/push.md): powiadomienia push (Firebase).
- [docs/ROADMAP.md](docs/ROADMAP.md): plan rozwoju.

## Współpraca

Zgłoszenia i pull requesty są mile widziane. Zasady: [CONTRIBUTING.md](CONTRIBUTING.md). Luki bezpieczeństwa: [SECURITY.md](SECURITY.md).

## Licencja

[MIT](LICENSE). Czcionki Barlow na licencji SIL OFL, szczegóły w [THIRD_PARTY.md](THIRD_PARTY.md).

Normy rang pochodzą z publicznie dostępnych zestawień (Strength Level, ExRx) i są orientacyjne. Forge nie jest z nimi powiązany. To narzędzie do śledzenia treningów, a nie porada medyczna.
