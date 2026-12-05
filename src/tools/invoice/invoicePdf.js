import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { totals, money } from './invoiceMath.js'

const hex = (h) => { const n = parseInt(h.slice(1), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255) }
const INK = rgb(0.1, 0.12, 0.16), MUTED = rgb(0.42, 0.45, 0.5), LINE = rgb(0.87, 0.89, 0.92), ZEBRA = rgb(0.97, 0.975, 0.985)

/** Builds an A4 PDF of the invoice or quotation and returns its bytes. */
export async function invoicePdf(inv) {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const accent = hex(inv.accent)
  const W = 595.28, H = 841.89, M = 48
  // Standard fonts only cover Latin characters. Show the currency code when its symbol (₱, ₹…) can't be drawn.
  const fits = (s, f = font) => { try { f.encodeText(s); return true } catch { return false } }
  const safe = (s, f = font) => [...String(s ?? '')].map((c) => (c === '\t' ? ' ' : fits(c, f) ? c : '?')).join('')
  const symbol = fits(inv.symbol) ? inv.symbol : `${inv.currency} `
  const fmt = (v) => money(v, symbol)

  doc.setTitle(`${inv.kind} ${inv.number}`)
  doc.setAuthor(inv.from.name || '')
  doc.setCreator('Invoice Generator')

  let page, y
  const pages = []
  const newPage = () => { page = doc.addPage([W, H]); pages.push(page); y = H - M }
  const text = (s, x, yy, { size = 10, f = font, color = INK, align = 'left' } = {}) => {
    const t = safe(s, f), w = f.widthOfTextAtSize(t, size)
    page.drawText(t, { x: align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, y: yy, size, font: f, color })
  }
  const wrap = (s, width, size = 10, f = font) => String(s || '').split('\n').flatMap((para) => {
    const out = []
    let line = ''
    safe(para, f).split(' ').forEach((word) => {
      const next = line ? `${line} ${word}` : word
      if (f.widthOfTextAtSize(next, size) <= width) { line = next; return }
      if (line) out.push(line)
      // Break words longer than the column.
      while (f.widthOfTextAtSize(word, size) > width) {
        let k = word.length
        while (k > 1 && f.widthOfTextAtSize(word.slice(0, k), size) > width) k--
        out.push(word.slice(0, k)); word = word.slice(k)
      }
      line = word
    })
    out.push(line)
    return out
  })
  const ensure = (need) => { if (y - need < M + 24) { newPage(); return true } return false }

  newPage()
  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: accent })

  // Header: logo and sender on the left, title and numbers on the right
  let left = H - M
  if (inv.logo) {
    try {
      const img = inv.logo.startsWith('data:image/png') ? await doc.embedPng(inv.logo) : await doc.embedJpg(inv.logo)
      const k = Math.min(140 / img.width, 56 / img.height)
      page.drawImage(img, { x: M, y: left - img.height * k, width: img.width * k, height: img.height * k })
      left -= img.height * k + 12
    } catch { /* unsupported logo format: skip it */ }
  }
  text(inv.from.name, M, left - 12, { size: 13, f: bold }); left -= 30
  wrap([inv.from.address, inv.from.email, inv.from.phone, inv.from.taxId && `Tax ID: ${inv.from.taxId}`].filter(Boolean).join('\n'), 250, 9).forEach((l) => { text(l, M, left, { size: 9, color: MUTED }); left -= 13 })

  let right = H - M - 22
  text(inv.kind.toUpperCase(), W - M, right, { size: 24, f: bold, color: accent, align: 'right' }); right -= 26
  const meta = [[`${inv.kind} no.`, inv.number], ['Date', inv.date], [inv.kind === 'Invoice' ? 'Due date' : 'Valid until', inv.due], inv.reference && ['Reference', inv.reference]].filter((r) => r && r[1])
  meta.forEach(([k, v]) => { text(k, W - M - 110, right, { size: 9, color: MUTED, align: 'right' }); text(v, W - M, right, { size: 9, f: bold, align: 'right' }); right -= 14 })
  y = Math.min(left, right) - 18

  // Bill to
  text(inv.kind === 'Invoice' ? 'BILL TO' : 'PREPARED FOR', M, y, { size: 8, f: bold, color: accent }); y -= 15
  text(inv.to.name, M, y, { size: 11, f: bold }); y -= 14
  wrap([inv.to.address, inv.to.email, inv.to.phone].filter(Boolean).join('\n'), 300, 9).forEach((l) => { text(l, M, y, { size: 9, color: MUTED }); y -= 13 })
  y -= 16

  // Items table
  const cols = { desc: M + 8, qty: W - M - 190, price: W - M - 90, amount: W - M - 8 }
  const head = () => {
    page.drawRectangle({ x: M, y: y - 8, width: W - 2 * M, height: 24, color: accent })
    const o = { size: 8.5, f: bold, color: rgb(1, 1, 1) }
    text('DESCRIPTION', cols.desc, y, o); text('QTY', cols.qty, y, { ...o, align: 'right' }); text('UNIT PRICE', cols.price, y, { ...o, align: 'right' }); text('AMOUNT', cols.amount, y, { ...o, align: 'right' })
    y -= 26
  }
  head()
  inv.items.filter((it) => it.desc || +it.qty || +it.price).forEach((it, i) => {
    const lines = wrap(it.desc || '—', cols.qty - cols.desc - 60, 9.5)
    const h = lines.length * 13 + 10
    if (ensure(h)) head()
    if (i % 2) page.drawRectangle({ x: M, y: y - h + 13, width: W - 2 * M, height: h, color: ZEBRA })
    lines.forEach((l, k) => text(l, cols.desc, y - k * 13, { size: 9.5 }))
    text(String(+it.qty || 0), cols.qty, y, { size: 9.5, align: 'right' })
    text(fmt(+it.price || 0), cols.price, y, { size: 9.5, align: 'right' })
    text(fmt((+it.qty || 0) * (+it.price || 0)), cols.amount, y, { size: 9.5, f: bold, align: 'right' })
    y -= h
  })
  page.drawLine({ start: { x: M, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 1, color: LINE })
  y -= 10

  // Totals
  const t = totals(inv)
  const rows = [['Subtotal', t.subtotal], t.discount && [`Discount${inv.discountType === 'percent' ? ` (${+inv.discount}%)` : ''}`, -t.discount], t.tax && [`${inv.taxLabel || 'Tax'} (${+inv.taxRate}%)`, t.tax], t.shipping && ['Shipping', t.shipping]].filter(Boolean)
  ensure(rows.length * 16 + 40)
  rows.forEach(([k, v]) => { text(k, W - M - 120, y, { size: 9.5, color: MUTED, align: 'right' }); text(fmt(v), cols.amount, y, { size: 9.5, align: 'right' }); y -= 16 })
  y -= 12
  page.drawRectangle({ x: W - M - 230, y: y - 10, width: 230, height: 28, color: accent })
  text(inv.kind === 'Invoice' ? 'Total due' : 'Total', W - M - 220, y, { size: 11, f: bold, color: rgb(1, 1, 1) })
  text(fmt(t.total), cols.amount, y, { size: 12, f: bold, color: rgb(1, 1, 1), align: 'right' })
  y -= 44

  // Notes, terms and payment details
  ;[['Payment details', inv.payment], ['Notes', inv.notes], ['Terms', inv.terms]].forEach(([title, body]) => {
    if (!body?.trim()) return
    const lines = wrap(body, W - 2 * M, 9)
    ensure(Math.min(lines.length, 4) * 13 + 20)
    text(title.toUpperCase(), M, y, { size: 8, f: bold, color: accent }); y -= 14
    lines.forEach((l) => { ensure(13); text(l, M, y, { size: 9, color: MUTED }); y -= 13 })
    y -= 10
  })

  pages.forEach((p, i) => {
    page = p
    text(`${inv.kind} ${inv.number}`, M, 28, { size: 8, color: MUTED })
    text(`Page ${i + 1} of ${pages.length}`, W - M, 28, { size: 8, color: MUTED, align: 'right' })
  })
  return doc.save()
}
