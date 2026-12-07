import { useEffect, useState } from 'preact/hooks';
import { Icon, toast } from '../components/ui';
import { cloudAvailable, refreshPlus, useCloud } from '../lib/cloud';
import { buyPlus, playBilling, plusOffers, restorePurchases, type PlusOffer } from '../lib/plus';

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

const BENEFITS = [
  'Abgleich zwischen Handy, Tablet und PC – mit Set- und Tagebuch-Fotos',
  'Mehr Websuchen im Monat: Anleitungssuche, Set-Daten und Strichcode',
  'Hilft, die Server-Kosten zu decken – danke!',
];

/** Baustein-Sammlung Plus: Stand, Kontingent und Kauf (nur in der Android-App aus dem Play Store) */
export function PlusSection() {
  const c = useCloud();
  const [offers, setOffers] = useState<PlusOffer[] | null>(null);
  const [inPlay, setInPlay] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (c.phase === 'bereit') refreshPlus().catch(() => undefined);
  }, [c.phase]);
  useEffect(() => {
    playBilling().then((s) => {
      setInPlay(!!s);
      if (s) plusOffers().then(setOffers, () => setOffers([]));
    });
  }, []);

  // Der Server kennt Plus noch nicht, oder es gibt gar kein Online-Konto: nichts anzeigen
  if (!cloudAvailable || c.plus === null) return null;

  const p = c.plus;
  const buy = async (o: PlusOffer) => {
    setBusy(true);
    try {
      const r = await buyPlus(o.item);
      toast(r.plus ? 'Danke! Plus ist jetzt aktiv.' : 'Der Kauf wurde nicht abgeschlossen.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const restore = async () => {
    setBusy(true);
    try {
      const n = await restorePurchases();
      toast(n ? 'Plus wiederhergestellt.' : 'Kein aktives Plus-Abo in Google Play gefunden.');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section class="section plus-section">
      <h3 class="section-title">Baustein-Sammlung Plus</h3>
      {c.phase !== 'bereit' ? (
        <p class="muted">
          Plus gehört zu deinem Online-Konto: Abgleich zwischen deinen Geräten und mehr Websuchen. Ohne Konto bleibt alles wie gewohnt auf
          diesem Gerät – kostenlos.
        </p>
      ) : !p ? (
        <p class="muted">Lade …</p>
      ) : p.plus ? (
        <>
          <div class="plus-status">
            <span class="plus-badge">
              <Icon name="check" size={16} /> Plus aktiv
            </span>
            <small class="muted">
              {p.source === 'play' && p.until
                ? `bezahlt bis ${formatDate(p.until)} – verlängert sich automatisch, solange das Abo läuft`
                : 'unbefristet'}
            </small>
          </div>
          <p class="muted small">
            Websuchen diesen Monat: {p.used} von {p.limit}
          </p>
          {p.source === 'play' && inPlay && (
            <a
              class="btn btn-ghost btn-small"
              href="https://play.google.com/store/account/subscriptions"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abo in Google Play verwalten
            </a>
          )}
        </>
      ) : (
        <>
          <ul class="plain-list plus-benefits">
            {BENEFITS.map((b) => (
              <li>{b}</li>
            ))}
          </ul>
          <p class="muted small">
            Websuchen diesen Monat: {p.used} von {p.limit} kostenlos. Ohne Plus werden deine Daten weiter heruntergeladen, eigene Änderungen
            warten aber auf dem Gerät, bis Plus aktiv ist.
          </p>
          {inPlay ? (
            <>
              <div class="btn-row">
                {(offers ?? []).map((o) => (
                  <button class="btn btn-primary" disabled={busy} onClick={() => buy(o)}>
                    {o.price} im {o.period}
                  </button>
                ))}
                {offers?.length === 0 && <p class="muted small">Die Angebote konnten gerade nicht geladen werden.</p>}
              </div>
              <button class="btn btn-ghost btn-small" disabled={busy} onClick={restore}>
                Kauf wiederherstellen
              </button>
              <p class="muted small">Abgerechnet über Google Play, jederzeit kündbar.</p>
            </>
          ) : (
            <p class="muted small">Plus schließt du in der Android-App aus dem Play Store ab. Danach gilt es auch hier im Browser.</p>
          )}
        </>
      )}
    </section>
  );
}
