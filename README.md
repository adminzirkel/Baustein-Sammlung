# Baustein-Sammlung

Web-App (PWA) zur Verwaltung einer Klemmbaustein-Sammlung, optimiert für Android-Handys.
Bauanleitungen als PDF werden automatisch in **einzelne Schritte** zerlegt und Schritt für
Schritt angezeigt, ohne durch die PDF zu scrollen.

App: <https://adminzirkel.github.io/Baustein-Sammlung/> (im Browser öffnen, dann „Zum
Startbildschirm hinzufügen“ bzw. „App installieren“).

## Funktionen (Version 0.3)

- **Sammlung**: Sets verschiedener Hersteller erfassen (LEGO, LEGO Duplo, BlueBrixx, Kiddicraft,
  Lumibricks, Pantasy, CaDA, Mould King, COBI, MEGA, Reobrix, Xingbao, Wange, Sluban, JMBricklayer,
  Funwhole, Keeppley/Qman, GoBricks und eigene Hersteller). Mit Zustand (originalverpackt, im Bau,
  aufgebaut, zerlegt, ausgestellt), Steingröße, Foto, Preis, Kaufdatum und Notizen.
- **LEGO/Duplo-Daten automatisch**: Name, Teilezahl, Jahr, Serie und Bild über die
  Rebrickable-API (kostenloser API-Schlüssel nötig).
- **Anleitungssuche**: mehrere Quellen je Set (Herstellerseite, Rebrickable bei LEGO, BlueBrixx
  für Fremdmarken, PDF-Suche im Netz).
- **Teilen → Baustein-Sammlung** (Android, installierte App): heruntergeladene PDF an die App
  teilen, Set antippen (passendes Set wird anhand der Nummer im Dateinamen vorgeschlagen),
  die Schritterkennung startet automatisch. Mehrere PDFs nacheinander möglich.
- **Schritterkennung**:
  - PDFs mit Textebene (z. B. LEGO): Schrittnummern werden direkt aus dem Text gelesen.
  - Bild-PDFs (z. B. BlueBrixx): große, fette Zahlen werden im Seitenbild gesucht und mit
    vorberechneten Ziffernmustern gelesen.
  - Seiten mit mehreren Schritten werden entlang von Leerräumen und Trennlinien aufgeteilt;
    Fußzeilen und Seitenzahlen werden abgeschnitten.
- **Schritt-Ansicht**: ein Schritt pro Bildschirm; rechts tippen = weiter, links = zurück,
  Wischen, Zoomen mit zwei Fingern oder Doppeltipp, Bildschirm bleibt an, Fortschritt wird
  gespeichert, einheitlich weißer Hintergrund, Infoseiten ausblendbar, Sprung zu Schrittnummer,
  „Von vorn beginnen“.
- **Korrekturmodus**: erkannte Bereiche pro Seite prüfen, löschen, neu aufziehen, Seiten ausblenden.
- **Offline**: Alle Daten (inkl. PDFs) liegen lokal im Browser (IndexedDB); die App ist installierbar.
- **Online-Konto (optional)**: Abgleich zwischen Handy und PC über Supabase (Frankfurt).
  Übertragen werden Sets, eigene Hersteller, Schritt-Aufteilung, Baufortschritt und Fotos.
  PDFs bleiben auf dem Gerät; auf einem zweiten Gerät wird die PDF nur zugeordnet
  (Größenvergleich), die Schritte müssen nicht neu erkannt werden.

Getestet mit einer BlueBrixx-Anleitung (456 Seiten, etwa 94 % der Schritte automatisch getrennt)
und LEGO-Anleitungen (alle Schritte erkannt).

## Entwicklung

```bash
npm install        # kopiert auch die pdf.js-Zusatzdateien nach public/pdfjs
npm run dev        # Entwicklungsserver
npm run build      # Produktions-Build mit Service Worker (dist/)
npm run build:preview  # Build ohne Service Worker für die Artefakt-Vorschau (dist-preview/)
npm run test:sync  # Test des Abgleichs mit zwei simulierten Geräten
```

