#!/bin/zsh
set -eu
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.npm-global/bin:$PATH"
export KONTUR_BETRIEB=1
export NEXT_TELEMETRY_DISABLED=1
export CHECKPOINT_DISABLE=1
export PORT=3218
export BIND_ADDRESS=127.0.0.1
adresse="http://127.0.0.1:$PORT"
function kontur_ist_bereit() {
  /usr/bin/curl -fsS --max-time 2 "$adresse/api/state" 2>/dev/null | /usr/bin/grep -q '"business":true'
}
function kontur_anzeigen() {
  echo "Kontur ist bereit unter $adresse"
  if [[ "${KONTUR_OHNE_BROWSER:-0}" != "1" ]]; then
    /usr/bin/open "$adresse"
  fi
}
if kontur_ist_bereit; then
  kontur_anzeigen
  exit 0
fi
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Für Kontur bitte zuerst Node.js 24 LTS mit npm installieren."
  exit 1
fi
if [[ ! -x node_modules/.bin/next ]]; then
  echo "Kontur wird für den ersten Start eingerichtet."
  npm ci
fi
node scripts/init.mjs
if [[ ! -f .next/BUILD_ID ]]; then
  npm run build
fi
echo "Kontur startet. Lass dieses Fenster während der Nutzung geöffnet."
echo "Beenden mit Ctrl+C. Deine Daten bleiben gespeichert."
(
  for versuch in {1..90}; do
    if kontur_ist_bereit; then
      kontur_anzeigen
      exit 0
    fi
    sleep 1
  done
  echo "Bitte die Meldungen oben und Port 3218 prüfen."
) &
exec npm start
