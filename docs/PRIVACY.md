# Prywatność w Forge

Forge działa w pełni bez konta. Bez logowania wszystkie dane zostają wyłącznie na Twoim telefonie.

## Co zapisujemy, gdy założysz konto
- Adres e-mail i hasło (hasło jest przechowywane w postaci zaszyfrowanej przez Supabase, nikt go nie widzi).
- Dane z aplikacji: treningi, serie, pomiary ciała, ustawienia, własne ćwiczenia i plany.

Zdjęcia sylwetki **nie** są wysyłane, zostają na telefonie.

## Znajomi i rankingi
Zakładka Znajomi jest dobrowolna. Po dołączeniu zapisujemy nick i losowy kod do zapraszania. Statystyki wysyłamy tylko, jeśli zgodzisz się je pokazywać:
- ranga ogólna i rangi partii, poziom,
- rangi i szacowany 1RM w ćwiczeniach rankingowych,
- średnia liczba treningów w tygodniu.

Nigdy nie pokazujemy znajomym e-maila, masy ciała, pomiarów, zdjęć, notatek ani historii treningów. Znajomego można dodać tylko jego kodem i musi on przyjąć zaproszenie. Statystyki znajomego widać wyłącznie wtedy, gdy obie osoby mają włączone udostępnianie. Po wyłączeniu zgody statystyki są od razu usuwane z serwera.

Nick jest unikalny. Żeby rankingi były uczciwe, baza sama sprawdza statystyki: odrzuca dane w złym formacie lub poza realnym zakresem, a nagłe, nierealne skoki wyników trafiają do rankingu dopiero po kilku dniach.

## Gdzie są dane
W bazie Supabase w regionie Unii Europejskiej (Frankfurt). Dostęp do danych ma tylko właściciel konta, pilnują tego reguły bezpieczeństwa w bazie (Row Level Security).

## Po co
Tylko po to, żeby Twoje treningi były na każdym telefonie, na którym się zalogujesz, i nie zginęły przy zmianie sprzętu. Nie sprzedajemy, nie udostępniamy i nie analizujemy danych w celach reklamowych.

## Usunięcie konta
W aplikacji: **Więcej → Konto → Usuń konto i dane z chmury**. Konto i wszystkie dane w chmurze są kasowane od razu i bezpowrotnie. Dane na telefonie zostają, dopóki sam ich nie usuniesz.

## Kontakt
Przez zgłoszenie (Issue) w repozytorium: https://github.com/LinkFour/forge-training-app/issues
