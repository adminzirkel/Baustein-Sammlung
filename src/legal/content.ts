// Texte für Datenschutzerklärung und Impressum. Werden in der App angezeigt und beim Bauen zusätzlich
// als eigenständige Seiten (datenschutz.html, impressum.html, englisch: privacy.html, legal-notice.html)
// geschrieben – die braucht der Play Store. Englische Fassung: content-en.ts.
// Links im Text: [Linktext](https://…)

import { imprintDocEn, privacyDocEn } from './content-en';
import { operatorComplete, type Operator } from './operator';

export const LEGAL_UPDATED = '11. Dezember 2026';

export type Block = string | { list: string[] };
export interface Section {
  title: string;
  blocks: Block[];
}
export interface LegalDoc {
  lang?: 'de' | 'en';
  title: string;
  intro?: string;
  sections: Section[];
}

const MISSING = 'Die Angaben zum Betreiber werden vor der Veröffentlichung ergänzt.';

function operatorBlocks(op: Operator): Block[] {
  if (!operatorComplete(op)) return [MISSING];
  return [`${op.name}\n${op.street}\n${op.city}`, `E-Mail: [${op.email}](mailto:${op.email})`];
}

export function privacyDoc(op: Operator): LegalDoc {
  return {
    title: 'Datenschutzerklärung',
    intro: `Stand: ${LEGAL_UPDATED}. Diese Erklärung gilt für die App „Noppi Bricks“ im Browser und als Android-App.`,
    sections: [
      { title: 'Verantwortlich', blocks: operatorBlocks(op) },
      {
        title: 'Kurz gesagt',
        blocks: [
          {
            list: [
              'Keine Werbung, keine Analyse- oder Tracking-Dienste, kein Verkauf von Daten.',
              'Ohne Online-Konto bleiben deine Sammlung, Anleitungen und Fotos auf deinem Gerät.',
              'Daten verlassen dein Gerät nur, wenn du eine der unten beschriebenen Online-Funktionen nutzt.',
              'PDF-Anleitungen werden nie hochgeladen.',
            ],
          },
        ],
      },
      {
        title: 'Daten auf deinem Gerät',
        blocks: [
          'Sets, Anleitungen (PDF), Schritt-Aufteilung, Baufortschritt, Fotos, Teilelisten und Einstellungen speichert die App im Speicher des Browsers bzw. der App auf deinem Gerät. Der Betreiber hat darauf keinen Zugriff.',
          'Welche Feste ihr feiert und wie weit ihr im Adventskalender seid, bleibt nur auf diesem Gerät; es wird weder abgeglichen noch gesichert. Die Festtage berechnet die App selbst aus dem Datum.',
          'Geburtstage, die ihr in den Einstellungen eintragt (Name oder Spitzname, Tag und Monat – ohne Jahr), und das Stickerheft bleiben ebenfalls auf diesem Gerät und werden nie in den Online-Speicher übertragen. Sie kommen nur in deine Sicherungsdatei, damit sie beim Wechsel auf ein neues Gerät nicht verloren gehen. Den Geburtstag der Sammlung und den Jahresrückblick berechnet die App auf dem Gerät aus deinen Sets.',
          'Du löschst diese Daten, indem du Sets in der App löschst, die Website-Daten im Browser entfernst oder die App deinstallierst. Eine Sicherung (ZIP-Datei) ist eine Datei auf deinem Gerät – wohin sie danach kommt, entscheidest du.',
          'Die App setzt keine Cookies zu Werbe- oder Analysezwecken. Gespeichert wird nur, was für die Funktionen nötig ist (z. B. die Anmeldung beim Online-Konto oder ob ein Hilfe-Tipp schon gezeigt wurde).',
        ],
      },
      {
        title: 'Bereitstellung der App',
        blocks: [
          'Die App wird über GitHub Pages ausgeliefert (GitHub, Inc., USA). Beim Laden verarbeitet der Server technisch notwendige Daten: IP-Adresse, Zeitpunkt, abgerufene Datei und Browser-Kennung. Das ist nötig, um die App sicher auszuliefern (Art. 6 Abs. 1 lit. f DSGVO). GitHub verarbeitet Daten auch in den USA; Grundlage dafür sind das EU-US Data Privacy Framework und EU-Standardvertragsklauseln. Mehr in der [Datenschutzerklärung von GitHub](https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement).',
        ],
      },
      {
        title: 'Online-Konto (freiwillig)',
        blocks: [
          'Mit einem Online-Konto werden deine Daten zwischen Handy, Tablet und PC abgeglichen. Dafür nutzt die App Supabase (Supabase, Inc., USA) mit Servern in Frankfurt am Main.',
          'Verarbeitet werden: E-Mail-Adresse, Passwort (nur verschlüsselt als Prüfwert), der Schlüssel für den Authenticator-Code, Anmeldezeitpunkte und IP-Adressen (Sicherheitsprotokoll von Supabase) sowie die abgeglichenen Inhalte: Sets mit Notizen, Preisen und Aufbewahrungsorten, Schritt-Aufteilung, Baufortschritt und Bauzeit, Fehlteile, Set- und Tagebuch-Fotos, eigene Hersteller, Einstellungen und – falls eingetragen – dein Rebrickable-Schlüssel. PDF-Anleitungen werden nicht hochgeladen.',
          'Zweck ist der Abgleich zwischen deinen Geräten (Art. 6 Abs. 1 lit. b DSGVO). Jede Zeile in der Datenbank ist per Sicherheitsregel an dein Konto gebunden; Zugriff gibt es nur mit Passwort und Authenticator-Code.',
          'Die Daten bleiben gespeichert, bis du sie löschst. Unter Einstellungen → Online-Konto → „Konto löschen“ werden dein Konto und alle online gespeicherten Daten und Fotos gelöscht; die Daten auf deinen Geräten bleiben erhalten.',
          'Mit Supabase besteht ein Vertrag zur Auftragsverarbeitung. Übermittlungen in die USA (z. B. für Wartung) stützen sich auf EU-Standardvertragsklauseln. Mehr in der [Datenschutzerklärung von Supabase](https://supabase.com/privacy).',
        ],
      },
      {
        title: 'Noppi Bricks Plus',
        blocks: [
          'Plus wird in der Android-App über Google Play abgeschlossen (Google Ireland Limited, Irland). Zahlungsdaten verarbeitet ausschließlich Google; es gilt die [Datenschutzerklärung von Google](https://policies.google.com/privacy).',
          'Der Betreiber erhält von Google nur die Kaufbestätigung (Produkt, Kauf-Kennung, Laufzeit, Status). Sie wird mit deinem Online-Konto gespeichert, damit Plus auf all deinen Geräten freigeschaltet ist, und zur Prüfung an Google zurückgeschickt (Art. 6 Abs. 1 lit. b DSGVO). Außerdem zählt die App, wie oft du die Anleitungssuche und die Strichcode-Suche im Monat nutzt, um das Kontingent einzuhalten.',
        ],
      },
      {
        title: 'Anleitungssuche, Set-Daten und Strichcode',
        blocks: [
          'Diese Funktionen gibt es nur mit Online-Konto. Die App schickt dabei Hersteller, Setnummer, Setname bzw. die Ziffern des Strichcodes an eine Server-Funktion bei Supabase (Frankfurt). Diese sucht auf den Seiten der Hersteller, bei brickset.com und über den Suchdienst Tavily (Tavily, USA) und lädt gefundene PDFs direkt von der jeweiligen Seite. An diese Dienste gehen nur die Suchbegriffe – nicht deine IP-Adresse, E-Mail-Adresse oder andere Angaben zu dir.',
          'Das Kamerabild beim Strichcode-Scannen wird nur auf deinem Gerät ausgewertet.',
        ],
      },
      {
        title: 'Rebrickable',
        blocks: [
          'Wenn du einen eigenen Rebrickable-Schlüssel einträgst, fragt die App Set-Daten, Teilelisten und Bauideen direkt von deinem Gerät bei rebrickable.com ab. Dabei gehen Setnummern bzw. Teilenummern, dein Schlüssel und – technisch bedingt – deine IP-Adresse an Rebrickable. Bilder von Sets und Teilen lädt die App von cdn.rebrickable.com.',
        ],
      },
      {
        title: 'Bilderkennung mit Brickognize',
        blocks: [
          '„Teileliste aus der Anleitung lesen“ und „Teil per Foto suchen“ nutzen den Bilderkennungsdienst Brickognize (api.brickognize.com). Erst nach deiner Zustimmung schickt die App dorthin kleine Bilder einzelner Teile aus der Anleitung bzw. ein verkleinertes Foto ohne Ortsdaten – nie ganze Seiten oder die PDF. Technisch bedingt erhält der Dienst deine IP-Adresse.',
          'Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie jederzeit unter Einstellungen → Datenschutz zurücknehmen; die App fragt dann vor der nächsten Nutzung erneut.',
        ],
      },
      {
        title: 'Bilder und Links von anderen Seiten',
        blocks: [
          'Set-Bilder, die beim Anlegen gefunden wurden, lädt die App direkt von der Seite des Herstellers bzw. von Rebrickable. Dabei erhält der jeweilige Server deine IP-Adresse.',
          'Links (z. B. Preisvergleich, Herstellerseiten, Anleitungen bei Rebrickable, Google Drive) öffnen sich erst, wenn du sie antippst. Dort gelten die Datenschutzerklärungen der jeweiligen Anbieter.',
        ],
      },
      {
        title: 'Deine Rechte',
        blocks: [
          'Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21). Eine erteilte Einwilligung kannst du jederzeit für die Zukunft widerrufen. Wende dich dafür an die oben genannte Adresse.',
          'Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, etwa in deinem Bundesland (Art. 77 DSGVO).',
        ],
      },
      {
        title: 'Änderungen',
        blocks: ['Wenn neue Funktionen dazukommen, wird diese Erklärung angepasst. Es gilt die jeweils aktuelle Fassung in der App.'],
      },
    ],
  };
}

