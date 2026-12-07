// Suchquellen für Bauanleitungen eines Sets.
import type { Manufacturer } from '../data/manufacturers';
import type { BrickSet } from '../types';

import { t } from '../i18n';

export interface SearchSource {
  label: string;
  hint: string;
  url: string;
}

const google = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
const VIA_BLUEBRIXX = new Set(['reobrix', 'xingbao', 'wange', 'bluebrixx']);

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function searchSources(m: Manufacturer, set: Pick<BrickSet, 'setNumber' | 'name'>): SearchSource[] {
  const nr = set.setNumber.trim();
  const brand = m.id === 'sonstige' || m.custom ? '' : m.name;
  const key = nr || set.name.trim();
  const out: SearchSource[] = [];

  const direct = m.instructionsUrl?.(key);
  if (direct && !/google\./.test(direct)) {
    out.push({ label: host(direct), hint: t('Offizielle Seite des Herstellers'), url: direct });
  }
  if (m.id === 'lego' || m.id === 'duplo') {
    if (nr) out.push({ label: 'rebrickable.com', hint: t('Set-Seite mit Links zu den LEGO-Anleitungen'), url: `https://rebrickable.com/sets/${encodeURIComponent(/-\d+$/.test(nr) ? nr : nr + '-1')}/` });
  }
  if (VIA_BLUEBRIXX.has(m.id) && !(direct && host(direct) === 'bluebrixx.com')) {
    out.push({ label: 'bluebrixx.com', hint: t('Viele Fremdmarken gibt es dort mit Anleitung'), url: `https://www.bluebrixx.com/de/search?search=${encodeURIComponent(key)}` });
  }
  const quoted = [brand && `"${brand}"`, nr ? `"${nr}"` : `"${set.name.trim()}"`].filter(Boolean).join(' ');
  out.push({ label: t('PDF-Suche im Netz'), hint: t('Nur PDF-Dateien, deutsch und englisch'), url: google(`${quoted} (Bauanleitung OR instructions OR Anleitung) filetype:pdf`) });
  out.push({ label: t('Allgemeine Websuche'), hint: t('Auch Händler, Foren und Anleitungsportale'), url: google([brand, nr, set.name].filter(Boolean).join(' ') + ' Bauanleitung') });
  return out;
}

/** Wo man den Preis eines Sets nachschauen kann (nur Links, die App liest dort nichts aus). */
export function priceSources(m: Manufacturer, set: Pick<BrickSet, 'setNumber' | 'name'>): SearchSource[] {
  const nr = set.setNumber.trim();
  const brand = m.id === 'sonstige' || m.custom ? '' : m.id === 'duplo' ? 'LEGO Duplo' : m.name;
  const q = [brand, nr || set.name.trim()].filter(Boolean).join(' ');
  const enc = encodeURIComponent(q);
  const out: SearchSource[] = [
    { label: 'idealo.de', hint: t('Preisvergleich vieler Händler'), url: `https://www.idealo.de/preisvergleich/MainSearchProductCategory.html?q=${enc}` },
    { label: 'geizhals.de', hint: t('Preisvergleich mit Preisverlauf'), url: `https://geizhals.de/?fs=${enc}` },
    { label: t('Google Shopping'), hint: t('Angebote aus vielen Shops'), url: `https://www.google.com/search?tbm=shop&q=${enc}` },
  ];
  if (m.id === 'lego' || m.id === 'duplo') {
    if (nr) out.push({ label: 'lego.com', hint: t('Offizieller Shop'), url: `https://www.lego.com/de-de/search?q=${encodeURIComponent(nr)}` });
    if (nr) {
      const sn = /-\d+$/.test(nr) ? nr : nr + '-1';
      out.push({ label: t('BrickLink'), hint: t('Gebraucht- und Neupreise von Sammlern'), url: `https://www.bricklink.com/v2/catalog/catalogitem.page?S=${encodeURIComponent(sn)}#T=P` });
    }
  } else if (VIA_BLUEBRIXX.has(m.id)) {
    out.push({ label: 'bluebrixx.com', hint: t('Shop des Herstellers'), url: `https://www.bluebrixx.com/de/search?search=${encodeURIComponent(nr || set.name.trim())}` });
  } else if (m.website) {
    out.push({ label: host(m.website), hint: t('Website des Herstellers'), url: m.website });
  }
  out.push({ label: 'kleinanzeigen.de', hint: t('Gebraucht in deiner Nähe'), url: `https://www.kleinanzeigen.de/s-${encodeURIComponent(q.replace(/\s+/g, '-'))}/k0` });
  return out;
}
