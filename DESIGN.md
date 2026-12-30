---
name: Kontur
description: Helle Arbeitsoberfläche für die persönliche Buchhaltung
colors:
  primary: "#5147ce"
  accent: "#eeedfd"
  ink: "#1d2333"
  muted: "#646e81"
  edge: "#e1e5ed"
  green: "#107459"
  red: "#b6403f"
  surface: "#f7f8fb"
  hover: "#f6f7fb"
  paper: "#ffffff"
  primary-hover: "#4137b5"
  current: "#453bbb"
  selection: "#e7e7fc"
  due: "#925d0b"
  due-bg: "#fff4db"
typography:
  display:
    fontFamily: "'Inter Variable', sans-serif"
    fontSize: 27px
    fontWeight: 620
    lineHeight: 1.32
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "'Inter Variable', sans-serif"
    fontSize: 26px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.035em"
  title:
    fontFamily: "'Inter Variable', sans-serif"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.021em"
  body:
    fontFamily: "'Inter Variable', sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Inter Variable', sans-serif"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.5
  amount:
    fontFamily: "'Inter Variable', sans-serif"
    fontSize: 13px
    fontWeight: 590
    lineHeight: 1.5
  button:
    fontFamily: "'Inter Variable', sans-serif"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.008em"
rounded:
  radius: 12px
  control: 7px
  badge: 6px
  dialog: 14px
spacing:
  gap: 20px
  form: 16px
  field: 6px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.paper}"
    height: 36px
    rounded: "{rounded.control}"
    padding: 0 14px
    typography: "{typography.button}"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "#343e51"
    height: 36px
    rounded: "{rounded.control}"
    padding: 0 14px
    typography: "{typography.button}"
  button-ghost:
    textColor: "{colors.muted}"
    height: 36px
    rounded: "{rounded.control}"
    padding: 0 14px
    typography: "{typography.button}"
  button-destructive:
    backgroundColor: "{colors.red}"
    textColor: "{colors.paper}"
    height: 36px
    rounded: "{rounded.control}"
    padding: 0 14px
    typography: "{typography.button}"
  button-link:
    textColor: "{colors.primary}"
    height: 36px
    rounded: "{rounded.control}"
    padding: 0 14px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    height: 37px
    padding: 7px 10px
    rounded: "{rounded.control}"
  nav-current:
    backgroundColor: "{colors.selection}"
    textColor: "{colors.current}"
    padding: 8px 11px
    rounded: "{rounded.control}"
  badge-due:
    backgroundColor: "{colors.due-bg}"
    textColor: "{colors.due}"
    padding: 3px 8px
    rounded: "{rounded.badge}"
  metrics:
    backgroundColor: "{colors.paper}"
    padding: 22px 0
    rounded: "{rounded.radius}"
---

# Design System: Kontur

## Overview

**Creative North Star: "Das offene Kontobuch"**

Kontur ordnet Geldbeträge wie ein aufgeschlagenes Kontobuch. Eine helle Seitenleiste hält die Arbeitsbereiche erreichbar. Auf der weißen Arbeitsfläche führen feine Linien den Blick von der Bezeichnung zum Betrag.

Zusammengehörige Summen teilen sich einen Rahmen. Indigo verbindet Aktionen und Auswertung. Vorzeichen, Linienarten und ausgeschriebene Zustände machen die Daten auch ohne Farberkennung verständlich.

**Key Characteristics:**

- Eine Akzentfarbe für Auswahl, Aktionen und Hauptkurve
- Gleich breite Ziffern in Summen und Tabellen
- Gemeinsame Flächen mit feinen Trennlinien

## Colors

Kühle Grautöne staffeln die Flächen. Kräftige Farben markieren Auswahl, Veränderung und Status.

### Primary

