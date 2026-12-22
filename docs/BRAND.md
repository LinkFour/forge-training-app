# Forge: wygląd i język w skrócie

Pełna księga znaku jest osobną stroną (z przykładami, kolorami i plikami znaku). Tu najważniejsze zasady do pracy w kodzie.

## Kolory
- Tło `#13161c`, powierzchnie `#1a1e26`, `#232834`, `#2c3341`. Tekst `#d6dce8`, przygaszony `#8d98ae`.
- Miedź `#e08a5e` to jedyny kolor akcji. Najwyżej jeden miedziany przycisk na ekran.
- Kolory rang (`TIERS` w `src/index.html`) znaczą tylko rangę. Kolory poziomów (`LVC`, co 5 poziomów) są przygaszone, żeby nie wchodziły w drogę rangom.
- Płomień serii (`FLT`): od 2 tygodni, od 8 tygodni migocze. Jeden płomień, nigdy rząd.

## Pismo
- Forge Display (Barlow Condensed) na tytuły i liczby, Forge Text (Barlow) na resztę. Czcionki są wbudowane, bez Google Fonts.
- Skala `--t1`…`--t10`, bez rozmiarów spoza niej.

## Nagrody
- Karta nagrody na górze ekranu: zawsze 78 px wysokości, ikona 48 px, tytuł w jednej linii. Kolejka z licznikiem „1 z 3”.
- Odznaki: foremny sześciokąt, symbol srebrny, kolor stopnia niesie ramka. Wyzwania miesiąca: Brąz, Srebro, Złoto, Mistrz (40/80/120/160 XP), dużo łatwiejsze od zwykłych odznak.
- Akcenty sezonowe (czapka na logo i sylwetce) tylko w swoim miesiącu.

## Język
- Po polsku, na „ty”, krótko, jak kumpel z siłowni, który się zna. Bez słownictwa z automatu („interakcja”, „sesja treningowa”).
- Bez `·`, `→` i pauz w interfejsie: przecinek, słowa, zwykły myślnik w zakresie (2-3).
- Liczebniki zawsze odmienione (`plN` i `seasU` w kodzie): 2 treningi, 5 treningów.
- Przycisk mówi, co się stanie. Błąd mówi, co się stało i co zrobić.
- Zamiast emotek własne grafiki, tylko tam, gdzie coś znaczą.

## Grafiki
- Pliki WebP w `assets/ui/`. `scripts/build.js` wbudowuje je do aplikacji jako obiekt `UI`.
- Ikony 96-112 px, banery 900 × 300. Bez napisów w obrazkach, tekst dokłada aplikacja.