export function imprintDoc(op: Operator): LegalDoc {
  return {
    title: 'Impressum',
    sections: [
      { title: 'Angaben gemäß § 5 DDG', blocks: operatorBlocks(op) },
      {
        title: 'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV',
        blocks: operatorComplete(op) ? [`${op.name}, Anschrift wie oben`] : [MISSING],
      },
      {
        title: 'Marken',
        blocks: [
          'LEGO® ist eine Marke der LEGO Gruppe, die diese App weder unterstützt noch autorisiert. Alle weiteren Marken- und Herstellernamen gehören ihren jeweiligen Inhabern. Noppi Bricks ist ein unabhängiges Projekt und mit keinem der genannten Hersteller verbunden.',
        ],
      },
      {
        title: 'Datenquellen',
        blocks: [
          'Set- und Teiledaten sowie Bauideen stammen von [Rebrickable](https://rebrickable.com/), die Bilderkennung von [Brickognize](https://brickognize.com/). Bauanleitungen gehören den jeweiligen Herstellern; die App lädt sie nur für den eigenen Gebrauch auf dein Gerät.',
        ],
      },
      {
        title: 'Verbraucherstreitbeilegung',
        blocks: [
          'Zur Teilnahme an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle sind wir nicht bereit und nicht verpflichtet.',
        ],
      },
    ],
  };
}

