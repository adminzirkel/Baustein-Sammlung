// Farbwahl mit Suche: Vorschläge als Farbfelder, Suchfeld (deutsch oder englisch) und alle Farben.
import { useMemo, useState } from 'preact/hooks';
import { colorById, colorName, rbColors, searchColors, type RbColor } from '../lib/colors';
import { nf } from '../lib/util';
import { Swatch } from './PartsBrowser';

const FIRST = 36;

export function ColorPicker(props: {
  value?: number;
  /** Vorschläge (Rebrickable-IDs), der beste zuerst */
  suggested: number[];
  /** gemessene Farbe der Zeichnung (Hex ohne #) */
  measured?: string;
  /** Farbname der Erkennung, falls es ihn bei Rebrickable nicht gibt */
  unknown?: string;
  onPick: (id: number) => void;
}) {
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const colors = useMemo(() => rbColors().filter((c) => c.id >= 0 && c.id < 9000), []);
  const found = useMemo(() => searchColors(q, colors), [q, colors]);
  const shown = q || all ? found : found.slice(0, FIRST);

  const chip = (c: RbColor | undefined, extra = '') =>
    c && (
      <button
        type="button"
        class={'cp-chip' + (c.id === props.value ? ' on' : '') + extra}
        onClick={() => props.onPick(c.id)}
        aria-pressed={c.id === props.value}
      >
        <Swatch rgb={c.rgb} trans={c.trans} size={18} />
        <span>{colorName(c.name)}</span>
      </button>
    );

  return (
    <div class="color-picker">
      <div class="cp-head">
        <span class="small muted">Farbe</span>
        {props.measured && (
          <span class="cp-measured small muted" title={`#${props.measured}`}>
            <Swatch rgb={props.measured} size={16} /> so in der Anleitung
          </span>
        )}
      </div>
      {props.unknown && <p class="small muted">Erkannt: {props.unknown} – diese Farbe kenne ich nicht, bitte unten wählen.</p>}
      {props.suggested.length > 0 && <div class="cp-chips cp-suggest">{props.suggested.map((id) => chip(colorById(id)))}</div>}
      <input
        type="search"
        class="cp-search"
        placeholder="Farbe suchen, z. B. braun"
        value={q}
        onInput={(e) => setQ((e.target as HTMLInputElement).value)}
        aria-label="Farbe suchen"
        enterKeyHint="search"
      />
      {(q || all) && <p class="small muted">{q ? `${nf.format(found.length)} Treffer` : 'Alle Farben, häufige zuerst'}</p>}
      <div class="cp-chips cp-list">{shown.map((c) => chip(c))}</div>
      {q && !found.length && <p class="muted small">Keine Farbe gefunden – versuch es mit einem anderen Wort (deutsch oder englisch).</p>}
      {!q && !all && found.length > FIRST && (
        <button type="button" class="btn btn-ghost btn-small" onClick={() => setAll(true)}>
          Alle {nf.format(found.length)} Farben zeigen
        </button>
      )}
    </div>
  );
}
