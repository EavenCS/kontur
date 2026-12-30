# Technischer Aufbau

## Belegwechsel und Angebotsumwandlung

Beim Austausch eines Belegs prüft Kontur die Version der Ausgabe, die bisherige Belegkennung und die eindeutige Zuordnung des Ersatzes. Der Wechsel wird mit den Dateinamen und Kennungen beider Originale protokolliert. Die unveränderten Dateien stehen weiterhin für die Sicherung bereit. Bei reinem Belegwechsel bleiben auch importierte Steuerbeträge und vorhandene EÜR-Aufteilungen erhalten. Die Aufteilung wird zur erneuten Prüfung markiert.

Eine Rechnung aus einem Angebot verweist über die eindeutige Spalte `sourceId` auf das Angebot. Die Liste und die Detailansicht verwenden dieselbe Aktion. Nach einmaliger Umwandlung öffnen beide den zugehörigen Entwurf oder die festgeschriebene Rechnung.

## Anwendung

Kontur besteht aus einem Next.js-Prozess und einem kleinen Startskript für automatische Sicherungen. Die React-Oberfläche nutzt TypeScript, Tailwind CSS, lokal angepasste shadcn/ui-Komponenten auf Radix-Basis, Lucide-Symbole und die mitgelieferte Inter-Schrift. Nach dem Aufbau sind keine Cloud-Dienste oder externen Schriftserver nötig.

| Modul | Aufgabe |
| --- | --- |
| `lib/finance.ts`, `lib/finance-save.ts` | Zahlungsbasierte BWA, EÜR-Zeilen und versionierte Zuordnungen im Protokoll |
| `lib/finance-pdf.ts`, `forms/2026.pdf` | Lokale PDF- und CSV-Exporte und Eintragungen in die BMF-Formulare für 2026 |
| `app/page.tsx` | Anmeldung, Navigation, Datenaktualisierung und Dialoge |
| `components/` | Übersicht, Auswertungen, Stammdaten, Editor und Einstellungen |
| `app/api/[...path]/route.ts` | Authentifizierung, Zugriffsprüfung, Downloads, Exporte und Schreibvorgänge |
| `lib/actions.ts` | Eingabeprüfung mit Zod, Nummern, Belege und Transaktionen |
| `lib/model.ts` | Gemeinsame Rechenregeln für Browser und Server |
| `lib/storage.ts` | Prisma, Passwortprüfung, Dateispeicher und Ereignisse |
| `lib/pdf.ts` | Serverseitige A4-Dokumente und Berichte mit PDFKit und lokaler Noto Sans |
| `lib/demo.ts` | Optionale fiktive Testdaten relativ zum aktuellen Datum |
| `scripts/backup.mjs` | SQLite-Sicherung, Dateiprüfung, Aufbewahrung und Wiederherstellung |
| `lib/import*.ts` und `components/paper-import.tsx` | Vorschau, Spaltenzuordnung, Dublettenprüfung und Übernahme |
| `mac/Kontur.swift`, `mac/build.sh`, `scripts/desktop.mjs` | AppKit-Fenster, lokales App-Paket und privater WebKit-Dienst |
| `tests/` | Rechen- und Importfälle, isolierter Chrome-Test und Test des Mac-Dienstes |

Die Anwendung liest den Datenbestand nach der Anmeldung und nach jeder erfolgreichen Änderung vollständig ein. Die exakten Berechnungen, Validierung und Speicherung erfolgen serverseitig. Suchfilter und Diagramme werden aus diesem Stand abgeleitet. Der Ansatz ist für einen Benutzer und überschaubare Bestände gedacht. Vor einer Öffnung für mehrere Benutzer oder sehr große Archive wären serverseitige Seitennavigation, getrennte Abfragen und eine eigene Berechtigungsprüfung je Betrieb sinnvoll.

## Datenmodell und Migrationen

Die verbindliche Definition ist [prisma/schema.prisma](prisma/schema.prisma). Das SQL der [ersten Migration](prisma/migrations/20261227000000_init/migration.sql) enthält Tabellen, Fremdschlüssel, Eindeutigkeitsregeln, Indexe und Schreibsperren.

| Tabelle | Bedeutung und Beziehung |
| --- | --- |
| Account | Ein lokaler Zugang mit Salt und scrypt-Hash |
| Session | Hash eines zufälligen Tokens mit Ablaufzeit |
| Settings | Ein versionierter Datensatz mit Firmendaten, Logo-Verweis, Steueroptionen, Texten, Zählern und Demo-Kennzeichen |
| Customer | Eindeutige laufende Kundennummer, Stammdaten, Archivstatus und Version |
| Product | Wiederverwendbare Position, Einheit, Nettopreis, Steuersatz, Archivstatus und Version |
| Document | Angebot oder Rechnung mit Kundenreferenz, Belegnummer, Datum, Fälligkeit, Leistung, Texten, Positionen, Summen, Stammdatenkopie und PDF-Verweis |
| Cancellation | Höchstens ein Storno je Rechnung mit Grund, Datum und eigenem Dokument |
| Entry | Tatsächlicher Geldfluss mit Betrag und Steueranteil. Eine Rechnung kann mehrere zugehörige Zahlungseinträge haben. |
| Receipt | Originaldatei mit eindeutigem Inhalts-Hash, MIME-Typ, Größe und Kategorie. Die optionale Belegreferenz in Entry ist eindeutig. |
| Audit | Zeit, Auslöser, Aktion, Referenz und protokollierte Daten |

