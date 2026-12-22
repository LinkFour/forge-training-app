# Prywatność w Forge

Ostatnia aktualizacja: grudzień 2026 (wersja 4.13).

Forge działa w pełni bez konta. Bez logowania wszystkie dane zostają wyłącznie na Twoim telefonie. Nie ma reklam, analityki ani śledzenia.

## Bez konta
- Treningi, pomiary ciała, ustawienia i zdjęcia sylwetki są zapisane **tylko w pamięci aplikacji** na Twoim urządzeniu.
- Kopie zapasowe i eksporty (JSON, CSV) tworzysz sam i sam decydujesz, gdzie je zapisać.
- Odinstalowanie aplikacji usuwa jej dane z urządzenia, jeśli wcześniej nie zrobisz kopii.

## Z kontem (opcjonalnie)
Konto służy tylko do tego, żeby treningi były na każdym telefonie, na którym się zalogujesz, i nie zginęły przy zmianie sprzętu. Zapisujemy:
- adres e-mail i hasło (hasło przechowuje Supabase w postaci zaszyfrowanej, nikt go nie widzi),
- dane z aplikacji: treningi, serie, pomiary ciała, ustawienia, własne ćwiczenia i plany.

Zdjęcia sylwetki **nie** są wysyłane, zostają na telefonie.

## Znajomi i rankingi (opcjonalnie)
Zakładka Znajomi wymaga konta i jest dobrowolna. Po dołączeniu zapisujemy nick i losowy kod do zapraszania. Statystyki wysyłamy tylko, jeśli zgodzisz się je pokazywać:
- ranga ogólna i rangi partii, poziom,
- rangi i szacowany 1RM w ćwiczeniach z rangą,
- średnia liczba treningów w tygodniu.

Nigdy nie pokazujemy znajomym e-maila, masy ciała, pomiarów, zdjęć, notatek ani historii treningów. Znajomego dodasz jego kodem albo z listy „Możesz znać”, a druga osoba musi przyjąć zaproszenie. Lista „Możesz znać” pokazuje osoby z Twoich ekip oraz znajomych znajomych, tych drugich tylko wtedy, gdy obie strony mają włączone podpowiedzi. Włączają się przy pierwszym wejściu do Znajomych, o czym mówi informacja na ekranie, a wyłączysz je od razu tam albo później w Ustawieniach Znajomych. Widać nick, zdjęcie profilowe, poziom, serię tygodni i liczbę wspólnych znajomych. Statystyki znajomego widać wyłącznie wtedy, gdy obie osoby mają włączone udostępnianie. Po wyłączeniu zgody statystyki są od razu usuwane z serwera.

Nick jest unikalny. Żeby rankingi były uczciwe, baza sama sprawdza statystyki: odrzuca dane w złym formacie lub poza realnym zakresem, a nagłe, nierealne skoki wyników trafiają do rankingu dopiero po kilku dniach.

## Aktywność (treningi u znajomych)
Jeśli dołączysz do Znajomych, po zakończeniu treningu publikujemy jego podsumowanie: nazwę, czas trwania, liczbę serii, objętość, najlepszą serię w każdym ćwiczeniu i nowe rekordy. Domyślnie widzą je tylko zaakceptowani znajomi. W ustawieniach Znajomych możesz zmienić to na „Tylko ja”, a przy każdym poście zmienić widoczność albo go usunąć. Nie ma postów publicznych.

Opis do treningu dodajesz sam. Zdjęcie do treningu jest prywatne i zostaje na telefonie, dopóki nie wybierzesz, że mają je widzieć znajomi. Wtedy trafia do zamkniętego folderu na serwerze i otworzą je tylko znajomi, którzy widzą post. Reakcje i komentarze widzi autor posta i jego znajomi, którzy widzą post. Po usunięciu ze znajomych przestajecie widzieć swoje posty. Usunięcie posta lub konta usuwa też reakcje i komentarze.

