# Filtr wulgaryzmów (odłożony)

Przygotowany w 4.12.3, na razie wyłączony. Żeby włączyć:

1. Dodaj do `supabase/friends.sql` (przed `profiles_guard`) funkcję:

```sql
-- 4.12.3: filtr wulgaryzmów po stronie serwera (nick, opis profilu, komentarze, nazwy i opisy treningów).
-- Tekst sprowadzamy do małych liter bez polskich znaków, zamieniamy cyfry udające litery, wycinamy wszystko poza literami
-- i skracamy powtórzenia (kuuurwa -> kurwa), żeby nie dało się filtra obejść kropkami czy zerami.
create or replace function public.bad_text(t text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    regexp_replace(
      regexp_replace(
        translate(lower(t), 'ąćęłńóśźż0134578@$!|', 'acelnoszzoieastbasii'),
        '[^a-z]', '', 'g'),
      '(.)\1+', '\1', 'g')
    ~ '(kurw|chuj|huj|jeb|pierd|pizd|cip[aeyk]|kutas|dziwk|cwel|sukinsyn|fuck|cunt|nigg|fagg|bitch|whore)',
  false);
$$;
revoke all on function public.bad_text(text) from public;
```

2. W `profiles_guard()` zaraz po `new.updated_at := now();`:

```sql
  if public.bad_text(new.nick) or public.bad_text(new.bio) then raise exception 'bad_words' using errcode = 'P0001'; end if;
```

3. W `supabase/feed.sql`:
   - w `posts_guard()` jako pierwszą linię po `begin`:
     `if public.bad_text(new.title) or public.bad_text(new.note) then raise exception 'bad_words' using errcode = 'P0001'; end if;`
   - w `feed_comment()` po sprawdzeniu długości:
     `if public.bad_text(b) then raise exception 'bad_words' using errcode = 'P0001'; end if;`

4. W aplikacji (`src/index.html`):
   - w `sbErr`: `if(/bad_words/.test(m))return 'Bez wulgaryzmów, proszę. Zmień tekst.';`
   - w wysyłaniu komentarza pokaż ten komunikat, gdy błąd zawiera „wulgaryzm”;
   - w `feedPublish` przy takim błędzie toast „Trening nie trafił do znajomych. Nazwa albo opis ma wulgaryzm.”

5. Testy do `test/db`:
   - nick `Kuuurwa1` i opis `j3bać to` odrzucone (`bad_words`);
   - `bad_text('Nigeria')`, `'fagot'`, `'ciotka'`, `'Hubert'`, `'skurcz łydki'` zwracają false (wywołanie jako właściciel, funkcja ma odebrane prawa dla public);
   - post z tytułem `K.u.r.w.a mać` i komentarz `ty chuju` odrzucone.

Jak działa: małe litery, bez polskich znaków, cyfry i znaki udające litery zamienione (0→o, 1→i, 3→e, 4→a, 5→s, 7→t, 8→b, @→a, $→s), usunięte wszystko poza literami, powtórzenia skrócone (kuuurwa → kurwa), potem dopasowanie rdzeni. Celowo bez „nigger”/„fagot” w formie, która łapie „Nigeria” i „fagot” (instrument).
