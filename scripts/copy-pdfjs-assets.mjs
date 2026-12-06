// Kopiert die Zusatzdateien von pdf.js (Schriften, Zeichentabellen, WASM-Decoder)
// nach public/pdfjs, damit sie mit der App ausgeliefert und offline verfügbar sind.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'pdfjs-dist');
const dest = join(root, 'public', 'pdfjs');
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
for (const dir of ['standard_fonts', 'cmaps', 'wasm']) {
  cpSync(join(src, dir), join(dest, dir), { recursive: true });
}
console.log('pdf.js-Dateien nach public/pdfjs kopiert');