## Zgłaszanie i blokowanie osób
Zgłoszony post, komentarz albo wiadomość od razu znika u Ciebie. Zapisujemy, kto zgłosił, powód i kopię tekstu z chwili zgłoszenia, żeby dało się je sprawdzić. Autor nie widzi, kto zgłosił. Zablokowana osoba znika z Twoich znajomych, postów, komentarzy i wiadomości i nie dostaje o tym informacji. Blokadę cofniesz w Ustawieniach Znajomych.

## Teraz na siłowni i doping
Jeśli masz włączone udostępnianie w Znajomych, w trakcie treningu znajomi widzą, że ćwiczysz: nazwę treningu, bieżące ćwiczenie i numer serii. Mogą Cię wtedy dopingować. Status znika po zapisaniu treningu, po jego przerwaniu albo po godzinie bez nowej serii. Nie zapisujemy z niego historii.

## Powiadomienia od znajomych (Android, opcjonalnie)
Gdy włączysz je w Ustawieniach, telefon dostaje od Google (Firebase Cloud Messaging) losowy identyfikator do powiadomień. Zapisujemy go przy Twoim koncie razem z wybranymi rodzajami powiadomień. Treść powiadomienia (np. „Kuba skomentował Twój trening” i początek komentarza) przechodzi przez serwery Google, żeby trafić na telefon. Nie wysyłamy tam treningów, e-maila ani innych danych. Wyłączenie powiadomień, wylogowanie albo usunięcie konta kasuje identyfikator z naszej bazy.

## Kiedy aplikacja łączy się z internetem
- **Konto i znajomi:** tylko po zalogowaniu, z serwerem Supabase (region UE, Frankfurt).
- **Powiadomienia od znajomych:** tylko jeśli je włączysz, z usługą Firebase Cloud Messaging (Google).
- **Sprawdzanie aktualizacji (Android):** przy uruchomieniu aplikacja pobiera mały plik `update.json` z GitHub Pages. Nie wysyła przy tym żadnych Twoich danych.
- **Wersja na iPhone'a i przeglądarkę:** strona jest pobierana z GitHub Pages, potem działa także bez internetu.

Czcionki, animacje i normy rang są wbudowane w aplikację. Nie korzystamy z zewnętrznych usług analitycznych ani reklamowych.

## Gdzie są dane i kto ma do nich dostęp
W bazie Supabase w regionie Unii Europejskiej (Frankfurt). Dostęp do danych ma tylko właściciel konta, pilnują tego reguły bezpieczeństwa w samej bazie (Row Level Security). Nie sprzedajemy, nie udostępniamy i nie analizujemy danych w celach reklamowych.

## Usunięcie konta
W aplikacji: Ustawienia (zębatka na Postaci), sekcja Konto Forge, przycisk **Usuń konto i dane z chmury**. Bez aplikacji: na stronie https://linkfour.github.io/forge-training-app/usun-konto.html po zalogowaniu. W obu miejscach widać, co zostanie usunięte, i trzeba to potwierdzić.

Konto, profil w Znajomych, znajomości, posty, reakcje, komentarze, zdjęcie profilowe, identyfikatory powiadomień i wszystkie dane w chmurze są kasowane od razu i bezpowrotnie. Dane na telefonie zostają, dopóki sam ich nie usuniesz.

## Zgłaszanie problemów
Aplikacja zapamiętuje w telefonie treść ostatnich 5 błędów (komunikat i miejsce w kodzie, bez danych treningowych). Trafiają one do zgłoszenia tylko wtedy, gdy sam je wyślesz przyciskiem **Zgłoś problem** w Ustawieniach, i przed wysłaniem widzisz dokładnie, co zostanie dołączone.

## Zgoda na powiadomienia
Zgoda Androida na powiadomienia służy sygnałowi końca przerwy między seriami oraz, jeśli je włączysz, powiadomieniom od znajomych.

## Kontakt
Przez zgłoszenie (Issue) w repozytorium: https://github.com/LinkFour/forge-training-app/issues
