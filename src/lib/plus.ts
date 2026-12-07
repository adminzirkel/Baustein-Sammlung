// Noppi Bricks Plus: Kauf über Google Play (nur in der Android-App aus dem Play Store).
//
// In der Android-App (Trusted Web Activity) stellt Chrome die Digital Goods API bereit; gekauft wird
// mit der Payment Request API und der Zahlungsart von Google Play. Die Kauf-Kennung prüft der Server
// bei Google und schaltet Plus für das Online-Konto frei – damit gilt es auch im Browser am PC.
import { SUPABASE_PUBLISHABLE_KEY } from '../config';
import { getAccessToken, getCloudState, refreshPlus, subscribeCloud } from './cloud';
import { ENDPOINT } from './finder';

import { LOCALE, t } from '../i18n';
import { serverText } from '../i18n/server';

export const PLAY_BILLING = 'https://play.google.com/billing';
export const PLUS_ITEMS = ['plus_monat', 'plus_jahr'] as const;
export type PlusItem = (typeof PLUS_ITEMS)[number];

interface ItemDetails {
  itemId: string;
  title?: string;
  price: { currency: string; value: string };
  subscriptionPeriod?: string;
}
interface PurchaseDetails {
  itemId: string;
  purchaseToken: string;
}
interface DigitalGoodsService {
  getDetails(itemIds: string[]): Promise<ItemDetails[]>;
  listPurchases(): Promise<PurchaseDetails[]>;
}
type WithDigitalGoods = Window & { getDigitalGoodsService?: (provider: string) => Promise<DigitalGoodsService> };

let servicePromise: Promise<DigitalGoodsService | null> | null = null;

/** Google-Play-Abrechnung, wenn die App aus dem Play Store gestartet wurde; sonst null */
export function playBilling(): Promise<DigitalGoodsService | null> {
  if (!servicePromise) {
    const w = window as WithDigitalGoods;
    servicePromise =
      typeof w.getDigitalGoodsService === 'function' && 'PaymentRequest' in window
        ? w.getDigitalGoodsService(PLAY_BILLING).catch(() => null)
        : Promise.resolve(null);
  }
  return servicePromise;
}

export interface PlusOffer {
  item: PlusItem;
  /** z. B. „1,99 €“ */
  price: string;
  /** „Monat“ oder „Jahr“ */
  period: string;
}

export function formatPrice(p: { currency: string; value: string }): string {
  const n = Number(p.value);
  if (!Number.isFinite(n)) return p.value;
  try {
    return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: p.currency }).format(n);
  } catch {
    return `${p.value} ${p.currency}`;
  }
}

export async function plusOffers(): Promise<PlusOffer[]> {
  const s = await playBilling();
  if (!s) return [];
  const details = await s.getDetails([...PLUS_ITEMS]);
  return PLUS_ITEMS.flatMap((item) => {
    const d = details.find((x) => x.itemId === item);
    return d ? [{ item, price: formatPrice(d.price), period: item === 'plus_jahr' ? 'Jahr' : 'Monat' }] : [];
  });
}

export interface VerifyResult {
  plus: boolean;
  until: string | null;
}

/** Kauf-Kennung beim Server prüfen lassen (ohne Kennung: gespeicherten Kauf erneut prüfen) */
export async function verifyPurchase(purchaseToken?: string): Promise<VerifyResult> {
  const token = await getAccessToken();
  if (!token) throw new Error(t('Plus gehört zu deinem Online-Konto. Bitte zuerst anmelden.'));
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(purchaseToken ? { action: 'plus', purchaseToken } : { action: 'plus' }),
    });
  } catch {
    throw new Error(t('Keine Verbindung zum Server. Bist du online?'));
  }
  const data = (await res.json().catch(() => ({}))) as Partial<VerifyResult> & { error?: string };
  if (!res.ok) throw new Error(serverText(data.error) || t('Fehler {0} bei der Prüfung des Kaufs.', [res.status]));
  return { plus: !!data.plus, until: data.until ?? null };
}

/** Plus kaufen. Abbrechen im Google-Dialog wirft einen AbortError. */
export async function buyPlus(item: PlusItem): Promise<VerifyResult> {
  if (getCloudState().phase !== 'bereit') throw new Error(t('Plus gehört zu deinem Online-Konto. Bitte zuerst anmelden.'));
  if (!(await playBilling())) throw new Error(t('Plus kannst du in der Android-App aus dem Play Store abschließen.'));
  const request = new PaymentRequest([{ supportedMethods: PLAY_BILLING, data: { sku: item } }], {
    total: { label: t('Noppi Bricks Plus'), amount: { currency: 'EUR', value: '0' } },
  });
  const response = await request.show();
  const purchaseToken = (response.details as { purchaseToken?: string } | null)?.purchaseToken;
  if (!purchaseToken) {
    await response.complete('fail');
    throw new Error(t('Google Play hat keinen Kauf gemeldet.'));
  }
  try {
    const r = await verifyPurchase(purchaseToken);
    await response.complete(r.plus ? 'success' : 'fail');
    await refreshPlus();
    return r;
  } catch (e) {
    await response.complete('fail').catch(() => undefined);
    throw e;
  }
}

/** Käufe aus Google Play erneut zuordnen (z. B. nach Neuinstallation oder wenn die Prüfung abgebrochen ist) */
export async function restorePurchases(): Promise<number> {
  const s = await playBilling();
  if (!s) return 0;
  const purchases = (await s.listPurchases()).filter((p) => (PLUS_ITEMS as readonly string[]).includes(p.itemId));
  let ok = 0;
  for (const p of purchases) {
    if ((await verifyPurchase(p.purchaseToken)).plus) ok++;
  }
  if (purchases.length) await refreshPlus();
  return ok;
}

// --- Automatisch: Verlängerung nachprüfen, offene Käufe zuordnen ---

const CHECKED_KEY = 'bs-plus-geprueft';
let started = false;

/**
 * Läuft ein Abo aus Google Play ab, fragt die App einmal am Tag beim Server nach (der prüft bei Google,
 * ob es verlängert wurde). In der Android-App werden außerdem Käufe ohne Zuordnung nachgeholt.
 */
export function initPlus() {
  if (started) return;
  started = true;
  subscribeCloud(async (s) => {
    if (s.phase !== 'bereit' || !s.plus || s.plus.plus) return;
    let last = 0;
    try {
      last = Number(localStorage.getItem(CHECKED_KEY)) || 0;
    } catch {
      /* kein Speicherzugriff */
    }
    if (Date.now() - last < 24 * 3600_000) return;
    try {
      localStorage.setItem(CHECKED_KEY, String(Date.now()));
    } catch {
      /* egal */
    }
    try {
      if (s.plus.source === 'play') {
        if ((await verifyPurchase()).plus) await refreshPlus();
      } else if (await playBilling()) {
        await restorePurchases();
      }
    } catch (e) {
      console.warn('Plus nicht geprüft', e);
    }
  });
}
