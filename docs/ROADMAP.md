# Plan rozwoju Forge

## Teraz (3.x)
- Animacje dla wszystkich ćwiczeń, które da się sensownie pokazać. Każdy wariant wykonywany inaczej ma własną animację, a nie kopię innej.
- Optymalizacja i porządki w kodzie bez zmiany zachowania aplikacji.

## Wersja 4.0: konta, synchronizacja i rankingi
W trakcie: etap 1 (konta i synchronizacja) jest napisany i przetestowany na atrapie serwera, czeka na podpięcie projektu Supabase.

### Etap 1: konto i synchronizacja
- Logowanie mailem albo przez Google. Konto jest opcjonalne, aplikacja dalej działa w pełni bez niego.
- Synchronizacja danych między telefonami (Android i iPhone).
- Backend: Supabase, darmowy plan. Do aplikacji trafia tylko publiczny klucz anon, a dostęp do danych pilnują reguły RLS. Żadnych tajnych kluczy w repozytorium.
- Rozwiązywanie konfliktów, gdy ten sam trening zmieni się na dwóch urządzeniach.
- RODO: polityka prywatności i przycisk „Usuń konto” razem z danymi.

### Etap 2: znajomi i rankingi (gotowe w 4.0.0)
- Dodawanie znajomych kodem i porównywanie rang, tylko za wzajemną zgodą.
- Ranking w ćwiczeniach, ranga ogólna i regularność.
- Nowy pasek: Postać, Trening, Postęp (Wykresy, Rekordy, Coach), Znajomi, Więcej.
- Ochrona przed nierealnymi wynikami (weryfikacja skoków e1RM).

### Do zrobienia przez właściciela repo
- Założyć projekt na Supabase i podać adres projektu oraz klucz anon.
