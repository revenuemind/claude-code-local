/** OAuth 2.0 helpers for social account connections (official flows only). */
import { createHash } from 'node:crypto';
import { randomToken } from '../security/crypto';
import { httpJson } from '../providers/http';

export const OAUTH_PLATFORMS = ['youtube', 'tiktok', 'facebook', 'instagram', 'linkedin', 'x'] as const;
export type OAuthPlatform = (typeof OAUTH_PLATFORMS)[number];
/** The codes of the owner's own developer app at the network. */
export interface OAuthApp { clientId: string; clientSecret: string }

const GRAPH = process.env.META_GRAPH_VERSION || 'v27.0';

/** App codes that were set for the whole server. A workspace can enter its own in the dashboard. */
export function envApp(p: OAuthPlatform): OAuthApp | null {
  const e = process.env;
  const [a, b] = p === 'youtube' ? [e.GOOGLE_CLIENT_ID, e.GOOGLE_CLIENT_SECRET] : p === 'tiktok' ? [e.TIKTOK_CLIENT_KEY, e.TIKTOK_CLIENT_SECRET] : p === 'linkedin' ? [e.LINKEDIN_CLIENT_ID, e.LINKEDIN_CLIENT_SECRET] : p === 'x' ? [e.X_CLIENT_ID, e.X_CLIENT_SECRET] : [e.META_APP_ID, e.META_APP_SECRET];
  return a && b ? { clientId: a, clientSecret: b } : null;
}
export const oauthConfigured = (p: OAuthPlatform): boolean => !!envApp(p);

/** On the owner's computer the network returns to the computer itself. X accepts 127.0.0.1 and not the word localhost. */
export function redirectUri(p: OAuthPlatform): string {
  const own = `http://${p === 'x' ? '127.0.0.1' : 'localhost'}:${process.env.PORT || 3090}`;
  const base = (process.env.OAUTH_BASE_URL || (process.env.RM_LOCAL === '1' ? own : process.env.APP_PUBLIC_URL || 'http://localhost:3000')).replace(/\/$/, '');
  return `${base}/api/publishing/oauth/${p}/callback`;
}

export function pkce() {
  const verifier = randomToken(48);
  return { verifier };
}

/** TikTok's desktop sign-in wants the challenge in hex, everyone else in base64url. */
export const challengeFor = (p: OAuthPlatform, verifier: string) => createHash('sha256').update(verifier).digest(p === 'tiktok' ? 'hex' : 'base64url');

export function authorizationUrl(p: OAuthPlatform, app: OAuthApp, state: string, codeChallenge: string): string {
  const u = (base: string, q: Record<string, string>) => `${base}?${new URLSearchParams(q).toString()}`;
  switch (p) {
    case 'youtube':
      return u('https://accounts.google.com/o/oauth2/v2/auth', {
        client_id: app.clientId, redirect_uri: redirectUri(p), response_type: 'code', access_type: 'offline', prompt: 'consent',
        scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly', state,
        code_challenge: codeChallenge, code_challenge_method: 'S256',
      });
    case 'tiktok':
      return u('https://www.tiktok.com/v2/auth/authorize/', {
        client_key: app.clientId, redirect_uri: redirectUri(p), response_type: 'code', scope: 'user.info.basic,video.publish,video.upload', state,
        code_challenge: codeChallenge, code_challenge_method: 'S256',
      });
    case 'linkedin':
      return u('https://www.linkedin.com/oauth/v2/authorization', { response_type: 'code', client_id: app.clientId, redirect_uri: redirectUri(p), state, scope: 'openid profile w_member_social' });
    case 'x':
      return u('https://x.com/i/oauth2/authorize', { response_type: 'code', client_id: app.clientId, redirect_uri: redirectUri(p), state, scope: 'tweet.read users.read tweet.write media.write offline.access', code_challenge: codeChallenge, code_challenge_method: 'S256' });
    case 'facebook':
    case 'instagram':
      return u(`https://www.facebook.com/${GRAPH}/dialog/oauth`, {
        client_id: app.clientId, redirect_uri: redirectUri(p), state, response_type: 'code',
        scope: p === 'instagram' ? 'instagram_basic,instagram_content_publish,instagram_manage_insights,pages_show_list,pages_read_engagement' : 'pages_show_list,pages_manage_posts,pages_read_engagement,read_insights',
      });
  }
}

export interface ConnectedAccount { displayName: string; externalId: string | null; tokens: Record<string, string>; scopes: string[]; expiresAt: Date | null }

