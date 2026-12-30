# Kontur

Lokale Buchhaltung für Selbstständige und kleine Unternehmen in Deutschland. Schreibe Angebote und Rechnungen, verknüpfe Zahlungen mit Belegen und sieh in der Übersicht, wie viel im Monat übrig bleibt. Kontur läuft auf deinem Rechner, auf Wunsch in einem eigenen Mac-Fenster.

**[Installation](#installation) · [Daten mit Codex übernehmen](IMPORT-MIT-CODEX.md) · [Papierkram-Import](IMPORT.md) · [Handbuch](ALLTAG.md) · [Datensicherung](BETRIEB.md)**

![Kontur zeigt Einnahmen, Ausgaben, Gewinn und die jüngsten Zahlungen im fiktiven Betrieb Studio Linden.](docs/kontur.png)

## Was du mit Kontur machen kannst

- **Angebote und Rechnungen** mit Kundenstamm, Positionen, Rabatten, Nummernkreisen, Logo und Zahlungsdaten in der PDF-Fußzeile. Ein Angebot lässt sich einmal in einen verknüpften Rechnungsentwurf umwandeln.
- **Einnahmen und Ausgaben** nach Zahlungsdatum erfassen, Teilzahlungen zuordnen und offene Rechnungen verfolgen. Ein falscher Beleg lässt sich austauschen. Das bisherige Original bleibt im Archiv.
- **Besteuerung** bei der Einrichtung und unter **Einstellungen → Unternehmen** wählen. Die Kleinunternehmerregelung nach § 19 UStG ist bei neuen Betrieben vorausgewählt. Bei Regelbesteuerung kannst du pro Position einen Steuersatz wählen.
- **[BWA und Anlage EÜR](FINANZEN.md)** als PDF und CSV ausgeben. Die BWA beruht auf Zahlungen. Für 2026 gibt es einen EÜR-Entwurf auf dem BMF-Vordruck für einfache Fälle im Kleinunternehmermodus. Kontur sendet keine Daten an ELSTER. Die Zuordnungen erfordern eine fachliche Prüfung.
- **Umzug und Sicherung** mit Importvorschau, Prüfung auf vorhandene Einträge und lokalen Backups inklusive Dokumenten.

Kontur ist für einen Betrieb mit einem Zugang pro Installation ausgelegt. Für die tägliche Arbeit brauchst du weder ein GitHub-Konto noch einen KI-Dienst.

## Installation

### 1. Quellcode holen

Installiere [Node.js 24](https://nodejs.org/) inklusive npm und [Git](https://git-scm.com/). Öffne ein Terminal in einem lokalen Ordner, den du dauerhaft behalten möchtest. Prüfe vorher, ob dieser Ordner mit einem Cloud-Dienst synchronisiert wird.

```sh
git clone https://github.com/EavenCS/kontur.git
cd kontur
```

Ohne Git kannst du den [Quellcode als ZIP](https://github.com/EavenCS/kontur/archive/refs/heads/main.zip) herunterladen, entpacken und im Terminal in den entpackten Ordner wechseln. Für Docker geht es direkt mit [Variante C](#variante-c-mit-docker) weiter.

### 2. Kontur vorbereiten

```sh
npm ci
npm run prepare:db
npm run build
```

Damit installiert npm die Abhängigkeiten. Kontur legt beim ersten Einrichten die Konfigurationsdatei `.env` und die SQLite-Datenbank in `data/` an. Wähle anschließend **eine** Startvariante.

### Variante A auf dem Mac

Für ein eigenes App-Fenster brauchst du die Xcode Command Line Tools mit Swift 6. Falls sie fehlen, führe `xcode-select --install` aus und warte, bis die Installation abgeschlossen ist.

```sh
npm run build:mac -- ./Kontur.app
open ./Kontur.app
```

Danach genügt ein Doppelklick auf **Kontur.app** im Finder. Du kannst sie im Dock behalten. Die App startet ihren lokalen Dienst selbst. Beende sie mit **⌘Q**. Ein separates `npm start` entfällt.

Die Mac-App wird auf deinem Rechner gebaut und lokal signiert. Sie verweist auf den Projektordner und deine Node-Installation. Behalte beide am selben Ort oder baue die App nach einem Umzug erneut. Im Download ist der Quellcode enthalten.

### Variante B im Browser

```sh
npm start
```

Öffne **[http://127.0.0.1:3000](http://127.0.0.1:3000)**. Lass das Terminal während der Nutzung geöffnet. Mit **Strg+C** beendest du den Dienst. Beim nächsten Mal genügt `npm start` im Projektordner.

### Variante C mit Docker

Mit installiertem Docker und Compose kannst du die Node-Installation auf dem Host überspringen. Führe im entpackten oder geklonten Projektordner Folgendes aus.

```sh
docker compose up -d --build
docker compose ps
```

Öffne [http://127.0.0.1:3000](http://127.0.0.1:3000). Mit `docker compose stop` beendest du die Anwendung, mit `docker compose start` startest du sie wieder. Docker speichert den Bestand im eigenen Volume `kontur_daten`. Der lokale Ordner `data/` gehört zu den Varianten A und B. **Lösche das Volume nicht.** Hinweise zu Updates und Umzügen findest du im [Betriebshandbuch](BETRIEB.md).

## Erster Start

1. Gib den Unternehmensnamen, einen Benutzernamen und ein Passwort mit mindestens zwölf Zeichen ein. Wähle **Zugang einrichten**. Es gibt kein voreingestelltes Passwort. Lass **Mit Beispieldaten starten** bei einem echten Betrieb ausgeschaltet, falls die Option erscheint. Diese Daten bleiben in der Datenbank.
2. Folge der Ersteinrichtung für **Unternehmen**, **Steuern** und **Bankverbindung**. Prüfe die nächste freie Rechnungsnummer. Du kannst Angaben nachholen und den Assistenten jederzeit unter **Einstellungen → Unternehmen → Einrichtung öffnen** erneut starten. Für bestehende Konten und die Demo startet er nicht automatisch.
3. Erstelle unter **Einstellungen → Datensicherung** ein Backup und bewahre die heruntergeladene `.kontur`-Datei auf einem getrennten, verschlüsselten Datenträger auf. Sie enthält vertrauliche Daten.
4. Übernimm deine bisherigen Unterlagen oder erstelle deinen ersten Entwurf. Vergleiche nach einem Import offene Beträge und Zahlungen und prüfe den Nummernkreis erneut.

### Bankdaten in der Rechnungsfußzeile

Unter **Einstellungen → Unternehmen → Bankverbindung** gibt es einzelne Felder für Kontoinhaber, Bank, IBAN und BIC sowie einen optionalen Zahlungshinweis. Prüfe die [Vorschau](FINANZEN.md#überweisungsdaten), aktiviere die Anzeige in der Fußzeile und speichere. Du kannst die Bankdaten ausblenden, ohne sie zu löschen. Bereits festgeschriebene Rechnungen bleiben unverändert.

## Vorhandene Buchhaltung übernehmen

| Deine Unterlagen | Vorgehen |
| --- | --- |
| Papierkram-Export als ZIP oder CSV mit Originalen | **Einstellungen → Import → Vorschau erstellen**. Die [Papierkram-Anleitung](IMPORT.md) erklärt die Zahlungsoptionen. |
| Excel, Word, andere Buchhaltungsprogramme, PDFs oder Scans | [Daten mit Codex vorbereiten und importieren](IMPORT-MIT-CODEX.md). Dort findest du zwei kopierbare Aufträge und eine Checkliste für den Abgleich. |
| Sicherung aus Kontur | [Vollständigen Stand wiederherstellen](BETRIEB.md). Dadurch wird der aktuelle Bestand ersetzt. |

**So kannst du Codex beauftragen.** Öffne den Kontur-Projektordner in Codex und gib gezielt die benötigten Dateikopien oder einen separaten Importordner frei. Ersetze die Platzhalter.

> Lies IMPORT-MIT-CODEX.md. Prüfe meine freigegebenen Unterlagen aus [Quelle] in [Ordner] für [Zeitraum]. Bereite eine Kontur-ZIP vor und zeige mir Einnahmen, Ausgaben, offene Beträge, Dubletten und unklare Fälle. Buche erst nach meiner Freigabe.

Der Importer liest CSV, ZIP und passende PDF-, PNG- und JPEG-Originale. Für XLSX und DOCX ist die Aufbereitung ein eigener Schritt. Die App sendet keine Unterlagen an Codex. Wenn du einen KI-Dienst nutzt, prüfe vorher, welche Inhalte du dort verarbeiten lassen darfst. **Bitte niemals echte Belege, Zugangsdaten oder Sicherungen in GitHub-Issues oder Pull Requests hochladen.**

### Import mit fiktiven Daten ausprobieren

Nach `npm ci` erzeugt der folgende Befehl eine ZIP aus den [vier CSV-Vorlagen](beispiele/) und zwei Muster-PDFs. Die Datenbank bleibt dabei unverändert.

```sh
npm run import:beispiel
```

Wähle `privat/kontur-beispiel.zip` in der Importvorschau einer leeren Testinstallation im Kleinunternehmermodus. Aktiviere beide Zahlungsoptionen und aktualisiere die Vorschau. Erwartet werden **120,00 € Einnahmen** und **11,90 € Ausgaben** im Januar 2026. Die Differenz beträgt **108,10 €**. In der produktiven Buchhaltung die Vorschau schließen, ohne die Beispieldaten zu übernehmen.

## Aktualisieren und sichern

Für eine Git-Installation erst ein Backup herunterladen, die App beenden und dann im Projektordner aktualisieren.

```sh
git pull --ff-only
npm ci
npm run prepare:db
npm run build
```

Starte danach wie oben beschrieben. Auf dem Mac erneut `npm run build:mac -- ./Kontur.app` ausführen. Behalte `data/` und `.env`. Git sichert deine Geschäftsdaten nicht. Nutze für einen Wechsel des Rechners die [Anleitung zur Wiederherstellung](BETRIEB.md).

Kontur bindet standardmäßig an die lokale Adresse deines Rechners. Öffne den Port nicht direkt ins Internet. Für die Nutzung im Netzwerk sind eine eigene abgesicherte Konfiguration und ein Reverse Proxy erforderlich. Das Projekt enthält mit `Caddyfile.example` ein Beispiel. Kontur ist kein zertifiziertes Archiv und gibt keine Garantie für GoBD-Konformität. Bewahre die Originalunterlagen gesondert auf.

## Entwicklung und Lizenz

[Technischer Aufbau](ARCHITEKTUR.md) · [Tests](TESTS.md) · [Designsystem](DESIGN.md)

Der eigene Programmcode und die zugehörige Dokumentation stehen unter der [MIT-Lizenz](LICENSE). Für Bibliotheken, Schriften und den [BMF-Vordruck](FINANZEN.md) in `forms/2026.pdf` gelten die Bedingungen der jeweiligen Quellen. Die PDF enthält die leeren Formularseiten 3 bis 10 der BMF-Veröffentlichung zur Anlage EÜR 2026.
