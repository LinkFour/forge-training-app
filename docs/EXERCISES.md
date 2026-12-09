# Nazwy ćwiczeń i synonimy

## Zasada nazewnictwa
**Ruch + wariant (sprzęt)**, po polsku, od wielkiej litery tylko pierwsze słowo.

- Ruch na początku, żeby lista układała się alfabetycznie w grupy: „Wyciskanie…”, „Wiosłowanie…”, „Ściąganie…”.
- Wariant (ławka, chwyt, pozycja) zaraz po ruchu: „Wyciskanie na ławce skośnej”, „Ściąganie drążka szerokim nachwytem”.
- Sprzęt zawsze w nawiasie na końcu: sztanga, hantle (dwie), hantla (jedna), wyciąg, maszyna, maszyna na talerze, suwnica Smitha, kettlebell, talerz, sztanga łamana, trap bar, TRX. Bez nawiasu, gdy ćwiczenie jest z masą ciała.
- Jednorącz i jednonóż dopisujemy w nazwie ruchu.
- Angielska nazwa tylko wtedy, gdy w polskich siłowniach używa się właśnie jej (hip thrust, face pull, hack squat, pallof press). Polskie opisy trafiają wtedy do synonimów.

## Synonimy (`src/syn.json`)
Dla każdego ćwiczenia lista słów, po których ma się znaleźć: potoczne nazwy i slang (klata, allahy, bułgary, młotki), skróty (OHP, RDL, BP), angielskie nazwy i nazwy z Hevy. Wyszukiwarka ignoruje wielkość liter i polskie znaki, a do tego zna potoczne nazwy partii (klata, bicek, kaptury, dwugłowe).

Nazwy z Hevy z synonimów trafiają też do `src/alias.json`, dzięki czemu import CSV rozpoznaje je jako nasze ćwiczenia.

## Dodając ćwiczenie
1. `L('id','Nazwa według zasady','Nazwa w Hevy', …)` w `src/index.html`.
2. Wpis w `src/syn.json` (co najmniej 3 synonimy).
3. Ranga (`CLSMAP`) i animacja (`ANIM`). Test `calc.test.js` sprawdza, że każde ćwiczenie ma poprawną drabinkę rang.

## Bez rang (wyjątki)
Rangę ma prawie każde ćwiczenie. Wyjątki oznaczamy `nr:1` i opisem w `mt`:
- cardio (bieżnia, rower, orbitrek, wioślarz, schody, skakanka): wpis czasu w minutach (`u:'min'`), bez wpływu na partie,
- szyja: nie ma jej wśród partii, bo zmiana listy partii wymaga zmian w bazie (statystyki znajomych).

Animacje złożonych ruchów (thruster, zarzut, burpees, TGU) składa się z klatek kluczowych: `KF(klatki, t)` i `FIG(poza)`.
