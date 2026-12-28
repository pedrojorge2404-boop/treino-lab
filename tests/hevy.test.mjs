// Run: node tests/hevy.test.mjs   (Node 18+, no dependencies). Hevy is a mock: this does not replace a test with a real account.
import assert from 'node:assert'; import fs from 'node:fs'; import vm from 'node:vm';
const src = fs.readFileSync(new URL('../js/hevy.js', import.meta.url), 'utf8');
const worker = (await import('data:text/javascript;base64,' + fs.readFileSync(new URL('../worker/token-proxy.js', import.meta.url)).toString('base64'))).default;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const res = (status, body) => ({ ok: status < 400, status, json: async () => { if (body === undefined) throw new Error('empty'); return body; } });
const W = i => ({ id: 'w' + i, title: 'A', start_time: '2026-01-01T10:00:00Z', end_time: '2026-01-01T11:00:00Z', description: 'private note', exercises: [{ index: 0, title: 'Bench', exercise_template_id: 'T1', notes: 'x', sets: [{ index: 0, type: 'normal', weight_kg: 80, reps: 8, rpe: null }] }] });
function app({ search = '', on, ls = store(), ss = store(), token = true }) {
  const calls = [], ctx = { URL, URLSearchParams, crypto, setTimeout, console, Date, Map, Set, navigator: {}, localStorage: ls, sessionStorage: ss, history: { replaceState() { } },
    location: { search, origin: 'https://app.test', pathname: '/', assign(u) { ctx.went = u; } },
    TL_CONFIG: { clientId: 'cid', authorizeUrl: 'https://hevy.com/oauth/authorize', tokenUrl: 'https://proxy.test', apiBase: 'https://api.hevyapp.com', rateWaitMs: 1 },
    fetch: async (u, o = {}) => { const url = new URL(u); calls.push(url.pathname + url.search); return on(url, o); } };
  ctx.window = ctx; vm.runInNewContext(src, ctx); if (token) ls.setItem('tl_token', JSON.stringify({ access_token: 'a1', refresh_token: 'r1', expires_at: Date.now() + 36e5 }));
  return { H: ctx.TLHevy, calls, ls, ss, ctx };
}
/** A mock account with `total` workouts */
const account = (total, extra = {}) => url => {
  const q = url.searchParams, page = +q.get('page'); if (extra.hook) { const r = extra.hook(url, page); if (r) return r; }
  if (url.pathname === '/v1/workouts') return res(200, { page, page_count: Math.ceil(total / 10), workouts: Array.from({ length: Math.max(0, Math.min(10, total - (page - 1) * 10)) }, (_, i) => W((page - 1) * 10 + i)) });
  if (url.pathname === '/v1/workouts/count') return res(200, { workout_count: total });
  if (url.pathname === '/v1/workouts/events') return res(200, { page, page_count: 1, events: extra.events || [] });
  if (url.pathname.startsWith('/v1/exercise_templates/')) return res(200, { id: 'T1', title: 'Bench', type: 'weight_reps', primary_muscle_group: 'chest', secondary_muscle_groups: [] });
  throw new Error('unexpected ' + url);
};
const fails = async (f, t) => { try { await f(); } catch (e) { return t(e); } return false; };

