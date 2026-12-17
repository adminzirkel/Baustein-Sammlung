# Noppi Bricks

Web-App (PWA) zur Verwaltung einer Klemmbaustein-Sammlung, optimiert für Android-Handys.
Bauanleitungen als PDF werden automatisch in **einzelne Schritte** zerlegt und Schritt für
Schritt angezeigt, ohne durch die PDF zu scrollen.

App: <https://adminzirkel.github.io/Baustein-Sammlung/> (im Browser öffnen, dann „Zum
Startbildschirm hinzufügen“ bzw. „App installieren“).

## Funktionen (Version 0.26)

- **Fotos zuschneiden**: Jedes neue Set-Foto öffnet zuerst ein Zuschneide-Fenster. Man zieht den
  Rahmen an den Ecken und Kanten, verschiebt ihn, wählt ein Format (frei, Quadrat, quer 4:3, hoch
  3:4) und kann das Bild drehen. Mit der Tastatur: Pfeiltasten verschieben, Umschalt + Pfeil ändert
  die Größe. Gespeichert wird immer ein frisches JPG, dabei fallen Ortsdaten und andere
  Kamera-Angaben weg. Ein vorhandenes Set-Foto lässt sich mit „Zuschneiden“ nachträglich
  bearbeiten und mit „Foto entfernen“ löschen (die alte Bilddatei wird beim Speichern mit
  gelöscht). Auch Fotos im Bau-Tagebuch lassen sich zuschneiden; bei „Teil per Foto suchen“ zieht
  man den Rahmen eng um das Teil, das verbessert die Erkennung.
- **Kamera und Galerie getrennt**: Auf Handy und Tablet gibt es „Foto aufnehmen“ (Kamera) und
  „Bild wählen“ (Galerie oder Dateien). Am Computer fügt Strg+V ein kopiertes Bild ein, und man
  kann ein Bild auf das Foto-Feld ziehen.
