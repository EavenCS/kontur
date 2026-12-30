import fs from 'node:fs'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import { zipSync } from 'fflate'

function muster(titel, zeilen) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      info: { Title: titel, CreationDate: new Date('2026-01-10T00:00:00Z') },
    })
    const chunks = []
    doc.on('data', (chunk) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    doc.fillColor('#5147ce').font('Helvetica-Bold').fontSize(13).text('KONTUR   /   IMPORTBEISPIEL')
    doc.moveDown(2).fillColor('#1d2333').fontSize(26).text(titel)
    doc.moveDown().font('Helvetica').fontSize(14)
    for (const zeile of zeilen) doc.text(zeile).moveDown(0.5)
    doc.moveDown(2).fillColor('#b6403f').text('Fiktive Testdaten. Kein gültiger Buchungsbeleg.')
    doc.end()
  })
}

const files = {}
for (const name of ['Kunden', 'Rechnungen', 'Belege', 'Zahlungseingänge']) {
  files['CSV/' + name + '.csv'] = fs.readFileSync(
    new URL('../beispiele/' + name + '.csv', import.meta.url),
  )
}
files['Rechnungen/DEMO-100.pdf'] = await muster('Musterrechnung DEMO-100', [
  'Atelier Beispiel (K-DEMO)',
  'Rechnungsdatum 03.01.2026    /    Fällig am 17.01.2026',
  'Gestaltungsauftrag   120,00 EUR',
  'Bezahlt am 09.01.2026',
])
files['Belege/B-DEMO.pdf'] = await muster('Musterbeleg B-DEMO', [
  'Büro Beispiel    /    08.01.2026',
  'Papier   11,90 EUR brutto    /    darin 1,90 EUR USt.',
  'Bezahlt am 08.01.2026',
])
const target = path.resolve('privat/kontur-beispiel.zip')
fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 })
const archive = zipSync(files, { mtime: new Date(2026, 0, 10) })
if (!fs.existsSync(target)) fs.writeFileSync(target, archive, { flag: 'wx', mode: 0o600 })
else if (!fs.readFileSync(target).equals(Buffer.from(archive)))
  throw Error('Eine andere Datei liegt bereits unter ' + target + '. Bitte verschiebe sie zuerst.')
console.log(target)
