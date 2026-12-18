# Komponenty zewnętrzne

| Komponent | Licencja | Użycie |
|---|---|---|
| [Barlow i Barlow Condensed](https://github.com/jpt/barlow) | SIL Open Font License 1.1 (`src/fonts/OFL.txt`) | czcionki interfejsu, wbudowane jako WOFF2 |
| [Playwright](https://playwright.dev/) | Apache-2.0 | tylko testy automatyczne, nie trafia do aplikacji |
| [Capacitor](https://capacitorjs.com/) (`@capacitor/core`, `android`, `local-notifications`, `cli`, `assets`) | MIT | pakowanie aplikacji do APK, powiadomienia |

Normy rang są wyliczane z publicznie dostępnych zestawień wyników (Strength Level, ExRx) i mają charakter orientacyjny. Nazwy tych serwisów służą wyłącznie wskazaniu źródła, a Forge nie jest z nimi powiązany.

## Usługi

| Usługa | Do czego | Kiedy |
|---|---|---|
| [Supabase](https://supabase.com/) (region UE, Frankfurt) | konta, synchronizacja, znajomi i rankingi | tylko po zalogowaniu |
| [GitHub Pages](https://pages.github.com/) | wersja na iPhone'a i przeglądarkę, plik `update.json` | przy otwieraniu strony i sprawdzaniu aktualizacji |
| [MoveKit exercise database](https://github.com/movekit-dev/exercise-database) | CC BY 4.0 (dane w `data/`) | inne nazwy ćwiczeń po polsku i angielsku w wyszukiwarce (`src/syn.json`); w aplikacji podpis w Ustawieniach. Exercise data by MoveKit, licensed under CC BY 4.0. |
| GitHub Releases | pliki APK do pobrania | przy aktualizacji na Androidzie |
