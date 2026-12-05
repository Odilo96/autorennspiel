# Crown Circuit

Lokaler Zwei-Spieler-Prototyp: Schnelle Strassenrennen treffen auf Schach mit 10 Sekunden Zugzeit.

## Starten

Voraussetzung: Node.js 22 oder neuer. `Spiel-starten.cmd` doppelklicken.
Alternativ im Projektordner:

```powershell
npm install
npm start
```

Dann http://localhost:3000 im Browser oeffnen. Fuer Hardware am besten Chrome oder Edge verwenden.
Das Spiel laeuft ausschliesslich lokal. Der Server lauscht auf 127.0.0.1.

## Spielablauf

1. Spieler 1 und Spieler 2 fahren nacheinander alleine eine jeweils neu erzeugte Strecke gleicher Laenge. Die normale Fahrzeit ohne Treffer liegt bei etwa 50 Sekunden. Nach 60 Sekunden endet die Fahrt.
2. Eine Zielankunft schlaegt eine nicht beendete Fahrt. Bei zwei Zielankuenften gewinnt die niedrigere Zeit, sonst die groessere Distanz. Gleichstand fuehrt zu einem neuen Rennpaar.
3. Der Rennsieger oeffnet das Brett. Erst dann startet die 10-Sekunden-Uhr. Eine Figur und danach ein legales Zielfeld anklicken.
4. Nach dem Zug bleibt die Stellung erhalten. Das naechste Rennpaar bekommt neue Strecken. Vier Landschaften wechseln sich ab; Kurven und Hindernisse werden pro Fahrt neu erzeugt.
5. Wer den mattsetzenden Zug ausfuehrt, gewinnt. Wer die Zugzeit verpasst, verliert sofort. Patt, dreifache Wiederholung, unzureichendes Material und die 50-Zuege-Regel fuehren zu Remis.

**Farbenregel:** Die Spieler haben keine festen Schachfarben. Der Rennsieger kontrolliert jeweils die aktuell am Zug befindliche Farbe. Weiss und Schwarz wechseln nach den normalen Schachregeln. So kann der Rennsieger immer den naechsten legalen Zug ausfuehren. Ein Spieler kann also in aufeinanderfolgenden Rennpaaren beide Farben kontrollieren.

Rochade, en passant, Schachgebot und Umwandlung werden durch `chess.js` geprueft. Die Umwandlungsfigur kann vor dem Zug ausgewaehlt werden. Das grosse 3D-Brett wird direkt per Maus oder Touch bedient; seine Felder sind auch per Tab, Pfeiltasten und Eingabetaste erreichbar. Ueber FELDER PER TASTATUR laesst sich das beschriftete 2D-Raster einblenden.

## Steuerung

### Tastatur-Demo

- W / Pfeil hoch: Gas
- A/D / Pfeile links und rechts: Lenken
- Nitro: automatisch beim Einsammeln eines Speedpakets
- Esc: Rennpause

### Nintendo Switch Pro Controller + Wii Balance Board

1. Pro Controller per USB oder Bluetooth mit Windows verbinden. Im Browser eine Controller-Taste druecken, damit die Gamepad API ihn erkennt. Linker Stick lenkt. Nitro aktiviert sich beim Einsammeln automatisch.
2. Wii Balance Board als Bluetooth-HID mit Windows verbinden. Das Geraet heisst normalerweise `Nintendo RVL-WBC-01`. Die Einrichtung ist vom Bluetooth-Adapter und Windows-Treiber abhaengig; dieses Projekt fuehrt keine automatische Kopplung aus. Ein Pro Controller allein liefert keine Board-Daten.
3. Im Projektordner die Python-Abhaengigkeit installieren und die Board-Bruecke starten:

```powershell
python -m pip install -r hardware/requirements.txt
python hardware/balance_board.py
```

4. Im Spiel den Modus **Pro Controller + Balance Board** waehlen. Vor der Fahrt auf das Board stellen, neutral stehen und **Neutralstellung kalibrieren** waehlen. Vorne bedeutet die Seite gegenueber dem Board-Powerknopf. Die vier Sensoren werden mit der Werkskalibrierung in kg umgerechnet.
5. Zum Beschleunigen Gewicht nach vorne verlagern. In Neutralstellung rollt der Sportwagen aus. Volle Leistung wird bei etwa 16 Prozentpunkten mehr Vorderlast erreicht. Fuer Spieler 2 erneut neutral kalibrieren.

