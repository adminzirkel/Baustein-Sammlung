import { navigate } from './router';

/** Gruppen der Einstellungsseite (auch Ziel von Hinweisen wie „Jetzt sichern“) */
export type SettingsGroupId = 'konto' | 'sicherung' | 'rebrickable' | 'bauen' | 'hilfe' | 'datenschutz';

const GOTO_KEY = 'bs-goto';
const GROUPS: SettingsGroupId[] = ['konto', 'sicherung', 'rebrickable', 'bauen', 'hilfe', 'datenschutz'];

/** Einstellungen öffnen und dort eine Gruppe aufgeklappt zeigen */
export function gotoSettings(group: SettingsGroupId) {
  try {
    sessionStorage.setItem(GOTO_KEY, group);
  } catch {
    /* kein sessionStorage: nur die Seite öffnen */
  }
  navigate('/einstellungen');
}

/** Vorgemerkte Gruppe abholen (nur einmal) */
export function takeSettingsGoto(): SettingsGroupId | null {
  try {
    const v = sessionStorage.getItem(GOTO_KEY) as SettingsGroupId | null;
    sessionStorage.removeItem(GOTO_KEY);
    return v && GROUPS.includes(v) ? v : null;
  } catch {
    return null;
  }
}
