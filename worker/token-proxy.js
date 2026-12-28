/**
 * TREINO.lab token proxy: a Cloudflare Worker (free plan is enough).
 *
 * Why: Hevy's OAuth gives each app a client secret, and a secret can't live in a public web page.
 * This worker receives the one-time code (or refresh token) from the browser, adds the secret,
 * forwards the request to Hevy's token endpoint and returns Hevy's answer. It stores and logs nothing,
 * and never sees workout data (the browser calls api.hevyapp.com directly with the token).
 *
 * Settings:
 *   HEVY_CLIENT_ID      wrangler.jsonc (public)
 *   ALLOWED_ORIGIN      wrangler.jsonc (public)
 *   HEVY_CLIENT_SECRET  Cloudflare dashboard → Worker → Settings → Variables and Secrets, type Secret. Never in this repository.
 */
export default {
  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin'
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });
    if (req.headers.get('Origin') !== env.ALLOWED_ORIGIN) return new Response('Forbidden', { status: 403, headers: cors });

    const inP = new URLSearchParams(await req.text());
    const grant = inP.get('grant_type');
    const out = new URLSearchParams({ grant_type: grant, client_id: env.HEVY_CLIENT_ID, client_secret: env.HEVY_CLIENT_SECRET });
    if (grant === 'authorization_code') {
      out.set('code', inP.get('code') || '');
    } else if (grant === 'refresh_token') {
      out.set('refresh_token', inP.get('refresh_token') || '');
    } else {
      return json({ error: 'unsupported_grant_type' }, 400, cors);
    }
    const res = await fetch('https://hevy.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: out.toString() }).catch(() => null);
    if (!res) return json({ error: 'hevy_unreachable' }, 502, cors);
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.access_token) return json({ error: 'token_refused' }, res.status === 400 || res.status === 401 ? 400 : 502, cors); // 400 = sign in again, 502 = try later
    // Hevy also sends user_id, username and profile_pic. The app doesn't need them, so they stop here.
    return json({ access_token: j.access_token, refresh_token: j.refresh_token, token_type: 'Bearer', expires_in: j.expires_in }, 200, cors);
  }
};
const json = (o, s, h) => new Response(JSON.stringify(o), { status: s, headers: { ...h, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
