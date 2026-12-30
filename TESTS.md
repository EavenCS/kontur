# Kontur testen

Die folgenden Schritte sind für eine separate Kopie des Projekts vorgesehen. Verwende Node.js 24 und npm. Der Browsertest erwartet lokal installiertes Google Chrome. Für die Tests werden keine echten Belege oder Zugangsdaten benötigt.

```sh
npm ci
npm run prepare:db
npm run build
npm test
npm run test:desktop
npm run test:browser
```

| Test | Was überprüft wird |
| --- | --- |
| `npm test` | Übernahme von Bankdaten aus früheren Versionen, fehlende Unternehmensangaben, Berechnungen, Rundung, Teilzahlungen, Datumsgrenzen, BWA und EÜR |
| `npm run test:desktop` | Separater lokaler Dienst, Einrichtung, Zugriffsschutz, Vorschau und Import der [Beispieldaten](beispiele/), Wiederholung, veränderte Dateien, Belegzahlungen, Belegwechsel, Sicherung und Wiederherstellung sowie Finanzexporte |
| `npm run test:browser` | Bedienung in Chrome mit Playwright, Ersteinrichtung und Fortsetzung, Steuerwahl, Vorschau der Bankdaten, Kunden, Angebote, Rechnungen, PDF, Belegwechsel, Dubletten, Zahlungen, Import, Einstellungen, Neustart und Darstellung auf kleinen Bildschirmen |

Die Integrationstests starten eigene Dienste mit temporären Datenbanken. Der Browsertest verwendet standardmäßig Port 39471. Bei einem Konflikt kann `TEST_PORT` geändert werden. Mit `TEST_OUTPUT` lässt sich ein eigener leerer Ausgabeordner außerhalb des Projekts für Testdateien festlegen. Einige Tests lösen absichtlich abgelehnte Anfragen aus. Maßgeblich sind die Prüfergebnisse und der Rückgabewert des Befehls.

## Manuell nachprüfen

- Nach einem leeren Start die [Importvorschau mit Musterdateien](IMPORT-MIT-CODEX.md) öffnen. Beide Zahlungsoptionen wählen und die Kontrollwerte abgleichen.
- Ein Angebot umwandeln, den Entwurf erneut über das Angebot öffnen und prüfen, dass nur eine Rechnung entsteht.
- Bei einer Ausgabe einen anderen Beleg auswählen und zuerst abbrechen. Danach den Austausch speichern. Das alte Original muss im Archiv bleiben. Die Ausgabe und der Gewinn bleiben beim reinen Austausch gleich.
- Auf macOS nach dem Build `npm run build:mac -- ./Kontur.app` ausführen und die App über den Finder öffnen. Fenstersteuerung, Dateiauswahl und Download zusätzlich von Hand prüfen.

Für Version 1.4.0 wurden auf macOS mit Node.js 24 der Produktionsbuild, die 17 Einzeltests, der Desktop-Dienst, der Chrome-Test und der lokale Bau der Mac-App geprüft. Der automatische Desktop-Test steuert den Dienst direkt an. Docker und andere Betriebssysteme wurden für diese Version nicht praktisch getestet. Die Tests ersetzen keine steuerliche Prüfung.
