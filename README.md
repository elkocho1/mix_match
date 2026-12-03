# wd-mix-match – Mix & Match Section für Shopify

Section für Shopify-Themes: Kunden stellen sich aus einer oder mehreren Kollektionen eine eigene
Auswahl zusammen und legen sie mit einem Klick in den Warenkorb. Je mehr Artikel, desto höher der
Rabatt. Die Section zeigt die Rabattstufen an; den Rabatt selbst gibt Shopify über automatische
Rabatte (keine App, keine Shopify Function).

Getestet in Dawn 16.2.0, Horizon 4.5.0 und Horizon 2.1.6.

## Funktionen

- Kopf mit Titel, Untertitel, Rabattstufen-Leiste (Stil „Pill“ oder „Linie“) und Dialog „So funktioniert's“
- Produktgruppen aus Kollektionen, Filter-Pills, Suche, Sortierung
- Produktkarten mit Sortenfarbe, Bewertung, Preis pro Portion, Varianten-Auswahl und Mengenzähler
- Sticky-Leiste mit Fortschritt, Summe, Streichpreis und aufklappbarer Auswahl
- „In den Warenkorb“ legt die ganze Auswahl mit einem Aufruf in den Warenkorb
- Auswahl bleibt beim Neuladen erhalten (localStorage)
- Alle Texte, Farben, Schriften und Abstände über den Theme-Editor einstellbar, Texte auf Deutsch voreingestellt

## So wird die Section genutzt

### Wofür sie gedacht ist

Für Produkte, die Kunden gern in mehreren Sorten kaufen: Getränkepulver, Snacks, Tee, Kaffee,
Kosmetik-Minis und Ähnliches. Statt jedes Produkt einzeln aufzurufen, wählt der Kunde auf einer
Seite seine Sorten, sieht sofort, wie viel er spart, und legt alles mit einem Klick in den Warenkorb.
Gedacht ist sie als eigene Landingpage („Mix & Match“) oder als Bereich auf der Startseite, auf den
ein Banner oder Button verlinkt.

### Aus Sicht der Kunden

1. Oben steht die Stufenleiste, z. B. 10 % ab 2, 15 % ab 3, 20 % ab 4 Artikeln.
2. Mit den Pills, der Suche und der Sortierung grenzen Kunden die Auswahl ein.
3. Auf jeder Karte wählen sie bei Bedarf die Variante und erhöhen die Menge mit Plus.
4. Ab dem ersten Artikel erscheint unten die Leiste: Sie zeigt, wie viele Artikel bis zur nächsten
   Stufe fehlen („Noch 1 Artikel bis 15 %“), welche Stufe erreicht ist, die Summe mit Rabatt und
   den ursprünglichen Preis. Über „Deine Auswahl“ lässt sich alles noch einmal prüfen und ändern.
5. „In den Warenkorb“ legt die komplette Auswahl in den Warenkorb. Den Rabatt zieht Shopify dort
   automatisch ab, ein Rabattcode ist nicht nötig.
6. Verlassen Kunden die Seite, bleibt ihre Auswahl im Browser gespeichert und ist beim nächsten
   Besuch wieder da.

### Aus Sicht des Händlers

- **Einmal einrichten:** Rabatte im Admin anlegen, Kollektionen füllen, Section einfügen und die
  Stufen eintragen (Schritte 1 bis 4 unten).
- **Sortiment ändern:** Neue Produkte einfach in die Kollektion der Gruppe und in die
  Rabatt-Kollektion legen. Die Section zeigt sie automatisch an, im Theme ist nichts zu ändern.
- **Rabattstufen ändern:** Immer an zwei Stellen gleichzeitig, im Admin (Rabatte) und in den
  Blöcken „Rabattstufe“ der Section. Sonst zeigt die Section andere Prozente als der Warenkorb.
- **Aktion beenden:** Die automatischen Rabatte im Admin deaktivieren und die Section ausblenden
  oder die Stufen-Blöcke entfernen.
- **Auswerten:** Jede Bestellposition aus der Section trägt die Eigenschaft `_wd_mix_match`. Daran
  lassen sich Mix-&-Match-Bestellungen in Bestellexporten erkennen.

### Empfehlungen

- **Eine Rabatt-Kollektion für alles:** Eine Kollektion (z. B. „Mix & Match“) mit allen Produkten
  aller Gruppen anlegen und nur dort die Rabatte anbinden. Die Gruppen selbst (z. B. „Energy“,
  „Iced Tea“) sind eigene, kleinere Kollektionen.
- **Zwei bis vier Stufen:** Mehr Stufen machen die Leiste unübersichtlich, besonders mobil.
- **Helle Kartenfarben:** Pastelltöne in `custom.mm_farbe` lassen Produktbild und Text gut lesbar.
  Die Section wählt die Textfarbe zwar selbst nach Kontrast, kräftige Farben wirken aber schnell unruhig.
