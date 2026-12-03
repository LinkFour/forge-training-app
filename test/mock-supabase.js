/* Atrapa Supabase (logowanie, dokumenty, profile, znajomi) do testów przeglądarkowych.
   Odtwarza zasady z supabase/friends.sql w uproszczeniu; prawdziwą bazę sprawdzają testy SQL. */
function createMock() {
  const users = {}, tok = {}, docs = {}, prof = {}, fs = {};
  let n = 0;
  const code = () => Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[01OI]/g, 'X');
  const pair = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const list = (me) => Object.entries(fs).filter(([k]) => k.split('|').includes(me)).map(([k, f]) => {
    const o = k.split('|').find((x) => x !== me), op = prof[o], vis = f.status === 'accepted' && op.share && prof[me] && prof[me].share;
    return { user_id: o, nick: op.nick, status: f.status, incoming: f.req !== me, share: f.status === 'accepted' && op.share, stats: vis ? op.stats : null };
  });
  async function handler(route, req) {
    const u = req.url(), m = req.method(), body = req.postData() ? JSON.parse(req.postData()) : null;
    const ok = (d, status = 200) => route.fulfill({ status, contentType: 'application/json', body: d == null ? '' : JSON.stringify(d), headers: { 'access-control-allow-origin': '*' } });
    if (u.includes('/auth/v1/signup')) {
      const id = 'u' + ++n; users[body.email] = id; tok['T' + id] = id;
      return ok({ access_token: 'T' + id, refresh_token: 'R' + id, expires_in: 3600, user: { id, email: body.email } });
    }
    if (u.includes('grant_type=password')) {
      const id = users[body.email]; if (!id) return ok({ error_description: 'Invalid login credentials' }, 400);
      tok['T' + id] = id; return ok({ access_token: 'T' + id, refresh_token: 'R' + id, expires_in: 3600, user: { id, email: body.email } });
    }
    if (u.includes('/auth/v1/logout')) return ok(null, 204);
    const me = tok[(req.headers().authorization || '').slice(7)];
    if (!me) return ok({ message: 'JWT expired' }, 401);
    if (u.includes('/rest/v1/docs')) {
      const p = decodeURIComponent((u.match(/path=eq\.([^&]+)/) || [])[1] || '');
      if (m === 'GET') return ok(docs[me + p] ? [{ data: docs[me + p] }] : []);
      if (m === 'POST') { docs[me + body.path] = body.data; return ok(null, 201); }
      if (m === 'DELETE') { delete docs[me + p]; return ok(null, 204); }
    }
    if (u.includes('/rest/v1/profiles')) {
      const pick = (p) => ({ nick: p.nick, code: p.code, share: p.share });
      if (m === 'GET') return ok(prof[me] ? [pick(prof[me])] : []);
      if (m === 'POST') {
        if (Object.values(prof).some((p) => p.nick.toLowerCase() === body.nick.toLowerCase())) return ok({ message: 'duplicate key value violates unique constraint "profiles_nick_uq"' }, 409);
        prof[me] = { nick: body.nick, code: code(), share: body.share, stats: body.share ? body.stats : null }; return ok([pick(prof[me])], 201);
      }
      if (m === 'PATCH') { Object.assign(prof[me], body); if (!prof[me].share) prof[me].stats = null; return ok(null, 204); }
    }
    if (u.includes('/rpc/fr_list')) return ok(list(me));
    if (u.includes('/rpc/fr_request')) {
      const o = Object.keys(prof).find((k) => prof[k].code === body.p_code);
      if (!o) return ok('notfound'); if (o === me) return ok('self');
      const k = pair(me, o), f = fs[k];
      if (f) { if (f.status === 'accepted') return ok('already'); if (f.req === me) return ok('pending'); f.status = 'accepted'; return ok('accepted'); }
      fs[k] = { req: me, status: 'pending' }; return ok('sent');
    }
    if (u.includes('/rpc/fr_answer')) { const k = pair(me, body.p_other); if (body.p_ok) fs[k].status = 'accepted'; else delete fs[k]; return ok(null, 204); }
    if (u.includes('/rpc/fr_remove')) { delete fs[pair(me, body.p_other)]; return ok(null, 204); }
    return route.fulfill({ status: 404, body: '' });
  }
  return { handler, prof, fs };
}
module.exports = { createMock };