// empty account
let x = app({ on: account(0) }), d = await x.H.sync(); ok(d.workouts.length === 0 && x.H.cached() && d.syncedAt, 'no workouts: finishes, nothing breaks');
// one workout; only needed fields are kept
x = app({ on: account(1) }); d = await x.H.sync(); ok(d.workouts.length === 1 && d.templates.T1, 'one workout'); ok(!/private note/.test(x.ls.getItem('tl_data')), 'descriptions and notes are not stored');
// long history
x = app({ on: account(437) }); d = await x.H.sync(); ok(d.workouts.length === 437 && x.calls.filter(c => c.startsWith('/v1/workouts?')).length === 44, '437 workouts in 44 pages');
// a workout repeated across pages counts once
x = app({ on: account(25, { hook: (u, p) => u.pathname === '/v1/workouts' && p === 2 ? res(200, { page_count: 3, workouts: [W(9), ...Array.from({ length: 10 }, (_, i) => W(10 + i))] }) : null }) }); d = await x.H.sync(); ok(d.workouts.length === 25, 'duplicates across pages count once');
// one goes missing because of a deletion while paging: the count finds it
let first = true; x = app({ on: account(25, { hook: (u, p) => { if (u.pathname === '/v1/workouts' && p === 2 && first) { first = false; return res(200, { page_count: 3, workouts: Array.from({ length: 9 }, (_, i) => W(11 + i)) }); } } }) }); d = await x.H.sync(); ok(d.workouts.length === 25, 'a workout missed while paging is found');
// 429, then it goes on
let k = 0; const said = []; x = app({ on: account(25, { hook: (u, p) => p === 2 && k++ < 2 ? res(429) : null }) }); d = await x.H.sync(m => said.push(m)); ok(d.workouts.length === 25 && said.some(m => /slow down/.test(m)), '429: waits, says so, continues');
// stops at page 15 (offline), comes back and resumes near there
let down = true; const ls = store(); x = app({ ls, on: account(200, { hook: (u, p) => { if (down && u.pathname === '/v1/workouts' && p === 15) throw new Error('offline'); } }) });
ok(await fails(() => x.H.sync(), e => /offline/.test(e.message)) && x.H.cached() === null, 'a half download is not shown as the history'); down = false; x.calls.length = 0; d = await x.H.sync(); ok(d.workouts.length === 200 && x.calls[0].includes('page=10&'), 'resumes from the last saved page');
// update: newest event wins, deletion applies
x = app({ on: account(3, { events: [{ type: 'deleted', id: 'w1' }, { type: 'updated', workout: { ...W(0), title: 'New' } }, { type: 'updated', workout: { ...W(0), title: 'Old' } }] }) }); await x.H.sync(); d = await x.H.sync(); ok(d.workouts.length === 2 && d.workouts.find(w => w.id === 'w0').title === 'New', 'events: edits and deletions');
// sign-in
x = app({ token: false, on: () => { throw new Error('no call expected'); } }); x.H.connect(); const u = new URL(x.ctx.went); ok(u.searchParams.get('state').length === 32 && !u.searchParams.has('client_secret') && !u.searchParams.has('scope'), 'authorize URL as documented');
x = app({ token: false, search: '?error=access_denied', on: () => { throw new Error('no call expected'); } }); ok(await fails(() => x.H.handleCallback(), e => e.declined && /demo/.test(e.message)) && !x.H.connected(), 'access denied: clear message, no token request');
x = app({ token: false, search: '?code=c&state=evil', on: () => { throw new Error('no call expected'); } }); ok(await fails(() => x.H.handleCallback(), e => /another tab/.test(e.message)), 'wrong state is refused');
const ss = store(); ss.setItem('tl_state', 's1'); x = app({ token: false, ss, search: '?code=c&state=s1', on: () => res(200, { access_token: 'a', refresh_token: 'r', expires_in: 3600 }) }); ok(await x.H.handleCallback() && x.H.connected(), 'code swapped for a token');
// expired token: refreshed once, the new refresh token is saved
let tk = 0; x = app({ on: (u, o) => u.host === 'proxy.test' ? (tk++, res(200, { access_token: 'a2', refresh_token: 'r2', expires_in: 3600 })) : o.headers.Authorization === 'Bearer a1' ? res(401) : account(12)(u) }); d = await x.H.sync(); ok(d.workouts.length === 12 && tk === 1 && JSON.parse(x.ls.getItem('tl_token')).refresh_token === 'r2', '401: one refresh, new refresh token saved');
// access revoked in Hevy
x = app({ on: u => u.host === 'proxy.test' ? res(400, { error: 'token_refused' }) : res(401) }); ok(await fails(() => x.H.sync(), e => e.auth), 'revoked access: asks to connect again');
x.H.disconnect(); ok(!x.H.connected() && !x.ls.getItem('tl_data'), 'disconnect deletes everything here');

// worker
const env = { HEVY_CLIENT_ID: 'cid', HEVY_CLIENT_SECRET: 'TOPSECRET', ALLOWED_ORIGIN: 'https://app.test' }; let sent; const real = globalThis.fetch;
const post = (body, origin = 'https://app.test') => worker.fetch(new Request('https://proxy.test', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' }, body }), env);
globalThis.fetch = async (u, o) => { sent = { u, body: o.body }; return new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600, user_id: 'U', username: 'someone', profile_pic: 'p' })); };
let r = await post('grant_type=authorization_code&code=abc'), t = await r.text(); ok(sent.u === 'https://hevy.com/api/token' && /client_secret=TOPSECRET/.test(sent.body) && /code=abc/.test(sent.body), 'worker adds the secret'); ok(!/TOPSECRET|someone|user_id/.test(t) && r.headers.get('Cache-Control') === 'no-store', 'worker returns no secret and no identity');
ok((await post('grant_type=refresh_token&refresh_token=r', 'https://evil.test')).status === 403, 'other origins are refused'); ok((await post('grant_type=password')).status === 400, 'other grants are refused');
globalThis.fetch = async () => { throw new Error('down'); }; ok((await post('grant_type=refresh_token&refresh_token=r')).status === 502, 'Hevy down: 502, not a sign-out'); globalThis.fetch = real;
console.log(`ok: ${n} checks passed`);