- **Indigo** (#5147ce) kennzeichnet Hauptaktionen, Verweise und die durchgezogene Kurve. Über der Hauptaktion wird es dunkler (#4137b5).
- **Lavendel** (#eeedfd) hinterlegt das aktive Uploadfeld. Der aktuelle Navigationspunkt trägt dunkles Indigo auf hellem Grund (#453bbb auf #e7e7fc).

### Neutral

- **Tinte** (#1d2333) trägt Titel und Beträge. **Schiefer** (#646e81) kennzeichnet Vergleiche, Platzhalter und Zusatztext.
- **Papierweiß** (#ffffff) hebt die Arbeitsbereiche vom Seitenhintergrund (#fcfcfe) und der Navigation (#f5f6fa) ab. **Silbergrau** (#e1e5ed) trennt benachbarte Inhalte.

### Named Rules

**The Vorzeichen Rule.** Das Vorzeichen zeigt die Richtung der Änderung. Grün (#107459) zeigt eine günstige Entwicklung, Rot (#b6403f) eine ungünstige. Sinkende Ausgaben erscheinen daher grün mit Minuszeichen.

## Typography

Inter Variable mit sans-serif als Ersatzschrift setzt die gesamte Oberfläche. Tabellenziffern (tabular-nums) halten Zahlen beim Wechsel des Zeitraums in derselben Breite.

### Hierarchy

- **Kennzahl** (27 px, 620, Zeilenhöhe 1,32, Laufweite −0,035 em) führt den Vergleich an. Die Summe offener Rechnungen folgt mit 24 px.
- **Seitentitel** (26 px, 600, 1,35, −0,035 em) benennt den Arbeitsbereich. Dialogtitel stehen bei 19 px, Abschnittstitel bei 16 px.
- **Grundtext** (14 px, 400, 1,5) liefert das Leseraster. Tabellen setzen 13 px mit Gewicht 420 für Daten und 590 für Beträge.
- **Zusatztext** (12 px) begleitet Werte und Felder. Spaltenköpfe nutzen Gewicht 510.

## Layout

Die feste Seitenleiste belegt 232 px. Daneben sitzt der zentrierte Inhalt auf höchstens 1450 px mit 3,2 vw seitlichem Innenabstand. Zwischen Bereichen liegen 20 px, zwischen Formularfeldern 16 px und zwischen Feldname und Eingabe 6 px. Das Diagramm und die offenen Rechnungen teilen sich die Breite im Verhältnis 1,8 zu 1 mit mindestens 325 px für die Liste.

- Bis 1210 px schrumpfen Seitenleiste und Zwischenräume auf 211 und 16 px. Die Dokumentvorschau folgt unter der Eingabe.
- Bis 1040 px öffnet die Kopfleiste die 240 px breite Navigation über dem Inhalt.
- Bis 810 px stehen Diagramm und Liste untereinander. Der Seitentitel misst 23 px.
- Bis 680 px entfallen je nach Tabelle einzelne Spalten. Zusatzangaben wandern in die Titelzelle.
- Bis 610 px bleiben 13 px für Rand und Abstand. Die drei Kennzahlen stehen zeilenweise mit rechtsbündigen Beträgen. Dialoge und Einstellungen ordnen Felder einspaltig an.

## Elevation & Depth

Die Grundfläche bleibt ruhig. Erst schwebende Menüs und Dialoge werfen einen deutlich sichtbaren Schatten. Dialoge liegen vor einer durchscheinenden Fläche (#171e364a).

**Shadow Vocabulary**

- Arbeitsbereich — 0 1px 2px #20284303
- Aktionsmenü — 0 6px 26px #1620501c, 0 0 0 1px #18254e10
- Dialog — 0 20px 70px #171e3626
- Dokumentblatt — 0 3px 10px #29314212

## Shapes

Die weißen Arbeitsbereiche haben eine 1 px feine Kontur und 12 px Eckenradius, auf kleinen Bildschirmen 10 px. Dialoge nutzen 14 px, Eingaben und Schaltflächen 7 px, Statusfelder 6 px. Kreise markieren Datenpunkte, Buchungsrichtungen und das Benutzerkonto.

## Components

### Schaltflächen

Die gefüllte Hauptaktion steht neben ruhigeren Alternativen. Standardbuttons sind 36 px hoch und haben 14 px seitlichen Innenabstand. Die kleine Variante misst 32 px mit 10 px Innenabstand. Umrandete und dezente Aktionen erhalten beim Überfahren einen grauen Hintergrund. Verweise werden unterstrichen. Löschaktionen tragen Weiß auf Rot. Beim Drücken bewegt sich die Schaltfläche 1 px nach unten. Deaktivierte Buttons zeigen halbe Deckkraft.

### Eingaben und Hinweise

Feldnamen stehen über der Eingabe. Weiße Felder messen 37 px mit 7 px vertikalem und 10 px horizontalem Innenabstand. Der Fokus zeichnet eine 2 px breite Linie (#aaa7f0) mit 1 px Abstand. Fehlertexte stehen dunkelrot auf hellem Rot (#a52e32 auf #fff0ef).

### Navigation

Ein Symbol von 18 px und ein Text bilden eine mindestens 38 px hohe Zeile mit 8 px vertikalem und 11 px horizontalem Innenabstand. Beim Überfahren erscheint Blaugrau (#e9ecf4). Der aktuelle Eintrag bleibt über aria-current hervorgehoben. Links und Schaltflächen zeigen den Tastaturfokus mit 3 px Abstand.

### Kennzahlen und Verlauf

Ein gemeinsamer Rahmen verbindet Einnahmen, Ausgaben und Gewinn. Jede Spalte enthält Bezeichnung, Betrag und Vergleich. Die durchgezogene Hauptkurve (2,6 px) liegt über einem von 14 auf 1,5 Prozent Deckkraft auslaufenden Indigoton. Ausgaben erscheinen gestrichelt (2 px, jeweils 5 px Strich und Lücke). Zeiger und Tastaturfokus öffnen den Monatsvergleich. Aktivieren wählt den Monat.

### Tabellen und Status

Die Bezeichnung steht links, der Betrag rechts. Datenzellen erhalten 13 px vertikalen und 20 px horizontalen Innenabstand. Interaktive Zeilen wechseln beim Überfahren auf #f6f7fb. Ein Punkt von 6 px begleitet das Statuswort mit 3 px vertikalem und 8 px horizontalem Innenabstand im Feld. Bezahlt erscheint grün, offen und teilweise bezahlt ocker, überfällig rot, weitere neutrale Zustände blaugrau.

### Dialoge

Dialoge zentrieren die Eingabe auf maximal 520 oder 720 px Breite und 92 dvh Höhe. Der Innenabstand sinkt mobil von 25 auf 20 px. Menüs und Dialoge blenden über 160 ms ein und bewegen sich dabei um 4 px nach oben. Bei reduzierter Bewegung entfallen Animationen und Übergänge.

## Do's and Don'ts

### Do:

- **Do** Beträge in Tabellen rechtsbündig mit Tabellenziffern und Gewicht 590 setzen.
- **Do** die drei Kennzahlen mit 1 px feinen Trennlinien in einer Fläche zusammenhalten.

### Don't:

- **Don't** Bei sinkenden Ausgaben das Minuszeichen mit einer roten Warnung verbinden.
- **Don't** Die gestrichelte Ausgabenkurve durch eine zweite durchgezogene Linie ersetzen.
