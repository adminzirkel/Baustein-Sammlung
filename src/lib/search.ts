// Suchquellen für Bauanleitungen eines Sets.
import type { Manufacturer } from '../data/manufacturers';
import type { BrickSet } from '../types';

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
    out.push({ label: host(direct), hint: 'Offizielle Seite des Herstellers', url: direct });
  }
  if (m.id === 'lego' || m.id === 'duplo') {
    if (nr) out.push({ label: 'rebrickable.com', hint: 'Set-Seite mit Links zu den LEGO-Anleitungen', url: `https://rebrickable.com/sets/${encodeURIComponent(/-\d+$/.test(nr) ? nr : nr + '-1')}/` });
  }
  if (VIA_BLUEBRIXX.has(m.id) && !(direct && host(direct) === 'bluebrixx.com')) {
    out.push({ label: 'bluebrixx.com', hint: 'Viele Fremdmarken gibt es dort mit Anleitung', url: `https://www.bluebrixx.com/de/search?search=${encodeURIComponent(key)}` });
  }
  const quoted = [brand && `"${brand}"`, nr ? `"${nr}"` : `"${set.name.trim()}"`].filter(Boolean).join(' ');
  out.push({ label: 'PDF-Suche im Netz', hint: 'Nur PDF-Dateien, deutsch und englisch', url: google(`${quoted} (Bauanleitung OR instructions OR Anleitung) filetype:pdf`) });
  out.push({ label: 'Allgemeine Websuche', hint: 'Auch Händler, Foren und Anleitungsportale', url: google([brand, nr, set.name].filter(Boolean).join(' ') + ' Bauanleitung') });
  return out;
}