/** Datenschutzerklärung oder Impressum in der gewünschten Sprache */
export function legalDoc(kind: 'datenschutz' | 'impressum', op: Operator, lang: 'de' | 'en' = 'de'): LegalDoc {
  if (lang === 'en') return kind === 'datenschutz' ? privacyDocEn(op) : imprintDocEn(op);
  return kind === 'datenschutz' ? privacyDoc(op) : imprintDoc(op);
}

// --- Darstellung als Text mit Links ---

export type Inline = { text: string } | { text: string; href: string };

/** Zerlegt „[Text](https://…)“ in Textstücke und Links; nur https- und mailto-Links. */
export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  const re = /\[([^\]]+)\]\(((?:https:\/\/|mailto:)[^)\s]+)\)/g;
  let last = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: m[1], href: m[2] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inlineHtml(s: string): string {
  return parseInline(s)
    .map((p) => ('href' in p ? `<a href="${esc(p.href)}" rel="noopener noreferrer">${esc(p.text)}</a>` : esc(p.text)))
    .join('')
    .replace(/\n/g, '<br>');
}

/** Eigenständige HTML-Seite (ohne JavaScript), z. B. für den Eintrag im Play Store. `other`: Link zur anderen Sprache. */
export function legalHtml(doc: LegalDoc, appHref = './', other?: { href: string; label: string; lang: string }): string {
  const en = doc.lang === 'en';
  const body = doc.sections
    .map(
      (s) =>
        `<h2>${esc(s.title)}</h2>\n` +
        s.blocks
          .map((b) =>
            typeof b === 'string' ? `<p>${inlineHtml(b)}</p>` : `<ul>${b.list.map((li) => `<li>${inlineHtml(li)}</li>`).join('')}</ul>`,
          )
          .join('\n'),
    )
    .join('\n');
  return `<!DOCTYPE html>
<html lang="${en ? 'en' : 'de'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(doc.title)} – Noppi Bricks</title>
<meta name="robots" content="noindex">
<style>
:root{color-scheme:light dark;--bg:#f6f3ec;--fg:#2b2622;--muted:#6b625a;--link:#c8102e}
@media (prefers-color-scheme:dark){:root{--bg:#1b1916;--fg:#f1ece4;--muted:#b3aa9f;--link:#ff8a95}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:720px;margin:0 auto;padding:24px 18px 48px}
h1{font-size:1.7rem;margin:.2em 0 .3em}h2{font-size:1.15rem;margin:1.6em 0 .4em}
p,li{overflow-wrap:anywhere}.muted{color:var(--muted)}a{color:var(--link)}
</style>
</head>
<body>
<main>
<p><a href="${esc(appHref)}">${en ? '← Back to the app' : '← Zur App'}</a>${other ? ` · <a href="${esc(other.href)}" hreflang="${esc(other.lang)}" lang="${esc(other.lang)}">${esc(other.label)}</a>` : ''}</p>
<h1>${esc(doc.title)}</h1>
${doc.intro ? `<p class="muted">${inlineHtml(doc.intro)}</p>` : ''}
${body}
</main>
</body>
</html>
`;
}
