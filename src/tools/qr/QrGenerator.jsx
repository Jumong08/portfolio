import { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'

// QR payload formats that phone cameras understand.
const esc = (s) => String(s).replace(/([\\;,:"])/g, '\\$1')
const vesc = (s) => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n')
const TYPES = {
  url: { label: 'Link', fields: [['url', 'Website URL', 'https://example.com']], build: (d) => (d.url && !/^[a-z][\w+.-]*:/i.test(d.url) ? `https://${d.url}` : d.url) },
  text: { label: 'Text', fields: [['text', 'Text', 'Any text', 'area']], build: (d) => d.text },
  wifi: {
    label: 'Wi-Fi',
    fields: [['ssid', 'Network name (SSID)', 'MyWiFi'], ['password', 'Password', ''], ['security', 'Security', '', ['WPA', 'WEP', 'nopass']], ['hidden', 'Hidden network', '', 'check']],
    build: (d) => d.ssid && `WIFI:T:${d.security || 'WPA'};S:${esc(d.ssid)};${d.security === 'nopass' ? '' : `P:${esc(d.password || '')};`}${d.hidden ? 'H:true;' : ''};`,
  },
  email: {
    label: 'Email', fields: [['to', 'Email address', 'name@example.com'], ['subject', 'Subject', ''], ['body', 'Message', '', 'area']],
    build: (d) => d.to && `mailto:${d.to}${[['subject', d.subject], ['body', d.body]].filter(([, v]) => v).map(([k, v], i) => `${i ? '&' : '?'}${k}=${encodeURIComponent(v)}`).join('')}`,
  },
  phone: { label: 'Phone', fields: [['phone', 'Phone number', '+63 912 345 6789']], build: (d) => d.phone && `tel:${d.phone.replace(/[^\d+]/g, '')}` },
  sms: { label: 'SMS', fields: [['phone', 'Phone number', ''], ['message', 'Message', '', 'area']], build: (d) => d.phone && `SMSTO:${d.phone.replace(/[^\d+]/g, '')}:${d.message || ''}` },
  vcard: {
    label: 'Contact',
    fields: [['first', 'First name', ''], ['last', 'Last name', ''], ['org', 'Company', ''], ['title', 'Job title', ''], ['phone', 'Phone', ''], ['email', 'Email', ''], ['url', 'Website', ''], ['address', 'Address', '']],
    build: (d) => (d.first || d.last) && ['BEGIN:VCARD', 'VERSION:3.0', `N:${vesc(d.last || '')};${vesc(d.first || '')};;;`, `FN:${vesc([d.first, d.last].filter(Boolean).join(' '))}`,
      d.org && `ORG:${vesc(d.org)}`, d.title && `TITLE:${vesc(d.title)}`, d.phone && `TEL;TYPE=CELL:${d.phone}`, d.email && `EMAIL:${d.email}`,
      d.url && `URL:${d.url}`, d.address && `ADR;TYPE=WORK:;;${vesc(d.address)};;;;`, 'END:VCARD'].filter(Boolean).join('\n'),
  },
}

const luminance = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

/** Builds the QR code as an SVG string. Sizes are in modules; the viewBox scales it. */
function buildSvg(qr, o, logo) {
  const n = qr.modules.size, m = o.margin, full = n + m * 2
  const dark = (r, c) => r >= 0 && c >= 0 && r < n && c < n && qr.modules.get(r, c)
  const inFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7)
  const hole = logo ? Math.ceil(n * o.logoSize) | 1 : 0, h0 = (n - hole) / 2
  const inHole = (r, c) => logo && r >= h0 - 0.5 && r < h0 + hole + 0.5 && c >= h0 - 0.5 && c < h0 + hole + 0.5
  let body = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!dark(r, c) || inFinder(r, c) || inHole(r, c)) continue
    const x = c + m, y = r + m
    // Timing and alignment patterns stay square: scanners use them to line up the grid.
    if (qr.modules.isReserved?.(r, c)) body += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`
    else if (o.style === 'dots') body += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.46"/>`
    else if (o.style === 'rounded') {
      // Round only the corners that have no dark neighbour, so modules join smoothly.
      const t = dark(r - 1, c), b = dark(r + 1, c), l = dark(r, c - 1), rr = dark(r, c + 1), k = 0.45
      const tl = !t && !l ? k : 0, tr = !t && !rr ? k : 0, br = !b && !rr ? k : 0, bl = !b && !l ? k : 0
      body += `<path d="M${x + tl} ${y}H${x + 1 - tr}${tr ? `A${k} ${k} 0 0 1 ${x + 1} ${y + tr}` : ''}V${y + 1 - br}${br ? `A${k} ${k} 0 0 1 ${x + 1 - br} ${y + 1}` : ''}H${x + bl}${bl ? `A${k} ${k} 0 0 1 ${x} ${y + 1 - bl}` : ''}V${y + tl}${tl ? `A${k} ${k} 0 0 1 ${x + tl} ${y}` : ''}Z"/>`
    } else body += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`
  }
  const eye = (r, c) => {
    const x = c + m, y = r + m, rad = o.eyes === 'rounded' ? [2, 1.4, 1] : [0, 0, 0]
    return `<path fill-rule="evenodd" fill="${o.eyeColor}" d="${rrect(x, y, 7, rad[0])}${rrect(x + 1, y + 1, 5, rad[1])}"/><path fill="${o.eyeColor}" d="${rrect(x + 2, y + 2, 3, rad[2])}"/>`
  }
  const bg = o.transparent ? '' : `<rect width="${full}" height="${full}" fill="${o.bg}"/>`
  const logoSvg = logo ? `${o.transparent ? '' : `<rect x="${h0 + m - 0.3}" y="${h0 + m - 0.3}" width="${hole + 0.6}" height="${hole + 0.6}" rx="0.8" fill="${o.bg}"/>`}<image href="${logo}" x="${h0 + m + 0.4}" y="${h0 + m + 0.4}" width="${hole - 0.8}" height="${hole - 0.8}" preserveAspectRatio="xMidYMid meet"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="${o.style === 'square' ? 'crispEdges' : 'geometricPrecision'}">${bg}<g fill="${o.fg}">${body}</g>${eye(0, 0)}${eye(0, n - 7)}${eye(n - 7, 0)}${logoSvg}</svg>`
}
const rrect = (x, y, s, r) => (r
  ? `M${x + r} ${y}H${x + s - r}A${r} ${r} 0 0 1 ${x + s} ${y + r}V${y + s - r}A${r} ${r} 0 0 1 ${x + s - r} ${y + s}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + s - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  : `M${x} ${y}h${s}v${s}h${-s}Z`)

const save = (url, name) => { const a = document.createElement('a'); a.href = url; a.download = name; a.click() }

export default function QrGenerator() {
  const [type, setType] = useState('url')
  const [all, setAll] = useState({ url: { url: 'https://example.com' }, wifi: { security: 'WPA' } })
  const data = all[type] || {}
  const [o, setO] = useState({ fg: '#111827', bg: '#ffffff', eyeColor: '#111827', transparent: false, style: 'square', eyes: 'square', margin: 4, ec: 'M', logoSize: 0.22, size: 1024 })
  const [logo, setLogo] = useState(null)
  const logoInput = useRef(null)

  const text = TYPES[type].build(data) || ''
  const result = useMemo(() => {
    if (!text) return { error: 'Fill in the fields to create a code.' }
    try {
      // A logo covers modules, so use the highest error correction to keep the code readable.
      const qr = QRCode.create(text, { errorCorrectionLevel: logo ? 'H' : o.ec })
      return { svg: buildSvg(qr, o, logo), version: qr.version, n: qr.modules.size }
    } catch { return { error: 'This is too much data for one QR code. Shorten the text.' } }
  }, [text, o, logo])

  const ratio = o.transparent ? null : contrast(o.fg, o.bg)
  const warn = ratio != null && (ratio < 4 || luminance(o.fg) > luminance(o.bg)) ? 'Low contrast or light-on-dark colours can stop some scanners from reading the code. Dark on light works best.' : ''
  const svgUrl = useMemo(() => (result.svg ? URL.createObjectURL(new Blob([result.svg], { type: 'image/svg+xml' })) : ''), [result.svg])
  useEffect(() => () => svgUrl && URL.revokeObjectURL(svgUrl), [svgUrl])

  const setD = (k) => (e) => setAll((a) => ({ ...a, [type]: { ...a[type], [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value } }))
  const setOpt = (k, v) => setO((x) => ({ ...x, [k]: v }))
  const base = `qr-${type}`

  const downloadPng = async () => {
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = svgUrl })
    const c = document.createElement('canvas')
    c.width = c.height = o.size
    c.getContext('2d').drawImage(img, 0, 0, o.size, o.size)
    c.toBlob((b) => { const u = URL.createObjectURL(b); save(u, `${base}.png`); setTimeout(() => URL.revokeObjectURL(u), 60000) }, 'image/png')
  }

  const onLogo = (file) => {
    if (!file?.type.startsWith('image/')) return
    const r = new FileReader()
    r.onload = () => setLogo(r.result)
    r.readAsDataURL(file)
  }

  return (
    <div className="tu-split qr">
      <div className="tu-card">
        <h2>Content</h2>
        <div className="tu-seg" role="tablist" style={{ marginBottom: 16 }}>
          {Object.entries(TYPES).map(([k, t]) => <button key={k} role="tab" aria-selected={type === k} className={type === k ? 'active' : ''} onClick={() => setType(k)}>{t.label}</button>)}
        </div>
        <div className="tu-grid">
          {TYPES[type].fields.map(([k, label, ph, kind]) => (
            kind === 'check'
              ? <label key={k} className="tu-check tu-wide"><input type="checkbox" checked={!!data[k]} onChange={setD(k)} /> {label}</label>
              : <label key={k} className={`tu-field ${kind === 'area' || TYPES[type].fields.length === 1 ? 'tu-wide' : ''}`}>{label}
                {Array.isArray(kind)
                  ? <select className="tu-input" value={data[k] || kind[0]} onChange={setD(k)}>{kind.map((v) => <option key={v} value={v}>{v === 'nopass' ? 'None' : v}</option>)}</select>
                  : kind === 'area'
                    ? <textarea className="tu-input" rows="3" placeholder={ph} value={data[k] || ''} onChange={setD(k)} />
                    : <input className="tu-input" placeholder={ph} value={data[k] || ''} onChange={setD(k)} autoComplete="off" />}
              </label>
          ))}
        </div>

        <h3>Style</h3>
        <div style={{ display: 'grid', gap: 14 }}>
          <div className="tu-row">
            <span className="tu-muted" style={{ width: 64 }}>Modules</span>
            <div className="tu-seg">{['square', 'rounded', 'dots'].map((s) => <button key={s} className={o.style === s ? 'active' : ''} onClick={() => setOpt('style', s)}>{s[0].toUpperCase() + s.slice(1)}</button>)}</div>
          </div>
          <div className="tu-row">
            <span className="tu-muted" style={{ width: 64 }}>Corners</span>
            <div className="tu-seg">{['square', 'rounded'].map((s) => <button key={s} className={o.eyes === s ? 'active' : ''} onClick={() => setOpt('eyes', s)}>{s[0].toUpperCase() + s.slice(1)}</button>)}</div>
          </div>
          <div className="tu-row">
            <label className="tu-color">Code <input type="color" value={o.fg} onChange={(e) => setO((x) => ({ ...x, fg: e.target.value, eyeColor: x.eyeColor === x.fg ? e.target.value : x.eyeColor }))} /></label>
            <label className="tu-color">Corners <input type="color" value={o.eyeColor} onChange={(e) => setOpt('eyeColor', e.target.value)} /></label>
            <label className="tu-color">Background <input type="color" value={o.bg} disabled={o.transparent} onChange={(e) => setOpt('bg', e.target.value)} /></label>
            <label className="tu-check"><input type="checkbox" checked={o.transparent} onChange={(e) => setOpt('transparent', e.target.checked)} /> Transparent</label>
          </div>
          {warn && <p className="tu-error">{warn}</p>}
          <div className="tu-grid">
            <label className="tu-field">Error correction
              <select className="tu-input" value={logo ? 'H' : o.ec} disabled={!!logo} onChange={(e) => setOpt('ec', e.target.value)}>
                <option value="L">Low (7%)</option><option value="M">Medium (15%)</option><option value="Q">Quartile (25%)</option><option value="H">High (30%)</option>
              </select>
            </label>
            <label className="tu-range">Quiet zone <output>{o.margin}</output><input type="range" min="0" max="8" value={o.margin} onChange={(e) => setOpt('margin', +e.target.value)} /></label>
          </div>
          <div className="tu-row">
            <button className="btn btn-secondary btn-sm" onClick={() => logoInput.current.click()}>{logo ? 'Change logo' : 'Add logo'}</button>
            {logo && <button className="btn btn-secondary btn-sm" onClick={() => setLogo(null)}>Remove logo</button>}
            <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => { onLogo(e.target.files[0]); e.target.value = '' }} />
          </div>
          {logo && <label className="tu-range">Logo size <output>{Math.round(o.logoSize * 100)}%</output><input type="range" min="0.12" max="0.3" step="0.01" value={o.logoSize} onChange={(e) => setOpt('logoSize', +e.target.value)} /></label>}
          {logo && <p className="tu-muted">With a logo, error correction is set to High. Test the code with your phone before printing it.</p>}
        </div>
      </div>

      <div className="tu-card tu-sticky qr-out">
        <div className={`qr-preview ${o.transparent ? 'checker' : ''}`}>
          {result.svg ? <img src={svgUrl} alt="QR code preview" /> : <p className="tu-muted">{result.error}</p>}
        </div>
        {result.svg && <p className="tu-muted" style={{ textAlign: 'center' }}>Version {result.version} · {result.n}×{result.n} modules · {text.length} characters</p>}
        <label className="tu-field">PNG size
          <select className="tu-input" value={o.size} onChange={(e) => setOpt('size', +e.target.value)}>
            {[256, 512, 1024, 2048, 4096].map((s) => <option key={s} value={s}>{s} × {s} px</option>)}
          </select>
        </label>
        <div className="tu-row">
          <button className="btn btn-primary btn-sm" disabled={!result.svg} onClick={downloadPng}>Download PNG</button>
          <button className="btn btn-secondary btn-sm" disabled={!result.svg} onClick={() => save(svgUrl, `${base}.svg`)}>Download SVG</button>
        </div>
        <p className="tu-muted">SVG stays sharp at any size, which is best for print. Everything is generated in your browser.</p>
      </div>
    </div>
  )
}
