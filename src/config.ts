// Öffentliche Verbindungsdaten der Online-Datenbank (Supabase, Rechenzentrum Frankfurt).
//
// Beide Werte sind absichtlich öffentlich: Der "publishable key" erlaubt nur, was die
// Sicherheitsregeln der Datenbank zulassen (siehe supabase/migrations). Ohne Anmeldung mit
// Passwort UND Authenticator-Code ist kein Zugriff auf Daten möglich.
// Geheime Schlüssel (secret / service_role) gehören NIE in dieses Repository.
export const SUPABASE_URL = 'https://wwseyzmsdwvdrubbnryg.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_RLbuVCHAeMCW46snn6-w9g_XSI7LdEf';
