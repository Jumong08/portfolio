const round = (v) => Math.round((v + Number.EPSILON) * 100) / 100

/** Discount applies before tax; shipping is added after tax and isn't taxed. */
export function totals(inv) {
  const subtotal = round(inv.items.reduce((n, it) => n + (+it.qty || 0) * (+it.price || 0), 0))
  const d = Math.max(0, +inv.discount || 0)
  const discount = round(Math.min(subtotal, inv.discountType === 'percent' ? (subtotal * Math.min(d, 100)) / 100 : d))
  const tax = round(((subtotal - discount) * Math.max(0, +inv.taxRate || 0)) / 100)
  const shipping = round(Math.max(0, +inv.shipping || 0))
  return { subtotal, discount, tax, shipping, total: round(subtotal - discount + tax + shipping) }
}

export const money = (v, symbol) => {
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${v < 0 ? '-' : ''}${symbol}${s}`
}

export const CURRENCIES = [
  ['PHP', '₱'], ['USD', '$'], ['EUR', '€'], ['GBP', '£'], ['JPY', '¥'], ['AUD', 'A$'], ['CAD', 'C$'], ['SGD', 'S$'],
  ['HKD', 'HK$'], ['AED', 'AED '], ['SAR', 'SAR '], ['INR', '₹'], ['CNY', 'CN¥'], ['KRW', '₩'], ['NZD', 'NZ$'], ['CHF', 'CHF '],
]