- **Bild suchen**: Der Knopf „Bild suchen“ öffnet Google Bilder, Bing Bilder oder die Website des
  Herstellers mit passendem Suchbegriff (Hersteller, Setnummer, Name) und erklärt Schritt für
  Schritt, wie das Bild in die App kommt: Bild kopieren und „Einfügen“ tippen, oder speichern und
  „Bild wählen“. Eine Bildadresse (https://…) lässt sich auch direkt einfügen. Mit Online-Konto
  zeigt die App die Treffer selbst als Raster an; das und das Laden von Bildern fremder Seiten
  zum Zuschneiden geht erst nach dem nächsten Server-Update. Bis dahin erklärt die App das.
- **Bilder an die App teilen** (Android): In der Galerie oder im Browser „Teilen → Noppi Bricks“
  wählen, dann das Set aussuchen oder ein neues anlegen; das Bild öffnet sich gleich zum
  Zuschneiden. Dafür braucht es die nächste Version der Android-App (bei der installierten
  Web-App genügt ein Neustart).

## Funktionen (Version 0.25)

- **Neue Hersteller** (neu in 0.25.1): BRYX (Lizenz-Modelle wie Olympiastadion, BVG-Busse,
  Fußballvereine und Ottifanten, auch die Reihe myBrickZ; Anleitungen liegen gedruckt bei, der
  Anleitungs-Link führt zur Suche im BRYX-Shop), Hubelino (Kugelbahnen im Duplo-Format), Panlos,
  Mork, Sembo, BanBao und Q-Bricks. Wer einen dieser Hersteller schon selbst angelegt hatte, muss
  nichts tun: Die Sets wandern beim nächsten Start zum festen Eintrag, der eigene Eintrag
  verschwindet. Einen Hersteller, den es schon gibt, legt die App nicht noch einmal an.
- **Sommer** (neu in 0.25, Juni bis August): Noppi trägt eine Sonnenbrille, unter dem Schild hängt
  eine bunte Wimpelkette, auf den Regalböden liegen Muscheln und Seesterne. Auf dem Ladenschild
  steht Noppis Eiswagen (im Spielzeugladen und in „Bunt“): Antippen öffnet die Eisdiele, dort
  stellt man sich bis zu drei Kugeln zusammen (Erdbeere, Vanille, Schoko, Zitrone, Minze, Blaubeere). Am Ladeneingang ist ein Eis auf
  die Kreidetafel gemalt.
- **Herbst** (neu in 0.25, September bis November): Eine Girlande aus Blättern und Eicheln, Laub an
  den Schildecken und auf den Regalen, ab und zu segelt ein Blatt über den Bildschirm. Auf dem Schild
  liegt ein Laubhaufen mit Rechen (ebenfalls im Spielzeugladen und in „Bunt“): zweimal antippen fegt
  ihn größer, beim dritten Mal springt man hinein und die Blätter fliegen. Am Eingang liegt ein Laubhaufen vor dem Blumenkübel.
- **Halloween** (neu in 0.25, 24. bis 31. Oktober): kinderfreundlich statt gruselig. Noppi trägt
  einen Hexenhut, hinter dem Schild schaut ein kleines Gespenst hervor, in den Ecken hängen
  Spinnennetze mit einer lustigen Spinne, auf den Regalen stehen Kürbisse. Nachts flattern
  Fledermäuse vorbei und die Schildlämpchen leuchten orange und lila. Die Karte „Süßes oder Saures?“
  hat jeden Tag eine Bau-Idee; „Klopf, klopf!“ bringt meistens Bonbons, manchmal ruft ein kleines
  Gespenst „Buh!“ und kichert. Am Eingang: Kürbisse, eine Kette mit Fledermäusen und Gespenst, ein
  Gespenst schaut über die Kreidetafel.
- **St. Martin** (neu in 0.25, 11. November): Laternengirlande unter dem Schild, eine Laternenkette
  über der Ladentür und die Karte „Laterne, Laterne!“: „Laternen an!“ lässt fünf Laternen leuchten
  und im Umzug hin und her wandern.
- **Nikolaus** (neu in 0.25, 6. Dezember): Oben auf der Startseite steht ein Stiefel (im
  Spielzeugladen auf dem Ladenschild), am Eingang steht er auf der Fußmatte. Wer ihn antippt, findet
  Süßes darin und beim ersten Mal den Sticker „Nikolausbesuch“. Den Stiefel gibt es in allen drei
  Designs.
- **Chanukka** (neu in 0.25, wählbar): Ein Leuchter aus blauen und silbernen Steinen auf der Karte
  „Frohes Chanukka!“. Jeden Abend kommt eine Kerze dazu: zuerst die Helferkerze, dann die Kerzen von
  der neuesten an. Ein Dreidel lässt sich drehen (Nun, Gimel, He, Schin). Am Eingang steht der
  Leuchter im Schaufenster, über der Tür hängen blaue und silberne Wimpel (im Advent hängt dort die
  Girlande).
- **Opferfest** (neu in 0.25, wählbar, vier Tage): Goldene Laternen, Mondsicheln und Lichter unter
  dem Schild, die Karte „Frohes Opferfest!“ mit Bau-Idee und einer Lichterkette zum Anknipsen. Am
  Eingang hängen Laternen über der Tür, drinnen liegen Geschenke, am Himmel steht der Mond.
- **Neue geheime Sticker** (neu in 0.25): „Eisdielen-Stammgast“ (10 Eis bestellt), „Laubhüpfer“
  (10-mal in den Laubhaufen gesprungen), „Gespensterfreund“ (an Halloween dem Gespenst begegnet) und
  „Acht Lichter“ (am achten Chanukka-Abend alle Kerzen angezündet).
- Auch diese Dekorationen bleiben schlicht und festlich: Laternen, Lichter, Kürbisse, freundliche
  Gespenster, Leuchter und Dreidel; keine Gebete, keine Gotteshäuser und beim Opferfest keine Tiere.
  Alles lässt sich unter „Feste und Jahreszeiten“ abwählen; Chanukka und Opferfest erscheinen nur,
  wenn man sie auswählt.

## Funktionen (Version 0.24)

- **Frühling** (neu in 0.24): Von März bis Mai hängt im Spielzeugladen und im Design „Bunt“ eine
  Blumengirlande unter dem Schild. Im Spielzeugladen blühen außerdem kleine Blumen an den
  Schildecken, auf den Regalböden wächst Gras und ab und zu segeln Blütenblätter über den
  Bildschirm.
- **Ostern** (neu in 0.24, Palmsonntag bis Ostermontag): Noppi trägt Hasenohren, die Markise wird
  pastellbunt, und hinter dem Ladenschild schaut ein Hase hervor. Beim Ladeneingang sitzt drinnen
  ein Hase mit Eierkorb auf dem Teppich. Die Karte „Ostereier-Suche“ hat für jeden Tag eine Bau-Idee
  (Osterstrauch, Nest, Küken, Schmetterling, Eierlauf …).
- **Ostereier-Suche** (neu in 0.24): Fünf Ostereier aus Steinen sind in der App versteckt: im
  Laden, bei den Steinen, in der Statistik, im Stickerheft und in den Einstellungen. Antippen sammelt
  ein Ei ein; die Karte zeigt, wie viele schon gefunden sind, und gibt einen Tipp für das nächste.
  Wer alle fünf findet, bekommt den geheimen Sticker „Eierfinder“. Die Suche beginnt jedes Jahr neu.
- **Zuckerfest** (neu in 0.24, die drei Tage nach dem Ramadan): Am Ladeneingang hängt eine
  Lichterkette mit Sternen und Mondsicheln, drinnen liegen Geschenke, und die Karte „Frohes
  Zuckerfest!“ hat eine Bau-Idee und einen Knopf „Süßes!“, der Bonbons und Lutscher regnen lässt.
- Alle Festtagsdekorationen bleiben schlicht: nur Blumen, Eier, Hasen, Sterne, Mondsicheln und
  Süßigkeiten, keine religiösen Symbole. Sie lassen sich unter „Feste und Jahreszeiten“ abwählen.

## Funktionen (Version 0.23)

- **Ruhiger und flüssiger Eingang** (neu in 0.23.1): Der Gang in den Laden dauert jetzt gut vier
  Sekunden statt zweieinhalb. Das Schild dreht sich am Faden und pendelt nach, die Türflügel schwingen
  räumlich nach innen auf, dann geht es hinein, bis der Türrahmen den Bildschirm füllt. Tür, Schild,
  Schmuck und Noppi sind eigene Ebenen, die nur verschoben werden; das große Bild wird während des
  Ablaufs nicht mehr neu gezeichnet. Das ruckelt auch auf einfachen Handys nicht.
- **Nur ein Noppi auf dem Bildschirm** (neu in 0.23.1): Hinweise auf der Startseite erscheinen einzeln
  als Sprechblase unter dem Ladenschild, an dem Noppi schon steht, statt mit einem eigenen Noppi. Die
  übrigen Stellen (leeres Regal, keine Treffer, Geburtstage, Sicherung) zeigen passende Bilder statt
  Noppi. Knöpfe in Sprechblasen haben weiße Schrift auf Rot (vorher Rot auf Rot).
- **Neuer Ladeneingang** (neu in 0.23): Beim ersten Öffnen am Tag steht ihr vor Noppis
  Spielzeugladen: Holzschild „Noppis Spielzeugladen“, rot-weiße Markise, grüne Bogenfenster voller
  Schachteln, eine kleine Burg und ein Steinturm, Wandlaternen, Kreidetafel „Willkommen bei Noppi!“,
  Blumenkübel und Fußmatte. Das Türschild dreht sich auf „Geöffnet“, die Doppeltür schwingt auf, und
  dahinter leuchtet der Laden mit Regalen, Gläsern voller Steine und Hängelampen. Auf Tablet und
  Computer stehen Nachbarhäuser und weitere Schaufenster daneben. Die Front schmückt sich mit der
  Jahreszeit (Schnee im Winter, gelbe Blumen und Wimpel im Frühling, buntes Laub im Herbst) und zu
  Festen (Girlande, Kränze und Weihnachtsbaum im Advent, Luftschlangen und Konfetti im Karneval,
  Laternen und Mondsicheln im Ramadan, Eierkorb zu Ostern). Nachts leuchten Fenster und Laternen.
  Antippen überspringt den Eingang.
- **Noppi in neuem Look** (neu in 0.23): weiße Handschuhe, Augenbrauen, braune Augen und rot-weiße
  Turnschuhe.
- **Karneval und Fasching** (neu in 0.23): Von Weiberfastnacht bis Faschingsdienstag und am 11.11.
  ab 11:11 Uhr trägt Noppi eine Narrenkappe, unter der Markise hängen Luftschlangen und im
  Spielzeugladen rieselt Konfetti. Einmal am Tag schießen zwei Konfettikanonen; die Karte „Helau
  und Alaaf!“ hat für jeden Tag eine Bau-Idee (Maske, Narrenkappe, Kostüm, Instrument,
  Umzugswagen, Krapfen) und einen Knopf „Konfetti!“; auch ein Tipp auf die Markise wirft Konfetti.
  Wer elfmal wirft, bekommt einen geheimen Sticker.
- **Ramadan-Kalender** (neu in 0.23, wählbar unter „Feste und Jahreszeiten“): 30 Türchen in
  Laternenform, eines pro Tag mit einer kleinen Bau-Aufgabe für die Familie (Mondsichel, Laterne,
  Sternenhimmel, langer Familientisch, am 15. das Bergfest, zum Schluss Geschenkkorb und
  Festtagstisch fürs Zuckerfest). Die Tage kommen aus dem Mondkalender und werden auf dem Gerät
  berechnet; bis zum Zuckerfest lassen sich verpasste Türchen nachholen. Im Spielzeugladen hängt
  eine Laternenkette, nachts glühen die Laternen. Wer alle 30 Aufgaben schafft, bekommt einen
  geheimen Sticker.

- **Stickerheft** (neu in 0.22): Unter „Statistik“ → „Stickerheft“ sammelt ihr Sticker für Sets
  (1 bis 100), Steine (1.000 bis 100.000), verschiedene Hersteller, große Sets, fertige Bauten,
  Bauzeit und Bautage, Ordnung (Aufbewahrungsorte, Fotos, Fehlteile, Teilelisten aus PDFs,
  Sicherung), Wünsche und die Vitrine, besondere Tage und ein paar geheime Sticker, die Noppi nicht
  verrät. Was schon in der Sammlung steckt, zählt sofort mit (ohne Feuerwerk beim ersten Öffnen);
  neue Sticker meldet Noppi mit Konfetti. Noch fehlende Sticker sind grau und zeigen, was noch fehlt
  („Noch 4 Sets“). Keine Erinnerungen, keine Serien zum Durchhalten; alles bleibt auf dem Gerät und
  kommt mit in die Sicherungsdatei.
- **Jahresrückblick „Dein Jahr in Steinen“** (neu in 0.22): Vom 26. Dezember bis 6. Januar steht
  auf der Startseite und in der Statistik der Rückblick: neue Sets und Teile (als Turm aus
  2x2-Steinen gemessen), fertig gebaute Sets, Bauzeit mit der Anleitung, Lieblingshersteller,
  größtes neues Set und neue Sticker – mit Jahreszahl aus großen Steinen und als Bild zum Teilen.
- **Silvester** (neu in 0.22): Am 31. Dezember und 1. Januar trägt Noppi einen Zylinder, und über
  dem Laden steigt ein Feuerwerk aus kleinen Steinen auf – über die Karte „Rakete starten“ oder mit
  einem Tipp auf die Markise. Ohne Bewegung erscheint es kurz als stehendes Bild.
- **Geburtstage** (neu in 0.22): Am Jahrestag des ersten Sets hat die Sammlung Geburtstag. Eigene
  Geburtstage tragt ihr unter Einstellungen → „Aussehen“ → „Feste und Jahreszeiten“ ein (Name oder
  Spitzname, Tag und Monat, ohne Jahr). Am Tag trägt Noppi einen Partyhut, gratuliert („Alles Gute,
  Lena!“) und bringt einen Kuchen aus Steinen mit, dessen Kerzen man auspustet. Die Geburtstage
  bleiben auf dem Gerät und kommen nur in die Sicherungsdatei, nie in den Online-Speicher.

- **Feste und Jahreszeiten** (neu in 0.21): Der Laden schmückt sich passend zum Datum. Welche Feste
  ihr feiert, fragt Noppi einmal auf der Startseite; ändern lässt es sich unter Einstellungen →
  „Aussehen“ → „Feste und Jahreszeiten“. Vorausgewählt sind Jahreszeiten, Advent und Weihnachten,
  Nikolaus, Silvester, Karneval und Fasching, Ostern, Halloween, St. Martin und Geburtstage; dazu
  wählbar Chanukka, Ramadan, Zuckerfest und Opferfest (Termine nach dem Mondkalender, ohne
  Internet aus dem Datum berechnet). In 0.21 fertig: Winter und Advent – Noppi trägt eine
  Zipfelmütze (in allen Designs), im Spielzeugladen hängt eine Lichterkette unter der Markise
  (nachts blinkt sie), Schnee liegt auf Schild und Regalbrettern und leise fallen Flocken; „Bunt“
  bekommt die Lichterkette, „Klar“ nur die Mütze. Beim Feiern fliegen im Advent Sterne zwischen den
  Steinen, und das geteilte Regal-Bild ist verschneit. Die übrigen Feste folgen nach und nach.
- **Adventskalender** (neu in 0.21): Vom 1. bis 26. Dezember steht auf der Startseite eine Karte
  mit 24 Stein-Türchen. Hinter jedem steckt eine kleine Bauaufgabe für Familien und Sammler
  („Bau einen Schneemann – ganz ohne weiße Steine“). Verpasste Türchen lassen sich nachholen,
  künftige bleiben zu („Noch 3-mal schlafen!“); „Geschafft!“ feiert mit Konfetti. Der Stand bleibt
  nur auf dem Gerät, die Karte lässt sich ausblenden.
- **Den Laden betreten** (neu in 0.21): Im Spielzeugladen öffnet die App einmal am Tag mit einer
  kurzen Szene: Das Türschild dreht sich auf „Geöffnet“, die Tür schwingt auf und man geht hinein,
  während Noppi im Schaufenster winkt. Antippen überspringt sie; ohne „Bewegung und Effekte“ oder
  mit „Bewegung reduzieren“ entfällt sie.

- **Deutsch und Englisch**: Die App richtet sich nach der Sprache des Geräts (Deutsch bei deutscher
  Systemsprache, sonst Englisch). Umschalten unter Einstellungen → „Sprache · Language“
  (Automatisch, Deutsch, English). Zahlen, Datumsangaben, CSV-Export (Englisch: Komma und
  Dezimalpunkt), Datenschutzerklärung und Impressum gibt es in beiden Sprachen; Meldungen der
  Server-Funktion übersetzt die App selbst.

- **Drei Designs zur Wahl** (0.19): Unter Einstellungen → „Aussehen“, pro Gerät gespeichert
  (das Kinder-Tablet darf anders aussehen als das eigene Handy).
  - **Klar**: ruhig wie eine Bauanleitung – Anleitungsblau, weiße Kästen mit Tintenrand, große
    Schrittzahl im Knopf „Weiterbauen“, Schrift Archivo.
  - **Bunt** (Standard): Sets als Steine mit Noppen in der Herstellerfarbe, gelber
    „Weiterbauen“-Stein, Noppi im Kopf der Startseite, Schriften Baloo 2 und Nunito.
  - **Spielzeugladen**: Markise, Ladenschild, Regale und Schachteln. Seit 0.20 lebendig: Beim Öffnen
    rollt die Markise aus, das Schild schaukelt (und schaukelt wieder, wenn man es antippt), die
    Schachteln plumpsen ins Regal. Im dunklen Design ist es der **Laden bei Nacht**: Sterne über der
    Markise, Glühbirnen rund ums Schild, Leuchtbuchstaben, Lampen über jedem Regal, leuchtende Knöpfe.
    Seit 0.20.1 steckt auch das große Bild der Set-Seite in einer Schachtel mit Deckel in
    Herstellerfarbe, und die Kennzahlen der Statistik sind bunte Steine mit Noppen (auch in „Bunt“).

  Alle drei gibt es hell und dunkel (nach Geräteeinstellung). Sets ohne Foto zeigen jetzt einen
  gezeichneten Stein in der Farbe des Herstellers statt eines grauen Kastens. Die Schriften liegen
  in der App selbst; der Browser lädt nur die des gewählten Designs, und es geht keine Anfrage an
  fremde Server.
- **Bewegung und Effekte** (0.20): Eine angetippte Schachtel „geht auf“ und wird zum großen Bild der
  Set-Seite; Seiten wechseln weich. Fertig gebaut (oder ein Wunsch gekauft): bunte Steine fliegen als
  Konfetti. Die Zahlen auf dem Ladenschild zählen hoch, Balken der Statistik wachsen als Steine in
  Hersteller- und Zustandsfarben, Noppi blinzelt. Alles abschaltbar unter Einstellungen → Aussehen
  („Bewegung und Effekte“); „Bewegung reduzieren“ des Geräts wird immer beachtet.
- **Feinschliff** (0.20.1): Zustandsknöpfe mit Farbpunkt (dieselben Farben wie in der Statistik) und
  ohne abgeschnittenen Rand; fehlt die PDF einer Anleitung, führt der Hinweis direkt zum Set;
  „Spielzeugladen“ wird in der Designwahl nicht mehr zerstückelt; leere Teileliste und leeres
  Fotofeld zeigen einen Stein statt einer leeren Fläche.
- **Regal als Bild teilen** (neu in 0.20): Das Bild ist jetzt ein Spielzeugladen mit Markise, bunten
  Buchstaben, Noppi und Regalbrettern; kleine Hersteller teilen sich ein Brett. Im dunklen Design
  kommt die Nachtversion mit Lichtern. Fotos aus dem Netz erlauben die Bildserver meist nicht im
  geteilten Bild – dann steht ein gezeichneter Stein im Schachtelfenster; eigene Fotos sind immer dabei.

- **Aufgeräumte Einstellungen** (0.18): Gruppen zum Aufklappen (Online-Konto, Daten sichern,
  Rebrickable-Schlüssel, Schritt-Ansicht, Hilfe, Hersteller, Datenschutz), jede mit einer Zeile zum
  aktuellen Stand – z. B. „Letzte Sicherung: vor 3 Tagen“ (orange, wenn eine Sicherung fällig ist).
  Hinweise wie „Jetzt sichern“ öffnen direkt die passende Gruppe. Auf breiten Bildschirmen zwei Spalten.

- **Rückgängig** (0.18): Nach dem Löschen eines Sets, einer Anleitung oder eines Tagebuch-Fotos
  steht einige Sekunden „Rückgängig“ im Hinweis unten. Zurück kommt alles, was mitgelöscht wurde
  (PDFs, Fotos, Fortschritt, Teileliste); mit Online-Konto auch auf den anderen Geräten.

- **Sortieren** (0.18): Neben der Suche auf der Startseite – zuletzt bearbeitet, Name, Setnummer,
  Kaufdatum, Teilezahl oder Erscheinungsjahr. Die Wahl bleibt gespeichert.

- **Tablet und PC** (0.18): Auf der Set-Seite stehen Bild und Angaben nebeneinander; die Regale
  zeigen so viele Schachteln, wie in eine Reihe passen.

- **Schneller Start** (0.17.1): Der PDF-Leser wird erst geladen, wenn eine Anleitung geöffnet,
  korrigiert oder nach Teilen durchsucht wird – das Startpaket der App ist dadurch nur noch halb
  so groß. Kleinere Verbesserungen aus einer Bedienbarkeits-Prüfung: Der Knopf „Neues Set“
  verdeckt am Ende der Liste nichts mehr, bei einer Suche ohne Treffer gibt es „Filter
  zurücksetzen“, größere Tippflächen für Datenschutz/Impressum und etwas größere Schrift bei
  Teilefarben und alternativen Modellen.

- **Spielzeugladen-Optik**: Markise und Ladenschild auf der Startseite, die Sets stehen als bunte
  Schachteln in Regalen (ein Regal pro Hersteller, zur Seite wischbar), der Zustand hängt als
  Preisschild an der Schachtel. Suche und Filter zeigen alle Treffer als Raster. Heller und
  dunkler Modus.
- **Hilfe mit Noppi**: Noppi, ein freundlicher roter 2x2-Stein (eigene Figur), begrüßt beim ersten
  Start und erklärt die App in sieben kurzen Schritten. Kleine Tipps an passenden Stellen lassen
  sich wegtippen. Die Hilfe startet jederzeit über Noppi auf der Startseite oder in den
  Einstellungen.
- **Sammlung**: Sets verschiedener Hersteller erfassen (LEGO, LEGO Duplo, BlueBrixx, Kiddicraft,
  Lumibricks, Pantasy, CaDA, Mould King, COBI, MEGA, Reobrix, Xingbao, Wange, Sluban, JMBricklayer,
  Funwhole, Keeppley/Qman, GoBricks, BRYX, Hubelino, Panlos, Mork, Sembo, BanBao, Q-Bricks und
  eigene Hersteller). Mit Zustand (originalverpackt, im Bau,
  aufgebaut, zerlegt, ausgestellt), Steingröße, Foto, Preis, Kaufdatum, Aufbewahrungsort (mit
  Vorschlägen aus den bisherigen Orten, auch über die Suche findbar, z. B. „Kiste 3“) und Notizen.
- **Wunschliste**: Sets mit Wunschpreis vormerken („Set auf die Wunschliste setzen“ auf der
  Startseite). Sie stehen in einem eigenen Regal „Wunschzettel“ und zählen nicht zur Sammlung, zu den
  Steinen oder den Bauvorschlägen. „Preise vergleichen“ öffnet die Suche bei idealo, Geizhals,
  Google Shopping, Kleinanzeigen, beim Hersteller und (LEGO) bei BrickLink – nur als Links, die App
  liest dort nichts aus. „Gekauft!“ übernimmt das Set mit Preis und Datum in die Sammlung.
- **Statistik** (Zähler auf der Startseite antippen): Sets, Teile, Ausgaben und Preis pro Stein,
  dazu Balken je Hersteller (auch Preis pro Stein je Hersteller), je Zustand, Ausgaben pro Jahr und
  je Aufbewahrungsort, Ranglisten (günstigste und teuerste Sets pro Stein, größte Sets) und die
  Summe der Wunschpreise, Bauzeit, Fehlteile und fertig gebaute Sets pro Jahr. Alles wird auf dem
  Gerät berechnet.
- **Fehlteile**: Fehlt ein Stein, in der Teileliste antippen und unter „Fehlt mir“ hochzählen
  (Filter „Nur fehlende“) oder in der Set-Ansicht „Teil eintragen“ (Teilenummer, Farbe, Anzahl).
  Fehlteile zählen nicht bei den Steinen und Bauvorschlägen. Die Liste lässt sich kopieren oder als
  CSV-Datei für Rebrickable (Teil, Farbe, Anzahl) speichern, z. B. zum Nachbestellen. Beim Bauen
  über das Menü „Fehlendes Teil notieren“.
- **Bau-Tagebuch**: Die App misst beim Bauen mit der Anleitung die aktive Bauzeit (nur solange die
  Anleitung sichtbar ist, lange Pausen zählen höchstens 8 Minuten) und merkt sich, wann es losging.
  Am letzten Schritt setzt „Fertig!“ das Set auf „aufgebaut“ mit Datum. Dazu Fortschrittsfotos
  (werden verkleinert, abgeglichen und gesichert); ein Foto kann auch zum Set-Foto werden.
- **Teil per Foto suchen** (Tab „Steine“): ein einzelnes Teil fotografieren, Brickognize erkennt Teil
  und Farbe, die App zeigt, in welchen deiner Sets es steckt. Das Foto wird verkleinert und ohne
  Ortsdaten gesendet – erst nach Einwilligung, sonst nichts.
- **Tabelle (CSV)** (Einstellungen): Sammlung als Tabelle für Excel/LibreOffice (Semikolon,
  Dezimalkomma; Zellen, die wie Formeln aussehen, werden entschärft), LEGO-Sets als Setliste und alle
  Steine als Teileliste für Rebrickable. Einlesen einer eigenen Tabelle oder einer Rebrickable-Setliste
  mit Vorschau; vorhandene Sets werden übersprungen, fehlende Set-Daten auf Wunsch von Rebrickable
  ergänzt.
- **Regal als Bild teilen** (Startseite, unter den Regalen): die Sets als Bild (PNG) über das
  Teilen-Menü des Handys, z. B. für WhatsApp. Mit Filter nur die Auswahl.
- **Set-Daten automatisch**: Setnummer eintippen, die App füllt den Rest aus. LEGO/Duplo: Name,
  Teilezahl, Jahr, Serie und Bild über die Rebrickable-API (kostenloser API-Schlüssel nötig;
  Noppi erklärt in vier Schritten, wie man ihn bekommt, die App erkennt den Schlüssel beim
  Einfügen und prüft ihn sofort).
  Andere Hersteller (mit Online-Konto): Name, Teilezahl und Bild – bei BlueBrixx und Kiddicraft
  direkt von der Produktseite, bei Pantasy und Lumibricks/Funwhole aus der öffentlichen
  Produktliste des Shops, sonst aus einer Websuche, bevorzugt von der Herstellerseite; mehrere
  Treffer zur Auswahl. Selbst Eingetipptes wird nicht
  überschrieben. „Fehlende Daten ergänzen“ für ältere Sets.
- **Strichcode scannen** (Android-Handy mit Chrome, mit Online-Konto): Beim Anlegen den Strichcode
  (EAN) auf dem Karton in die Kamera halten – die App erkennt Hersteller und Setnummer und füllt
  Name, Teilezahl und Bild aus. LEGO/Duplo über die Set-Datenbank Brickset, BlueBrixx und
  Kiddicraft über die Shop-Suche des Herstellers, sonst Vorschläge aus einer Websuche zur Auswahl.
  Ist das Set schon in der Sammlung, weist die App darauf hin. Ohne Kamera-Unterstützung (z. B. am
  PC) lassen sich die Ziffern unter dem Strichcode auch eintippen.
- **Anleitung gleich mitsuchen**: Nach dem Anlegen sucht die App automatisch nach der PDF und
  zeigt die Treffer direkt in der Set-Ansicht (Treffer werden auf dem Gerät gemerkt).
- **Anleitungssuche in der App** (mit Online-Konto): Zuerst direkt beim Hersteller, zuverlässig
  auch bei ganz neuen Sets und ohne Suchkontingent:
  - BlueBrixx: Produktseite des Sets (Shop-Suche mit der Setnummer), dort verlinkte PDF.
  - Lumibricks/Funwhole: offizielle PDF-Liste (manuals.lumibricks.com), ältere Sets über die
    Anleitungsseite mit Google-Drive-Links.
  - Pantasy: offizielle Anleitungsseite (Google-Drive-Links).

  Google-Drive-Links werden nur angezeigt (Drive erlaubt keine automatischen Downloads): öffnen,
  dort laden und über „PDF hinzufügen“ oder „Teilen“ in die App holen. Sonst Websuche
  (Suchdienst Tavily) mit Setnummer und Namen; gezeigt werden nur Treffer, in denen Nummer oder
  Name vorkommen, gefundene Produktseiten des Herstellers werden nach PDFs durchsucht. Gefundene
  PDFs mit einem Tipp übernehmen, die Schritterkennung startet sofort. Seiten, die automatische Downloads
  sperren, werden respektiert (dann „Öffnen“ und selbst laden). Zusätzlich direkte Suchlinks
  (Herstellerseite, Rebrickable, BlueBrixx, PDF-Suche im Netz).
- **Teileliste aus der Anleitung lesen** (BlueBrixx, Kiddicraft und andere Hersteller ohne
  Teile-Datenbank): Viele Anleitungen zeigen am Ende alle Teile mit einer Menge wie „12x“. Die App
  findet diese Seiten selbst (von hinten, Seiten mit Bauschritten werden übersprungen), liest die
  Mengen mit vorberechneten Zeichenmustern, grenzt jedes gezeichnete Teil ab und schneidet es aus –
  alles auf dem Gerät. Zum Bestimmen von Teil und Farbe gehen nur diese kleinen Teilebilder an den
  kostenlosen Bilderkennungsdienst Brickognize (nach Zustimmung; nie Seiten oder PDFs). Danach eine
  Prüfliste: Ausschnitt neben Vorschlag, Menge änderbar, bis zu drei Teile-Vorschläge, unsichere
  Treffer gesammelt unter „Bitte prüfen“ (mit Grund: Teil, Farbe oder Menge). Die Farbe der
  Zeichnung wird gemessen und im Lab-Farbraum (CIEDE2000) mit den Rebrickable-Farben verglichen:
  Sie entscheidet mit, und offensichtlich unpassende Vorschläge der Bilderkennung (braun gezeichnet,
  Gelb vorgeschlagen) fallen weg; weiße Teile wirken in der Zeichnung grau, schwarze werden an ihrer
  Fläche statt an den hellen Kanten gemessen. Farbwahl mit Farbfeldern und Suche (deutsch oder
  englisch, Umlaute egal). Mehrteilige Anleitungen: die Teileliste wird in allen PDFs des Sets
  gesucht und zusammengeführt. Zwischenstand bleibt auf dem
  Gerät, Anhalten und Weitermachen jederzeit, auch spätere Korrekturen. Die gespeicherte Liste zählt
  im Tab „Steine“ und bei den Bauvorschlägen mit (BrickLink-Nummern wie `3070` passen dabei zu
  Rebrickable-Nummern wie `3070b`).
- **Teilelisten und Steine-Übersicht** (LEGO/Duplo über Rebrickable): Teileliste je Set,
  Tab „Steine“ mit allen Teilen der Sammlung, Suche, Farb- und Kategoriefilter, Anzeige nur der
  zerlegten Sets, pro Teil die Sets, in denen es steckt.
- **Bauideen**: alternative Modelle, die sich aus den Teilen eines Sets bauen lassen (Rebrickable).
- **Was kann ich daraus bauen?** (Steine → Bauideen): Die App legt die Steine mehrerer Sets
  zusammen (z. B. aller zerlegten) und prüft die Bauideen von Rebrickable dagegen – auch über
  Set-Grenzen hinweg. Ergebnis: „komplett baubar“ oder „es fehlen 12 Teile“, aus welchen Sets die
  Steine kommen, die Fehlliste mit Bild und Farbe (auch, ob ein Teil in anderer Farbe da ist),
  zum Kopieren oder als CSV für Rebrickable. Die Teilelisten der Bauideen werden einmal geladen
  und auf dem Gerät gespeichert.
- **Mehr Bauideen** (auch ohne LEGO-Set, z. B. nur BlueBrixx oder Steine aus PDF-Teilelisten):
  „Ideen holen“ lädt einmal die Bauideen zu zehn beliebten LEGO-Classic-Kisten und
  Creator-3-in-1-Sets von Rebrickable (ein halbes Jahr auf dem Gerät gemerkt). Sie werden wie oben
  gegen die eigenen Steine geprüft; zu große Modelle fallen weg, und bei jeder Idee steht, zu
  welchem LEGO-Set sie gehört. Abschaltbar.
- **Teilen → Noppi Bricks** (Android, installierte App): heruntergeladene PDF an die App
  teilen, Set antippen (passendes Set wird anhand der Nummer im Dateinamen vorgeschlagen),
  die Schritterkennung startet automatisch. Mehrere PDFs nacheinander möglich.
- **Mehrteilige Anleitungen**: mehrere PDFs auf einmal auswählen (z. B. Teil 1 und Teil 2, in
  natürlicher Reihenfolge der Dateinamen) oder nacheinander hinzufügen; sie heißen automatisch
  „Teil 1“, „Teil 2“ … Am letzten Schritt eines Teils geht es mit „Weiter: Teil 2“ direkt weiter.
- **Schritterkennung**:
  - PDFs mit Textebene (z. B. LEGO): Schrittnummern werden direkt aus dem Text gelesen.
  - Bild-PDFs (z. B. BlueBrixx): große, fette Zahlen werden im Seitenbild gesucht und mit
    vorberechneten Ziffernmustern gelesen.
  - Seiten mit mehreren Schritten werden entlang von Leerräumen und Trennlinien aufgeteilt;
    Fußzeilen und Seitenzahlen werden abgeschnitten.
- **Schritt-Ansicht**: ein Schritt pro Bildschirm; rechts tippen = weiter, links = zurück,
  Wischen, Zoomen mit zwei Fingern oder Doppeltipp, Bildschirm bleibt an, Fortschritt wird
  gespeichert, einheitlich weißer Hintergrund, Infoseiten ausblendbar, Sprung zu Schrittnummer,
  „Von vorn beginnen“. Im Querformat (Tablet, PC, Handy quer) stehen zwei Schritte nebeneinander,
  wenn keiner dadurch deutlich kleiner wird; geblättert wird dann um zwei. Abschaltbar im Menü.
- **Korrekturmodus**: erkannte Bereiche pro Seite prüfen, löschen, neu aufziehen, Seiten ausblenden.
- **Offline**: Alle Daten (inkl. PDFs) liegen lokal im Browser (IndexedDB); die App ist installierbar.
- **Online-Konto (optional)**: Abgleich zwischen Handy und PC über Supabase (Frankfurt).
  Übertragen werden Sets, eigene Hersteller, Schritt-Aufteilung, Baufortschritt, Fotos,
  Teilelisten und der Rebrickable-Schlüssel.
  PDFs bleiben auf dem Gerät; auf einem zweiten Gerät wird die PDF nur zugeordnet
  (Größenvergleich), die Schritte müssen nicht neu erkannt werden.
  „Konto löschen“ entfernt Konto, Online-Daten und Fotos auf dem Server endgültig; die Daten auf
  dem Gerät bleiben.
- **Noppi Bricks Plus** (vorbereitet, Kauf nur in der Android-App über Google Play): Abgleich
  zwischen Geräten und mehr Websuchen pro Monat (Anleitungssuche, Set-Daten, Strichcode: 60 statt 5).
  Ohne Plus bleibt alles auf dem Gerät nutzbar; vorhandene Online-Daten lassen sich weiter
  herunterladen. Bestehende Konten haben Plus unbefristet. Der Kauf wird auf dem Server bei Google
  geprüft und bestätigt.
- **Datenschutzerklärung und Impressum** in der App (Einstellungen, ganz unten) und als eigene
  Seiten (`datenschutz.html`, `impressum.html`, englisch `privacy.html`, `legal-notice.html`, z. B.
  für den Play Store). Die Einwilligung für
  Brickognize lässt sich in den Einstellungen zurücknehmen.
- **Android-App** (vorbereitet, siehe `android/README.md`): Trusted Web Activity für Google Play,
  gebaut auf GitHub; eigene Domain und Umzugshinweis siehe `deploy/README.md`.
- **Sicherung** (Einstellungen → Sicherung): die ganze Sammlung als eine ZIP-Datei – Sets,
  Schritt-Aufteilung, Fortschritt, eigene Hersteller, Teilelisten und auf Wunsch alle PDFs und Fotos
  (mit lesbaren Dateinamen, auch direkt öffenbar). Einspielen fügt nur hinzu: Fehlendes kommt dazu,
  neuere Stände auf dem Gerät bleiben, es wird nichts gelöscht. So kommen auch alle PDFs auf einmal
  vom Handy auf den PC. Noppi erinnert auf der Startseite, wenn länger nicht gesichert wurde.
  Nicht enthalten: Rebrickable-Schlüssel und Anmeldedaten.

Getestet mit einer BlueBrixx-Anleitung (456 Seiten, etwa 94 % der Schritte automatisch getrennt)
und LEGO-Anleitungen (alle Schritte erkannt).

## Entwicklung

```bash
npm install        # kopiert auch die pdf.js-Zusatzdateien nach public/pdfjs
npm run dev        # Entwicklungsserver
npm run build      # Produktions-Build mit Service Worker (dist/)
npm run build:preview  # Build ohne Service Worker für die Artefakt-Vorschau (dist-preview/)
npm test           # alle Tests: Abgleich (zwei simulierte Geräte), Suchfunktion, Sicherung, Bauvorschläge, Teileliste lesen, Sammlung
npm run test:sync  # nur Abgleich
npm run test:finder  # nur Suchfunktion (Anmeldung, Adressprüfung, PDF-Abruf)
npm run test:backup  # nur Sicherung (ZIP wird zusätzlich mit unzip und Python geprüft)
npm run test:builds  # nur Bauvorschläge (Steine zusammenlegen, Fehlliste)
npm run test:reader  # nur Teileliste lesen (gezeichnete Testseite, Farben, Erkennung, Zwischenstand)
npm run test:collection  # nur Sammlung (Statistik, Wunschliste, Preis-Links, Fehlteile, Bau-Tagebuch, CSV, Rechtstexte)
npm run test:i18n  # nur Übersetzung (jeder Text und jede Server-Meldung hat eine englische Fassung)
bash dev/sql-test.sh     # Datenbank-Regeln (Plus, Kontingent, Konto löschen) mit lokalem PostgreSQL 16
```

Jeder Push auf `main` (oder den Arbeitszweig) baut die App und veröffentlicht sie über
GitHub Actions auf GitHub Pages (`.github/workflows/deploy.yml`). `keep-alive.yml` ruft
zweimal pro Woche `ping()` auf, damit das kostenlose Supabase-Projekt nicht pausiert (läuft nur
auf dem Standard-Branch `main`).

Werkzeuge zum Testen der Erkennung liegen in `dev/` (PDFs in `test-pdfs/` ablegen, der Ordner
ist von Git ausgeschlossen). Die Ziffern- und Mal-Zeichen-Muster erzeugt `scripts/gen-digit-templates.py`.
Die Farbtabelle `src/data/rb-colors.json` und die Kategorien `src/data/rb-categories.json` stammen
aus den öffentlichen Downloads von Rebrickable (colors.csv, part_categories.csv).

### Übersetzung

Texte stehen auf Deutsch im Code und laufen durch `t('…')` aus `src/i18n`; die englischen Fassungen
stehen in `src/i18n/en.ts` (Schlüssel ist der deutsche Text). Platzhalter: `t('{0} von {1}', [3, 7])`.
Sätze mit hervorgehobenen Wörtern als Ganzes übersetzen: `tx('Tippe auf {0}.', <b>…</b>)`. Braucht
dasselbe deutsche Wort zwei englische Übersetzungen, hilft ein Zusatz: `t('Hersteller||Überschrift')`
(deutsch „Hersteller“, englisch „Brands“). Fehlt eine Übersetzung, zeigt die App den deutschen Text und
`npm run test:i18n` schlägt fehl. Meldungen der Server-Funktion übersetzt `src/i18n/server.ts`.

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
| `src/lib/finder.ts` | Anleitungssuche, Set-Daten, Strichcode-Suche und PDF-Abruf über die Supabase-Funktion |
| `src/lib/barcode.ts`, `src/components/BarcodeScanner.tsx` | Strichcode prüfen (EAN/UPC), Kamera-Scanner mit Eingabe von Hand |
| `src/lib/backup.ts`, `src/lib/zip.ts` | Sicherung erstellen und einspielen; kleines ZIP-Modul (ZIP64, ohne Fremdbibliothek) |
| `src/lib/rebrickable.ts`, `src/lib/parts.ts` | Set-Daten, Teilelisten, Bauideen; Steine-Übersicht |
| `src/lib/builds.ts`, `src/views/BuildFinder.tsx` | Bauvorschläge aus mehreren Sets mit Fehlliste, „Mehr Bauideen“ zu beliebten LEGO-Sets |
| `src/lib/stats.ts`, `src/views/StatsView.tsx` | Statistik der Sammlung |
| `src/lib/missing.ts`, `src/views/SetMissing.tsx` | Fehlteile notieren, abziehen, als CSV/Text ausgeben |
| `src/views/BuildDiary.tsx` | Bau-Tagebuch: Bauzeit, Fertig-Datum, Fortschrittsfotos |
| `src/views/PhotoPartSearch.tsx` | Teil per Foto suchen (Brickognize) und in den eigenen Steinen finden |
| `src/lib/csv.ts`, `src/views/CsvSection.tsx` | CSV-Export und -Import (eigene Tabelle, Rebrickable) |
| `src/lib/shareImage.ts` | Regal als Bild zeichnen (Canvas) |
| `src/pdf/partsPage.ts`, `src/pdf/partsReader.ts` | Teileliste in der Anleitung: Mengen lesen, Teile abgrenzen und ausschneiden, Seiten finden |
| `src/lib/brickognize.ts`, `src/lib/colors.ts`, `src/lib/partsDraft.ts`, `src/views/PartsReader.tsx` | Teile-Erkennung, Farbzuordnung BrickLink → Rebrickable, Zwischenstand, Prüfliste |
| `supabase/functions/anleitung-suchen/` | Server-Funktion: Herstellerquellen, Tavily-Suche, Strichcode-Suche, sicherer PDF-Abruf |
| `src/config.ts` | Öffentliche Supabase-Adresse und „publishable key“ |
| `supabase/migrations/` | Tabelle, Sicherheitsregeln und Foto-Speicher der Online-Datenbank |
| `src/data/manufacturers.ts` | Herstellerkatalog |
| `src/components/Noppi.tsx`, `src/components/Help.tsx` | Maskottchen Noppi, Hilfe-Tour, Tipps |
| `src/lib/plus.ts`, `src/views/PlusSection.tsx` | Plus: Stand, Kauf über Google Play (Digital Goods API), Wiederherstellen |
| `src/legal/` | Betreiberangaben, Datenschutzerklärung und Impressum, deutsch und englisch (in der App und als eigene Seiten) |
| `src/i18n/` | Sprache erkennen und umschalten, `t()`/`tx()`, englische Texte, Server-Meldungen |
| `src/components/RebrickableKey.tsx` | Anleitung „Rebrickable-Schlüssel holen“ und Eingabe mit Prüfung |
| `src/lib/site.ts`, `src/components/MovedBanner.tsx`, `deploy/` | Eigene Domain, Umzugshinweis, `CNAME` und `assetlinks.json` |
| `android/` | Android-App (TWA): Projekt erzeugen mit Bubblewrap, Bauen über `.github/workflows/android.yml` |
| `src/views/` | Ansichten (Sammlung, Set, Steine, Teileliste, Import, Schritt-Ansicht, Korrektur, Hersteller, Einstellungen) |

### Sicherheit der Online-Datenbank

- Jede Zeile in `records` gehört einem Nutzer; Zeilen-Sicherheitsregeln (RLS, erzwungen) erlauben
  Lesen und Schreiben nur dem Eigentümer und **nur nach Anmeldung mit Authenticator-Code** (`aal2`).
  Mit Passwort allein sind keine Daten lesbar.
- Ohne Anmeldung (`anon`) gibt es keinerlei Rechte auf die Tabelle; `TRUNCATE` u. ä. sind entzogen.
- Fotos liegen im privaten Bucket `photos` unter `<nutzer-id>/…`, mit denselben Regeln.
- Ein Server-Trigger verhindert, dass ältere Stände neuere überschreiben.
- Die Suchfunktion `anleitung-suchen` prüft selbst, dass die Anfrage von einem mit
  Authenticator-Code angemeldeten Nutzer kommt, und ruft nur öffentliche Adressen ab (keine
  IP-Adressen, keine internen Namen, jede Weiterleitung wird erneut geprüft, nur echte PDFs bis
  200 MB). Der Tavily-Schlüssel liegt nur in den Supabase-Secrets (`TAVILY_API_KEY`).
- `ping()` ist die einzige Funktion ohne Anmeldung; sie gibt nur die Uhrzeit zurück.
- Plus-Stand und Kontingent liegen in Tabellen ohne jeden Zugriff für Nutzer; lesbar nur über
  `my_plus()`, gezählt über `use_quota()`. Käufe trägt nur die Server-Funktion nach Prüfung bei
  Google ein (`set_play_plus`, nur mit Service-Rolle). Ein Kaufbeleg gilt nur für ein Konto.
- `delete_my_account()` verlangt den Authenticator-Code und löscht das Konto samt aller Zeilen.
- Im Repository steht nur der öffentliche „publishable key“. Geheime Schlüssel gehören nie hierher.

## Geplante nächste Schritte

1. **Eigene Domain** einrichten und umziehen (`deploy/README.md`).
2. **Google Play**: Entwicklerkonto, Upload-Schlüssel, geschlossener Test, Plus-Abos
   (`android/README.md`).
3. **Betreiberangaben** für Impressum und Datenschutzerklärung in `src/legal/operator.ts` eintragen.

## Hinweise

- Bauanleitungen sind urheberrechtlich geschützt. Die App speichert sie nur lokal für den
  privaten Gebrauch; PDFs gehören nicht ins Repository (`*.pdf` ist ausgeschlossen).
- Das Repository ist öffentlich: hier dürfen keine Schlüssel oder Zugangsdaten abgelegt werden.
