// Forge: funkcja brzegowa „push”. Wysyła powiadomienia przez Firebase Cloud Messaging (HTTP v1).
// Woła ją tylko baza (push.sql, przez pg_net) ze wspólnym hasłem w nagłówku x-forge-hook.
//
// Sekrety (Supabase → Edge Functions → Secrets), nigdy w repo:
//   FCM_SERVICE_ACCOUNT  cały plik JSON konta usługi z Firebase (Ustawienia projektu → Konta usługi)
//   PUSH_HOOK_SECRET     to samo hasło co w Vault pod nazwą push_hook_secret
// SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY Supabase podaje funkcji sam.
// Przy wdrażaniu wyłącz „Enforce JWT verification”: funkcję chroni hasło, a nie token użytkownika.

const SA = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT") ?? "{}");
const HOOK = Deno.env.get("PUSH_HOOK_SECRET") ?? "";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

let cached: { token: string; exp: number } | null = null;

const b64url = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b as ArrayBuffer);
  let s = "";
  bytes.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

// Token dostępu Google z klucza konta usługi (JWT podpisany RS256), ważny godzinę.
async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: SA.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const pem = String(SA.private_key || "").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim));
  const jwt = head + "." + claim + "." + b64url(sig);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + jwt,
  });
  const j = await r.json();
  if (!j.access_token) throw new Error("google token: " + JSON.stringify(j));
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return cached.token;
}

const db = (path: string, init: RequestInit = {}) =>
  fetch(SB_URL + "/rest/v1/" + path, {
    ...init,
    headers: { apikey: SB_KEY, Authorization: "Bearer " + SB_KEY, "Content-Type": "application/json", ...(init.headers || {}) },
  });

Deno.serve(async (req) => {
  if (req.method !== "POST" || !HOOK || req.headers.get("x-forge-hook") !== HOOK) return new Response("forbidden", { status: 403 });
  let m: { user_id?: string; tokens?: unknown; kind?: string; title?: string; body?: string; url?: string };
  try { m = await req.json(); } catch { return new Response("bad json", { status: 400 }); }
  if (!m.user_id || !m.kind || !/^[0-9a-f-]{36}$/.test(m.user_id)) return new Response("bad", { status: 400 });

  // telefony podaje baza w prośbie (push_send); zapasowo pytamy bazę sami
  let tokens: string[] = Array.isArray(m.tokens) ? (m.tokens as unknown[]).filter((t): t is string => typeof t === "string" && t.length > 20).slice(0, 5) : [];
  if (!tokens.length && SB_KEY) {
    const r = await db(`push_devices?select=token,kinds&user_id=eq.${m.user_id}`);
    const devs: { token: string; kinds: string[] }[] = r.ok ? await r.json() : [];
    tokens = devs.filter((d) => d.kinds.includes(m.kind!)).map((d) => d.token);
  }
  if (!tokens.length) return new Response(JSON.stringify({ sent: 0, tokens: 0 }));

  const at = await accessToken();
  let sent = 0;
  const errors: string[] = [];
  for (const token of tokens) {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${SA.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: String(m.title || "Forge").slice(0, 80), body: String(m.body || "").slice(0, 160) },
          data: { kind: m.kind, url: String(m.url || "#znajomi") },
          android: { priority: "high", notification: { channel_id: "social", color: "#e08a5e", tag: m.kind } },
        },
      }),
    });
    if (res.ok) { sent++; continue; }
    errors.push(res.status + " " + (await res.clone().text()).slice(0, 200));
    if (res.status === 404 || res.status === 400) {
      // telefon odinstalował aplikację albo token wygasł: usuwamy go, żeby nie wysyłać w próżnię
      const t = await res.text();
      if (SB_KEY && /UNREGISTERED|INVALID_ARGUMENT|NOT_FOUND/.test(t)) await db(`push_devices?token=eq.${encodeURIComponent(token)}`, { method: "DELETE" });
    }
  }
  return new Response(JSON.stringify({ sent, tokens: tokens.length, errors }), { headers: { "Content-Type": "application/json" } });
});
