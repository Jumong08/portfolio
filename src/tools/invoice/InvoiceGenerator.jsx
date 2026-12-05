import { useEffect, useRef, useState } from 'react'
import { totals, money, CURRENCIES } from './invoiceMath.js'

const STORE = 'invoice-generator-draft'
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }
let rowId = 1
const row = (desc = '', qty = 1, price = 0) => ({ id: rowId++, desc, qty, price })

const blank = () => ({
  kind: 'Invoice', number: `INV-${new Date().getFullYear()}-001`, date: iso(new Date()), due: addDays(14), reference: '',
  currency: 'PHP', symbol: '₱', accent: '#2456a6', logo: null,
  from: { name: '', address: '', email: '', phone: '', taxId: '' },
  to: { name: '', address: '', email: '', phone: '' },
  items: [row('Website design', 1, 25000), row('Hosting (12 months)', 12, 500)],
  taxRate: 12, taxLabel: 'VAT', discount: 0, discountType: 'amount', shipping: 0,
  payment: '', notes: 'Thank you for your business.', terms: 'Payment is due within 14 days.',
})

const load = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE))
    if (saved?.items) return { ...blank(), ...saved, items: saved.items.map((it) => ({ ...it, id: rowId++ })) }
  } catch { /* storage unavailable */ }
  return blank()
}

