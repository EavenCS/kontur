# Von Papierkram zu Kontur

Für Excel, Word und andere Programme findest du [hier die Anleitung für den Import mit Codex](IMPORT-MIT-CODEX.md).

## Der erste Import

1. **Kontur öffnen.** Starte [Kontur](README.md#installation) und lege einmalig deinen Zugang an. Unter **Einstellungen → Unternehmen** ergänzt du deine Angaben. Prüfe unter **Dokumente** die Kleinunternehmerregelung, das Präfix und die nächste Rechnungsnummer.
2. **Ein Jahr exportieren.** Öffne in Papierkram unter **Einstellungen → Export** den [Datenexport](https://www.papierkram.de/hilfe/datenexport/). Wähle das Jahr, starte **Daten exportieren** und lade die fertige ZIP-Datei herunter. Hebe die unveränderte Datei auf. Für jedes weitere Jahr erhältst du ein eigenes Paket.
3. **Vorschau öffnen.** Drücke in Kontur **⌘I** oder gehe zu **Einstellungen → Import**. Wähle eine ZIP aus und klicke auf **Vorschau erstellen**. Du kannst auch zusammengehörige CSV-Dateien und Originale gemeinsam auswählen. Bei mehreren Jahren beginne mit dem jüngsten, damit die neuesten Kundenadressen zuerst angelegt werden.
4. **Zuordnungen prüfen.** Unter **Tabellen und Spalten zuordnen** siehst du auch ausgelassene Tabellen. Wähle bei Bedarf den Tabellentyp und anschließend die Spalten. Eine Zuordnung gilt für die gesamte Tabelle. Klicke danach auf **Vorschau aktualisieren**.
5. **Übernahme bestätigen.** Kontrolliere offene Beträge und stichprobenartig Rechnungsnummer, Empfänger und zugehörigen Dateinamen. Schau besonders unter **Prüfen** nach. Bestätige erst danach die Übernahme. Warte auf **Import abgeschlossen**, bevor du die App schließt. Vor jedem Import legt Kontur eine manuelle Sicherung an.
6. **Ergebnis abgleichen.** Vergleiche Kunden, offene Beträge, PDF-Originale und Belege mit Papierkram. Ergänze fehlende Stammdaten. Kontrolliere die nächste freie Rechnungsnummer erneut. Erstelle unter **Einstellungen → Datensicherung** ein Backup und speichere eine Kopie verschlüsselt auf einem getrennten Datenträger.

| Anzeige | Was passiert |
| --- | --- |
| Bereit | Dieser Eintrag wird nach Bestätigung angelegt. |
| Vorhanden | Kontur lässt den bestehenden Datensatz unverändert. |
| Prüfen | Dieser Eintrag wird ausgelassen. Prüfe die genannte Zeile oder Datei, korrigiere gegebenenfalls eine Kopie der CSV und starte eine neue Vorschau. |

## Welche Daten kommen mit?

**Kunden.** Kontur verwendet die Papierkram-Kundennummer zur Zuordnung und vergibt eine eigene interne Nummer. Die alte Nummer steht bei neuen Kunden in den Notizen. Ein Name ohne bekannten Kunden kann auch aus einer Rechnung übernommen werden. Dann fehlen möglicherweise Adressdaten. Gleichnamige, widersprüchliche oder unvollständige Zuordnungen brauchen besondere Aufmerksamkeit. Eine wiederholte Übernahme aktualisiert keine bereits vorhandenen Stammdaten.

**Rechnungen.** Pro Rechnung braucht Kontur eine Tabellenzeile mit Nummer, Datum, positivem Gesamtbetrag in EUR, Kundenname oder zuordenbarer Kundennummer und eindeutigem Zahlungsstatus, Restbetrag oder Zahlungsdatum. Ordne den Nettobetrag möglichst immer zu. Bei aktivierter Kleinunternehmerregelung setzt Kontur fehlendes Netto gleich dem Gesamtbetrag. Prüfe das besonders, wenn du früher Umsatzsteuer ausgewiesen hast. Die Vorschau kennzeichnet die Annahme. Frühere Dokumente mit eigenem Nettobetrag behalten die exportierten Werte. Eine fehlende Fälligkeit löst keine Überfälligkeitsmeldung aus.

Kontur sucht das Original im Rechnungsordner anhand der Dateispalte oder der Nummer im Dateinamen. Bei mehreren Treffern hilft der genaue Dateiname samt Unterordner. Bereits importierte Rechnungen sind dauerhaft schreibgeschützt. Sie bleiben mit dem Original verknüpft und werden weder neu ausgestellt noch aus einzelnen Positionen nachgebildet. Storno, Gutschriften, Entwürfe und Fremdwährungen bitte separat prüfen. Die optionale Übernahme **ohne PDF** speichert nur die Tabellendaten. Eine spätere Wiederholung ergänzt das PDF nicht. Lass diese Option aus, solange du das Original noch zuordnen möchtest.

**Zahlungen.** Standardmäßig übernimmt Kontur den offenen Saldo und erzeugt keine historischen Einnahmen. Bei Teilzahlung ist ein eindeutiger Restbetrag erforderlich. Für eine neue Zahlung öffnest du die importierte Rechnung und wählst **Zahlung erfassen**. Trage denselben Zufluss nur einmal ein. Früher bezahlte Rechnungen können bei der ersten Übernahme wahlweise als Einnahmen gebucht werden, wenn sie vollständig bezahlt sind und ein Zahlungsdatum vorliegt. Gleiche die Vorschau vorher mit deinen Buchungen ab. Eine bereits manuell erfasste Einnahme kann Kontur nicht zuverlässig erkennen. Bei fehlendem Netto außerhalb der Kleinunternehmerregelung erfolgt keine automatische Buchung. Die übrigen historischen Geldbewegungen fehlen in den Auswertungen.

**Belege.** Aus dem Belegordner übernimmt Kontur PDF-, PNG- und JPEG-Originale. Die Belegtabelle kann Kategorie, Datum, Betrag und Lieferant ergänzen. Dateien mit identischem Inhalt werden nur einmal gespeichert. Tabellenzeilen ohne Original, XML-Dateien und andere Formate bleiben zur Prüfung in deiner bisherigen Ablage. Ohne zusätzliche Auswahl entstehen keine Buchungen.

**Bezahlte Belege verknüpfen.** Wähle im Kleinunternehmermodus `Belege.csv`, `Zahlungseingänge.csv` und die Originaldateien zusammen aus. Aktiviere **Bezahlte Belege als Einnahmen oder Ausgaben buchen** und aktualisiere die Vorschau. Die Funktion kann auch bereits archivierte Dateien ohne Buchung verknüpfen. Positive Beträge sind Einnahmen, negative Beträge Ausgaben. Die Übernahme setzt eine einzelne passende Zahlung mit identischer Belegnummer, Datum und vorzeichenrichtigem Betrag voraus. Nur bezahlte Belege ohne Privatanteil kommen dafür infrage. Kontrolliere vor allem Erstattungen, Gutschriften, Steuern, Teilzahlungen und mögliche Überschneidungen mit Rechnungen. Bei einem Konflikt mit einer bestehenden Buchung oder einem Storno prüfe die Zeile einzeln. Eine Belegzahlung erzeugt keine neue Ausgangsrechnung. Fehlt die Rechnungstabelle, prüfe die Originale und den Nummernkreis separat. Kontur liest keine Rechnungsnummer aus dem PDF aus. Ein Abgleich mit Kontoauszügen bleibt erforderlich.

## Falls der Export abweicht

- Unterstützt sind CSV-Dateien mit Semikolon, Komma oder Tabulator in UTF-8 oder Windows-1252. Die erste Zeile sollte die Spaltentitel enthalten. Verwende eine Zeile pro Kunde, Rechnung bzw. Beleg. Eine Liste mit Rechnungspositionen ist dafür ungeeignet.
- Wähle je Durchlauf höchstens 128 MB aus. Für eine ZIP gelten zusätzlich 240 MB entpackter Inhalt der relevanten Dateien, 5.500 Archiveinträge, 16 MB CSV insgesamt und 15.000 auszuwertende Datensätze. Die Einzelgrenze beträgt 12 MB je Datei. Bei großen Exporten wähle zuerst die Kunden-CSV und danach Rechnungszeilen mit den passenden Originalen in kleineren Gruppen aus. Belege kannst du separat hinzufügen.
- Die Vorschau verarbeitet die Auswahl auf dem Rechner, auf dem Kontur läuft. Für die endgültige Übernahme prüft Kontur die ausgewählten Dateien, Spalten und Zuordnungen erneut. Der Import synchronisiert keine Änderungen in Papierkram. Der Test erfolgte mit einem nach der dokumentierten Ordnerstruktur aufgebauten Musterexport. Die Spalten deines Exports können abweichen.
- Für einen Rückweg steht unter **Einstellungen → Datensicherung** der manuelle Stand unmittelbar vor dem Import bereit. Eine Wiederherstellung setzt den ganzen Datenbestand auf diesen Zeitpunkt zurück. Sichere spätere Änderungen zuerst. Einzelheiten stehen in [BETRIEB.md](BETRIEB.md).

Bewahre die Papierkram-Originale einschließlich strukturierter Rechnungsdateien und Auswertungen gesondert auf. Gleiche vor dem endgültigen Wechsel auch die offenen Forderungen und den Stichtag ab.
