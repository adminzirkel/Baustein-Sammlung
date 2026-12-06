# Baustein-Sammlung

Web-App (PWA) zur Verwaltung einer Klemmbaustein-Sammlung, optimiert für Android-Handys.
Bauanleitungen als PDF werden automatisch in **einzelne Schritte** zerlegt und Schritt für
Schritt angezeigt, ohne durch die PDF zu scrollen.

## Funktionen (Version 0.1)

- **Sammlung**: Sets verschiedener Hersteller erfassen (LEGO, LEGO Duplo, BlueBrixx, Kiddicraft,
  Lumibricks, Pantasy, CaDA, Mould King, COBI, MEGA, Reobrix, Xingbao, Wange, Sluban, JMBricklayer,
  Funwhole, Keeppley/Qman, GoBricks und eigene Hersteller). Mit Zustand (originalverpackt, im Bau,
  aufgebaut, zerlegt, ausgestellt), Steingröße, Foto, Preis, Kaufdatum und Notizen.
- **LEGO/Duplo-Daten automatisch**: Name, Teilezahl, Jahr, Serie und Bild über die
  Rebrickable-API (kostenloser API-Schlüssel nötig).
- **Anleitungssuche**: Link je Hersteller zur passenden Suche (z. B. lego.com, bluebrixx.com).
- **Schritterkennung**:
  - PDFs mit Textebene (z. B. LEGO): Schrittnummern werden direkt aus dem Text gelesen.
  - Bild-PDFs (z. B. BlueBrixx): große, fette Zahlen werden im Seitenbild gesucht und mit
    vorberechneten Ziffernmustern gelesen.
  - Seiten mit mehreren Schritten werden entlang von Leerräumen und Trennlinien aufgeteilt;
    Fußzeilen und Seitenzahlen werden abgeschnitten.
- **Schritt-Ansicht**: ein Schritt pro Bildschirm; rechts tippen = weiter, links = zurück,
  Wischen, Zoomen mit zwei Fingern oder Doppeltipp, Bildschirm bleibt an, Fortschritt wird
  gespeichert, einheitlich weißer Hintergrund, Infoseiten ausblendbar, Sprung zu Schrittnummer.
- **Korrekturmodus**: erkannte Bereiche pro Seite prüfen, löschen, neu aufziehen, Seiten ausblenden.
- **Offline**: Alle Daten (inkl. PDFs) liegen lokal im Browser (IndexedDB); die App ist installierbar.

Getestet mit einer BlueBrixx-Anleitung (456 Seiten, etwa 94 % der Schritte automatisch getrennt)
und LEGO-Anleitungen (alle Schritte erkannt).

## Entwicklung

```bash
npm install        # kopiert auch die pdf.js-Zusatzdateien nach public/pdfjs
npm run dev        # Entwicklungsserver
npm run build      # Produktions-Build mit Service Worker (dist/)
npm run build:preview  # Build ohne Service Worker für die Artefakt-Vorschau (dist-preview/)
```

Werkzeuge zum Testen der Erkennung liegen in `dev/` (PDFs in `test-pdfs/` ablegen, der Ordner
ist von Git ausgeschlossen). Die Ziffernmuster erzeugt `scripts/gen-digit-templates.py`.

### Aufbau

| Pfad | Inhalt |
| --- | --- |
| `src/pdf/pdf.ts` | PDF laden (stückweise aus dem Blob), Text lesen, Ausschnitte rendern |
| `src/pdf/layout.ts` | Bildanalyse: Hintergrund, Inhalt, Fußzeilen, Ziffernerkennung, Seitenaufteilung |
| `src/pdf/analyze.ts` | Ablauf der Erkennung für ein ganzes Dokument |
| `src/pdf/stepRenderer.ts` | Rendern und Zwischenspeichern einzelner Schritte |
| `src/lib/db.ts` | Lokale Datenbank (Dexie/IndexedDB) |
| `src/data/manufacturers.ts` | Herstellerkatalog |
| `src/views/` | Ansichten (Sammlung, Set, Import, Schritt-Ansicht, Korrektur, Hersteller, Einstellungen) |

Alle Datensätze haben UUIDs und Zeitstempel, damit sie später mit einer Online-Datenbank
abgeglichen werden können.

## Geplante nächste Schritte

1. **Online-Datenbank für Handy und PC** (z. B. Supabase, Rechenzentrum in Frankfurt):
   Anmeldung mit Zwei-Faktor-Schutz, Zeilen-Sicherheitsregeln (nur der Eigentümer sieht seine
   Daten), private Dateiablage für PDFs und Fotos, API-Schlüssel nur auf dem Server.
2. **Automatische Anleitungssuche** über eine Server-Funktion (BlueBrixx bietet eine Suche nach
   Artikelnummer, LEGO PDFs über lego.com), PDF direkt ins Set übernehmen.
3. **Teilelisten und Steine-Übersicht**: LEGO über Rebrickable; Fremdhersteller durch Auslesen
   der Teileliste am Ende der Anleitung (KI-Bilderkennung), Zuordnung zu gemeinsamen Teilenummern.
4. **Bauvorschläge** aus dem Bestand (nur zerlegte Sets und lose Steine zählen).
5. Teilen-Ziel für Android („PDF teilen → Baustein-Sammlung“), Barcode-Scan beim Erfassen.

## Hinweise

- Bauanleitungen sind urheberrechtlich geschützt. Die App speichert sie nur lokal für den
  privaten Gebrauch; PDFs gehören nicht ins Repository (`*.pdf` ist ausgeschlossen).
- Das Repository ist öffentlich: hier dürfen keine Schlüssel oder Zugangsdaten abgelegt werden.