export default function InvoiceGenerator() {
  const [inv, setInv] = useState(load)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const logoInput = useRef(null)

  useEffect(() => {
    const t = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(inv)) } catch { /* full or blocked */ } }, 400)
    return () => clearTimeout(t)
  }, [inv])

  const set = (k) => (e) => setInv((v) => ({ ...v, [k]: e.target.value }))
  const setIn = (part, k) => (e) => setInv((v) => ({ ...v, [part]: { ...v[part], [k]: e.target.value } }))
  const setItem = (id, k) => (e) => setInv((v) => ({ ...v, items: v.items.map((it) => (it.id === id ? { ...it, [k]: e.target.value } : it)) }))
  const move = (i, d) => setInv((v) => { const items = [...v.items]; [items[i], items[i + d]] = [items[i + d], items[i]]; return { ...v, items } })

  const switchKind = (kind) => setInv((v) => ({
    ...v, kind,
    number: v.number.replace(/^(INV|QUO)/, kind === 'Invoice' ? 'INV' : 'QUO'),
    terms: v.terms === blank().terms || v.terms === 'This quotation is valid for 30 days.' ? (kind === 'Invoice' ? blank().terms : 'This quotation is valid for 30 days.') : v.terms,
    due: kind === 'Quotation' && v.due === addDays(14) ? addDays(30) : kind === 'Invoice' && v.due === addDays(30) ? addDays(14) : v.due,
  }))

  const onLogo = (file) => {
    if (!file) return
    if (!/^image\/(png|jpeg)$/.test(file.type)) return setError('The logo must be a PNG or JPG image.')
    if (file.size > 1.5e6) return setError('Please use a logo under 1.5 MB.')
    setError('')
    const r = new FileReader()
    r.onload = () => setInv((v) => ({ ...v, logo: r.result }))
    r.readAsDataURL(file)
  }

  const download = async () => {
    setBusy(true); setError('')
    try {
      const { invoicePdf } = await import('./invoicePdf.js')
      const bytes = await invoicePdf(inv)
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url; a.download = `${(inv.number || inv.kind).replace(/[^\w.-]+/g, '_')}.pdf`; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (e) { setError(`The PDF could not be created: ${e.message}`) }
    setBusy(false)
  }

  const reset = () => { if (window.confirm('Clear the form and start a new document? Your saved draft will be replaced.')) setInv(blank()) }

  const t = totals(inv), fmt = (v) => money(v, inv.symbol)
  const isInv = inv.kind === 'Invoice'

  return (
    <div className="tu-split inv">
      <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
        <div className="tu-card">
          <div className="tu-row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
            <div className="tu-seg">{['Invoice', 'Quotation'].map((k) => <button key={k} className={inv.kind === k ? 'active' : ''} onClick={() => switchKind(k)}>{k}</button>)}</div>
            <button className="btn btn-secondary btn-sm" onClick={reset}>New / clear</button>
          </div>
          <div className="tu-grid">
            <label className="tu-field">{inv.kind} number<input className="tu-input" value={inv.number} onChange={set('number')} /></label>
            <label className="tu-field">Reference / PO<input className="tu-input" value={inv.reference} onChange={set('reference')} placeholder="Optional" /></label>
            <label className="tu-field">Date<input className="tu-input" type="date" value={inv.date} onChange={set('date')} /></label>
            <label className="tu-field">{isInv ? 'Due date' : 'Valid until'}<input className="tu-input" type="date" value={inv.due} onChange={set('due')} /></label>
            <label className="tu-field">Currency
              <select className="tu-input" value={inv.currency} onChange={(e) => { const c = CURRENCIES.find(([k]) => k === e.target.value); setInv((v) => ({ ...v, currency: c[0], symbol: c[1] })) }}>
                {CURRENCIES.map(([k, s]) => <option key={k} value={k}>{k} ({s.trim()})</option>)}
              </select>
            </label>
            <label className="tu-color" style={{ alignSelf: 'end' }}>Accent colour <input type="color" value={inv.accent} onChange={set('accent')} /></label>
          </div>
        </div>

        <div className="tu-card">
          <h2>From</h2>
          <div className="tu-grid">
            <label className="tu-field tu-wide">Business or your name<input className="tu-input" value={inv.from.name} onChange={setIn('from', 'name')} /></label>
            <label className="tu-field tu-wide">Address<textarea className="tu-input" rows="2" value={inv.from.address} onChange={setIn('from', 'address')} /></label>
            <label className="tu-field">Email<input className="tu-input" type="email" value={inv.from.email} onChange={setIn('from', 'email')} /></label>
            <label className="tu-field">Phone<input className="tu-input" value={inv.from.phone} onChange={setIn('from', 'phone')} /></label>
            <label className="tu-field">Tax ID / TIN<input className="tu-input" value={inv.from.taxId} onChange={setIn('from', 'taxId')} placeholder="Optional" /></label>
            <div className="tu-field">Logo
              <div className="tu-row">
                <button className="btn btn-secondary btn-sm" onClick={() => logoInput.current.click()}>{inv.logo ? 'Change' : 'Upload'}</button>
                {inv.logo && <button className="btn btn-secondary btn-sm" onClick={() => setInv((v) => ({ ...v, logo: null }))}>Remove</button>}
              </div>
              <input ref={logoInput} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => { onLogo(e.target.files[0]); e.target.value = '' }} />
            </div>
          </div>
          <h3>{isInv ? 'Bill to' : 'Prepared for'}</h3>
          <div className="tu-grid">
            <label className="tu-field tu-wide">Client name<input className="tu-input" value={inv.to.name} onChange={setIn('to', 'name')} /></label>
            <label className="tu-field tu-wide">Address<textarea className="tu-input" rows="2" value={inv.to.address} onChange={setIn('to', 'address')} /></label>
            <label className="tu-field">Email<input className="tu-input" type="email" value={inv.to.email} onChange={setIn('to', 'email')} /></label>
            <label className="tu-field">Phone<input className="tu-input" value={inv.to.phone} onChange={setIn('to', 'phone')} /></label>
          </div>
        </div>

        <div className="tu-card">
          <h2>Items</h2>
          <div className="inv-items">
            <div className="inv-item inv-item-head tu-muted"><span>Description</span><span>Qty</span><span>Unit price</span><span>Amount</span><span /></div>
            {inv.items.map((it, i) => (
              <div key={it.id} className="inv-item">
                <textarea className="tu-input" rows="1" aria-label="Description" placeholder="Item or service" value={it.desc} onChange={setItem(it.id, 'desc')} />
                <input className="tu-input" type="number" min="0" step="any" aria-label="Quantity" value={it.qty} onChange={setItem(it.id, 'qty')} />
                <input className="tu-input" type="number" min="0" step="0.01" aria-label="Unit price" value={it.price} onChange={setItem(it.id, 'price')} />
                <span className="inv-amount">{fmt((+it.qty || 0) * (+it.price || 0))}</span>
                <span className="inv-actions">
                  <button aria-label="Move up" disabled={!i} onClick={() => move(i, -1)}>↑</button>
                  <button aria-label="Move down" disabled={i === inv.items.length - 1} onClick={() => move(i, 1)}>↓</button>
                  <button aria-label="Remove item" onClick={() => setInv((v) => ({ ...v, items: v.items.filter((x) => x.id !== it.id) }))}>✕</button>
                </span>
              </div>
            ))}
          </div>
          <button className="btn btn-secondary btn-sm" style={{ marginTop: 12 }} onClick={() => setInv((v) => ({ ...v, items: [...v.items, row()] }))}>+ Add item</button>

          <h3>Adjustments</h3>
          <div className="tu-grid">
            <label className="tu-field">Tax name<input className="tu-input" value={inv.taxLabel} onChange={set('taxLabel')} /></label>
            <label className="tu-field">Tax rate (%)<input className="tu-input" type="number" min="0" step="any" value={inv.taxRate} onChange={set('taxRate')} /></label>
            <label className="tu-field">Discount
              <span className="tu-row" style={{ flexWrap: 'nowrap' }}>
                <input className="tu-input" type="number" min="0" step="any" value={inv.discount} onChange={set('discount')} />
                <select className="tu-input" style={{ width: 90 }} value={inv.discountType} onChange={set('discountType')}><option value="amount">{inv.symbol.trim()}</option><option value="percent">%</option></select>
              </span>
            </label>
            <label className="tu-field">Shipping<input className="tu-input" type="number" min="0" step="0.01" value={inv.shipping} onChange={set('shipping')} /></label>
          </div>
        </div>

        <div className="tu-card">
          <h2>Notes</h2>
          <div className="tu-grid">
            <label className="tu-field tu-wide">Payment details<textarea className="tu-input" rows="3" value={inv.payment} onChange={set('payment')} placeholder="e.g. Bank name, account name, account number, GCash number" /></label>
            <label className="tu-field tu-wide">Notes<textarea className="tu-input" rows="2" value={inv.notes} onChange={set('notes')} /></label>
            <label className="tu-field tu-wide">Terms<textarea className="tu-input" rows="2" value={inv.terms} onChange={set('terms')} /></label>
          </div>
        </div>
      </div>

      <div className="tu-sticky" style={{ display: 'grid', gap: 12, minWidth: 0 }}>
        <div className="tu-row" style={{ justifyContent: 'space-between' }}>
          <span className="tu-muted">Preview · draft saved in this browser</span>
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={download}>{busy ? 'Creating…' : 'Download PDF'}</button>
        </div>
        {error && <p className="tu-error" role="alert">{error}</p>}
        <div className="inv-paper" style={{ '--inv-accent': inv.accent }}>
          <div className="inv-top">
            <div>
              {inv.logo && <img src={inv.logo} alt="" className="inv-logo" />}
              <strong className="inv-from">{inv.from.name || 'Your business'}</strong>
              <p className="inv-small">{[inv.from.address, inv.from.email, inv.from.phone, inv.from.taxId && `Tax ID: ${inv.from.taxId}`].filter(Boolean).join('\n')}</p>
            </div>
            <div className="inv-title">
              <h2>{inv.kind.toUpperCase()}</h2>
              <dl>
                <dt>{inv.kind} no.</dt><dd>{inv.number}</dd>
                <dt>Date</dt><dd>{inv.date}</dd>
                {inv.due && <><dt>{isInv ? 'Due date' : 'Valid until'}</dt><dd>{inv.due}</dd></>}
                {inv.reference && <><dt>Reference</dt><dd>{inv.reference}</dd></>}
              </dl>
            </div>
          </div>
          <div className="inv-label">{isInv ? 'BILL TO' : 'PREPARED FOR'}</div>
          <strong>{inv.to.name || 'Client name'}</strong>
          <p className="inv-small">{[inv.to.address, inv.to.email, inv.to.phone].filter(Boolean).join('\n')}</p>
          <table className="inv-table">
            <thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead>
            <tbody>{inv.items.filter((it) => it.desc || +it.qty || +it.price).map((it) => (
              <tr key={it.id}><td>{it.desc || '—'}</td><td>{+it.qty || 0}</td><td>{fmt(+it.price || 0)}</td><td><b>{fmt((+it.qty || 0) * (+it.price || 0))}</b></td></tr>
            ))}</tbody>
          </table>
          <div className="inv-totals">
            <span>Subtotal</span><span>{fmt(t.subtotal)}</span>
            {!!t.discount && <><span>Discount{inv.discountType === 'percent' ? ` (${+inv.discount}%)` : ''}</span><span>{fmt(-t.discount)}</span></>}
            {!!t.tax && <><span>{inv.taxLabel || 'Tax'} ({+inv.taxRate}%)</span><span>{fmt(t.tax)}</span></>}
            {!!t.shipping && <><span>Shipping</span><span>{fmt(t.shipping)}</span></>}
            <strong className="inv-grand">{isInv ? 'Total due' : 'Total'}</strong><strong className="inv-grand">{fmt(t.total)}</strong>
          </div>
          {[['Payment details', inv.payment], ['Notes', inv.notes], ['Terms', inv.terms]].filter(([, b]) => b?.trim()).map(([h, b]) => (
            <div key={h}><div className="inv-label">{h.toUpperCase()}</div><p className="inv-small">{b}</p></div>
          ))}
        </div>
        {!/^[\x20-\x7e]*$/.test(inv.symbol) && <p className="tu-muted">The PDF uses built-in fonts that can't draw “{inv.symbol}”, so amounts in the PDF show “{inv.currency}” instead.</p>}
      </div>
    </div>
  )
}