Jeder Push auf `main` (oder den Arbeitszweig) baut die App und veröffentlicht sie über
GitHub Actions auf GitHub Pages (`.github/workflows/deploy.yml`).

Werkzeuge zum Testen der Erkennung liegen in `dev/` (PDFs in `test-pdfs/` ablegen, der Ordner
ist von Git ausgeschlossen). Die Ziffernmuster erzeugt `scripts/gen-digit-templates.py`.

### Aufbau

| Pfad | Inhalt |
| --- | --- |
| `src/pdf/pdf.ts` | PDF laden (stückweise aus dem Blob), Text lesen, Ausschnitte rendern |
| `src/pdf/layout.ts` | Bildanalyse: Hintergrund, Inhalt, Fußzeilen, Ziffernerkennung, Seitenaufteilung |
| `src/pdf/analyze.ts` | Ablauf der Erkennung für ein ganzes Dokument |
| `src/pdf/stepRenderer.ts` | Rendern und Zwischenspeichern einzelner Schritte |
| `src/lib/db.ts` | Lokale Datenbank (Dexie/IndexedDB) mit Ausgangsliste für den Abgleich |
| `src/lib/sync.ts` | Abgleich (neuester Stand gewinnt, Löschmarkierungen, Fotos) |
| `src/lib/cloud.ts` | Supabase: Anmeldung, Authenticator-Code (TOTP), automatischer Abgleich |
| `src/config.ts` | Öffentliche Supabase-Adresse und „publishable key“ |
| `supabase/migrations/` | Tabelle, Sicherheitsregeln und Foto-Speicher der Online-Datenbank |
| `src/data/manufacturers.ts` | Herstellerkatalog |
| `src/views/` | Ansichten (Sammlung, Set, Import, Schritt-Ansicht, Korrektur, Hersteller, Einstellungen) |

### Sicherheit der Online-Datenbank

- Jede Zeile in `records` gehört einem Nutzer; Zeilen-Sicherheitsregeln (RLS, erzwungen) erlauben
  Lesen und Schreiben nur dem Eigentümer und **nur nach Anmeldung mit Authenticator-Code** (`aal2`).
  Mit Passwort allein sind keine Daten lesbar.
- Ohne Anmeldung (`anon`) gibt es keinerlei Rechte auf die Tabelle; `TRUNCATE` u. ä. sind entzogen.
- Fotos liegen im privaten Bucket `photos` unter `<nutzer-id>/…`, mit denselben Regeln.
- Ein Server-Trigger verhindert, dass ältere Stände neuere überschreiben.
- Im Repository steht nur der öffentliche „publishable key“. Geheime Schlüssel gehören nie hierher.

## Geplante nächste Schritte

1. **Automatische Anleitungssuche** über eine Server-Funktion (BlueBrixx bietet eine Suche nach
   Artikelnummer, LEGO PDFs über lego.com), PDF direkt ins Set übernehmen.
2. **Teilelisten und Steine-Übersicht**: LEGO über Rebrickable; Fremdhersteller durch Auslesen
   der Teileliste am Ende der Anleitung (KI-Bilderkennung), Zuordnung zu gemeinsamen Teilenummern.
3. **Bauvorschläge** aus dem Bestand (nur zerlegte Sets und lose Steine zählen).
4. Teilen-Ziel für Android („PDF teilen → Baustein-Sammlung“), Barcode-Scan beim Erfassen.

## Hinweise

- Bauanleitungen sind urheberrechtlich geschützt. Die App speichert sie nur lokal für den
  privaten Gebrauch; PDFs gehören nicht ins Repository (`*.pdf` ist ausgeschlossen).
- Das Repository ist öffentlich: hier dürfen keine Schlüssel oder Zugangsdaten abgelegt werden.
