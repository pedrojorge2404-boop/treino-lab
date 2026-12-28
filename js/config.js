/* Public configuration. Nothing secret lives here: the OAuth client secret stays in the token proxy (worker/). */
window.TL_CONFIG = {
  // From the Hevy Developer Portal (developers.hevy.com → your app).
  clientId: '16f2a4c7872bdfcc2789b3c0942c4206',
  // Hevy's OAuth authorize page (developers.hevy.com/authentication).
  authorizeUrl: 'https://hevy.com/oauth/authorize',
  // Where the authorization code is exchanged for tokens.
  // Our Cloudflare Worker (worker/token-proxy.js) adds the client secret server-side and forwards to Hevy.
  tokenUrl: 'https://treino-lab.pedrojorge2404.workers.dev',
  // Scopes are chosen when the app is created in the portal: read-workout and read-exercise, nothing else.
  apiBase: 'https://api.hevyapp.com',
  // Must match a redirect URI registered in the portal. Defaults to this page.
  redirectUri: null
};
