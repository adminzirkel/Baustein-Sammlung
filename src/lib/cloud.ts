// Online-Konto: Anmeldung mit Passwort + Authenticator-App (TOTP) und automatischer Abgleich.
//
// Die Supabase-Bibliothek wird erst geladen, wenn sie gebraucht wird (angemeldet oder beim
// Anmelden), damit die App ohne Konto schlank bleibt.
import type { AuthChangeEvent, SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'preact/hooks';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config';
import { notifyChange, onLocalWrite, storePromise } from './db';
import { pendingCount, resetSyncState, syncOnce, type Remote, type RemoteRow } from './sync';

import { t } from '../i18n';

export type CloudPhase = 'aus' | 'laden' | 'abgemeldet' | 'mfa-einrichten' | 'mfa-pruefen' | 'bereit';

export interface CloudState {
  phase: CloudPhase;
  email?: string;
  syncing: boolean;
  lastSync?: number;
  pending: number;
  error?: string;
  /** Über den Link „Passwort vergessen“ angemeldet: neues Passwort setzen */
  recovery?: boolean;
  /** Hinweis nach Rückkehr über einen E-Mail-Link */
  notice?: string;
  /** Plus-Stand des Kontos; null: der Server kennt Plus (noch) nicht, undefined: noch nicht geladen */
  plus?: PlusStatus | null;
}

export interface PlusStatus {
  plus: boolean;
  source: 'play' | 'owner' | 'gift' | null;
  /** Ende der bezahlten Zeit (ISO), null = unbefristet bzw. kein Abo */
  until: string | null;
  product: string | null;
  /** Websuchen in diesem Monat */
  used: number;
  limit: number;
}

export const cloudAvailable = !__PREVIEW_BUILD__ && !!SUPABASE_URL && !!SUPABASE_PUBLISHABLE_KEY;

const AUTH_STORAGE_KEY = 'bs-auth';
const SYNC_DELAY = 8000;
const SYNC_INTERVAL = 3 * 60 * 1000;

let state: CloudState = { phase: cloudAvailable ? 'laden' : 'aus', syncing: false, pending: 0 };
const subscribers = new Set<(s: CloudState) => void>();

function update(patch: Partial<CloudState>) {
  state = { ...state, ...patch };
  for (const fn of subscribers) fn(state);
}

export function getCloudState() {
  return state;
}

/** Bei jeder Änderung des Anmelde- und Plus-Stands benachrichtigen */
export function subscribeCloud(fn: (s: CloudState) => void): () => void {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export function useCloud(): CloudState {
  const [s, setS] = useState(state);
  useEffect(() => {
    subscribers.add(setS);
    setS(state);
    return () => {
      subscribers.delete(setS);
    };
  }, []);
  return s;
}

// --- Supabase-Client ---
let clientPromise: Promise<SupabaseClient> | null = null;

function client(): Promise<SupabaseClient> {
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      const c = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          flowType: 'pkce',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: AUTH_STORAGE_KEY,
        },
      });
      // Im Rückruf keine weiteren Supabase-Aufrufe abwarten (Sperre der Bibliothek), daher entkoppelt
      c.auth.onAuthStateChange((event: AuthChangeEvent) => {
        if (event === 'PASSWORD_RECOVERY') update({ recovery: true });
        if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'MFA_CHALLENGE_VERIFIED' || event === 'PASSWORD_RECOVERY') {
          setTimeout(() => void refresh(), 0);
        }
      });
      return c;
    });
  }
  return clientPromise;
}

function appUrl() {
  return location.origin + location.pathname;
}

/** Parameter aus E-Mail-Links (?code=…, ?error=…) nach der Verarbeitung aus der Adresse entfernen. */
function cleanUrl() {
  if (location.search) history.replaceState(history.state, '', location.pathname + location.hash);
}

