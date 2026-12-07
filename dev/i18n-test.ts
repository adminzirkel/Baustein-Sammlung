// Test der Übersetzung: Hat jeder Text aus t('…') / tx('…') einen englischen Eintrag mit denselben Platzhaltern?
// Ausführen: npm run test:i18n
declare const process: { exit(code: number): never; cwd(): string };
import { readdirSync, readFileSync } from 'node:fs';
import { detectLang, LANG, t, tIn, tx } from '../src/i18n';
import { EN } from '../src/i18n/en';
import { serverText } from '../src/i18n/server';

let failures = 0;
function check(cond: unknown, msg: string) {
  if (cond) console.log('  ok  ', msg);
  else {
    failures++;
    console.log('  FEHLER', msg);
  }
}

console.log('1. Sprache erkennen');
check(detectLang(['de-DE', 'en-US']) === 'de', 'de-DE zuerst → Deutsch');
check(detectLang(['en-GB', 'de']) === 'en', 'en-GB zuerst → Englisch');
check(detectLang(['fr-FR', 'de-AT']) === 'de', 'Französisch, dann Deutsch → Deutsch');
check(detectLang(['fr-FR', 'es']) === 'en', 'andere Sprachen → Englisch');
check(detectLang([]) === 'de', 'keine Angabe → Deutsch');
check(LANG === 'de', 'ohne Browser (Tests) ist die App deutsch');

console.log('2. t(), tIn() und tx()');
check(t('Speichern') === 'Speichern', 'Deutsch bleibt unverändert');
check(tIn('en', 'Speichern') === 'Save', 'Englisch: „Speichern“ → „Save“');
check(tIn('en', '{0} von {1}', [3, 7]) === '3 of 7', 'Platzhalter werden eingesetzt');
check(tIn('en', 'Gibt es nicht im Wörterbuch {0}', ['x']) === 'Gibt es nicht im Wörterbuch x', 'fehlender Eintrag → deutscher Text');
check(t('{0} Teile', [null as unknown as string]) === ' Teile', 'leerer Platzhalter');
const parts = tx('Tippe auf {0} und dann auf {1}.', 'A', 'B');
check(JSON.stringify(parts) === JSON.stringify(['Tippe auf ', 'A', ' und dann auf ', 'B', '.']), 'tx() setzt Elemente in den Satz ein');
check(JSON.stringify(tx('{0}', 'X')) === JSON.stringify(['X']), 'tx() ohne Text drumherum');
check(
  t('Hersteller||Überschrift') === 'Hersteller' && tIn('en', 'Hersteller||Überschrift') === 'Brands',
  'Zusatz hinter || unterscheidet Übersetzungen',
);

console.log('3. Alle Texte übersetzt');
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const files = walk(`${process.cwd()}/src`).filter((f) => /\.tsx?$/.test(f) && !f.includes('/i18n/'));
const unescape = (s: string) => s.replace(/\\(.)/g, (_m, c: string) => ({ n: '\n', t: '\t' })[c] ?? c);
const keys = new Map<string, string>();
// Erstes Argument von t(…) / tx(…) als Text in '…', "…" oder `…` (ohne ${…})
const CALL = /(?<![\w.$])tx?\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\$]|\\.)*)`)/g;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(CALL)) {
    const k = unescape(m[1] ?? m[2] ?? m[3]);
    if (!keys.has(k)) keys.set(k, f.slice(process.cwd().length + 1));
  }
}
check(keys.size > 900, `${keys.size} Texte im Quellcode gefunden`);
const missing = [...keys].filter(([k]) => !(k in EN));
for (const [k, f] of missing.slice(0, 20)) console.log(`        fehlt (${f}): ${JSON.stringify(k)}`);
check(missing.length === 0, `jeder Text hat eine englische Übersetzung (${missing.length} fehlen)`);
const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
const badPh = Object.entries(EN).filter(([k, v]) => ph(k) !== ph(v));
for (const [k, v] of badPh.slice(0, 10)) console.log(`        Platzhalter passen nicht: ${JSON.stringify(k)} → ${JSON.stringify(v)}`);
check(badPh.length === 0, 'Übersetzungen haben dieselben Platzhalter');
const empty = Object.entries(EN).filter(([, v]) => !v.trim() && v !== ' und ');
check(empty.length === 0, 'keine leeren Übersetzungen');
const unused = Object.keys(EN).filter((k) => !keys.has(k));
if (unused.length) console.log(`        Hinweis: ${unused.length} Einträge werden nicht mehr benutzt, z. B. ${JSON.stringify(unused[0])}`);
const german = Object.entries(EN).filter(([, v]) => /[äöüß]|\b(und|oder|nicht|bitte|deine?)\b/i.test(v));
for (const [k, v] of german.slice(0, 10)) console.log(`        noch deutsch? ${JSON.stringify(k)} → ${JSON.stringify(v)}`);
check(german.length === 0, 'keine deutschen Wörter in den Übersetzungen');

console.log('4. Meldungen vom Server');
const server = ['handler.ts', 'plus.ts']
  .map((f) => readFileSync(`${process.cwd()}/supabase/functions/anleitung-suchen/${f}`, 'utf8'))
  .join('\n');
const MSG = /(?:error:\s*|SearchError\(\s*|PlayError\(\s*|message\s*:\s*)(?:'([^'\n]+)'|`([^`\n]+)`)/g;
const serverMsgs = new Set<string>();
for (const m of server.matchAll(MSG)) serverMsgs.add(m[1] ?? m[2].replace(/\$\{[^}]+\}/g, '42'));
const untranslated = [...serverMsgs].filter((m) => /[a-zäöü]{3,}/.test(m) && serverText(m, 'en') === m);
for (const m of untranslated) console.log(`        nicht übersetzt: ${JSON.stringify(m)}`);
check(serverMsgs.size >= 30, `${serverMsgs.size} Server-Meldungen gefunden`);
check(untranslated.length === 0, 'jede Server-Meldung hat eine englische Fassung');
check(serverText('Bitte anmelden.', 'de') === 'Bitte anmelden.' && serverText(undefined) === '', 'deutsch bleibt, leer bleibt leer');
check(serverText('Die Seite antwortet mit Fehler 503.', 'en') === 'The page responded with error 503.', 'Meldung mit Zahl');
check(serverText('Something else', 'en') === 'Something else', 'unbekannte Meldung bleibt');

console.log(failures ? `\n${failures} Fehler` : '\nAlles in Ordnung.');
if (failures) process.exit(1);
