# Kontur betreiben und sichern

## Was wo liegt

| Inhalt | Node-Betrieb | Docker im Container |
| --- | --- | --- |
| Datenbank und Protokoll | `data/kontur.db` | `/app/data/kontur.db` |
| Originale, Logos und festgeschriebene PDFs | `data/files/` | `/app/data/files/` |
| Vollständige Sicherungen | `data/backups/` | `/app/data/backups/` |

Das benannte Volume `kontur_daten` umfasst alle drei Bereiche. Compose setzt einen Projektnamen davor. Behalte beim Update den gleichen Projektnamen bei. Lösche das Volume nie mit `docker compose down -v`. Ein leerer Einrichtungsbildschirm nach einem Umzug ist ein Anlass, zuerst den Projektnamen und das eingebundene Volume zu prüfen.

### Eine Sicherung erstellen

1. Gehe zu **Einstellungen → Datensicherung → Backup erstellen**. Warte, bis die neue Zeile erscheint.
2. Lade die Datei mit **Herunterladen** herunter. Behalte den Originalnamen mit der Endung `.kontur`.
3. Bewahre die Datei auf einem getrennten, verschlüsselten Laufwerk auf. Sie enthält vertrauliche Buchungen, PDF-Dokumente, Originalbelege, gespeicherte Logos, Einstellungen, den Benutzernamen und den Passwort-Hash im Klartextformat einer SQLite-Datei. Geöffnete Sitzungen und die Serverdatei `.env` sind ausgeschlossen. Sichere Serverkonfiguration, Quellversion und Caddy-Konfiguration separat.
4. Überprüfe regelmäßig eine Wiederherstellung in einer getrennten Installation. Vergleiche einen abgeschlossenen Monat und lade einige Originale herunter.

Mit `npm start` und im Container prüft ein Hintergrundprozess beim Start und danach stündlich, ob für den aktuellen UTC-Tag bereits eine automatische Sicherung vorliegt. Die erste entsteht nach der Einrichtung bei der nächsten Prüfung. Ohne laufende Anwendung erfolgen keine Sicherungen. Standardmäßig bleiben 14 automatische Vollsicherungen erhalten. Die Einstellung `BACKUP_KEEP` in `.env` steuert die Anzahl ab der nächsten automatischen Sicherung. Manuelle Sicherungen und Sicherungen vor einer Wiederherstellung bleiben erhalten, bis sie außerhalb der Anwendung entfernt werden. Plane Speicherplatz für die Dokumente und die Vollsicherungen ein. Prüfe bei fehlender automatischer Sicherung das Serverprotokoll und den freien Platz.

## Einen gespeicherten Stand wiederherstellen

1. Schließe weitere offene Kontur-Fenster und prüfe das Datum der gewünschten Sicherung. Lade sicherheitshalber auch den aktuellen Stand auf ein zweites Gerät.
2. Wähle **Einstellungen → Datensicherung → Wiederherstellen** in der passenden Zeile. Gib das aktuelle Passwort ein.
3. Kontur prüft das Archiv, stellt die zugehörigen Dateien bereit, sichert den bisherigen Bestand und ersetzt die Fachdaten in einer Transaktion. Der Vorgang wird protokolliert. Alle Sitzungen werden beendet.
4. Melde dich mit Benutzername und Passwort **aus der Sicherung** an. Kontrolliere Belege, Rechnungen, Zahlungseingänge und die nächsten Nummern. Stimme zwischenzeitlich bereits ausgestellte Rechnungen vor dem nächsten Festschreiben ab. Die Sicherung mit dem Typ **Vor Wiederherstellung** enthält den vorherigen Stand.

Eine Wiederherstellung ersetzt den gesamten Bestand. Es findet keine Zusammenführung statt. Die Funktion akzeptiert ausschließlich lokale Archive mit passendem Migrationsstand und vollständigen Dateien. Ein beschädigtes Archiv sollte durch eine andere Kopie ersetzt werden.

## Wiederaufbau auf einem neuen Gerät oder nach Volumeverlust

Verwende nur vertrauenswürdige eigene Sicherungen. Installiere zuerst die gleiche Kontur-Version, starte sie und richte einen vorläufigen leeren Zugang ein. Dieser Zugang autorisiert die Wiederherstellung, danach gilt der alte Zugang. Übertrage die heruntergeladene Datei mit ihrem ursprünglichen Namen. Bei einem Server kannst du dafür `scp` oder SFTP verwenden.