// --- Fehlermeldungen auf Deutsch ---
const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: t('E-Mail oder Passwort ist falsch.'),
  email_not_confirmed: t('Die E-Mail-Adresse ist noch nicht bestätigt. Bitte den Link in der E-Mail öffnen.'),
  user_already_exists: t('Für diese E-Mail-Adresse gibt es schon ein Konto. Bitte anmelden.'),
  email_exists: t('Für diese E-Mail-Adresse gibt es schon ein Konto. Bitte anmelden.'),
  signup_disabled: t('Neue Konten sind gesperrt. Bitte mit dem bestehenden Konto anmelden.'),
  weak_password: t('Das Passwort ist zu schwach (mindestens 12 Zeichen).'),
  over_email_send_rate_limit: t('Zu viele E-Mails in kurzer Zeit. Bitte in einer Stunde erneut versuchen.'),
  over_request_rate_limit: t('Zu viele Versuche. Bitte kurz warten.'),
  mfa_verification_failed: t('Der Code stimmt nicht oder ist abgelaufen. Bitte den aktuellen Code eingeben.'),
  mfa_challenge_expired: t('Zeit abgelaufen. Bitte den aktuellen Code erneut eingeben.'),
  same_password: t('Das neue Passwort muss sich vom alten unterscheiden.'),
  insufficient_aal: t('Bitte zuerst den Code aus der Authenticator-App eingeben.'),
  email_address_not_authorized:
    t('An diese Adresse darf Supabase ohne eigenen Mailserver keine E-Mails senden. Bitte die E-Mail-Adresse deines Supabase-Kontos verwenden.'),
};

export function authMessage(e: unknown): string {
  const err = e as { code?: string; message?: string; status?: number };
  if (err?.code && AUTH_MESSAGES[err.code]) return AUTH_MESSAGES[err.code];
  const msg = String(err?.message ?? e);
  if (/fetch|network|load failed/i.test(msg)) return t('Keine Verbindung zum Server. Bist du online?');
  if (/password.*(short|least|characters)/i.test(msg)) return AUTH_MESSAGES.weak_password;
  return msg;
}

// --- Plus ---
let plusAt = 0;
const PLUS_MAX_AGE = 10 * 60_000;

/** Plus-Stand vom Server (höchstens alle 10 Minuten, außer force). Fehlt die Funktion dort, gibt es kein Plus-Modell. */
async function loadPlus(c: SupabaseClient, force = false): Promise<PlusStatus | null> {
  if (!force && state.plus !== undefined && Date.now() - plusAt < PLUS_MAX_AGE) return state.plus;
  const { data, error } = await c.rpc('my_plus');
  if (error) {
    if (error.code === 'PGRST202' || /my_plus/.test(error.message)) {
      plusAt = Date.now();
      update({ plus: null });
      return null;
    }
    // vorübergehender Fehler: alten Stand behalten
    return state.plus ?? null;
  }
  const d = data as Partial<PlusStatus> | null;
  const plus: PlusStatus = {
    plus: !!d?.plus,
    source: d?.source ?? null,
    until: d?.until ?? null,
    product: d?.product ?? null,
    used: Number(d?.used) || 0,
    limit: Number(d?.limit) || 0,
  };
  plusAt = Date.now();
  update({ plus });
  return plus;
}

/** Plus-Stand neu laden (nach einem Kauf, beim Öffnen der Einstellungen) */
export async function refreshPlus(): Promise<PlusStatus | null> {
  if (state.phase !== 'bereit') return null;
  return loadPlus(await client(), true);
}

function syncMessage(e: unknown): string {
  const err = e as { code?: string; message?: string };
  const msg = String(err?.message ?? e);
  if (/fetch|network|load failed/i.test(msg)) {
    return t('Server nicht erreichbar. Offline? Oder das Supabase-Projekt ist pausiert (passiert nach 7 Tagen ohne Nutzung, im Supabase-Dashboard wieder starten).');
  }
  if (err?.code === '42501' || /row-level security/i.test(msg)) {
    if (state.plus && !state.plus.plus) return t('Der Abgleich gehört zu Plus. Deine Änderungen warten auf diesem Gerät.');
    return t('Zugriff verweigert. Bitte ab- und wieder anmelden.');
  }
  if (/JWT|token/i.test(msg)) return t('Anmeldung abgelaufen. Bitte neu anmelden.');
  return msg;
}