Dokumentpositionen und Stammdatenkopien sind in sich abgeschlossene JSON-Werte. Die optionale eindeutige Quellreferenz verbindet ein Angebot mit dem daraus angelegten Entwurf. Eine spätere Änderung von Produkt oder Kunde ändert keine finalisierte Rechnung. Die sichtbaren Statuswerte ergeben sich aus dem Festschreibungszeitpunkt, dem Stornodatensatz, der Summe der Zahlungseinträge und der Fälligkeit. Als Kalendertag gilt Europe/Berlin. Ereignisse verwenden UTC-Zeitstempel.

Geld wird als ganzzahlige Centbeträge gespeichert. Mengen haben drei Nachkommastellen, Steuersätze und Rabatte jeweils zwei. Decimal.js übernimmt die Zwischenrechnung. Zahlungen sind direkt Buchungseinträge. Es gibt keine zweite Übernahme bezahlter Rechnungen in die Einnahmen. Bei der Festschreibung werden Nummernzähler, Dokument und Protokoll mit Prisma transaktional geschrieben. Versionsfelder erkennen Konflikte bei parallelen Bearbeitungen.

## Dateien und Schutz

Belege, normalisierte Logos und festgeschriebene PDFs liegen unter ihrem SHA-256-Inhaltswert außerhalb öffentlicher Webordner. Der Server prüft beim Lesen den Inhalt. Er liefert Dateien erst nach Anmeldeprüfung über Referenzen aus. Neue Inhalte werden zuerst in eine temporäre Datei geschrieben und dann umbenannt. Eine abgebrochene Transaktion kann eine unreferenzierte Datei hinterlassen. Solche Dateien werden weder über die Oberfläche ausgeliefert noch als Bestand gesichert.

SQLite-Trigger unterbinden Änderungen und Löschungen festgeschriebener Dokumente, zugeordneter Zahlungen, Stornos und Protokollzeilen. Die passwortgeschützte Wiederherstellung ist die vorgesehene Ausnahme. Sie verwendet eine Sicherheitskopie, eine Transaktion und eine neue Protokollzeile. Wer vollständige Administratorrechte auf Betriebssystem und Datenbank hat, kann lokale Daten verändern. Für einen unabhängig prüfbaren Manipulationsschutz sind zusätzlich externe, unveränderbare Sicherungen und ein entsprechendes Betriebskonzept erforderlich.

Eine `.kontur`-Datei besteht aus einem SQLite-Snapshot mit einer zusätzlichen Tabelle für die referenzierten Binärdateien. Der Wiederherstellungsweg prüft SQLite-Integrität, Fremdschlüssel, Migrationsstand und Dateihashes. Der Produktionsprozess verwendet dafür die integrierte Node-Schnittstelle `node:sqlite`. Node 24 kann hierzu einen experimentellen Status melden.

## Erweiterungen

Die SQLite-spezifischen Stellen sind die Prisma-Konfiguration, die Trigger, die Datenbankpfade und die Sicherung. Für PostgreSQL werden ein eigener Migrationssatz, gleichwertige Schreibsperren und eine passende Sicherungs- und Wiederherstellungsroutine benötigt. Zahlenformate, Dokumentkomponenten, Geschäftsregeln und der lokale Dateispeicher können weiterverwendet werden. Der derzeitige Datenbankpfad ist fest mit dem lokalen Sicherungsverzeichnis abgestimmt. Ändere `DATABASE_URL` nicht isoliert.

Das [Designsystem](DESIGN.md) hält Farben, Typografie und Abstände fest. Die [Testübersicht](TESTS.md) beschreibt den geprüften Umfang und die Grenzen.


## Mac-App und Import

Kontur.app ist eine lokal signierte App mit dem bei der Erstellung gesetzten Pfad zu Node.js und zum Betriebsordner. Sie öffnet das vorhandene Projekt mit einem flüchtigen WebKit-Datenspeicher. Der Dienst bindet ausschließlich an 127.0.0.1 auf einem dynamischen Port. Über eine Prozessleitung gelangt eine zufällige Zugangskennung in das Fenster. Der Dienst prüft sie vor dem Aufruf der Next.js-Routen. Die normale Anmeldung und die Sitzungsprüfung bleiben aktiv. Die App beendet den Dienst über das Schließen der Prozessleitung. Beim nächsten Start verwendet sie wieder dieselbe SQLite-Datei und dieselben Originale.

Die angemeldete Vorschau verarbeitet eine ZIP oder mehrere Einzeldateien im Arbeitsspeicher. ZIP-Einträge werden einzeln mit Größen- und CRC-Prüfung gelesen. Ein Dateiname aus dem Archiv wird nie als lokaler Schreibpfad verwendet. Die Bestätigung sendet dieselben Dateien und Zuordnungen erneut. Der Server gleicht die Prüfsumme über Sitzung, Dateien, Zuordnungen und geplante Einträge ab. Vor dem Schreiben entsteht eine manuelle Sicherung. Kunden, Rechnungen, Belege, Zahlungen und Protokoll werden gemeinsam in einer SQLite-Transaktion geschrieben. Der Dateispeicher ist inhaltsadressiert. Bei einem Abbruch nach einer Dateikopie können unreferenzierte Dateien zurückbleiben.

Die Version erfordert keine Schemaänderung. Das unveränderliche Protokoll behält Kundenzuordnungen und Belegmetadaten. Das Feld `snapshot.papierkram` enthält den vorab gezahlten Betrag ohne zugehörige Kontur-Buchung, die Angabe zum Nettobetrag und den Namen des Originals. Die Saldenberechnung berücksichtigt diesen Betrag. Ein importierter Datensatz ohne PDF löst nie eine Neugenerierung aus. Die vorherige Softwareversion kennt diese Saldoregel nicht und darf mit einem importierten Bestand nicht eingesetzt werden.