- **Quadratische Produktbilder** mit einfarbigem oder freigestelltem Hintergrund wirken am ruhigsten;
  alternativ gibt es das Bildformat 4:5.
- **Portionen pflegen:** `custom.portionen` bei allen Produkten einer Aktion setzen. Fehlt es bei
  einem gewählten Produkt, blendet die Leiste den Preis pro Portion aus.
- **Anker setzen:** Ein Button weiter oben auf der Seite (z. B. im Hero) kann direkt zur Section
  springen. Ziel ist `#wd-mix-match-<section-id>`; die Section-ID steht im Seitenquelltext am
  Element `<wd-mix-match data-section-id="…">`.

### Im Theme-Editor

- Einen Block „Produktgruppe“ auswählen setzt Filter und Suche zurück, damit die Gruppe sichtbar ist.
- Eine Gruppe ohne Kollektion zeigt im Editor Platzhalter, eine leere Kollektion einen Hinweis.
  Im Shop bleiben beide unsichtbar.
- Die Section darf mehrmals auf einer Seite stehen; jede Instanz hat ihre eigene Auswahl.

## Dateien

| Datei | Zweck |
|---|---|
| `sections/wd-mix-match.liquid` | Markup und Einstellungen der Section |
| `assets/wd-mix-match.css` | Styles |
| `assets/wd-mix-match.js` | Verhalten (Custom Element `<wd-mix-match>`) |
| `assets/wd-cart.js` | Warenkorb-Anbindung, wird von „In den Warenkorb“ gebraucht |

Die Dateien nutzen keine Klassen, Snippets oder Übersetzungen des Themes und laufen deshalb
unverändert in unterschiedlichen Themes.

## 1 · Dateien ins Theme bringen

Nie direkt ins Live-Theme. Erst in eine Kopie des Themes oder ein Entwurfs-Theme.

**Im Admin:** Onlineshop → Themes → … → Code bearbeiten. Die vier Dateien unter `Sections` bzw.
`Assets` mit genau diesen Namen anlegen und den Inhalt einfügen.

**Mit der Shopify CLI** (im Ordner dieses Repos):

```
shopify theme push --store <shop>.myshopify.com --theme <theme-id> --only sections/wd-mix-match.liquid --only assets/wd-mix-match.css --only assets/wd-mix-match.js --only assets/wd-cart.js --nodelete
```

`--nodelete` lässt alle anderen Dateien des Themes unangetastet. Die Theme-ID zeigt
`shopify theme list --store <shop>.myshopify.com`.

## 2 · Metafelder anlegen

Admin → Einstellungen → Benutzerdefinierte Daten → Produkte → Definition hinzufügen:

| Namespace und Schlüssel | Typ | Wirkung | Wenn leer |
|---|---|---|---|
| `custom.mm_farbe` | Farbe | Hintergrund der Produktkarte; die Textfarbe wählt die Section nach Kontrast | Farbe aus der Einstellung „Kartenhintergrund“ |
| `custom.portionen` | Ganzzahl | „2,49 € pro Portion“ auf der Karte und in der Leiste | Zeile entfällt |
| `reviews.rating` | Bewertung | Sterne und Sortierung „Beste Bewertung“; wird meist von einer Bewertungs-App befüllt | Sterne entfallen, Sortieroption erscheint nicht |

Alle drei sind optional. Die Section funktioniert auch ohne sie.

## 3 · Automatische Rabatte einrichten

Je Rabattstufe ein eigener Rabatt. Beispiel 10 / 15 / 20 % ab 2 / 3 / 4 Artikeln:

1. Admin → Rabatte → Rabatt erstellen → **Betrag auf Produkte**.
2. Methode **Automatischer Rabatt**, Titel z. B. „Mix & Match 10 % ab 2“ (erscheint im Warenkorb und Checkout).
3. Wert **Prozentsatz** 10 %, gilt für **Bestimmte Kollektionen**: eine Kollektion, die alle Produkte
   aller Gruppen der Section enthält.
4. Mindestanforderung **Mindestanzahl an Artikeln**: 2.
5. Kombinationen: **nicht** mit anderen Produktrabatten kombinieren (Versandrabatte dürfen).
6. Speichern. Für 15 % ab 3 und 20 % ab 4 wiederholen.

So eingerichtet wendet Shopify je Position genau einen Rabatt an, immer die höchste erreichte
Stufe. Shopify rechnet den Rabatt je Stück, rundet auf den Cent ab und multipliziert mit der Menge;
die Section rechnet genauso. In Tests mit 1 bis 6 Artikeln stimmten Summe und Streichpreis der
Section cent-genau mit dem Warenkorb überein.

## 4 · Section einrichten

Theme-Editor → Section hinzufügen → **WD · Mix & Match**. Die Vorlage bringt den Block „Texte“,
drei Rabattstufen und eine Produktgruppe mit.

