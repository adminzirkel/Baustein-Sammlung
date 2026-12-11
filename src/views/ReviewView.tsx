// Jahresrückblick „Dein Jahr in Steinen“: vom 26. Dezember bis 6. Januar auf der Startseite und in der
// Statistik verlinkt. Alles wird auf dem Gerät berechnet; das Bild zum Teilen entsteht ebenfalls hier.
import { useState } from 'preact/hooks';
import { BrandBadge, Icon, TopBar, toast } from '../components/ui';
import { Noppi } from '../components/Noppi';
import { StickerGlyph } from '../components/Stickers';
import { YearBricks } from '../components/Review';
import { pick, useCatalog } from '../lib/catalog';
import { storePromise } from '../lib/db';
import { now } from '../lib/feasts';
import { useData } from '../lib/hooks';
import { computeReview, reviewYear } from '../lib/review';
import { back } from '../lib/router';
import { renderReviewImage, sharePng } from '../lib/shareImage';
import { readEarned } from '../lib/stickers';
import { formatDuration, nf } from '../lib/util';

import { t } from '../i18n';

export function ReviewView() {
  const catalog = useCatalog();
  const { year, sofar } = reviewYear(now());
  const data = useData(async () => {
    const s = await storePromise;
    return { sets: await s.sets.all(), ins: await s.instructions.all() };
  });
  const [sharing, setSharing] = useState(false);
  if (!data) return <div class="loading">{t('Rechne …')}</div>;

  const r = computeReview(data.sets, data.ins, year, readEarned() ?? {});
  const fav = r.favourite ? pick(catalog, r.favourite.id) : null;
  // ganze Stunden passen besser in die Kachel; unter einer Stunde in Minuten
  const time =
    r.buildMs >= 3_600_000
      ? t('{0} Std.', [nf.format(Math.round(r.buildMs / 3_600_000))])
      : r.buildMs >= 60_000
        ? formatDuration(r.buildMs)
        : '–';
  const setsWord = (n: number) => (n === 1 ? t('1 neues Set') : t('{0} neue Sets', [nf.format(n)]));
  const closing = r.empty
    ? t('Dieses Jahr war es ruhig im Laden. {0} bauen wir wieder zusammen!', [year + 1])
    : sofar
      ? t('Das Jahr läuft noch – ab dem 26. Dezember zeige ich dir hier den ganzen Rückblick.')
      : t('Was für ein Jahr! Ich freu mich schon auf {0} mit dir.', [year + 1]);

  const share = async () => {
    setSharing(true);
    try {
      const lines: { text: string; color: string }[] = [];
      if (fav && r.favourite)
        lines.push({ text: t('Lieblingshersteller: {0} ({1})', [fav.name, setsWord(r.favourite.sets)]), color: fav.color });
      if (r.biggest) lines.push({ text: t('Größtes neues Set: {0}', [r.biggest.name]), color: '#d96400' });
      if (r.stickers) lines.push({ text: r.stickers === 1 ? t('1 neuer Sticker') : t('{0} neue Sticker', [r.stickers]), color: '#f5c000' });
      const blob = await renderReviewImage({
        year,
        sofar,
        newSets: r.newSets,
        newPieces: r.newPieces,
        built: r.built,
        buildTime: time,
        lines,
      });
      if ((await sharePng(blob, t('mein-jahr-{0}', [year]), t('Mein Jahr in Steinen'))) === 'gespeichert')
        toast(t('Bild gespeichert (Ordner „Downloads“).'));
    } catch {
      toast(t('Das Bild konnte nicht erstellt werden.'));
    } finally {
      setSharing(false);
    }
  };

  return (
    <div class="view review">
      <TopBar title={t('Jahresrückblick')} onBack={() => back('/')} />
      <header class="review-hero">
        <YearBricks year={year} />
        <h2 class="review-title">{sofar ? t('Dein Jahr bisher') : t('Dein Jahr in Steinen')}</h2>
      </header>

      {!r.empty && (
        <>
          <div class="stat-tiles review-tiles">
            <div class="stat-tile">
              <span class="stat-tile-label">{t('Neu in der Sammlung')}</span>
              <span class="stat-tile-value">{nf.format(r.newSets)}</span>
              <small class="muted">{r.newSets === 1 ? t('Set') : t('Sets')}</small>
            </div>
            <div class="stat-tile">
              <span class="stat-tile-label">{t('Neue Teile')}</span>
              <span class="stat-tile-value">{nf.format(r.newPieces)}</span>
              {r.towerM >= 1 && <small class="muted">{t('Als Turm aus 2x2-Steinen: {0} m hoch', [nf.format(r.towerM)])}</small>}
            </div>
            <div class="stat-tile">
              <span class="stat-tile-label">{t('Fertig gebaut')}</span>
              <span class="stat-tile-value">{nf.format(r.built)}</span>
              <small class="muted">{r.built === 1 ? t('Set') : t('Sets')}</small>
            </div>
            <div class="stat-tile">
              <span class="stat-tile-label">{t('Bauzeit')}</span>
              <span class="stat-tile-value">{time}</span>
              <small class="muted">{t('mit der Anleitung in der App')}</small>
            </div>
          </div>

          {(fav || r.biggest || r.stickers > 0) && (
            <ul class="review-facts">
              {fav && r.favourite && (
                <li>
                  <span class="review-fact">
                    <BrandBadge m={fav} large />
                    <span>
                      <small>{t('Lieblingshersteller')}</small>
                      <b>{fav.name}</b>
                      <small>{setsWord(r.favourite.sets)}</small>
                    </span>
                  </span>
                </li>
              )}
              {r.biggest && (
                <li>
                  <a class="review-fact" href={`#/set/${r.biggest.id}`}>
                    <span class="review-fact-icon" aria-hidden="true">
                      <Icon name="brick" />
                    </span>
                    <span>
                      <small>{t('Größtes neues Set')}</small>
                      <b>{r.biggest.name}</b>
                      <small>{t('{0} Teile', [nf.format(r.biggest.pieces)])}</small>
                    </span>
                    <Icon name="next" />
                  </a>
                </li>
              )}
              {r.stickers > 0 && (
                <li>
                  <a class="review-fact" href="#/sticker">
                    <span class="sticker sticker-s sg-tage sticker-on" aria-hidden="true">
                      <StickerGlyph glyph="star" size={22} />
                    </span>
                    <span>
                      <small>{t('Stickerheft')}</small>
                      <b>{r.stickers === 1 ? t('1 neuer Sticker') : t('{0} neue Sticker', [r.stickers])}</b>
                    </span>
                    <Icon name="next" />
                  </a>
                </li>
              )}
            </ul>
          )}
        </>
      )}

      <div class="noppi-tip review-closing" role="note">
        <Noppi pose={r.empty ? 'think' : 'happy'} size={64} bob={false} />
        <div class="bubble">
          <p>{closing}</p>
        </div>
      </div>

      {!r.empty && (
        <div class="pad review-share">
          <button class="btn btn-primary btn-wide" onClick={share} disabled={sharing}>
            <Icon name="share" />
            {sharing ? t('Bild wird erstellt …') : t('Als Bild teilen')}
          </button>
        </div>
      )}
    </div>
  );
}
