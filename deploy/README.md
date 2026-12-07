# Adresse und Android-App

`site.json` steuert, was beim Bauen zusätzlich entsteht:

| Feld | Bedeutung |
| --- | --- |
| `domain` | Eigene Domain ohne `https://`, z. B. `baustein-sammlung.de`. Leer: die App bleibt unter `adminzirkel.github.io/Baustein-Sammlung/`. Gesetzt: der Build schreibt die Datei `CNAME`, und die alte Adresse zeigt einen Umzugshinweis. |
| `androidPackage` | Paketname der Android-App im Play Store (lässt sich nach der ersten Veröffentlichung nicht mehr ändern). |
| `androidFingerprints` | SHA-256-Fingerabdrücke der App-Signatur (Play Console → Einrichtung → App-Signatur). Gesetzt: der Build schreibt `.well-known/assetlinks.json`, damit die Android-App ohne Browserleiste startet. |

## Umzug auf die eigene Domain (Reihenfolge wichtig)

1. Domain kaufen und beim Anbieter vier A-Einträge auf GitHub Pages setzen
   (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) sowie für `www` einen
   CNAME-Eintrag auf `adminzirkel.github.io`.
2. `domain` in `site.json` eintragen, veröffentlichen und die App auf **jedem Gerät einmal öffnen**
   (damit dort die Version mit dem Umzugshinweis ankommt).
3. In den Supabase-Secrets `APP_ORIGINS=https://<domain>` setzen und in Supabase unter
   Authentication → URL Configuration die neue Adresse als Site URL bzw. Redirect URL eintragen.
4. Erst dann im Repository unter Settings → Pages → Custom domain die Domain eintragen und
   „Enforce HTTPS“ einschalten. Ab jetzt leitet GitHub die alte Adresse auf die neue um.
5. Auf jedem Gerät: Sicherung erstellen (die alte App läuft aus dem Zwischenspeicher weiter und zeigt
   den Hinweis), neue Adresse öffnen, anmelden und die Sicherung einlesen. Sets, Fotos und Fortschritt
   kommen über das Online-Konto ohnehin mit; PDFs gibt es nur über die Sicherung.
