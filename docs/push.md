# Powiadomienia push (Android, Firebase)

Powiadomienia przy zamkniętej aplikacji: zaproszenie, przyjęte zaproszenie, komentarz lub odpowiedź, reakcja (najwyżej jedna na trening co 10 minut) i doping. Każdy rodzaj można wyłączyć w Ustawieniach, sekcja „Powiadomienia od znajomych”.

Firebase Cloud Messaging jest darmowe (plan Spark, bez karty). Żaden klucz nie trafia do repozytorium.

## Jak to działa

1. Telefon po włączeniu powiadomień dostaje token FCM i zapisuje go przez `rpc/push_reg` (tabela `push_devices`, niedostępna dla klientów).
2. Wyzwalacze w bazie (`supabase/push.sql`) przy zdarzeniu wołają `push_send`, a ta przez `pg_net` prosi funkcję brzegową `push`.
3. Funkcja brzegowa (`supabase/functions/push/index.ts`) podpisuje się kontem usługi Firebase i wysyła powiadomienie. Martwe tokeny usuwa.

Bez sekretów wszystko działa jak wcześniej, tylko bez powiadomień.

## Konfiguracja (raz)

1. Firebase: projekt, aplikacja Android o nazwie pakietu dokładnie `pl.forge.trening`, pobrany `google-services.json`. Jeśli plik nie ma tej aplikacji, CI zbuduje APK bez powiadomień i pokaże ostrzeżenie (wydanie się nie wywróci).
2. GitHub, Settings, Secrets and variables, Actions: sekret `GOOGLE_SERVICES_JSON` z całą zawartością pliku.
3. Firebase, Ustawienia projektu, Konta usługi, „Wygeneruj nowy klucz prywatny”. Supabase, Edge Functions, Secrets: `FCM_SERVICE_ACCOUNT` z całą zawartością tego pliku JSON.
4. Wymyśl długie losowe hasło. Supabase, Edge Functions, Secrets: `PUSH_HOOK_SECRET` z tym hasłem. W SQL Editor:
   `select vault.create_secret('TO_SAMO_HASLO', 'push_hook_secret');`
5. Supabase, Database, Extensions: włącz `pg_net`. Potem uruchom `supabase/push.sql`.
6. Supabase, Edge Functions, „Deploy a new function”, nazwa `push`, wklej `supabase/functions/push/index.ts`. Wyłącz „Verify JWT” (funkcję chroni hasło z kroku 4).
7. Nowy APK z CI ma już Firebase. Włącz powiadomienia w Ustawieniach albo na karcie w zakładce Znajomi.

## Sprawdzenie

W SQL Editor: `select * from net._http_response order by created desc limit 5;` pokazuje odpowiedzi funkcji (`{"sent":1}` to sukces). Logi funkcji: Edge Functions, push, Logs.

## iPhone

PWA na iOS mogłaby dostać Web Push (VAPID). Na razie tylko Android.
