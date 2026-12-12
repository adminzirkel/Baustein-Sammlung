// Katalog der bekannten Klemmbaustein-Hersteller.
// Eigene Hersteller können in der App ergänzt werden.
import type { BrickScale } from '../types';

import { t } from '../i18n';

export type DataSource = 'rebrickable' | 'manuell';

export interface Manufacturer {
  id: string;
  name: string;
  /** Kurzzeichen für das Abzeichen */
  short: string;
  /** Farbe des Abzeichens */
  color: string;
  website?: string;
  scale: BrickScale;
  /** Woher Set-Daten (Name, Teilezahl, Bild) automatisch kommen */
  dataSource: DataSource;
  /** Hinweis zur Setnummer */
  numberHint?: string;
  /** Wo es Bauanleitungen gibt */
  instructionsNote: string;
  /** Link zur Anleitungssuche für eine Setnummer */
  instructionsUrl?: (setNumber: string) => string;
  /** Alternative Schreibweisen für die Suche */
  aliases?: string[];
  custom?: boolean;
}

const webSearch = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

export const MANUFACTURERS: Manufacturer[] = [
  {
    id: 'lego',
    name: 'LEGO',
    short: 'LG',
    color: '#d01012',
    website: 'https://www.lego.com/de-de',
    scale: 'system',
    dataSource: 'rebrickable',
    numberHint: t('z. B. {0}', ['60367']),
    instructionsNote: t('Offizielle PDF-Anleitungen auf lego.com, Set-Daten und Teilelisten über Rebrickable.'),
    instructionsUrl: (n) => `https://www.lego.com/de-de/service/building-instructions/${encodeURIComponent(n)}`,
  },
  {
    id: 'duplo',
    name: 'LEGO Duplo',
    short: 'DU',
    color: '#e3000b',
    website: 'https://www.lego.com/de-de/themes/duplo',
    scale: 'gross',
    dataSource: 'rebrickable',
    numberHint: t('z. B. {0}', ['10986']),
    instructionsNote: t('Wie LEGO: PDF-Anleitungen auf lego.com. Große Steine, nicht mit normalen Steinen kombinierbar.'),
    instructionsUrl: (n) => `https://www.lego.com/de-de/service/building-instructions/${encodeURIComponent(n)}`,
  },
  {
    id: 'hubelino',
    name: 'Hubelino',
    short: 'HB',
    color: '#827717',
    scale: 'gross',
    dataSource: 'manuell',
    instructionsNote: t('Kugelbahnen und Steine im Duplo-Format. Anleitungen liegen den Sets bei; sonst Suche im Netz.'),
    instructionsUrl: (n) => webSearch(`Hubelino ${n} Anleitung`),
  },
  {
    id: 'bluebrixx',
    name: 'BlueBrixx',
    short: 'BB',
    color: '#0057a8',
    website: 'https://www.bluebrixx.com/de/',
    scale: 'system',
    dataSource: 'manuell',
    numberHint: t('Artikelnummer, z. B. 104367'),
    instructionsNote: t('Kostenlose PDF-Anleitungen auf bluebrixx.com (Service → Bauanleitungen), Suche über die Artikelnummer.'),
    instructionsUrl: (n) => `https://www.bluebrixx.com/de/search?search=${encodeURIComponent(n)}`,
  },
  {
    id: 'bryx',
    name: 'BRYX',
    short: 'BX',
    color: '#3949ab',
    website: 'https://bryxtoys.com/',
    scale: 'system',
    dataSource: 'manuell',
    numberHint: t('Artikelnummer, z. B. 230101'),
    instructionsNote: t(
      'Lizenz-Modelle wie Stadien, BVG-Busse, Fußballvereine und Ottifanten. Die Anleitung liegt gedruckt bei; Name, Teilezahl und Bild bitte von Hand eintragen.',
    ),
    instructionsUrl: (n) => `https://bryxtoys.com/?s=${encodeURIComponent(n)}&post_type=product`,
    aliases: ['BRYX Toys', 'myBrickZ'],
  },
  {
    id: 'kiddicraft',
    name: 'Kiddicraft',
    short: 'KC',
    color: '#f28c00',
    website: 'https://kiddicraft.store/',
    scale: 'system',
    dataSource: 'manuell',
    numberHint: t('z. B. {0}', ['KC1206']),
    instructionsNote: t(
      'Name, Teilezahl und Bild kommen aus dem offiziellen Shop. Anleitungen liegen dem Set bei; im Netz wird danach gesucht.',
    ),
    instructionsUrl: (n) => `https://kiddicraft.store/?qs=${encodeURIComponent(n)}`,
    aliases: ['KiddyCraft', 'Kiddi Craft'],
  },
  {
    id: 'lumibricks',
    name: 'Lumibricks',
    short: 'LB',
    color: '#7a3fb0',
    website: 'https://www.lumibricks.com/',
    scale: 'system',
    dataSource: 'manuell',
    numberHint: t('z. B. 15021 oder F9034'),
    instructionsNote: t(
      'Offizielle PDF-Anleitungen auf manuals.lumibricks.com, ältere Sets über Google Drive. Name, Teilezahl und Bild aus dem Shop.',
    ),
    instructionsUrl: () => 'https://manuals.lumibricks.com/',
  },
  {
    id: 'pantasy',
    name: 'Pantasy',
    short: 'PT',
    color: '#d6336c',
    website: 'https://pantasy.com/',
    scale: 'system',
    dataSource: 'manuell',
    numberHint: t('z. B. {0}', ['85046']),
    instructionsNote: t(
      'Offizielle Anleitungen auf pantasy.com (Seite „Instruction“, Dateien bei Google Drive). Name, Teilezahl und Bild aus dem Shop.',
    ),
    instructionsUrl: () => 'https://pantasy.com/pages/instruction',
  },
  {
    id: 'cada',
    name: 'CaDA',
    short: 'CA',
    color: '#1b1b1b',
    website: 'https://www.cadabricks.com/',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('Anleitungen teils auf der Herstellerseite oder über die CaDA-App.'),
    instructionsUrl: (n) => webSearch(`CaDA ${n} instructions PDF`),
  },
  {
    id: 'mouldking',
    name: 'Mould King',
    short: 'MK',
    color: '#b8860b',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('PDF-Anleitungen meist über Händler oder die Herstellerseite.'),
    instructionsUrl: (n) => webSearch(`Mould King ${n} instructions PDF`),
  },
  {
    id: 'cobi',
    name: 'COBI',
    short: 'CO',
    color: '#c1272d',
    website: 'https://www.cobi.eu/',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('PDF-Anleitungen auf den Produktseiten von cobi.eu.'),
    instructionsUrl: (n) => webSearch(`COBI ${n} instrukcja PDF`),
  },
  {
    id: 'mega',
    name: 'MEGA (Mattel)',
    short: 'MG',
    color: '#e4002b',
    scale: 'system',
    dataSource: 'manuell',
    numberHint: t('Produktcode, z. B. HHW38'),
    instructionsNote: t('Anleitungen als PDF im Mattel-Service-Portal (über den Produktcode).'),
    instructionsUrl: (n) => `https://service.mattel.com/instruction_sheets/${encodeURIComponent(n.toUpperCase())}.pdf`,
  },
  {
    id: 'reobrix',
    name: 'Reobrix',
    short: 'RB',
    color: '#2e7d32',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('In Deutschland meist über BlueBrixx erhältlich; dort mit BlueBrixx-Artikelnummer suchen.'),
    instructionsUrl: (n) => `https://www.bluebrixx.com/de/search?search=${encodeURIComponent(n)}`,
  },
  {
    id: 'xingbao',
    name: 'Xingbao',
    short: 'XB',
    color: '#00838f',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('Oft über BlueBrixx erhältlich; sonst Suche im Netz.'),
    instructionsUrl: (n) => webSearch(`Xingbao ${n} instructions PDF`),
  },
  {
    id: 'wange',
    name: 'Wange',
    short: 'WG',
    color: '#5d4037',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('Oft über BlueBrixx erhältlich; sonst Suche im Netz.'),
    instructionsUrl: (n) => webSearch(`Wange ${n} instructions PDF`),
  },
  {
    id: 'sluban',
    name: 'Sluban',
    short: 'SB',
    color: '#ff6f00',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('PDF-Anleitungen teils auf der Herstellerseite.'),
    instructionsUrl: (n) => webSearch(`Sluban ${n} instructions PDF`),
  },
  {
    id: 'jmbricklayer',
    name: 'JMBricklayer',
    short: 'JM',
    color: '#455a64',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('PDF-Anleitungen meist auf der Herstellerseite.'),
    instructionsUrl: (n) => webSearch(`JMBricklayer ${n} instructions PDF`),
  },
  {
    id: 'funwhole',
    name: 'Funwhole',
    short: 'FW',
    color: '#6d4c41',
    website: 'https://www.funwhole.com/',
    scale: 'system',
    dataSource: 'manuell',
    numberHint: t('z. B. {0}', ['F9002']),
    instructionsNote: t(
      'Funwhole heißt jetzt Lumibricks: Anleitungen auf manuals.lumibricks.com bzw. über Google Drive, Set-Daten aus dem Lumibricks-Shop.',
    ),
    instructionsUrl: () => 'https://www.lumibricks.com/pages/instruction-pdf',
  },
  {
    id: 'keeppley',
    name: 'Keeppley / Qman',
    short: 'KQ',
    color: '#0091ea',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('Anleitungen meist nur gedruckt; teils über die Hersteller-App.'),
    instructionsUrl: (n) => webSearch(`Keeppley ${n} instructions PDF`),
    aliases: ['Qman'],
  },
  {
    id: 'gobricks',
    name: 'GoBricks',
    short: 'GB',
    color: '#8e24aa',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('Vor allem Einzelteile; Anleitungen je nach Set.'),
    instructionsUrl: (n) => webSearch(`GoBricks ${n} instructions PDF`),
  },
  {
    id: 'panlos',
    name: 'Panlos',
    short: 'PL',
    color: '#f9a825',
    scale: 'system',
    dataSource: 'manuell',
    numberHint: t('z. B. {0}', ['632010']),
    instructionsNote: t('Anleitungen liegen meist gedruckt bei; sonst Suche im Netz.'),
    instructionsUrl: (n) => webSearch(`Panlos ${n} instructions PDF`),
    aliases: ['Panlos Brick', 'Panlosbrick'],
  },
  {
    id: 'mork',
    name: 'Mork',
    short: 'MO',
    color: '#26a69a',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('Anleitungen liegen meist gedruckt bei; sonst Suche im Netz.'),
    instructionsUrl: (n) => webSearch(`Mork ${n} instructions PDF`),
  },
  {
    id: 'sembo',
    name: 'Sembo',
    short: 'SE',
    color: '#7cb342',
    scale: 'system',
    dataSource: 'manuell',
    numberHint: t('z. B. {0}', ['601525']),
    instructionsNote: t('Anleitungen liegen meist gedruckt bei; sonst Suche im Netz.'),
    instructionsUrl: (n) => webSearch(`Sembo ${n} instructions PDF`),
    aliases: ['Sembo Block'],
  },
  {
    id: 'banbao',
    name: 'BanBao',
    short: 'BN',
    color: '#ef6c57',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('Anleitungen liegen meist gedruckt bei; sonst Suche im Netz.'),
    instructionsUrl: (n) => webSearch(`BanBao ${n} instructions PDF`),
  },
  {
    id: 'qbricks',
    name: 'Q-Bricks',
    short: 'QB',
    color: '#1a237e',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('Vor allem Steine-Sortimente zum freien Bauen, hergestellt in der EU.'),
    instructionsUrl: (n) => webSearch(`Q-Bricks ${n}`),
    aliases: ['QBricks'],
  },
  {
    id: 'sonstige',
    name: 'Sonstige',
    short: '··',
    color: '#757575',
    scale: 'system',
    dataSource: 'manuell',
    instructionsNote: t('Allgemeine Suche im Netz.'),
    instructionsUrl: (n) => webSearch(`${n} Bauanleitung PDF`),
  },
];

export function findManufacturer(id: string, custom: Manufacturer[] = []): Manufacturer {
  return MANUFACTURERS.find((m) => m.id === id) ?? custom.find((m) => m.id === id) ?? MANUFACTURERS[MANUFACTURERS.length - 1];
}
