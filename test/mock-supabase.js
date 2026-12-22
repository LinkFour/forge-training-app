/* Atrapa Supabase (logowanie, dokumenty, profile, znajomi) do testów przeglądarkowych.
   Odtwarza zasady z supabase/friends.sql w uproszczeniu; prawdziwą bazę sprawdzają testy SQL. */
function createMock() {
  const users = {}, tok = {}, docs = {}, prof = {}, fs = {}, posts = [], likes = {}, comments = [], files = {}, photos = {};
  let pid = 0, cid = 0;
  let n = 0;
  const code = () => Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[01OI]/g, 'X');
  const pair = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const seen = {};
  const list = (me) => Object.entries(fs).filter(([k]) => k.split('|').includes(me)).map(([k, f]) => {
    const o = k.split('|').find((x) => x !== me), op = prof[o], vis = f.status === 'accepted' && op.share && prof[me] && prof[me].share;
    return { user_id: o, nick: op.nick, status: f.status, incoming: f.req !== me, share: f.status === 'accepted' && op.share, stats: vis ? op.stats : null, lvl: op.lvl ?? null, strk: op.strk ?? null };
  });
  async function handler(route, req) {
    const u = req.url(), m = req.method();
    let body = null; try { body = req.postData() ? JSON.parse(req.postData()) : null; } catch (e) {}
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
      const pick = (p) => ({ nick: p.nick, code: p.code, share: p.share, lvl: p.lvl ?? null, strk: p.strk ?? null, bio: p.bio ?? null, av: p.av ?? null });
      if (m === 'GET') return ok(prof[me] ? [pick(prof[me])] : []);
      if (m === 'POST') {
        if (Object.values(prof).some((p) => p.nick.toLowerCase() === body.nick.toLowerCase())) return ok({ message: 'duplicate key value violates unique constraint "profiles_nick_uq"' }, 409);
        prof[me] = { nick: body.nick, code: code(), share: body.share, stats: body.share ? body.stats : null }; return ok([pick(prof[me])], 201);
      }
      if (m === 'PATCH') { Object.assign(prof[me], body); if (!prof[me].share) prof[me].stats = null; return ok(null, 204); }
    }
    if (u.includes('/storage/v1/object/list/avatars')) return ok(Object.keys(files).filter((n) => n.startsWith(body.prefix + '/')).map((n) => ({ name: n.split('/')[1] })));
    if (m === 'DELETE' && /\/storage\/v1\/object\/avatars$/.test(u.split('?')[0])) { (body.prefixes || []).filter((n) => n.startsWith(me + '/')).forEach((n) => delete files[n]); return ok([]); }
    if (u.includes('/storage/v1/object/avatars/')) {
      if (m === 'POST' && Object.keys(files).filter((n) => n.startsWith(me + '/')).length >= 3) return ok({ message: 'new row violates row-level security policy' }, 403);
      const name = decodeURIComponent(u.split('/storage/v1/object/avatars/')[1]);
      if (!new RegExp('^' + me + '/[0-9a-f]{16}\\.jpg$').test(name)) return ok({ message: 'new row violates row-level security policy' }, 403);
      if (m === 'POST') { files[name] = req.postDataBuffer() ? req.postDataBuffer().length : 0; return ok({ Key: 'avatars/' + name }); }
      if (m === 'DELETE') { delete files[name]; return ok([]); }
    }
    if (u.includes('/rpc/prof_report')) { if (body.p_user === me) return ok({ message: 'self' }, 400); (prof[body.p_user].rep = prof[body.p_user].rep || {})[me] = body.p_reason; return ok('ok'); }
    if (u.includes('/rpc/prof_mini')) return ok((body.p_ids || []).filter((id) => prof[id] && prof[id].av).map((id) => ({ user_id: id, av: prof[id].av })));
    if (u.includes('/rpc/prof_view')) {
      const o = prof[body.p_user]; if (!o) return ok([]);
      const f = fs[pair(me, body.p_user)], rel = body.p_user === me ? 'me' : f ? f.status : null;
      const st = rel === 'me' ? o.stats : rel === 'accepted' && o.share && prof[me] && prof[me].share ? o.stats : null;
      return ok([{ user_id: body.p_user, nick: o.nick, lvl: o.lvl ?? null, strk: o.strk ?? null, bio: o.bio ?? null, av: o.av ?? null, rel, share: o.share, stats: st }]);
    }
    if (u.includes('/rpc/fr_list')) return ok(list(me));
    if (u.includes('/rpc/fr_invites')) return ok(Object.entries(fs).filter(([k, f]) => k.split('|').includes(me) && f.status === 'pending').map(([k, f]) => {
      const o = k.split('|').find((x) => x !== me), op = prof[o], inc = f.req !== me, st = op.stats;
      return { user_id: o, nick: op.nick, lvl: op.lvl ?? null, strk: op.strk ?? null, incoming: inc, at: new Date().toISOString(), card: inc && op.share && st && prof[me].share ? { nr: st.nr, t: st.t, lvl: st.lvl, nw: st.nw } : null };
    }));
    const friends = (a, b) => a === b || (fs[pair(a, b)] && fs[pair(a, b)].status === 'accepted');
    const canSee = (p) => p.user_id === me || (p.vis === 'friends' && friends(me, p.user_id));
    const reacts = (id) => Object.values(likes[id] || {}).reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {});
    // zamknięty folder ze zdjęciami postów: autor albo ktoś, kto widzi post z tym zdjęciem
    if (/\/storage\/v1\/object\/(authenticated\/|list\/)?posts(\/|$|\?)/.test(u)) {
      if (u.includes('/list/')) return ok(Object.keys(photos).filter((n) => n.startsWith(me + '/')).map((n) => ({ name: n.split('/')[1] })));
      const n = decodeURIComponent(u.split(/\/posts\/?/)[1] || ''), own = n.startsWith(me + '/');
      if (m === 'DELETE' && !n) { (body.prefixes || []).forEach((x) => delete photos[x]); return ok([]); }
      if (m === 'DELETE') { if (own) delete photos[n]; return ok({}); }
      if (m === 'POST') { if (!me || !own) return ok({ message: 'rls' }, 403); photos[n] = req.postDataBuffer(); return ok({ Key: n }); }
      const [uid, f] = n.split('/'), see = own || posts.some((x) => x.user_id === uid && x.img + '.jpg' === f && canSee(x));
      if (!photos[n] || !see) return ok({ message: 'not_found' }, 400);
      return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: photos[n] });
    }
    if (u.includes('/rest/v1/posts')) {
      const id = +((u.match(/id=eq\.(\d+)/) || [])[1] || 0), p = posts.find((x) => x.id === id && x.user_id === me);
      if (m === 'POST') { const np = { id: ++pid, user_id: me, vis: 'friends', note: null, ...body }; posts.push(np); return ok([np], 201); }
      if (m === 'GET') return ok(p ? [p] : []);
      if (m === 'PATCH') { if (p) for (const k of ['vis', 'note', 'title', 'data', 'img']) if (k in body) p[k] = body[k]; return ok(null, 204); }
      if (m === 'DELETE') { const i = posts.indexOf(p); if (i >= 0) posts.splice(i, 1); return ok(null, 204); }
    }
    if (u.includes('/rpc/feed_list')) return ok(posts.filter((p) => canSee(p) && (!body.p_user || p.user_id === body.p_user) && (!body.p_before || p.at < body.p_before))
      .sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, body.p_limit || 20)
      .map((p) => ({ ...p, nick: prof[p.user_id].nick, lvl: prof[p.user_id].lvl ?? null, strk: prof[p.user_id].strk ?? null, likes: Object.keys(likes[p.id] || {}).length, reacts: reacts(p.id), my_react: (likes[p.id] || {})[me] || null, mine: p.user_id === me, comments: comments.filter((c) => c.post_id === p.id).length })));
    if (u.includes('/rpc/feed_like')) { const p = posts.find((x) => x.id === body.p_post); if (!p || !canSee(p)) return ok({ message: 'not_found' }, 400);
      likes[p.id] = likes[p.id] || {}; if (body.p_kind) likes[p.id][me] = body.p_kind; else delete likes[p.id][me]; return ok(reacts(p.id)); }
    if (u.includes('/rpc/feed_comments')) { const p = posts.find((x) => x.id === body.p_post); if (!p || !canSee(p)) return ok([]);
      return ok(comments.filter((c) => c.post_id === p.id).map((c) => ({ ...c, nick: prof[c.user_id].nick, mine: c.user_id === me || p.user_id === me, author: c.user_id === p.user_id, reply_to: c.reply_to ?? null }))); }
    if (u.includes('/rpc/feed_comment')) { const p = posts.find((x) => x.id === body.p_post); if (!p || !canSee(p)) return ok({ message: 'not_found' }, 400);
      comments.push({ id: ++cid, post_id: p.id, user_id: me, body: body.p_body.trim(), reply_to: body.p_reply ?? null, at: new Date().toISOString() }); return ok(cid); }
    if (u.includes('/rpc/feed_seen')) { seen[me] = new Date().toISOString(); return ok(null, 204); }
    if (u.includes('/rpc/feed_notifs')) { const mine = (id) => posts.find((x) => x.id === id && x.user_id === me), t0 = seen[me] || '';
      const L = []; for (const [pid, m] of Object.entries(likes)) { const p = mine(+pid); if (p) for (const [uid, k] of Object.entries(m)) if (uid !== me) L.push({ kind: 'react', post_id: p.id, title: p.title, user_id: uid, nick: prof[uid].nick, react: k, body: null, at: new Date().toISOString() }); }
      for (const c of comments) { const p = posts.find((x) => x.id === c.post_id), par = comments.find((x) => x.id === c.reply_to); if (c.user_id === me) continue; if (p.user_id === me) L.push({ kind: 'comment', post_id: p.id, title: p.title, user_id: c.user_id, nick: prof[c.user_id].nick, body: c.body, at: c.at }); else if (par && par.user_id === me) L.push({ kind: 'reply', post_id: p.id, title: p.title, user_id: c.user_id, nick: prof[c.user_id].nick, body: c.body, at: c.at }); }
      return ok(L.map((n) => ({ ...n, unread: n.at > t0 }))); }
    if (u.includes('/rpc/feed_uncomment')) { const i = comments.findIndex((c) => c.id === body.p_id); if (i >= 0) comments.splice(i, 1); return ok(null, 204); }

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
  return { handler, prof, fs, posts, likes, comments, files, photos };
}
module.exports = { createMock };
