// Meldungen der Server-Funktion (supabase/functions/anleitung-suchen) kommen auf Deutsch.
// Hier werden sie für die englische Oberfläche übersetzt – so muss der Server nichts von der Sprache wissen.
// Neue Meldungen im Server hier ergänzen; dev/i18n-test.ts prüft, dass keine fehlt.
import { LANG, type Lang } from './index';

const EXACT: Record<string, string> = {
  'Bitte anmelden.': 'Please sign in.',
  'Anmeldung abgelaufen.': 'Your sign-in has expired.',
  'Anmeldung ungültig.': 'Invalid sign-in.',
  'Bitte mit dem Code aus der Authenticator-App bestätigen.': 'Please confirm with the code from your authenticator app.',
  'Server falsch eingerichtet.': 'The server is set up incorrectly.',
  'Nur POST erlaubt.': 'Only POST is allowed.',
  'Ungültige Anfrage.': 'Invalid request.',
  'Unbekannte Aktion.': 'Unknown action.',
  'Suchbegriff fehlt.': 'Search term missing.',
  'Diese Bildadresse kann nicht abgerufen werden.': 'This image address can’t be fetched.',
  'Diese Seite gibt das Bild nicht heraus. Bitte das Bild selbst speichern und dann in der App auswählen.':
    'This site doesn’t hand out the image. Please save the image yourself and then pick it in the app.',
  'Unter dieser Adresse liegt kein Bild.': 'There’s no image at this address.',
  'Das Bild ist zu groß.': 'The image is too large.',
  'Setnummer fehlt.': 'Set number missing.',
  'Setnummer oder Name fehlt.': 'Set number or name missing.',
  'Der Suchdienst ist noch nicht eingerichtet (TAVILY_API_KEY fehlt in Supabase).':
    'The search service is not set up yet (TAVILY_API_KEY is missing in Supabase).',
  'Der Tavily-Schlüssel ist ungültig.': 'The Tavily key is invalid.',
  'Suchdienst nicht erreichbar.': 'Search service not reachable.',
  'Das Suchkontingent ist aufgebraucht (kostenlos: 1.000 Suchen pro Monat).':
    'The search quota is used up (free: 1,000 searches per month).',
  'Das Kontingent konnte gerade nicht geprüft werden. Bitte später noch einmal versuchen.':
    'The quota couldn’t be checked just now. Please try again later.',
  'Das ist keine gültige Strichcode-Nummer (EAN).': 'That’s not a valid barcode number (EAN).',
  'Dieser Link kann nicht abgerufen werden.': 'This link can’t be fetched.',
  'Die Weiterleitung führt zu einer nicht erlaubten Adresse.': 'The redirect leads to an address that isn’t allowed.',
  'Die Seite ist nicht erreichbar.': 'The page is not reachable.',
  'Zu viele Weiterleitungen.': 'Too many redirects.',
  'Diese Seite erlaubt keinen automatischen Download. Bitte die Seite öffnen und die PDF selbst laden.':
    'This site doesn’t allow automatic downloads. Please open the page and download the PDF yourself.',
  'Die Datei ist zu groß für den Direktimport. Bitte „Öffnen“ und die PDF selbst laden.':
    'The file is too large for direct import. Please tap “Open” and download the PDF yourself.',
  'Unter diesem Link liegt keine PDF-Datei.': 'There’s no PDF file at this link.',
  'Ungültige Kauf-Kennung.': 'Invalid purchase ID.',
  'Plus konnte gerade nicht geprüft werden.': 'Plus couldn’t be checked just now.',
  'Google Play ist gerade nicht erreichbar.': 'Google Play is not reachable right now.',
  'Google Play kennt diesen Kauf nicht.': 'Google Play doesn’t know this purchase.',
  'Der Kauf konnte bei Google Play nicht bestätigt werden.': 'The purchase couldn’t be confirmed with Google Play.',
  'Plus ist auf dem Server noch nicht eingerichtet.': 'Plus is not set up on the server yet.',
  'Plus konnte gerade nicht gespeichert werden.': 'Plus couldn’t be saved just now.',
  'Käufe über Google Play sind noch nicht eingerichtet.': 'Purchases via Google Play are not set up yet.',
  'Das ist kein Plus-Abo.': 'That’s not a Plus subscription.',
  'Dieser Kauf gehört zu einem anderen Online-Konto.': 'This purchase belongs to another online account.',
};

const PATTERNS: [RegExp, (n: string) => string][] = [
  [
    /^Du hast diesen Monat schon alle (\d+) Websuchen genutzt\. Ab dem 1\. geht es weiter\.$/,
    (n) => `You’ve already used all ${n} web searches this month. They reset on the 1st.`,
  ],
  [
    /^Deine (\d+) kostenlosen Websuchen für diesen Monat sind aufgebraucht\. Mit Noppi Bricks Plus sind es mehr\.$/,
    (n) => `Your ${n} free web searches for this month are used up. Noppi Bricks Plus gives you more.`,
  ],
  [/^Suchdienst antwortet mit Fehler (\d+)\.$/, (n) => `The search service responded with error ${n}.`],
  [/^Die Seite antwortet mit Fehler (\d+)\.$/, (n) => `The page responded with error ${n}.`],
];

/** Server-Meldung in der App-Sprache (unbekannte Meldungen bleiben, wie sie sind). */
export function serverText(msg: string | undefined, lang: Lang = LANG): string {
  if (!msg) return '';
  if (lang === 'de') return msg;
  if (msg in EXACT) return EXACT[msg];
  for (const [re, f] of PATTERNS) {
    const m = msg.match(re);
    if (m) return f(m[1]);
  }
  return msg;
}