// --- Anmeldestatus ermitteln ---
let refreshing: Promise<void> | null = null;

export function refresh(): Promise<void> {
  if (!refreshing) {
    refreshing = doRefresh().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function doRefresh() {
  const c = await client();
  const fromLink = /[?&](code|error|error_description)=/.test(location.search);
  const { error: initError } = await c.auth.initialize();
  if (fromLink) {
    cleanUrl();
    if (initError) {
      update({
        notice:
          t('Der Link wurde verarbeitet, aber die Anmeldung über den Link hat auf diesem Gerät nicht geklappt. Falls du deine E-Mail-Adresse bestätigt hast: Melde dich jetzt mit E-Mail und Passwort an.'),
      });
    }
  }
  const {
    data: { session },
  } = await c.auth.getSession();
  if (!session) {
    stopSync();
    update({ phase: 'abgemeldet', email: undefined, recovery: false });
    return;
  }
  const email = session.user.email;
  const { data: aal, error } = await c.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !aal) {
    update({ phase: 'abgemeldet', email: undefined, error: error ? authMessage(error) : undefined });
    return;
  }
  if (aal.currentLevel === 'aal2') {
    update({ phase: 'bereit', email, notice: undefined });
    startSync();
  } else if (aal.nextLevel === 'aal2') {
    stopSync();
    update({ phase: 'mfa-pruefen', email });
  } else {
    stopSync();
    update({ phase: 'mfa-einrichten', email });
  }
}

/** Beim Start: Supabase nur laden, wenn ein Konto auf diesem Gerät angemeldet ist oder ein E-Mail-Link geöffnet wurde. */
export function initCloud() {
  if (!cloudAvailable) return;
  let hasSession = false;
  try {
    hasSession = !!localStorage.getItem(AUTH_STORAGE_KEY);
  } catch {
    /* kein Speicherzugriff */
  }
  const fromLink = /[?&](code|error|error_description)=/.test(location.search);
  if (!hasSession && !fromLink) {
    update({ phase: 'abgemeldet' });
    return;
  }
  refresh().catch((e) => update({ phase: 'abgemeldet', error: authMessage(e) }));
}

// --- Aktionen für die Oberfläche ---
export async function signUp(email: string, password: string): Promise<'bestaetigen' | 'angemeldet'> {
  const c = await client();
  const { data, error } = await c.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } });
  if (error) throw new Error(authMessage(error));
  if (data.session) {
    await refresh();
    return 'angemeldet';
  }
  return 'bestaetigen';
}

export async function signIn(email: string, password: string) {
  const c = await client();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(authMessage(error));
  update({ error: undefined, notice: undefined });
  await refresh();
}

export async function sendPasswordReset(email: string) {
  const c = await client();
  const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
  if (error) throw new Error(authMessage(error));
}

export async function setNewPassword(password: string) {
  const c = await client();
  const { error } = await c.auth.updateUser({ password });
  if (error) throw new Error(authMessage(error));
  update({ recovery: false });
}

/** Nur auf diesem Gerät abmelden; lokale Daten bleiben erhalten. */
export async function signOut() {
  const c = await client();
  stopSync();
  await c.auth.signOut({ scope: 'local' });
  plusAt = 0;
  update({ phase: 'abgemeldet', email: undefined, recovery: false, error: undefined, plus: undefined });
}

/**
 * Konto und alle online gespeicherten Daten und Fotos löschen. Die Daten auf den Geräten bleiben.
 * Erst die Fotos (die Datenbank darf Dateien im Speicher nicht selbst löschen), dann das Konto –
 * die Datensätze hängen am Konto und verschwinden mit ihm.
 */
