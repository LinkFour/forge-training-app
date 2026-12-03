# Bezpieczeństwo

## Zgłaszanie luk

Jeśli znajdziesz lukę (np. dostęp do cudzych danych, obejście zgody w Znajomych, oszukiwanie rankingu, wstrzyknięcie kodu przez import CSV albo nick), nie zakładaj publicznego zgłoszenia. Skorzystaj z zakładki **Security → Report a vulnerability** w tym repozytorium. Odpowiem w ciągu kilku dni.

## Obsługiwane wersje

Poprawki trafiają do najnowszej wersji wydania. Aplikacja na Androidzie sama podpowiada aktualizacje oznaczone jako ważne.

## Jak chronione są dane

- **Bez konta** dane nie opuszczają telefonu.
- **Konto i znajomi** działają na Supabase. W aplikacji jest tylko publiczny klucz (`sb_publishable_…`), który z założenia jest jawny. Dostęp do danych pilnują reguły Row Level Security w bazie: każdy widzi i zmienia wyłącznie swoje dane.
- Znajomi i rankingi działają przez funkcje w bazie (`supabase/friends.sql`): tylko zapytania z parametrami, sprawdzanie kształtu i zakresów statystyk, kod znajomego nadawany przez bazę, limit prób dodania znajomego, limit częstotliwości zmian i wstrzymywanie nierealnych skoków wyników.
- Teksty od innych osób (np. nicki) są zawsze wyświetlane jako tekst, nigdy jako kod.

## Sekrety

Repozytorium nie zawiera i nie może zawierać kluczy podpisu, haseł ani tajnych kluczy Supabase (`service_role`, `sb_secret_…`). Klucz do podpisywania APK jest przechowywany wyłącznie w GitHub Secrets, zob. [docs/SIGNING.md](docs/SIGNING.md). Test `npm test` pilnuje, żeby nic takiego nie trafiło do repozytorium. Jeśli zauważysz w historii cokolwiek, co wygląda na sekret, zgłoś to opisaną drogą.
