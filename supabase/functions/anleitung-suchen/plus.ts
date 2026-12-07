// Baustein-Sammlung Plus: Käufe aus Google Play prüfen.
//
// Nötige Secrets in Supabase (werden erst gebraucht, wenn die App im Play Store ist):
//   PLAY_PACKAGE_NAME            Paketname der Android-App
//   GOOGLE_PLAY_SERVICE_ACCOUNT  JSON-Schlüssel eines Dienstkontos mit Zugriff auf die Play Console
//                                (Berechtigung „Finanzdaten ansehen, Bestellungen und Abos verwalten“)
// Die Kauf-Kennung kommt von der App; geprüft wird sie ausschließlich hier bei Google.

export const PLUS_PRODUCTS = new Set(['plus_monat', 'plus_jahr']);

/** Diese Zustände berechtigen bis zum Ablaufdatum (gekündigt = läuft bis zum Ende der bezahlten Zeit) */
const VALID_STATES = new Set(['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED']);

interface EnvLike {
  get(name: string): string | undefined;
}

export interface PlayConfig {
  packageName: string;
  clientEmail: string;
  privateKey: string;
}

export function playConfig(env: EnvLike): PlayConfig | null {
  const packageName = env.get('PLAY_PACKAGE_NAME') ?? '';
  const raw = env.get('GOOGLE_PLAY_SERVICE_ACCOUNT') ?? '';
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i.test(packageName) || !raw) return null;
  try {
    const sa = JSON.parse(raw) as { client_email?: string; private_key?: string };
    if (!sa.client_email || !sa.private_key) return null;
    return { packageName, clientEmail: sa.client_email, privateKey: sa.private_key };
  } catch {
    return null;
  }
}

export class PlayError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
};
const b64urlText = (t: string) => b64url(new TextEncoder().encode(t));

function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

/** Zugangstoken für die Google-Play-Schnittstelle (Dienstkonto, signiert mit RS256) */
export async function googleAccessToken(cfg: PlayConfig, fetchImpl: typeof fetch, now = Date.now()): Promise<string> {
  const iat = Math.floor(now / 1000);
  const header = b64urlText(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64urlText(
    JSON.stringify({
      iss: cfg.clientEmail,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp: iat + 3600,
    }),
  );
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(cfg.privateKey), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`)));
  const assertion = `${header}.${claims}.${b64url(sig)}`;
  const r = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
  });
  const data = (await r.json().catch(() => ({}))) as { access_token?: string };
  if (!r.ok || !data.access_token) throw new PlayError('Google Play ist gerade nicht erreichbar.', 502);
  return data.access_token;
}

export interface PlaySubscription {
  state: string;
  productId: string;
  /** Ende der bezahlten Zeit (ISO) */
  expires: string | null;
  acknowledged: boolean;
  /** berechtigt jetzt zu Plus */
  valid: boolean;
}

const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';

export async function getSubscription(
  cfg: PlayConfig,
  purchaseToken: string,
  accessToken: string,
  fetchImpl: typeof fetch,
  now = Date.now(),
): Promise<PlaySubscription> {
  const url = `${API}/${encodeURIComponent(cfg.packageName)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;
  const r = await fetchImpl(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (r.status === 400 || r.status === 404 || r.status === 410) throw new PlayError('Google Play kennt diesen Kauf nicht.', 400);
  if (!r.ok) throw new PlayError('Google Play ist gerade nicht erreichbar.', 502);
  const d = (await r.json()) as {
    subscriptionState?: string;
    acknowledgementState?: string;
    lineItems?: { productId?: string; expiryTime?: string }[];
  };
  const items = d.lineItems ?? [];
  const productId = items.find((i) => i.productId)?.productId ?? '';
  const times = items.map((i) => Date.parse(i.expiryTime ?? '')).filter((t) => Number.isFinite(t));
  const expiresMs = times.length ? Math.max(...times) : NaN;
  const state = d.subscriptionState ?? '';
  return {
    state,
    productId,
    expires: Number.isFinite(expiresMs) ? new Date(expiresMs).toISOString() : null,
    acknowledged: d.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    valid: VALID_STATES.has(state) && Number.isFinite(expiresMs) && expiresMs > now,
  };
}

/** Kauf bestätigen – sonst erstattet Google ihn nach drei Tagen automatisch */
export async function acknowledge(
  cfg: PlayConfig,
  productId: string,
  purchaseToken: string,
  accessToken: string,
  fetchImpl: typeof fetch,
): Promise<void> {
  const url = `${API}/${encodeURIComponent(cfg.packageName)}/purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`;
  const r = await fetchImpl(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!r.ok) throw new PlayError('Der Kauf konnte bei Google Play nicht bestätigt werden.', 502);
}

// --- Datenbank (mit dem Server-Schlüssel, nur für die beiden Plus-Funktionen freigegeben) ---

function serviceKey(env: EnvLike): string {
  return env.get('SUPABASE_SERVICE_ROLE_KEY') ?? env.get('PLUS_SERVICE_KEY') ?? '';
}

async function rpc<T>(env: EnvLike, fetchImpl: typeof fetch, fn: string, args: Record<string, unknown>): Promise<T> {
  const key = serviceKey(env);
  if (!key) throw new PlayError('Plus ist auf dem Server noch nicht eingerichtet.', 503);
  const r = await fetchImpl(`${env.get('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new PlayError('Plus konnte gerade nicht gespeichert werden.', 502);
  return (await r.json()) as T;
}

export interface PlusResult {
  plus: boolean;
  until: string | null;
  product?: string;
}

/**
 * Kauf prüfen und dem Konto zuordnen. Ohne Kauf-Kennung wird der gespeicherte Kauf des Kontos
 * erneut geprüft (Verlängerung, Kündigung, Ablauf).
 */
export async function verifyPlus(
  env: EnvLike,
  fetchImpl: typeof fetch,
  userId: string,
  purchaseToken: string | null,
  now = Date.now(),
): Promise<PlusResult> {
  const cfg = playConfig(env);
  if (!cfg) throw new PlayError('Käufe über Google Play sind noch nicht eingerichtet.', 503);
  let token = purchaseToken;
  if (!token) {
    const rows = await rpc<{ purchase_token: string | null }[]>(env, fetchImpl, 'play_token_of', { p_user: userId });
    token = rows[0]?.purchase_token ?? null;
    if (!token) return { plus: false, until: null };
  }
  const access = await googleAccessToken(cfg, fetchImpl, now);
  const sub = await getSubscription(cfg, token, access, fetchImpl, now);
  if (!PLUS_PRODUCTS.has(sub.productId)) throw new PlayError('Das ist kein Plus-Abo.', 400);
  const saved = await rpc<string>(env, fetchImpl, 'set_play_plus', {
    p_user: userId,
    p_token: token,
    p_product: sub.productId,
    // nicht (mehr) berechtigt: sofort abgelaufen
    p_expires: sub.valid ? sub.expires : new Date(now - 1000).toISOString(),
    p_state: sub.state,
  });
  if (saved === 'anderes-konto') throw new PlayError('Dieser Kauf gehört zu einem anderen Online-Konto.', 409);
  if (sub.valid && !sub.acknowledged) await acknowledge(cfg, sub.productId, token, access, fetchImpl);
  return { plus: sub.valid, until: sub.valid ? sub.expires : null, product: sub.productId };
}
