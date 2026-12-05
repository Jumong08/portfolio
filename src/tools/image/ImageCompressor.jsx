import { useEffect, useRef, useState } from 'react'
import { makeZip } from '../zip.js'

const FORMATS = [
  { type: 'keep', label: 'Same as original' },
  { type: 'image/jpeg', label: 'JPG', ext: 'jpg' },
  { type: 'image/webp', label: 'WebP', ext: 'webp' },
  { type: 'image/avif', label: 'AVIF', ext: 'avif' },
  { type: 'image/png', label: 'PNG', ext: 'png' },
]
const EXT = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif', 'image/png': 'png' }
const READABLE = /^image\/(jpeg|png|webp|avif|gif|bmp)$/

export const formatBytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`)

const toBlob = (canvas, type, quality) => new Promise((res) => canvas.toBlob(res, type, quality))

// Browsers silently fall back to PNG for formats they can't encode, so test each once.
let supportCache
async function encodable() {
  if (supportCache) return supportCache
  const c = document.createElement('canvas')
  c.width = c.height = 2
  const ok = await Promise.all(FORMATS.map(async (f) => f.type === 'keep' || (await toBlob(c, f.type, 0.8))?.type === f.type))
  return (supportCache = FORMATS.filter((_, i) => ok[i]))
}

async function compress(file, s) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    let w = bmp.width, h = bmp.height
    const k = Math.min(1, s.maxW ? s.maxW / w : 1, s.maxH ? s.maxH / h : 1)
    w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k))
    let type = s.format === 'keep' ? file.type : s.format
    if (!s.supported.some((f) => f.type === type)) type = 'image/jpeg' // e.g. GIF or BMP input
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')
    if (type === 'image/jpeg') { ctx.fillStyle = s.background; ctx.fillRect(0, 0, w, h) }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bmp, 0, 0, w, h)
    let blob = await toBlob(canvas, type, s.quality)
    let kept = false
    // Re-encoding an already small file in the same format can make it bigger; keep the original then.
    if (s.smallerOnly && k === 1 && type === file.type && blob.size >= file.size) { blob = file; kept = true }
    const base = file.name.replace(/\.[^.]+$/, '')
    return { blob, url: URL.createObjectURL(blob), w, h, name: `${base}${kept ? '' : '-min'}.${EXT[blob.type] || 'img'}`, kept, srcW: bmp.width, srcH: bmp.height }
  } finally { bmp.close?.() }
}

let nextId = 1

export default function ImageCompressor() {
  const [items, setItems] = useState([])
  const [supported, setSupported] = useState(FORMATS.slice(0, 2))
  const [settings, setSettings] = useState({ format: 'image/webp', quality: 0.8, maxW: '', maxH: '', smallerOnly: true, background: '#ffffff' })
  const [compare, setCompare] = useState(null)
  const [over, setOver] = useState(false)
  const [notice, setNotice] = useState('')
  const input = useRef(null), itemsRef = useRef(items)
  itemsRef.current = items

  useEffect(() => { encodable().then((list) => { setSupported(list); if (!list.some((f) => f.type === 'image/webp')) setSettings((s) => ({ ...s, format: 'image/jpeg' })) }) }, [])
  useEffect(() => () => itemsRef.current.forEach((it) => { URL.revokeObjectURL(it.src); it.out && URL.revokeObjectURL(it.out.url) }), [])

  const add = (files) => {
    const list = [...files]
    const good = list.filter((f) => READABLE.test(f.type))
    setNotice(good.length < list.length ? `${list.length - good.length} file(s) skipped: only JPG, PNG, WebP, AVIF, GIF and BMP images are supported.` : '')
    setItems((cur) => [...cur, ...good.map((file) => ({ id: nextId++, file, src: URL.createObjectURL(file), out: null, error: '' }))])
  }
  useEffect(() => {
    const onPaste = (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f) } }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  // Re-compress everything shortly after the settings change, or when files are added.
  const key = JSON.stringify(settings) + supported.length
  const ids = items.map((i) => i.id).join()
  useEffect(() => {
    let live = true
    const t = setTimeout(async () => {
      const s = { ...settings, maxW: +settings.maxW || 0, maxH: +settings.maxH || 0, supported }
      for (const it of itemsRef.current) {
        if (!live) return
        if (it.key === key && (it.out || it.error)) continue
        let out = null, error = ''
        try { out = await compress(it.file, s) } catch { error = 'This image could not be read.' }
        if (!live) { out && URL.revokeObjectURL(out.url); return }
        if (!itemsRef.current.some((x) => x.id === it.id)) { out && URL.revokeObjectURL(out.url); continue } // removed meanwhile
        setItems((cur) => cur.map((x) => {
          if (x.id !== it.id) return x
          x.out && URL.revokeObjectURL(x.out.url)
          return { ...x, out, error, key }
        }))
      }
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [key, ids]) // eslint-disable-line react-hooks/exhaustive-deps

  const remove = (id) => setItems((cur) => cur.filter((x) => {
    if (x.id !== id) return true
    URL.revokeObjectURL(x.src); x.out && URL.revokeObjectURL(x.out.url)
    return false
  }))
  const clear = () => { items.forEach((x) => remove(x.id)); setCompare(null) }
  const set = (k) => (e) => setSettings((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const done = items.filter((x) => x.out && x.key === key)
  const before = done.reduce((n, x) => n + x.file.size, 0), after = done.reduce((n, x) => n + x.out.blob.size, 0)
  const busy = items.length > done.length + items.filter((x) => x.error).length
  const lossy = ['image/jpeg', 'image/webp', 'image/avif'].includes(settings.format) || settings.format === 'keep'

  const downloadAll = async () => {
    const zip = await makeZip(done.map((x) => ({ name: x.out.name, blob: x.out.blob })))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(zip); a.download = 'compressed-images.zip'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  }

  return (
    <div className="tu-split ic">
      <div className="tu-card tu-sticky">
        <h2>Settings</h2>
        <div style={{ display: 'grid', gap: 16 }}>
          <label className="tu-field">Output format
            <select className="tu-input" value={settings.format} onChange={set('format')}>
              {supported.map((f) => <option key={f.type} value={f.type}>{f.label}</option>)}
            </select>
          </label>
          <label className="tu-range">Quality <output>{Math.round(settings.quality * 100)}%</output>
            <input type="range" min="0.1" max="1" step="0.01" value={settings.quality} disabled={!lossy} onChange={(e) => setSettings((s) => ({ ...s, quality: +e.target.value }))} />
          </label>
          {!lossy && <p className="tu-muted">PNG is lossless, so quality doesn't apply. Resizing still reduces size.</p>}
          <div className="tu-grid">
            <label className="tu-field">Max width (px)<input className="tu-input" type="number" min="1" placeholder="Original" value={settings.maxW} onChange={set('maxW')} /></label>
            <label className="tu-field">Max height (px)<input className="tu-input" type="number" min="1" placeholder="Original" value={settings.maxH} onChange={set('maxH')} /></label>
          </div>
          <div className="tu-row">
            {[1920, 1280, 800].map((v) => <button key={v} className="btn btn-secondary btn-sm" onClick={() => setSettings((s) => ({ ...s, maxW: String(v), maxH: String(v) }))}>{v}px</button>)}
            <button className="btn btn-secondary btn-sm" onClick={() => setSettings((s) => ({ ...s, maxW: '', maxH: '' }))}>Original</button>
          </div>
          <label className="tu-check"><input type="checkbox" checked={settings.smallerOnly} onChange={set('smallerOnly')} /> Keep the original if it's already smaller</label>
          {settings.format === 'image/jpeg' && <label className="tu-color">Fill for transparent areas <input type="color" value={settings.background} onChange={set('background')} /></label>}
          <p className="tu-muted">Photos stay in your browser. Metadata such as GPS location is removed.</p>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
        <button
          className={`tu-drop ${over ? 'over' : ''}`} onClick={() => input.current.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files) }}
        >
          <strong>Add images</strong>
          <span>Click, drop or paste. JPG, PNG, WebP, AVIF, GIF or BMP, as many as you like.</span>
        </button>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = '' }} />
        {notice && <p className="tu-error" role="alert">{notice}</p>}

        {items.length > 0 && (
          <div className="tu-card ic-summary">
            <div>
              <strong>{done.length} of {items.length} ready{busy ? '…' : ''}</strong>
              {done.length > 0 && <p className="tu-muted">{formatBytes(before)} → {formatBytes(after)} ({before ? Math.round((1 - after / before) * 100) : 0}% smaller)</p>}
            </div>
            <div className="tu-row">
              <button className="btn btn-primary btn-sm" disabled={!done.length || busy} onClick={downloadAll}>Download all (.zip)</button>
              <button className="btn btn-secondary btn-sm" onClick={clear}>Clear</button>
            </div>
          </div>
        )}

        {compare && items.find((x) => x.id === compare)?.out && <Compare item={items.find((x) => x.id === compare)} onClose={() => setCompare(null)} />}

        <ul className="ic-list">
          {items.map((x) => {
            const ready = x.out && x.key === key, saved = ready ? Math.round((1 - x.out.blob.size / x.file.size) * 100) : 0
            return (
              <li key={x.id} className="tu-card ic-item">
                <img src={x.src} alt="" />
                <div className="ic-meta">
                  <strong title={x.file.name}>{x.file.name}</strong>
                  <span className="tu-muted">
                    {formatBytes(x.file.size)}
                    {ready && <> → <b>{formatBytes(x.out.blob.size)}</b> · {x.out.w}×{x.out.h}{x.out.kept ? ' · original kept' : ''}</>}
                    {x.error && <span className="tu-error"> {x.error}</span>}
                    {!ready && !x.error && ' · working…'}
                  </span>
                </div>
                {ready && <span className={`ic-badge ${saved > 0 ? 'good' : ''}`}>{saved > 0 ? `−${saved}%` : saved === 0 ? '0%' : `+${-saved}%`}</span>}
                <div className="tu-row">
                  <button className="btn btn-secondary btn-sm" disabled={!ready} onClick={() => setCompare(x.id)}>Compare</button>
                  {ready ? <a className="btn btn-primary btn-sm" href={x.out.url} download={x.out.name}>Download</a> : <button className="btn btn-primary btn-sm" disabled>Download</button>}
                  <button className="btn btn-secondary btn-sm" aria-label={`Remove ${x.file.name}`} onClick={() => { if (compare === x.id) setCompare(null); remove(x.id) }}>✕</button>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

function Compare({ item, onClose }) {
  const [pos, setPos] = useState(50)
  const box = useRef(null)
  const drag = (e) => {
    const move = (ev) => { const r = box.current.getBoundingClientRect(); setPos(Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100))) }
    move(e)
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  return (
    <div className="tu-card">
      <div className="tu-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <strong>Before / after: {item.file.name}</strong>
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
      </div>
      <div className="ic-compare" ref={box} onPointerDown={drag} style={{ aspectRatio: `${item.out.srcW} / ${item.out.srcH}` }}>
        <img src={item.out.url} alt="Compressed" />
        <img src={item.src} alt="Original" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
        <div className="ic-handle" style={{ left: `${pos}%` }} />
        <span className="ic-tag" style={{ left: 8 }}>Original {formatBytes(item.file.size)}</span>
        <span className="ic-tag" style={{ right: 8 }}>Compressed {formatBytes(item.out.blob.size)}</span>
      </div>
      <input type="range" min="0" max="100" value={pos} onChange={(e) => setPos(+e.target.value)} aria-label="Comparison position" style={{ width: '100%', marginTop: 10, accentColor: 'var(--accent)' }} />
    </div>
  )
}