export async function deleteAccount(): Promise<void> {
  if (state.phase !== 'bereit') throw new Error(t('Bitte zuerst mit Authenticator-Code anmelden.'));
  const c = await client();
  const {
    data: { user },
  } = await c.auth.getUser();
  if (!user) throw new Error(t('Nicht angemeldet.'));
  // Erst prüfen, ob der Server das Löschen schon kann – sonst wären nur die Fotos weg
  const probe = await c.rpc('my_plus');
  if (probe.error?.code === 'PGRST202') throw new Error(t('Konto löschen ist auf dem Server noch nicht eingerichtet. Bitte später noch einmal versuchen.'));
  stopSync();
  try {
    const bucket = c.storage.from('photos');
    for (let round = 0; ; round++) {
      const { data, error } = await bucket.list(user.id, { limit: 100 });
      if (error) throw new Error(t('Fotos konnten nicht gelöscht werden: ') + error.message);
      const names = (data ?? []).filter((f) => f.name && f.id).map((f) => `${user.id}/${f.name}`);
      if (!names.length) break;
      const { data: gone, error: e2 } = await bucket.remove(names);
      if (e2) throw new Error(t('Fotos konnten nicht gelöscht werden: ') + e2.message);
      if (!gone?.length || round > 500) throw new Error(t('Fotos konnten nicht gelöscht werden. Bitte später noch einmal versuchen.'));
    }
    const { error } = await c.rpc('delete_my_account');
    if (error) throw new Error(t('Das Konto konnte nicht gelöscht werden: ') + error.message);
  } catch (e) {
    startSync();
    throw e;
  }
  await resetSyncState(await storePromise);
  await c.auth.signOut({ scope: 'local' });
  plusAt = 0;
  update({ phase: 'abgemeldet', email: undefined, recovery: false, error: undefined, lastSync: undefined, pending: 0, plus: undefined });
}

export interface TotpSetup {
  factorId: string;
  /** QR-Code als Bild (data:-URL) zum Scannen mit einem zweiten Gerät */
  qr: string;
  /** Schlüssel zum Abtippen */
  secret: string;
  /** otpauth://-Link: öffnet die Authenticator-App auf demselben Handy */
  uri: string;
}

export async function startTotpSetup(): Promise<TotpSetup> {
  const c = await client();
  // Abgebrochene frühere Einrichtungen entfernen
  const { data: list } = await c.auth.mfa.listFactors();
  for (const f of list?.all ?? []) {
    if (f.factor_type === 'totp' && f.status === 'unverified') await c.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await c.auth.mfa.enroll({
    factorType: 'totp',
    issuer: t('Noppi Bricks'),
    friendlyName: 'Authenticator ' + new Date().toISOString().slice(0, 16).replace('T', ' '),
  });
  if (error) throw new Error(authMessage(error));
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri };
}

export async function verifyTotp(code: string, factorId?: string) {
  const c = await client();
  let id = factorId;
  if (!id) {
    const { data, error } = await c.auth.mfa.listFactors();
    if (error) throw new Error(authMessage(error));
    id = data.totp.find((f) => f.status === 'verified')?.id;
    if (!id) throw new Error(t('Keine Authenticator-App eingerichtet.'));
  }
  const { error } = await c.auth.mfa.challengeAndVerify({ factorId: id, code: code.replace(/\s/g, '') });
  if (error) throw new Error(authMessage(error));
  await refresh();
}

/** Zugangstoken der aktuellen Sitzung (nur mit Authenticator-Code), sonst null. */
export async function getAccessToken(): Promise<string | null> {
  if (state.phase !== 'bereit') return null;
  const c = await client();
  const {
    data: { session },
  } = await c.auth.getSession();
  return session?.access_token ?? null;
}

