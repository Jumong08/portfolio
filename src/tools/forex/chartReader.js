// Turns a screenshot of a candlestick chart into candles (in pixel coordinates).

const hueOf = (r, g, b) => {
  const max = Math.max(r, g, b), c = max - Math.min(r, g, b)
  if (!c) return 0
  const h = max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4
  return h * 60
}
const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }
const toHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const fromHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0 }

export async function loadChart(file, maxWidth = 1800) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('This file could not be read as an image.')); img.src = url })
    const k = Math.min(1, maxWidth / img.naturalWidth)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k)
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally { URL.revokeObjectURL(url) }
}

/** Finds the two dominant saturated colours. The one nearest red is treated as bearish. */
export function detectColors({ data, width }, plot) {
  const bins = Array.from({ length: 36 }, () => ({ n: 0, colors: new Map() }))
  for (let y = plot.top; y < plot.bottom; y++) for (let x = plot.left; x < plot.right; x++) {
    const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2]
    if (Math.max(r, g, b) - Math.min(r, g, b) < 60) continue
    const bin = bins[Math.floor(hueOf(r, g, b) / 10) % 36]
    bin.n++
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    const c = bin.colors.get(k) || [0, 0, 0, 0]
    c[0] += r; c[1] += g; c[2] += b; c[3]++
    bin.colors.set(k, c)
  }
  const peaks = bins.map((b, i) => ({ hue: i * 10 + 5, n: b.n + (bins[(i + 1) % 36].n + bins[(i + 35) % 36].n) * 0.5, b })).sort((a, b) => b.n - a.n)
  const first = peaks[0], second = peaks.find((p) => hueDist(p.hue, first.hue) >= 40 && p.b.n > 0)
  if (!first.b.n || !second || second.n < first.n * 0.05) return null
  const color = (p) => { const c = [...p.b.colors.values()].sort((a, b) => b[3] - a[3])[0]; return [c[0] / c[3], c[1] / c[3], c[2] / c[3]] }
  const [bear, bull] = hueDist(first.hue, 0) <= hueDist(second.hue, 0) ? [first, second] : [second, first]
  return { bull: toHex(color(bull)), bear: toHex(color(bear)) }
}

function components(mask, w, h, value) {
  const seen = new Uint8Array(w * h), out = [], stack = []
  for (let s = 0; s < w * h; s++) {
    if (mask[s] !== value || seen[s]) continue
    const px = []
    let x0 = w, x1 = 0, y0 = h, y1 = 0
    seen[s] = 1; stack.push(s)
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0
      px.push(p)
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const q = ny * w + nx
        if (mask[q] === value && !seen[q]) { seen[q] = 1; stack.push(q) }
      }
    }
    if (px.length >= 3) out.push({ px, x0, x1, y0, y1, dir: value === 1 ? 1 : -1 })
  }
  return out
}

