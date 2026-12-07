# Android-App (Google Play)

Die Android-App ist eine **Trusted Web Activity (TWA)**: eine kleine Hülle, die die Web-App im Vollbild
in Chrome öffnet. Inhalt, Daten und Updates kommen weiter von der Webseite. Eine neue App-Version im
Play Store ist nur nötig, wenn sich Name, Symbol, Farben, Domain oder die Android-Einstellungen ändern.

Erzeugt wird das Projekt mit [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap)
(`generate.mjs`) aus dem Manifest der Web-App und `deploy/site.json`. Gebaut wird es auf GitHub
(Workflow „Android-App bauen“). Den Ordner `projekt/` gibt es nur beim Bauen, er wird nicht eingecheckt.

## Reihenfolge

1. **Eigene Domain zuerst** (siehe `deploy/README.md`). Android prüft über
   `https://<domain>/.well-known/assetlinks.json`, ob App und Webseite zusammengehören. Unter
   `adminzirkel.github.io/Baustein-Sammlung/` geht das nicht, weil die Datei im Wurzelverzeichnis der
   Domain liegen muss. Ohne diese Prüfung zeigt die App oben eine Adresszeile wie ein Browser.
2. **Google-Play-Entwicklerkonto** anlegen (einmalig 25 US-Dollar, Ausweis wird geprüft).
   Bei einem privaten Konto verlangt Google vor der Veröffentlichung einen geschlossenen Test mit
   **mindestens 12 Testern über 14 Tage**.
3. **Upload-Schlüssel erzeugen** (einmalig, auf deinem PC – nicht hier im Repository):

   ```
   keytool -genkeypair -v -keystore upload.keystore -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```

   `keytool` gehört zu Java (z. B. „Eclipse Temurin“ oder Android Studio). Datei und Passwort sicher
   aufbewahren, zum Beispiel im Passwort-Manager und auf einem USB-Stick. Niemandem schicken, nicht
   einchecken. Geht er verloren, kann Google ihn zurücksetzen, weil die App selbst mit dem
   Google-Schlüssel signiert wird („Play App Signing“), aber das dauert.
4. **Schlüssel bei GitHub hinterlegen**: Repository → Settings → Secrets and variables → Actions →
   „New repository secret“:

   | Name                        | Inhalt                                       |
   | --------------------------- | -------------------------------------------- |
   | `ANDROID_KEYSTORE_BASE64`   | die Datei als Base64-Text (Befehl unten)     |
   | `ANDROID_KEYSTORE_PASSWORD` | Passwort des Schlüsselspeichers              |
   | `ANDROID_KEY_PASSWORD`      | Passwort des Schlüssels (meist dasselbe)     |
   | `ANDROID_KEY_ALIAS`         | nur nötig, wenn nicht `upload`               |

   Base64-Text unter Windows (PowerShell, im Ordner der Datei):

   ```
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("upload.keystore")) | Set-Clipboard
   ```

   Danach ist der Text in der Zwischenablage und kann in das Feld bei GitHub eingefügt werden.
5. **App bauen**: Actions → „Android-App bauen“ → „Run workflow“. Unter „Artifacts“ liegt dann
   `android-app` mit `noppi-bricks.aab` (für Google Play), `noppi-bricks.apk` (signiert) und
   `noppi-bricks-test.apk` (zum Ausprobieren, auch ohne Schlüssel).
6. **In der Play Console** eine App anlegen (Paketname `com.noppibricks.app`, lässt sich später
   nicht ändern), die `.aab` in einen internen oder geschlossenen Test hochladen. Als Link zur
   Datenschutzerklärung `https://<deine-domain>/datenschutz.html` eintragen (englisch:
   `privacy.html`); den Store-Eintrag kannst du auf Deutsch und Englisch anlegen – die App selbst
   zeigt die Sprache des Geräts.
7. **Fingerabdrücke eintragen**: Play Console → Testen und veröffentlichen → App-Integrität →
   App-Signatur. Den SHA-256-Fingerabdruck des **App-Signaturschlüssels** (und für Tests den des
   Upload-Schlüssels, der auch im Workflow-Lauf angezeigt wird) in `deploy/site.json` unter
   `androidFingerprints` eintragen. Nach dem nächsten Veröffentlichen der Webseite liegt
   `assetlinks.json` online, und die Adresszeile verschwindet.
8. **Plus-Abo einrichten** (Play Console → Monetarisieren → Abos): zwei Abos mit den Produkt-IDs
   `plus_monat` und `plus_jahr`, je ein Basis-Abo. Für die Prüfung der Käufe ein Dienstkonto in der
   Google Cloud anlegen, es in der Play Console unter „Nutzer und Berechtigungen“ einladen, ihm das
   Recht geben, Bestellungen und Abos zu verwalten, und den JSON-Schlüssel als Supabase-Secret `GOOGLE_PLAY_SERVICE_ACCOUNT`
   hinterlegen, dazu `PLAY_PACKAGE_NAME=com.noppibricks.app`.

## Neue Version

Die Versionsnummer kommt aus `package.json` (`0.16.0` wird zum Versionscode `1600`). Google Play
verlangt bei jedem Hochladen einen höheren Versionscode als zuvor.

## Selbst bauen (optional)

Mit Node 22, JDK 17 und dem Android-SDK (`ANDROID_HOME`):

```
npm run build              # im Hauptordner
cd android && npm ci && npm run generate
cd projekt && ./gradlew assembleDebug
```