export async function exchangeCode(p: OAuthPlatform, app: OAuthApp, code: string, verifier: string): Promise<ConnectedAccount[]> {
  const ctx = { credentials: {} };
  if (p === 'youtube') {
    const t = await httpJson<{ access_token: string; refresh_token?: string; expires_in: number; scope: string }>('youtube', 'https://oauth2.googleapis.com/token', ctx, {
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: redirectUri(p), grant_type: 'authorization_code', code_verifier: verifier }).toString(),
    });
    const ch = await httpJson<{ items?: Array<{ id: string; snippet: { title: string } }> }>('youtube', 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', ctx, { headers: { authorization: `Bearer ${t.access_token}` } });
    const c = ch.items?.[0];
    return [{ displayName: c?.snippet.title ?? 'YouTube channel', externalId: c?.id ?? null, tokens: { accessToken: t.access_token, ...(t.refresh_token ? { refreshToken: t.refresh_token } : {}) }, scopes: t.scope.split(' '), expiresAt: new Date(Date.now() + t.expires_in * 1000) }];
  }
  if (p === 'tiktok') {
    const t = await httpJson<{ access_token: string; refresh_token: string; expires_in: number; open_id: string; scope: string }>('tiktok', 'https://open.tiktokapis.com/v2/oauth/token/', ctx, {
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_key: app.clientId, client_secret: app.clientSecret, code, grant_type: 'authorization_code', redirect_uri: redirectUri(p), code_verifier: verifier }).toString(),
    });
    return [{ displayName: 'TikTok account', externalId: t.open_id, tokens: { accessToken: t.access_token, refreshToken: t.refresh_token, audited: process.env.TIKTOK_APP_AUDITED === 'true' ? 'true' : 'false' }, scopes: t.scope.split(','), expiresAt: new Date(Date.now() + t.expires_in * 1000) }];
  }
  const form = { 'content-type': 'application/x-www-form-urlencoded' };
  if (p === 'linkedin') {
    const t = await httpJson<{ access_token: string; expires_in: number; scope?: string }>('linkedin', 'https://www.linkedin.com/oauth/v2/accessToken', ctx, { headers: form, body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: redirectUri(p) }).toString() });
    const me = await httpJson<{ sub: string; name?: string }>('linkedin', 'https://api.linkedin.com/v2/userinfo', ctx, { headers: { authorization: `Bearer ${t.access_token}` } });
    return [{ displayName: me.name ?? 'LinkedIn', externalId: me.sub, tokens: { accessToken: t.access_token }, scopes: (t.scope ?? '').split(/[ ,]/).filter(Boolean), expiresAt: new Date(Date.now() + t.expires_in * 1000) }];
  }
  if (p === 'x') {
    const t = await httpJson<{ access_token: string; refresh_token?: string; expires_in: number; scope?: string }>('x', 'https://api.x.com/2/oauth2/token', ctx, { headers: { ...form, authorization: basic(app) }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(p), code_verifier: verifier }).toString() });
    const me = await httpJson<{ data?: { id: string; username: string } }>('x', 'https://api.x.com/2/users/me', ctx, { headers: { authorization: `Bearer ${t.access_token}` } }).catch(() => null);
    return [{ displayName: me?.data ? `@${me.data.username}` : 'X', externalId: me?.data?.id ?? null, tokens: { accessToken: t.access_token, ...(t.refresh_token ? { refreshToken: t.refresh_token } : {}) }, scopes: (t.scope ?? '').split(' ').filter(Boolean), expiresAt: new Date(Date.now() + t.expires_in * 1000) }];
  }
  // Meta: a short user token, then a long one (60 days). Page tokens taken with the long one do not run out.
  const brief = await httpJson<{ access_token: string }>(p, `https://graph.facebook.com/${GRAPH}/oauth/access_token?${new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: redirectUri(p), code })}`, ctx);
  const t = await httpJson<{ access_token: string }>(p, `https://graph.facebook.com/${GRAPH}/oauth/access_token?${new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: app.clientId, client_secret: app.clientSecret, fb_exchange_token: brief.access_token })}`, ctx);
  const pages = await httpJson<{ data: Array<{ id: string; name: string; access_token: string; instagram_business_account?: { id: string } }> }>(p, `https://graph.facebook.com/${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${encodeURIComponent(t.access_token)}`, ctx);
  if (p === 'instagram') {
    return pages.data.filter((pg) => pg.instagram_business_account).map((pg) => ({ displayName: `${pg.name} (Instagram)`, externalId: pg.instagram_business_account!.id, tokens: { accessToken: pg.access_token }, scopes: [], expiresAt: null }));
  }
  return pages.data.map((pg) => ({ displayName: pg.name, externalId: pg.id, tokens: { accessToken: pg.access_token }, scopes: [], expiresAt: null }));
}

const basic = (app: OAuthApp) => `Basic ${Buffer.from(`${encodeURIComponent(app.clientId)}:${encodeURIComponent(app.clientSecret)}`).toString('base64')}`;

/** Refresh an expiring access token where the platform supports it. */
export async function refreshTokens(p: OAuthPlatform, app: OAuthApp, tokens: Record<string, string>): Promise<{ tokens: Record<string, string>; expiresAt: Date } | null> {
  const ctx = { credentials: {} };
  if (p === 'youtube' && tokens.refreshToken) {
    const t = await httpJson<{ access_token: string; expires_in: number }>('youtube', 'https://oauth2.googleapis.com/token', ctx, {
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, refresh_token: tokens.refreshToken, grant_type: 'refresh_token' }).toString(),
    });
    return { tokens: { ...tokens, accessToken: t.access_token }, expiresAt: new Date(Date.now() + t.expires_in * 1000) };
  }
  if (p === 'tiktok' && tokens.refreshToken) {
    const t = await httpJson<{ access_token: string; refresh_token: string; expires_in: number }>('tiktok', 'https://open.tiktokapis.com/v2/oauth/token/', ctx, {
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_key: app.clientId, client_secret: app.clientSecret, grant_type: 'refresh_token', refresh_token: tokens.refreshToken }).toString(),
    });
    return { tokens: { ...tokens, accessToken: t.access_token, refreshToken: t.refresh_token }, expiresAt: new Date(Date.now() + t.expires_in * 1000) };
  }
  if (p === 'x' && tokens.refreshToken) {
    const t = await httpJson<{ access_token: string; refresh_token?: string; expires_in: number }>('x', 'https://api.x.com/2/oauth2/token', ctx, { headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: basic(app) }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refreshToken }).toString() });
    return { tokens: { ...tokens, accessToken: t.access_token, refreshToken: t.refresh_token ?? tokens.refreshToken }, expiresAt: new Date(Date.now() + t.expires_in * 1000) };
  }
  return null;
}
