// Angaben zum Betreiber für Impressum und Datenschutzerklärung.
// Vor der Veröffentlichung im Play Store ausfüllen. Solange etwas fehlt, zeigen beide Seiten einen Hinweis.
// Statt der Wohnanschrift geht auch eine ladungsfähige Anschrift eines Impressum-Dienstes.

export const OPERATOR = {
  /** Vor- und Nachname */
  name: '',
  /** Straße und Hausnummer */
  street: '',
  /** Postleitzahl und Ort */
  city: '',
  /** E-Mail-Adresse für Anfragen */
  email: '',
};

export type Operator = typeof OPERATOR;

export function operatorComplete(op: Operator = OPERATOR): boolean {
  return Object.values(op).every((v) => v.trim().length > 0);
}