/** Returns { candles: [{x, dir, open, close, high, low}] (pixel y values), quality 0..1 } */
export function readCandles({ data, width }, plot, colors) {
  const w = plot.right - plot.left, h = plot.bottom - plot.top
  if (w < 40 || h < 40) return { candles: [], quality: 0 }
  const bull = fromHex(colors.bull), bear = fromHex(colors.bear)
  const tol = Math.min(80, Math.hypot(...bull.map((v, i) => v - bear[i])) * 0.45)
  const mask = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + plot.top) * width + x + plot.left) * 4
    const d = (c) => Math.hypot(data[i] - c[0], data[i + 1] - c[1], data[i + 2] - c[2])
    const a = d(bull), b = d(bear)
    if (Math.min(a, b) < tol) mask[y * w + x] = a < b ? 1 : 2
  }

  // Remove thin horizontal lines (current price, alerts) without cutting through candles.
  const rows = Array.from({ length: h }, (_, y) => { let n = 0; for (let x = 0; x < w; x++) if (mask[y * w + x]) n++; return n })
  const src = mask.slice()
  for (let y = 3; y < h - 3; y++) {
    if (rows[y] < w * 0.35 || (rows[y - 3] + rows[y + 3]) / 2 > rows[y] * 0.6) continue
    for (let x = 0; x < w; x++) mask[y * w + x] = src[(y + 3) * w + x] ? src[(y - 3) * w + x] : 0
  }

  let comps = [...components(mask, w, h, 1), ...components(mask, w, h, 2)]
  const mw = median(comps.filter((c) => c.y1 - c.y0 >= 4).map((c) => c.x1 - c.x0 + 1))
  if (!mw) return { candles: [], quality: 0 }
  comps = comps.filter((c) => {
    const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1
    if (cw > mw * 3 && c.px.length / (cw * ch) > 0.93) return false // buttons, labels
    return !(ch <= 3 && (cw > mw * 2.5 || cw < mw * 0.6)) // lines, dashes
  })

  // Estimate the spacing between candles, then split merged neighbours.
  const singles = comps.filter((c) => c.x1 - c.x0 + 1 <= mw * 1.5 && c.y1 - c.y0 >= 4).map((c) => (c.x0 + c.x1) / 2).sort((a, b) => a - b)
  const gaps = singles.slice(1).map((v, i) => v - singles[i]).filter((g) => g >= Math.max(1.5, mw * 0.8))
  const mid = median(gaps) || mw
  const pitch = Math.max(mw, median(gaps.filter((g) => g < mid * 1.5)) || mw)

  const pieces = []
  comps.forEach((c) => {
    const cw = c.x1 - c.x0 + 1
    const n = cw > mw * 1.6 ? Math.max(1, Math.round((cw + pitch - mw) / pitch)) : 1
    const parts = Array.from({ length: n }, () => [])
    c.px.forEach((p) => parts[Math.min(n - 1, Math.floor(((p % w) - c.x0) / (cw / n)))].push(p))
    parts.forEach((px, i) => px.length >= 3 && pieces.push({ dir: c.dir, px, cx: n === 1 ? (c.x0 + c.x1) / 2 : c.x0 + (i + 0.5) * (cw / n) - 0.5 }))
  })

  // Pieces sharing an x position are one candle cut by an indicator line; keep the dominant colour.
  pieces.sort((a, b) => a.cx - b.cx)
  const groups = []
  pieces.forEach((p) => {
    const g = groups[groups.length - 1]
    if (g && p.cx - g.cx < Math.max(1.2, pitch * 0.5)) g.items.push(p)
    else groups.push({ cx: p.cx, items: [p] })
  })

  const candles = groups.map((g) => {
    const size = (d) => g.items.reduce((n, p) => n + (p.dir === d ? p.px.length : 0), 0)
    const dir = size(1) >= size(-1) ? 1 : -1
    const items = g.items.filter((p) => p.dir === dir).map((p) => {
      const ys = p.px.map((v) => (v / w) | 0)
      return { px: p.px, y0: ys.reduce((a, b) => Math.min(a, b)), y1: ys.reduce((a, b) => Math.max(a, b)), cx: p.cx }
    }).sort((a, b) => b.px.length - a.px.length)
    let px = items[0].px, lo = items[0].y0, hi = items[0].y1
    items.slice(1).forEach((p) => {
      if (Math.max(p.y0 - hi, lo - p.y1) <= 10) { px = px.concat(p.px); lo = Math.min(lo, p.y0); hi = Math.max(hi, p.y1) }
    })
    const widths = new Map()
    px.forEach((p) => { const y = (p / w) | 0; widths.set(y, (widths.get(y) || 0) + 1) })
    const maxW = Math.max(...widths.values())
    const need = mw <= 2 ? maxW : Math.max(2, Math.max(maxW, mw * 0.8) * 0.6)
    const body = [...widths].filter(([, n]) => n >= need).map(([y]) => y)
    const top = (body.length ? Math.min(...body) : lo) + plot.top
    const bot = (body.length ? Math.max(...body) : hi) + 1 + plot.top
    return {
      x: items[0].cx + plot.left, dir, n: px.length, high: lo + plot.top, low: hi + 1 + plot.top,
      open: dir > 0 ? bot : top, close: dir > 0 ? top : bot,
    }
  }).filter((c) => c.n >= 4)

  // Drop stray marks far away from the surrounding candles.
  const range = median(candles.map((c) => c.low - c.high))
  const clean = candles.filter((c, i) => {
    const near = candles.slice(Math.max(0, i - 4), i + 5).filter((o) => o !== c)
    return !near.length || Math.abs((c.high + c.low) / 2 - median(near.map((o) => (o.high + o.low) / 2))) < Math.max(range * 12, h * 0.35)
  })

  // Quality: regular spacing, enough candles, and opens that meet the previous close.
  const steps = clean.slice(1).map((c, i) => c.x - clean[i].x)
  const count = Math.max(1, steps.length)
  const regular = steps.filter((s) => Math.abs(s - pitch) < Math.max(1.5, pitch * 0.35)).length / count
  const joins = clean.slice(1).filter((c, i) => Math.abs(c.open - clean[i].close) < Math.max(4, range * 0.6)).length / count
  return { candles: clean, quality: Math.min(1, clean.length / 50) * (0.5 * regular + 0.5 * joins) }
}

/** Finds price labels that agree on one straight scale, ignoring misread ones. Null without 3. */
export function fitAxis(labels) {
  let best = null
  for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
    const p = labels[i], q = labels[j]
    if (Math.abs(p.y - q.y) < 15) continue
    const a = (q.price - p.price) / (q.y - p.y)
    if (a >= 0) continue
    const hit = labels.filter((l) => Math.abs(l.price - (p.price + a * (l.y - p.y))) < Math.abs(a) * 4)
    if (!best || hit.length > best.length) best = hit
  }
  if (!best || best.length < 3) return null
  const s = [...best].sort((a, b) => a.y - b.y)
  return s[s.length - 1].y - s[0].y < 30 ? null : s
}

/** Reads the right-hand price axis. The OCR engine downloads on first use; the image stays local. */
export async function readPriceAxis(canvas) {
  const mod = await import('tesseract.js')
  const { createWorker, PSM } = mod.createWorker ? mod : mod.default
  const sx = Math.floor(canvas.width * 0.84), sw = canvas.width - sx, k = 3
  const strip = document.createElement('canvas')
  strip.width = sw * k; strip.height = canvas.height * k
  const ctx = strip.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(canvas, sx, 0, sw, canvas.height, 0, 0, strip.width, strip.height)
  const img = ctx.getImageData(0, 0, strip.width, strip.height), d = img.data
  let total = 0
  for (let i = 0; i < d.length; i += 4) { const g = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; d[i] = d[i + 1] = d[i + 2] = g; total += g }
  if (total / (d.length / 4) < 128) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - d[i]
  ctx.putImageData(img, 0, 0)

  const worker = await createWorker('eng')
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: '0123456789.,' })
    const { data } = await worker.recognize(strip, {}, { blocks: true })
    const words = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
    return fitAxis(words.map((word) => {
      let t = word.text.replace(/[^\d.,]/g, '').replace(/^[.,]+|[.,]+$/g, '')
      t = t.includes('.') ? t.replace(/,/g, '') : t.replace(',', '.')
      const b = word.bbox
      return { text: t, price: parseFloat(t), y: (b.y0 + b.y1) / 2 / k, x: b.x0 / k + sx }
    }).filter((l) => l.price > 0 && /\d{2,}/.test(l.text)))
  } finally { await worker.terminate() }
}
