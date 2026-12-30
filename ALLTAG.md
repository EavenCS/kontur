# Vom Testbetrieb zur täglichen Buchhaltung

## Auf deinem Mac

Doppelklicke im Finder auf **Kontur.app**. Die App öffnet ein eigenes Mac-Fenster. Für den täglichen Betrieb brauchst du weder Browser noch Terminal, Docker oder eine Internetverbindung. Zum Anheften klicke mit der rechten Maustaste auf das laufende Kontur-Symbol und wähle **Optionen → Im Dock behalten**. Mit **⌘1** öffnest du die Übersicht, mit **⌘K** die Suche und mit **⌘I** den Papierkram-Import. Speichere offene Entwürfe vor dem Beenden mit **⌘Q**.

**Behalte den Installationsordner am selben Platz.** Die App nutzt die dort installierte Software und die Daten unter `data/`. Eine Kopie des App-Symbols allein enthält keine Buchhaltungsdaten. Bei jedem neuen App-Start meldest du dich wieder an. Falls du den Projektordner oder Node.js verschiebst, [baue die Mac-App erneut](README.md#variante-a-auf-dem-mac).

**Speicherung prüfen.** Wenn macOS den Projektordner mit iCloud Drive oder einem anderen Dienst synchronisiert, kann das auch deine Geschäftsdaten betreffen. Prüfe das vor dem Import. Bewahre zusätzlich regelmäßig eine verschlüsselte Kopie auf einem getrennten Datenträger auf.

## Im Browser

Starte Kontur wie in der [Installation](README.md#installation) beschrieben. Auf dem Mac öffnet alternativ **Kontur starten.command** die lokale Browseransicht auf Port 3218. Sie nutzt denselben Datenbestand wie die Mac-App in diesem Projektordner. Verwende jeweils eine Startvariante. Docker hat ein eigenes Volume.

## Ersteinrichtung

Nach dem Anlegen eines neuen Betriebs führt dich Kontur durch drei Schritte. Bestehende Konten öffnen den Assistenten bei Bedarf über **Einstellungen → Unternehmen → Einrichtung öffnen**. Mit **Weiter** speicherst du einen Schritt. Nach einem Neustart geht es beim nächsten offenen Schritt weiter. Mit **Später einrichten** gelangst du vorzeitig in die App.

1. Prüfe Firma oder Name und ergänze die Anschrift. E-Mail und Telefon sind freiwillig.
2. Wähle **Kleinunternehmerregelung** oder **Regelbesteuerung**. Ergänze deine steuerliche Kennung und prüfe die nächste freie Rechnungsnummer. Du kannst fehlende Kennungen später eintragen.
3. Ergänze auf Wunsch deine [Bankverbindung](FINANZEN.md#überweisungsdaten). Kontrolliere die Vorschau und wähle **Einrichtung abschließen**.

## Vor der ersten Rechnung

- [ ] Lege in Kontur deinen eigenen Zugang an. Speichere ihn im Passwortmanager.
- [ ] Hinterlege unter **Einstellungen → Unternehmen** deinen vollständigen Namen, ggf. den Geschäftsauftritt, die Anschrift und die passende steuerliche Kennung. Nimm eine Steuernummer, USt-IdNr. oder KU-IdNr. aus deinen eigenen Unterlagen. Deine persönliche Steuer-Identifikationsnummer ist ein anderes Feld und wird hier nicht abgefragt.
- [ ] Wähle unter **Einstellungen → Unternehmen → Besteuerung** den passenden Modus. Die Kleinunternehmerregelung ist voreingestellt. Du kannst die Auswahl auch unter **Dokumente** ändern. Speichere den Wechsel und prüfe offene Entwürfe. Bereits festgeschriebene Rechnungen bleiben unverändert.
- [ ] Wähle einen Stichtag für den Wechsel, etwa den nächsten Monatsanfang. Prüfe die letzte im bisherigen Programm vergebene Rechnungsnummer. Stelle in Kontur die nächste freie Nummer und ein passendes Präfix ein. Wenn du bereits RE-2027-0016 vergeben hast und die Reihe fortführen möchtest, wähle als nächste Zahl 17. Kontrolliere die Vorschau.
- [ ] Sichere aus dem bisherigen Programm die bisherigen Dokumente, Belege und Auswertungen im Originalformat. Notiere offene Rechnungen, Teilzahlungen und ausstehende Gutschriften. Bewahre die alte Ablage auf. Das Projekt hat keine direkte Verbindung zu Papierkram.
- [ ] Übernimm deine Kunden, Rechnungen und Belege mit dem [Papierkram-Import](IMPORT.md) oder [mithilfe von Codex](IMPORT-MIT-CODEX.md). Ergänze deine häufigsten Leistungen und prüfe den Nummernkreis erneut. Erstelle einen Entwurf für einen typischen Auftrag, kontrolliere Anschrift, Positionen, Absender, Frist, Kennung, PDF und Zahlungsinformationen. Schreibe erst fest, wenn der Auftrag tatsächlich abgerechnet werden soll.
- [ ] Erstelle unter **Einstellungen → Datensicherung** ein erstes Backup und lade es auf einen getrennten, verschlüsselten Datenträger.

## Was gehört wohin?

| Anlass | Dein Arbeitsgang |
| --- | --- |
| Neuer Auftrag | Kunden öffnen, Angebot erstellen und nach Annahme in der Liste **Angebote** auf **In Rechnung umwandeln** klicken. Kontur übernimmt Kunde und Positionen in einen Entwurf. Mit **Zum Entwurf** öffnest du ihn wieder. |
| Leistung abgeschlossen | Entwurf prüfen, festschreiben, PDF herunterladen und über deinen üblichen Versandweg an den Kunden senden. |
| Zahlung auf eine Kontur-Rechnung | In der Rechnung den tatsächlichen Zahlungseingang mit Datum und Betrag erfassen. Der Eintrag erscheint automatisch in den Einnahmen. |
| Zahlung auf eine alte Papierkram-Rechnung | Öffne die übernommene Rechnung und wähle **Zahlung erfassen**. Falls die Rechnung außerhalb von Kontur verbleibt, kannst du den Zufluss einmal manuell mit der alten Nummer erfassen. Vermeide doppelte Einnahmen. |
| Neuer Einkaufsbeleg | Ausgabe mit dem tatsächlich bezahlten Gesamtbetrag eingeben und das Original anhängen. Die Steuer auf dem Beleg kann als Information vermerkt werden. Sie mindert den Ausgabenbetrag nicht. |
| Falscher Beleg | Unter **Ausgaben** die Buchung öffnen und **Beleg austauschen** wählen. Passende Datei hochladen oder einen freien Beleg aus dem Archiv auswählen. Kontrolliere Betrag und Zahlungsdatum und klicke auf **Austausch speichern**. Der alte Beleg bleibt unverknüpft im Archiv. |
| Unbezahlter Beleg | Unter Belege ablegen. Nach der Zahlung die Ausgabe aus diesem Beleg erfassen. |
| Rechnungsfehler | Entwürfe bearbeiten. Bei einer finalen Rechnung Storno und Neuausstellung prüfen. Bei erfolgter Zahlung unterstützt Kontur eine vollständige Rückzahlung am Stornotag. Keine Rückzahlung bestätigen, die nicht erfolgt ist. |

Du kannst den Wechsel auch über **Belege → Beleg öffnen → Beleg austauschen** beginnen. Solange du nicht speicherst, bleibt das bisherige Original zugeordnet. Mit **Nur die Verknüpfung lösen** behältst du die Ausgabe ohne Beleg. Die Umstellung erscheint unter **Einstellungen → Protokoll**. Prüfe nach einem Wechsel die steuerliche Zuordnung im Bereich **BWA & EÜR**.

In der Übersicht zeigt **Gewinn danach** den Stand nach jeder Zahlung im gewählten Zeitraum. Öffne **BWA & EÜR**, um die monatlichen Ergebnisse zu vergleichen und die steuerliche Zuordnung für 2026 vorzubereiten. Siehe [Auswertungen und Rechnungsfußzeile](FINANZEN.md).

**Einmal pro Woche** gleiche die Zahlungen mit deinen eigenen Kontoauszügen ab, kontrolliere offene und überfällige Rechnungen und verknüpfe fehlende Belege. Ein Konto musst du dafür in Kontur nicht einrichten.

**Zum Monatsende** wähle den Monat unter Auswertungen, vergleiche Summen mit den Originalunterlagen und exportiere PDF und CSV. Kontrolliere, dass automatische Sicherungen vorliegen. Lade zusätzlich eine eigene Sicherung herunter. Einmal im Quartal empfiehlt sich ein Wiederherstellungstest in einer getrennten Installation.

## Kleinunternehmerregelung im Blick behalten

Im inländischen Standardfall nennt [§ 19 UStG](https://www.gesetze-im-internet.de/ustg_1980/__19.html) 25.000 € Gesamtumsatz im Vorjahr und 100.000 € im laufenden Kalenderjahr. Im Gründungsjahr gelten laut [Bundesportal](https://verwaltung.bund.de/leistungsverzeichnis/de/leistung/99102021900000) 25.000 €. Prüfe die Grenzen rechtzeitig vor einem möglichen Überschreiten. Die Beurteilung hängt vom steuerlichen Gesamtumsatz ab. Auch Zeiträume und Geschäftsvorfälle außerhalb von Kontur können dazugehören. Die Gewinnanzeige ist dafür ungeeignet.

Kontur stellt die Besteuerung nicht automatisch um. Das Programm prüft auch nicht eigenständig, ob die Befreiung für einen bestimmten Umsatz zulässig ist. Die Standardvorlage orientiert sich an [§ 34a UStDV](https://www.gesetze-im-internet.de/ustdv_1980/__34a.html). Die Eingabe einer der drei Kennungen vor der Festschreibung ist eine vorsorgliche Produktentscheidung für reguläre Rechnungen. Sonderfälle wie Auslandsgeschäfte, Reverse Charge, Gutschriften oder eine Überschreitung der Grenze solltest du vor der Abrechnung gesondert klären.

Die Daten sind lokal gespeichert. Das ist keine unabhängige Prüfung der steuerlichen oder archivrechtlichen Eignung. Für einen vollständigen Wechsel aus dem bisherigen System prüfe insbesondere Aufbewahrung, elektronischen Rechnungsempfang und die erforderlichen Exporte mit deiner Steuerberatung.
