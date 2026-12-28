/* Hevy connection: OAuth (authorization code), API calls, and a local cache.
 * All data stays in this browser (localStorage). Disconnect deletes it. */
(function (root) {
  'use strict';
  const C = () => root.TL_CONFIG || {};
  const LS = { tok: 'tl_token', data: 'tl_data', state: 'tl_state' };
  const redirectUri = () => C().redirectUri || (location.origin + location.pathname.replace(/index\.html$/, ''));

  /* ---------- storage ---------- */
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  const randStr = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');

  function oauthReady() { return !!(C().clientId && C().authorizeUrl && C().tokenUrl); }

  // Parameters as documented at developers.hevy.com/authentication (scopes are set on the app in the portal).
  function connect() {
    const state = randStr(16);
    sessionStorage.setItem(LS.state, state);
    const p = new URLSearchParams({ client_id: C().clientId, redirect_uri: redirectUri(), state });
    location.assign(C().authorizeUrl + '?' + p.toString());
  }

  async function tokenRequest(body) {
    const res = await fetch(C().tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: C().clientId, ...body }).toString() });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.access_token) throw Object.assign(new Error(j.error_description || j.error || ('Token request failed (' + res.status + ')')), { auth: res.status === 400 || res.status === 401 }); // refused, not a network fault: sign in again
    const tok = { access_token: j.access_token, refresh_token: j.refresh_token || (get(LS.tok) || {}).refresh_token || null, expires_at: j.expires_in ? Date.now() + (j.expires_in - 60) * 1000 : null };
    put(LS.tok, tok); return tok;
  }

  /** Call on page load. Returns true if we just came back from Hevy with a code and swapped it for a token. */
  async function handleCallback() {
    const q = new URLSearchParams(location.search);
    if (!q.has('code') && !q.has('error')) return false;
    const saved = sessionStorage.getItem(LS.state);
    history.replaceState(null, '', location.pathname);
    sessionStorage.removeItem(LS.state);
    if (q.get('error') === 'access_denied') throw Object.assign(new Error('You chose not to connect Hevy. You can still try the demo.'), { declined: true });
    if (!saved || saved !== q.get('state')) throw new Error('Sign-in expired or came from another tab. Please connect again.');
    if (q.has('error')) throw new Error('Hevy sign-in failed. Please try again.');
    await tokenRequest({ grant_type: 'authorization_code', code: q.get('code') });
    return true;
  }

  // Hevy's refresh tokens work once, so two tabs must never spend the same one: take a lock, then check whether
  // another tab already renewed it. `used` is the access token that expired or was refused.
  const locked = fn => navigator.locks ? navigator.locks.request('tl_refresh', fn) : fn();
  const refresh = used => locked(async () => {
    const t = get(LS.tok); if (t && t.access_token !== used) return t;
    if (!t || !t.refresh_token) throw Object.assign(new Error('Session expired. Please connect again.'), { auth: true });
    return tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh_token });
  });

  const connected = () => !!get(LS.tok);

  async function headers() {
    const h = { Accept: 'application/json' };
    let t = get(LS.tok);
    if (!t) throw Object.assign(new Error('Please connect Hevy.'), { auth: true });
    if (t.expires_at && Date.now() > t.expires_at) t = await refresh(t.access_token);
    h.Authorization = 'Bearer ' + t.access_token;
    return h;
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  /** 429: Hevy counts 1,000 requests per 5 minutes per IP and sends no Retry-After, so wait a minute at a time, up to 6 times. */
  async function api(path, params, say, tries = 0) {
    const url = new URL(C().apiBase + path); if (params) Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
    const h = await headers(), res = await fetch(url, { headers: h });
    if (res.status === 401 && tries < 1) { await refresh(h.Authorization.slice(7)); return api(path, params, say, tries + 1); }
    if (res.status === 401 || res.status === 403) throw Object.assign(new Error('Hevy did not accept the connection. Please connect again.'), { auth: true });
    if (res.status === 429 && tries < 6) { if (say) say('Hevy asked us to slow down. Continuing in a minute…'); await sleep(C().rateWaitMs || 6e4); return api(path, params, say, tries + 1); }
    if (res.status >= 500 && tries < 4) { await sleep(800 * 2 ** tries); return api(path, params, say, tries + 1); }
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('Hevy API error ' + res.status);
    return res.json();
  }

  /* ---------- compact cache (only the fields the app uses) ---------- */
  const slimW = w => ({ id: w.id, title: w.title, start_time: w.start_time, end_time: w.end_time,
    exercises: (w.exercises || []).map(e => ({ index: e.index, title: e.title, exercise_template_id: e.exercise_template_id, sets: (e.sets || []).map(s => ({ index: s.index, type: s.type, weight_kg: s.weight_kg, reps: s.reps, rpe: s.rpe, distance_meters: s.distance_meters || undefined })) })) });
  const slimT = t => ({ id: t.id, title: t.title, type: t.type, primary_muscle_group: t.primary_muscle_group, secondary_muscle_groups: t.secondary_muscle_groups || [], is_custom: t.is_custom });

  /** Download (first time) or update (afterwards) the workout history. onProgress(text). */
  async function sync(onProgress) {
    const say = onProgress || (() => {});
    let d = get(LS.data);
    let started = new Date().toISOString();
    if (!d || d.v !== 3 || d.next) { // first download, or one that stopped halfway: go on from the page it reached
      if (!d || d.v !== 3) d = { v: 3, workouts: [], templates: {}, syncedAt: null, started, next: 1 };
      started = d.started; // edits made since the very first page are picked up by the next events call
      const byId = new Map(d.workouts.map(w => [w.id, w])); // a workout saved while we page shifts the list, so the same one can come twice
      let pages = d.next, again = false;
      while (d.next <= pages) {
        const j = await api('/v1/workouts', { page: d.next, pageSize: 10 }, say);
        if (!j) break; pages = j.page_count || 0;
        (j.workouts || []).forEach(w => byId.set(w.id, slimW(w)));
        d.workouts = [...byId.values()];
        say(`Loading workouts… ${d.workouts.length}${pages > 1 ? ' (page ' + d.next + ' of ' + pages + ')' : ''}`);
        d.next++; if (d.next % 10 === 0) put(LS.data, d);
        if (d.next > pages && !again) { // a workout deleted while we page moves another one onto a page already read: count, and go round once more if one is missing
          const c = await api('/v1/workouts/count', null, say);
          if (c && c.workout_count > byId.size) { again = true; d.next = 1; }
        }
      }
      delete d.next; delete d.started;
    } else {
      const byId = new Map(d.workouts.map(w => [w.id, w])), seen = new Set(); // events come newest first: only the latest per workout counts
      let page = 1, pages = 1;
      do {
        const j = await api('/v1/workouts/events', { page, pageSize: 10, since: d.syncedAt }, say);
        if (!j) break; pages = j.page_count || 1;
        for (const ev of j.events || []) {
          const id = ev.type === 'deleted' ? ev.id : ev.workout && ev.workout.id; if (!id || seen.has(id)) continue; seen.add(id);
          if (ev.type === 'deleted') byId.delete(id);
          else byId.set(id, slimW(ev.workout));
        }
        say('Checking for new workouts…'); page++;
      } while (page <= pages && page <= 100);
      d.workouts = [...byId.values()];
    }
    // exercise templates → muscle groups
    const need = [...new Set(d.workouts.flatMap(w => w.exercises.map(e => e.exercise_template_id)).filter(id => id && !d.templates[id]))];
    if (need.length > 20) {
      let page = 1, pages = 1;
      do { const j = await api('/v1/exercise_templates', { page, pageSize: 100 }, say); if (!j) break; pages = j.page_count || 1; (j.exercise_templates || []).forEach(t => d.templates[t.id] = slimT(t)); say('Loading exercise library…'); page++; } while (page <= pages && page <= 50);
    }
    for (const id of need) if (!d.templates[id]) { const t = await api('/v1/exercise_templates/' + encodeURIComponent(id), null, say); if (t) d.templates[id] = slimT(t.exercise_template || t); }
    d.syncedAt = started;
    if (!put(LS.data, d)) say('Your history is too large to keep offline in this browser; it will reload next time.');
    return d;
  }

  /** Only a finished download counts as a history. */
  function cached() { const d = get(LS.data); return d && d.v === 3 && !d.next ? d : null; }
  /** Deletes tokens and workouts from this browser. Access itself is revoked by the user in Hevy (profile settings, Apps and AI plugins). keepPrefs: only the sign-in ran out. */
  function disconnect(keepPrefs) { try { Object.values(LS).forEach(k => { localStorage.removeItem(k); sessionStorage.removeItem(k); }); if (!keepPrefs) localStorage.removeItem('tl_prefs'); } catch (e) { } }

  root.TLHevy = { oauthReady, connect, handleCallback, connected, sync, cached, disconnect };
})(window);
