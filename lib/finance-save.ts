import { z } from 'zod'
import { assignment, annual, costLines, templateYear } from './finance'
import { audit, check, id, price, short, version, day, type Tx } from './storage'

export async function financeSave(tx: Tx, user: string, x: Record<string, unknown>) {
  const year = z.literal(templateYear).parse(x.year)
  const editing = x.action === 'taxParts',
    ref = editing ? id.parse(x.id) : year,
    action = editing ? assignment : annual
  const current = await tx.audit.findFirst({ where: { ref, action }, orderBy: { id: 'desc' } })
  check(
    (current?.at || '') === x.revision,
    'Diese Angaben wurden zwischenzeitlich geändert. Bitte neu laden.',
  )
  if (!editing) {
    const cfg = z
      .object({
        ownerLast: short.max(25),
        ownerFirst: short.max(25),
        business: short.max(24),
        form: short.max(24),
        taxNo: z
          .string()
          .trim()
          .refine(
            (value) => /^(?:[0-9 /-]{8,18})?$/.test(value),
            'Bitte prüfe die Betriebssteuernummer. Verwende 8 bis 18 Zeichen aus Ziffern, Leerzeichen, Schrägstrichen oder Bindestrichen.',
          ),
        wid: z
          .string()
          .trim()
          .regex(/^(DE\d{9}-\d{5})?$/),
        ownerType: z.enum(['', '1', '2', '3']),
        incomeType: z.enum(['', '1', '2', '3']),
        ended: z.enum(['', '1', '2', 'ongoing']),
        property: z.enum(['', '1', '2']),
        account: z.enum(['', 'private', 'separate']),
        withdraw: price.nullable(),
        deposit: price.nullable(),
      })
      .parse(x)
    if (cfg.account !== 'separate') {
      cfg.withdraw = null
      cfg.deposit = null
    }
    check(
      !cfg.taxNo || /^\d{8,13}$/.test(cfg.taxNo.replace(/\D/g, '')),
      'Bitte die Betriebssteuernummer prüfen.',
    )
    await audit(tx, user, annual, ref, cfg)
  } else {
    const e = await tx.entry.findUniqueOrThrow({ where: { id: ref, version: version.parse(x.version) } })
    check(e.date.startsWith(year), 'Buchungsjahr stimmt nicht mehr überein.')
    const parts = z
      .array(
        z.object({
          line: z.int(),
          amount: z.int().min(-99999999999).max(99999999999),
          title: short.min(1),
          acquired: z.union([day, z.literal('')]),
        }),
      )
      .min(1)
      .max(30)
      .parse(x.parts)
    check(
      parts.reduce((s, p) => s + p.amount, 0) === Number(e.amount),
      'Die Teilbeträge müssen die Buchung vollständig ergeben.',
    )
    for (const p of parts) {
      check(
        Math.sign(p.amount) === Math.sign(Number(e.amount)),
        'Bitte das Vorzeichen der Buchung beibehalten.',
      )
      check(
        (e.kind === 'in' ? [12, 19] : costLines).includes(p.line),
        'Die Zeile passt nicht zur Buchung.',
      )
      check(
        p.line !== 34 || p.acquired.startsWith(year + '-'),
        'Für Bürohardware das Anschaffungsdatum im selben Jahr ergänzen.',
      )
      if (p.line !== 34) p.acquired = ''
    }
    await audit(tx, user, assignment, ref, { year, version: e.version, parts, review: false })
  }
  return ref
}