1. **Rabattstufe** je Admin-Rabatt: Mindestmenge, Label (leer = „10 %“) und Rabatt in %. Werte
   exakt wie im Admin. Die Reihenfolge der Blöcke ist egal.
2. **Produktgruppe** je Kollektion: Kollektion, Überschrift (leer = Kollektionstitel), maximale
   Anzahl. Ab zwei Gruppen erscheinen Filter-Pills. Ein Produkt darf in mehreren Gruppen stehen.
3. **Nach dem Hinzufügen:**
   - „Drawer öffnen“ für Themes mit Warenkorb-Drawer.
   - „Zum Warenkorb“ für Themes mit Warenkorb-Popup statt Drawer; das Popup zeigt meist nur eine Position.
   - „Seite neu laden“, falls sich die Warenkorb-Anzeige eines Themes sonst nicht aktualisiert.
4. **Texte:** alle Kundentexte; ein geleertes Feld zeigt wieder den Standardtext. Übersetzbar mit
   Shopify Translate & Adapt.
5. Farben, Schriften, Breite, Spalten, maximale Kartenbreite und Stil der Stufenleiste nach Bedarf.

## 5 · Theme-Unterstützung beim Warenkorb

| Theme | Nach „In den Warenkorb“ |
|---|---|
| Dawn (getestet 16.2) | Drawer bzw. Popup des Themes öffnet, Warenkorb-Zähler aktualisiert |
| Horizon (getestet 4.5 und 2.1.6) | Drawer öffnet, Zähler und Drawer-Inhalt aktualisiert |
| Andere Themes | Artikel landen im Warenkorb, danach geht es zur Warenkorbseite `/cart` |

In jedem Theme wird das Event `wd:cart:added` auf `document` ausgelöst
(`detail`: Artikel, Antwort von `cart/add.js`, Warenkorb). Damit kann ein Theme-Entwickler eine
eigene Reaktion anbinden.

Fehler, z. B. „Lagerbestand erschöpft“, zeigt die Leiste mit Shopifys Meldung; die Auswahl bleibt
erhalten. Jede Warenkorb-Position bekommt die unsichtbare Eigenschaft `_wd_mix_match` mit der
Section-ID, zur Auswertung von Bestellungen.

## 6 · Bekannte Grenzen

- **Anzeige vs. Warenkorb:** Die Section zählt nur ihre eigene Auswahl, der Shopify-Rabatt den
  ganzen Warenkorb. Liegen schon Artikel aus der Rabatt-Kollektion im Warenkorb, zeigt die Section
  einen zu niedrigen Rabatt an. Verbindlich ist immer der Warenkorb.
- **Stufen doppelt pflegen:** Rabattstufen stehen in der Section (Anzeige) und im Admin (Preis).
  Bei jeder Änderung beide anpassen.
- **Rabatt-Kollektion:** Produkte einer Gruppe, die nicht in der Rabatt-Kollektion liegen, zählen in
  der Section mit, bekommen im Warenkorb aber keinen Rabatt.
- **Lagerbestand:** Das Maximum je Variante stammt aus dem Seitenaufbau. Ist der Bestand inzwischen
  kleiner, meldet erst der Warenkorb den Fehler.
- **Auswahl im Browser:** Die Auswahl wird je Section im Browser gespeichert, nicht geräteübergreifend.
- **Vorschau über `<shop>.myshopify.com`:** Hat der Shop eine eigene Domain, leitet Shopify den
  Warenkorb-Abruf dorthin um und der Browser blockiert ihn. Horizon fällt dann auf `/cart` zurück.
  Im Live-Shop tritt das nicht auf; zum Testen die Vorschau über die eigene Domain öffnen.
- **Horizon 2.1.6 ohne Warenkorb-Drawer:** Die Weiterleitung zu `/cart` blieb in einem Dauertest
  zweimal aus, einzeln nachgestellt funktionierte sie; die Artikel landen in jedem Fall im
  Warenkorb. In diesem Fall einmal von Hand testen.
- **Schwebende Elemente:** Andere fixierte Elemente am unteren Rand können die Sticky-Leiste überlagern.

## 7 · Nach der Installation prüfen

1. Section mit zwei Gruppen anlegen, Stufen = Admin-Rabatte.
2. 1, 2, 3 und 4 Artikel wählen: Statuszeile, Stufenleiste und Summe in der Leiste ansehen.
3. In den Warenkorb legen: Drawer bzw. Warenkorbseite, Rabatt je Position, Summe = Leiste.
4. Variante mit kleinem Bestand über die Grenze erhöhen: Plus wird gesperrt, Meldung in der Leiste.
5. Seite neu laden: Auswahl ist noch da; nach dem Hinzufügen ist sie leer.
6. Mobil (390 px) und Desktop ansehen, nur mit der Tastatur bedienen.