### Direktbetrieb

Im Projektverzeichnis, mit angepasstem Quellpfad und echtem Dateinamen, führst du Folgendes aus.

```sh
datei="/Pfad/zur/manuell-2026-12-27T15-30-10-000Z-12345678.kontur"
cp -n "$datei" data/backups/
chmod 600 "data/backups/$(basename "$datei")"
```

### Docker

Führe die Befehle auf dem Host im Compose-Verzeichnis aus. Auf dem VPS ist ggf. `sudo` vor `docker` notwendig. Der Container muss laufen. Der Zielname darf im Volume noch nicht existieren.

```sh
datei="/Pfad/zur/manuell-2026-12-27T15-30-10-000Z-12345678.kontur"
name="$(basename "$datei")"
docker compose exec -T kontur node -e "const fs=require('node:fs');process.stdin.pipe(fs.createWriteStream('/app/data/backups/'+process.argv[1],{flags:'wx',mode:0o600}))" "$name" < "$datei"
```

Lade anschließend die Seite im Browser neu und folge den Schritten unter „Einen gespeicherten Stand wiederherstellen“. Der Zugriff auf eine importierte Sicherung erfolgt über das geschützte Verzeichnis. Es gibt keinen frei erreichbaren Import-Endpunkt. Ein unerwarteter Name erscheint nicht in der Liste. Bei älteren Archiven stellst du den Stand mit der ursprünglichen Softwareversion wieder her und aktualisierst anschließend die Anwendung.

## Updates

- Erstelle und verifiziere zuerst eine manuelle Sicherung. Bewahre die bisherige Softwareversion und eine Kopie der Konfiguration auf.
- Ersetze den Quellcode mit der neuen Version. Erhalte `.env` und im Direktbetrieb den vollständigen Ordner `data/`. Spiele Updates in dasselbe Projektverzeichnis ein und ändere den Compose-Projektnamen nicht.
- **Docker** aktualisierst du mit `docker compose up -d --build`. Prüfe anschließend `docker compose ps` und `docker compose logs --tail=100 kontur`.
- **Direktbetrieb** beendest du mit Ctrl+C. Nutze anschließend `npm ci`, `npm run build` und `npm start`. Im Startvorgang führt Prisma ausstehende Migrationen aus.
- Prüfe nach dem Login die neuesten Rechnungen, eine PDF-Datei, Kontostände der Übersicht und die Sicherungsliste. Erstelle anschließend ein neues Backup.
- Falls eine Migration fehlschlägt, stoppe die neue Version und prüfe die Fehlermeldung. Für einen Rückweg verwende eine separate leere Installation der vorherigen Version mit dem Backup von vor dem Update. Vermeide einen Start alter Software auf einem bereits weiterentwickelten Datenbankschema.

### Grenzen und Betriebshinweise

Der Server bindet standardmäßig nur an `127.0.0.1`. Die Docker-Veröffentlichung bleibt ebenfalls lokal. Wenn du selbst einen HTTPS-Zugang betreibst, verwende einen Reverse Proxy wie in [Caddyfile.example](Caddyfile.example). Lege vor dem ersten Start die externe HTTPS-Adresse ohne abschließenden Schrägstrich als `APP_ORIGIN` und einen eigenen zufälligen Einrichtungscode als `SETUP_TOKEN` in der lokalen `.env` fest. Ersetze die Beispieldomain im Proxy. Richte den Zugang zuerst selbst ein und halte den Anwendungsport auf dem Host lokal gebunden. Betreibe eine Instanz mit einem lokalen Datenträger. Die Dateizugriffe und Sicherungen sind für einen Einzelbetrieb ausgelegt. Bei großen Archiven kann das Erstellen oder Wiederherstellen die Verarbeitung anderer Anfragen vorübergehend verzögern.

Bei einer verlorenen Zugangskombination gibt es keinen universellen Ersatzschlüssel. Eine bekannte ältere Sicherung mit bekanntem Passwort lässt sich in einer separaten Instanz wiederherstellen. Die Datenbank und Dateien sind nicht automatisch verschlüsselt. Beschränke Datei- und Administrationsrechte, aktiviere geeignete Datenträgerverschlüsselung und sichere extern.
