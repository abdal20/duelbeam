import { createHash, createPrivateKey, randomBytes, sign } from 'node:crypto';

const stop = (status, message) => Object.assign(new Error(message), { status, shown: true });
const PROVIDERS = ['apple', 'google', 'email'];
export const sha = (text, how = 'base64url') => createHash('sha256').update(text).digest(how);

/* a•••@gmail.com. The full address stays with Supabase. */
export function hideEmail(email) {
  const [name, host] = String(email ?? '').split('@');
  return host ? `${name.slice(0, 1)}•••@${host}` : null;
}

/* Talks to Supabase Auth from the server only. Browsers and phones never see a Supabase key or token. */
export class Identity {
  constructor({ url = '', key = '', secret = '', apple = {} } = {}) {
    Object.assign(this, { url: url.replace(/\/$/, ''), key, secret, apple });
    this.on = !!(url && key && secret);
    this.found = { at: 0, list: [] };
  }

  async ask(path, { method = 'POST', body, token, admin = false } = {}) {
    const key = admin ? this.secret : this.key;
    /* Older Supabase secrets are tokens and also belong in Authorization. New ones only go in apikey. */
    const bearer = token ?? (admin && key.startsWith('eyJ') ? key : null);
    let answer;
    try {
      answer = await fetch(`${this.url}/auth/v1/${path}`, {
        method, headers: { apikey: key, ...(bearer && { Authorization: `Bearer ${bearer}` }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw stop(503, 'Signing in is not working right now. Try again in a moment.');
    }
    const data = await answer.json().catch(() => ({}));
    if (answer.ok) return data;
    const code = data.error_code ?? data.code ?? data.error ?? '';
    if (admin && answer.status === 404) return null;
    if (code === 'over_email_send_rate_limit') throw stop(429, 'Too many sign-in emails were sent. Try again in an hour, or sign in another way.');
    if (answer.status === 429) throw stop(429, 'Too many tries. Wait a minute, then try again.');
    if (code === 'otp_expired') throw stop(400, 'That code is wrong or too old. Check it, or ask for a new one.');
    if (code === 'email_address_not_authorized') throw stop(503, 'Email sign-in isn’t open for everyone yet. Sign in another way, or play as a guest.');
    if (/email_address|validation_failed/.test(code)) throw stop(400, 'That email address doesn’t work. Check the spelling.');
    console.error('Supabase refused:', path.split('?')[0], answer.status, code);
    throw stop(502, 'Signing in didn’t work. Try again in a moment.');
  }

  /* Which sign-in methods are switched on in Supabase. */
  async providers() {
    if (!this.on) return [];
    if (Date.now() - this.found.at > 300000) {
      const settings = await this.ask('settings', { method: 'GET' }).catch(() => null);
      this.found = settings ? { at: Date.now(), list: PROVIDERS.filter((p) => settings.external?.[p]) } : { at: Date.now() - 270000, list: this.found.list };
    }
    return this.found.list;
  }

  /* Supabase checks the token itself here, so nothing a client says about who it is gets believed. */
  async who(token) {
    const user = await this.ask('user', { method: 'GET', token });
    if (!user?.id || user.is_anonymous || !(user.email_confirmed_at || user.confirmed_at)) throw stop(403, 'That account isn’t confirmed yet.');
    this.ask('logout?scope=local', { token }).catch(() => {});
    const providers = (user.app_metadata?.providers ?? [user.app_metadata?.provider]).filter((p) => PROVIDERS.includes(p));
    return { subject: user.id, providers: providers.length ? providers : ['email'], hint: hideEmail(user.email) };
  }

  startOAuth(provider, back) {
    const verifier = randomBytes(48).toString('base64url');
    const query = new URLSearchParams({ provider, redirect_to: back, code_challenge: sha(verifier), code_challenge_method: 's256' });
    if (provider === 'google') query.set('prompt', 'select_account');
    return { verifier, url: `${this.url}/auth/v1/authorize?${query}` };
  }

  async finishSignIn(code, verifier) {
    return this.who((await this.ask('token?grant_type=pkce', { body: { auth_code: code, code_verifier: verifier } })).access_token);
  }

  /* The email holds a code, a link or both. That depends on the template in Supabase. back is where the link leads. */
  async sendCode(email, back) {
    const verifier = back ? randomBytes(48).toString('base64url') : null;
    await this.ask(back ? `otp?${new URLSearchParams({ redirect_to: back })}` : 'otp', { body: { email, create_user: true, ...(back && { code_challenge: sha(verifier), code_challenge_method: 's256' }) } });
    return verifier;
  }

  async checkCode(email, token) {
    return this.who((await this.ask('verify', { body: { type: 'email', email, token } })).access_token);
  }

  async appleToken(idToken, nonce) {
    return this.who((await this.ask('token?grant_type=id_token', { body: { provider: 'apple', id_token: idToken, nonce } })).access_token);
  }

  async remove(subject) {
    await this.ask(`admin/users/${subject}`, { method: 'DELETE', admin: true });
  }

  /* Apple wants its permission handed back when an account is deleted. It needs a fresh code from the phone and the key from the developer page. */
  async revokeApple(code) {
    const { team, keyId, privateKey, bundle } = this.apple;
    if (!(team && keyId && privateKey && bundle && code)) return false;
    const now = Math.floor(Date.now() / 1000);
    const part = (data) => Buffer.from(JSON.stringify(data)).toString('base64url');
    const text = `${part({ alg: 'ES256', kid: keyId })}.${part({ iss: team, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: bundle })}`;
    const secret = `${text}.${sign('sha256', Buffer.from(text), { key: createPrivateKey(privateKey.replace(/\\n/g, '\n')), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
    const post = (path, fields) => fetch(`${this.apple.api ?? 'https://appleid.apple.com'}/auth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: bundle, client_secret: secret, ...fields }).toString(), signal: AbortSignal.timeout(15000) });
    const tokens = await (await post('token', { code, grant_type: 'authorization_code' })).json();
    if (!tokens.refresh_token) return false;
    return (await post('revoke', { token: tokens.refresh_token, token_type_hint: 'refresh_token' })).ok;
  }
}