// --- Abgleich ---
function makeRemote(c: SupabaseClient, uid: string): Remote {
  const bucket = () => c.storage.from('photos');
  return {
    uid,
    async pull(since, limit) {
      let q = c
        .from('records')
        .select('kind,id,data,updated_at,deleted,synced_at')
        .order('synced_at', { ascending: true })
        .order('kind', { ascending: true })
        .order('id', { ascending: true })
        .limit(limit);
      if (since) q = q.gte('synced_at', since);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as RemoteRow[];
    },
    async push(rows) {
      const payload = rows.map((r) => ({
        user_id: uid,
        kind: r.kind,
        id: r.id,
        data: r.data,
        updated_at: r.updated_at,
        deleted: r.deleted,
      }));
      const { error } = await c.from('records').upsert(payload, { onConflict: 'user_id,kind,id' });
      if (error) throw error;
    },
    async uploadPhoto(name, blob) {
      const { error } = await bucket().upload(name, blob, { upsert: true, contentType: blob.type || 'image/jpeg' });
      if (error) throw error;
    },
    async downloadPhoto(name) {
      const { data, error } = await bucket().download(name);
      if (error) {
        // Noch nicht hochgeladen oder vorübergehender Fehler: beim nächsten Abgleich erneut versuchen
        console.warn('Foto nicht geladen', name, error.message);
        return null;
      }
      return data;
    },
    async deletePhoto(name) {
      const { error } = await bucket().remove([name]);
      if (error) throw error;
    },
  };
}

let timer: ReturnType<typeof setTimeout> | undefined;
let interval: ReturnType<typeof setInterval> | undefined;
let running = false;
let again = false;
let listening = false;

async function updatePending() {
  update({ pending: await pendingCount(await storePromise) });
}

export function scheduleSync(delay = SYNC_DELAY) {
  if (state.phase !== 'bereit') return;
  clearTimeout(timer);
  timer = setTimeout(() => void runSync(), delay);
}

export async function runSync(): Promise<void> {
  if (state.phase !== 'bereit') return;
  if (running) {
    again = true;
    return;
  }
  clearTimeout(timer);
  running = true;
  update({ syncing: true });
  try {
    const c = await client();
    const {
      data: { session },
    } = await c.auth.getSession();
    if (!session) {
      await refresh();
      return;
    }
    // Ohne Plus nur herunterladen; kennt der Server Plus noch nicht, wie bisher abgleichen
    const plus = await loadPlus(c);
    await syncOnce(await storePromise, makeRemote(c, session.user.id), notifyChange, { readOnly: !!plus && !plus.plus });
    update({ lastSync: Date.now(), error: undefined });
  } catch (e) {
    console.warn('Abgleich fehlgeschlagen', e);
    // Plus womöglich gerade abgelaufen: beim nächsten Mal frisch fragen
    if ((e as { code?: string })?.code === '42501') plusAt = 0;
    update({ error: syncMessage(e) });
  } finally {
    running = false;
    update({ syncing: false });
    await updatePending().catch(() => undefined);
    if (again) {
      again = false;
      scheduleSync(1000);
    }
  }
}

function onVisibility() {
  if (document.visibilityState === 'hidden') {
    // Beim Verlassen der App sofort hochladen, damit der PC den neuesten Stand hat
    if (state.pending > 0) void runSync();
  } else {
    scheduleSync(500);
  }
}

function startSync() {
  if (!listening) {
    listening = true;
    onLocalWrite(() => {
      if (state.phase !== 'bereit') return;
      update({ pending: Math.max(state.pending, 1) });
      scheduleSync();
    });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', () => scheduleSync(500));
  }
  clearInterval(interval);
  interval = setInterval(() => {
    if (document.visibilityState === 'visible') void runSync();
  }, SYNC_INTERVAL);
  scheduleSync(300);
}

function stopSync() {
  clearTimeout(timer);
  clearInterval(interval);
}