Im Hardwaremodus koennen Tastatur und Controller kein Gas geben. Das Board kann weder lenken noch Nitro ausloesen. Fehlende/stale Board-Daten nehmen das Gas weg. Zum Rennstart muessen Board, Kalibrierung und Controller vorhanden sein.

Die direkte HID-Anbindung ist implementiert, wurde aber noch nicht mit einem echten Board oder Pro Controller auf diesem Rechner getestet. Bei nicht standardisiertem Controller-Mapping kann eine Anpassung von `input()` in `public/game.js` erforderlich sein. Die Board-Bruecke verweigert Geraete mit falscher Erweiterungskennung und bricht bei fehlender Werkskalibrierung ab.

Protokollgrundlagen: [WiiBrew Balance Board](https://wiibrew.org/wiki/Balance_Board) und [WiiFitToVRC HID-Protokolldokumentation](https://github.com/Nyamochi/WiiFitToVRC/blob/main/docs/BALANCE_BOARD.md).

### Alternative Board-Bruecke

Der Node-Server nimmt ausschliesslich auf `127.0.0.1:41234` UDP-JSON entgegen:

```json
{"tl":20,"tr":20,"bl":15,"br":15}
```

`tl/tr/bl/br` sind die vier Sensorlasten in kg (vorne links/rechts, hinten links/rechts). Etwa 30 bis 60 Pakete pro Sekunde senden. Daten aelter als 1,2 Sekunden gelten als getrennt. Sensoren bleiben lokal; es werden keine Gewichtsverlaeufe gespeichert.

## Nitro und Musik

Speedpakete sind blau leuchtende N2O-Kanister mit Blitzsymbol. Beim Einsammeln aktiviert sich sofort ein dreisekuendiger Schub mit exakt 50 Prozent mehr Fahrtempo. Es gibt keinen Vorrat und keine manuelle Aktivierung. Ein weiteres Paket startet die drei Sekunden neu, ohne den Faktor oder die Dauer aufzustapeln. Nach Ablauf wird der Geschwindigkeitsfaktor wieder entfernt. Dabei erscheinen animierte orange-gelbe Auspuffflammen mit blauem Kern. Fuer den Antrieb weiterhin Gas geben beziehungsweise auf dem Board nach vorne lehnen.

Pylonen, Absperrungen und Oellachen kosten Tempo. Es gibt keine zufaelligen Schild- oder Fokus-Items mehr. Bereits einsammelte Pakete werden kein zweites Mal gewertet.

Der Schalter **Beat aus/an** aktiviert einen eigens synthetisierten Instrumental-Loop mit 92 BPM, Bass, Kick, Snare, Hi-Hat und Akkorden. Er ist von fruehen 2000er-Hip-Hop-Beats inspiriert und verwendet keine kommerziellen Songs. Rennwelt, Sportwagen und Gegenstaende sind eigene Canvas-Grafiken. Der Prototyp verwendet keine Nintendo-Grafiken, -Strecken oder -Audiodateien. Schriftarten werden optional von Google Fonts geladen; bei Offline-Nutzung greifen lokale Ersatzschriften.

## Pruefen

```powershell
npm test
node --check public/game.js
python -m py_compile hardware/balance_board.py
```

Die Tests pruefen den Renn-/Schachwechsel, Zeitueberschreitung, Matt, Gleichstand, automatischen Nitro-Schub und exakten Boost-Ablauf und kontinuierliche Trefferpruefung und die Trennung von Hardware-Antrieb und Lenkung. Die Browseroberflaeche wurde ausserdem gestartet und Gas, Rennanzeige und Pause wurden interaktiv geprueft. Es gibt noch keine Spielstandspeicherung, keine KI-Gegner und keinen Online-Modus.

## Fahrtempo und Trefferflaechen

Eine Fahrt dauert maximal 60 Sekunden. Eine saubere Fahrt ohne Nitro benoetigt etwa 50 Sekunden. Das Welttempo betraegt jetzt exakt das Zwanzigfache der vorherigen Strassenrennversion: 7.200 statt 360 Einheiten pro Sekunde, mit Nitro bis 10.800 (exakt 50 Prozent ueber dem Normaltempo). Die Streckenlaenge betraegt entsprechend 360.000 Einheiten. Die Tachoanzeige wird unabhaengig vom Welttempo auf maximal 384 km/h skaliert: 256 km/h ohne Nitro, 384 km/h mit vollem Nitrotempo.

Naechtliche Skyline, Neonlicht, Strassenlaternen, Betonbegrenzungen, Sportwagen und Verfolgerkamera bleiben erhalten. Die Kurven und Abstaende zwischen Hindernissen sind an das hoehere Tempo angepasst. Bei hohem Tempo ist aktives Gegenlenken erforderlich. Sobald die Karosserie den Fahrbahnrand ueberschreitet, sinkt die Motorleistung.

Die Kollisionspruefung liegt jetzt an der projizierten Fahrzeugposition statt an der Kameraposition. Fahrzeugbreite und Darstellung verwenden denselben Parameter. Nitro-Kanister und Absperrungen haben rechteckige Grundflaechen, Pylonen und Oellachen elliptische. Eine kontinuierliche Pruefung erfasst auch seitliche Bewegung und die gesamte Strecke zwischen zwei Simulationsbildern. Dadurch werden bei hohem Tempo weder Speedpakete noch Hindernisse uebersprungen. Lichtschein und Leuchteffekte vergroessern die Hitbox nicht.

Hindernisse stehen jetzt in dichterer Folge (alle 7.800 Welteinheiten). Gelegentlich stehen zwei Hindernisse nebeneinander; mindestens eine Spur bleibt pro Reihe frei. Zusaetzliche einzelne Nitro-Kanister liegen regelmaessig und vereinzelt zufaellig hinter den Hindernisreihen auf einer freien Spur. Das tatsaechliche Fahrtempo und die 60-Sekunden-Grenze bleiben unveraendert.

## Grosses 3D-Schachbrett

Im Startmenue oeffnet **3D-BRETT ANSEHEN** eine unabhaengige Vorschau ohne Zeitlimit. **BEISPIELZUG ANSEHEN** spielt nacheinander gueltige Beispielzuege mit denselben Animationen wie im Duell ab. Die echte Partie wird dabei nicht veraendert. Das Brett kann um 180 Grad gedreht werden.

Die eigene Three.js-Szene nutzt sechzehn weisse und sechzehn schwarze modellierte Figuren mit individuellen Staunton-Silhouetten, Elfenbein-/Ebenholzmaterial, Messingringen, gemasertem Holzrahmen, steinernen Feldern, Umgebungsreflexionen und gerichteten Schatten. Die Kamera passt das Brett an breite und schmale Ansichten an. Die meisten Flaechen der Schachansicht gehoeren dem Brett; die Zuganzeige sitzt daneben oder auf schmalen Bildschirmen darunter.

GSAP steuert gewichtete Bewegungen mit sanfter Beschleunigung, Bremsen, leichter Neigung und gedaempftem Aufsetzen. Springer heben zum Ueberspringen anderer Figuren deutlich hoeher ab. Geschlagene Figuren kippen um. Bei der Rochade bewegt sich der Turm mit; en passant und Bauernumwandlung aktualisieren die richtigen Modelle. Das ist eine fuer das Spiel choreografierte physikalisch wirkende Animation, keine freie Starrkoerper-Physiksimulation.

Ein gueltiger Zug stoppt die Zehn-Sekunden-Uhr sofort. Waehrend seiner Animation koennen keine weiteren Zuege eingegeben werden; erst danach folgt das Rennergebnis beziehungsweise das naechste Rennpaar. Bei aktivierter Systemeinstellung fuer reduzierte Bewegung wird die Stellung sofort aktualisiert. Ohne WebGL 2 bleibt ein bedienbares 2D-Brett verfuegbar. Three.js und GSAP werden vom lokalen Server ausgeliefert.

Automatisiert geprueft: alle sechs Figur-Geometrien, Springerbewegung, Rochade, en passant, reduzierte Bewegung, Kamerarahmen fuer breite und schmale Ansichten, unveraenderte Partie in der Vorschau und angehaltene Zugzeit waehrend der Animation. Alle benoetigten Browsermodule werden vom Server erfolgreich ausgeliefert. Eine visuelle Browserpruefung der neuen WebGL-Szene steht noch aus.
