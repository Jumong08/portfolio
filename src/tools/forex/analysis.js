// Technical analysis on candles in price units: [{x, open, high, low, close}]. No dependencies.

const sum = (a) => a.reduce((x, y) => x + y, 0)
const mean = (a) => (a.length ? sum(a) / a.length : 0)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const ema = (v, n) => { const k = 2 / (n + 1); let e = v[0]; return v.map((x) => (e = x * k + e * (1 - k))) }

function rsi(c, n = 14) {
  let g = 0, l = 0
  return c.map((v, i) => {
    if (!i) return 50
    const d = v - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0)
    if (i <= n) { g += up / n; l += dn / n } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n }
    return i < n || g + l === 0 ? 50 : (100 * g) / (g + l)
  })
}

const trueRange = (cs) => cs.map((c, i) => (i ? Math.max(c.high, cs[i - 1].close) - Math.min(c.low, cs[i - 1].close) : c.high - c.low))

function adx(cs, n = 14) {
  if (cs.length < n * 2) return null
  const pos = [0], neg = [0]
  for (let i = 1; i < cs.length; i++) {
    const up = cs[i].high - cs[i - 1].high, dn = cs[i - 1].low - cs[i].low
    pos.push(up > dn && up > 0 ? up : 0); neg.push(dn > up && dn > 0 ? dn : 0)
  }
  const smooth = (v) => { let e = v[0]; return v.map((x) => (e += (x - e) / n)) }
  const p = smooth(pos), m = smooth(neg)
  return smooth(p.map((v, i) => (v + m[i] ? (100 * Math.abs(v - m[i])) / (v + m[i]) : 0))).at(-1)
}

function pivots(cs, k) {
  const alt = []
  const push = (p) => {
    const l = alt.at(-1)
    if (!l || l.type !== p.type) alt.push(p)
    else if (p.type === 'H' ? p.price > l.price : p.price < l.price) alt[alt.length - 1] = p
  }
  for (let i = k; i < cs.length - k; i++) {
    const win = cs.slice(i - k, i + k + 1)
    if (cs[i].high === Math.max(...win.map((c) => c.high))) push({ i, type: 'H', price: cs[i].high })
    if (cs[i].low === Math.min(...win.map((c) => c.low))) push({ i, type: 'L', price: cs[i].low })
  }
  return alt
}

function cluster(pv, atr) {
  const zones = []
  ;[...pv].sort((a, b) => a.price - b.price).forEach((p) => {
    const z = zones.at(-1)
    if (z && p.price - mean(z.map((q) => q.price)) < atr * 0.6) z.push(p)
    else zones.push([p])
  })
  return zones.map((items) => ({ price: mean(items.map((p) => p.price)), low: items[0].price, high: items.at(-1).price, touches: items.length }))
}

function candlePatterns(cs, atr) {
  const out = [], n = cs.length
  for (let i = Math.max(2, n - 4); i < n; i++) {
    const add = (name, dir) => out.push({ name, dir, ago: n - 1 - i })
    const c = cs[i], p = cs[i - 1], q = cs[i - 2]
    const body = Math.abs(c.close - c.open), rng = c.high - c.low, pb = Math.abs(p.close - p.open), qb = Math.abs(q.close - q.open)
    const up = c.high - Math.max(c.open, c.close), dn = Math.min(c.open, c.close) - c.low
    const bull = c.close > c.open, d = bull ? 1 : -1
    if (body < rng * 0.1 && rng > atr * 0.3) add('Doji', 0)
    else if (dn > body * 2 && up < body * 0.6 && rng > atr * 0.6) add('Bullish pin bar / hammer', 1)
    else if (up > body * 2 && dn < body * 0.6 && rng > atr * 0.6) add('Bearish pin bar / shooting star', -1)
    if (body > pb * 1.1 && pb > atr * 0.1 && bull !== p.close > p.open && body > atr * 0.4) add(bull ? 'Bullish engulfing' : 'Bearish engulfing', d)
    if (c.high < p.high && c.low > p.low) add('Inside bar', 0)
    if (qb > atr * 0.5 && pb < qb * 0.4 && body > qb * 0.5 && bull !== q.close > q.open) add(bull ? 'Morning star' : 'Evening star', d)
    if ([c, p, q].every((x) => (x.close - x.open) * d > atr * 0.4)) add(bull ? 'Three white soldiers' : 'Three black crows', d)
  }
  return out
}

function chartPatterns(pv, atr, price) {
  const out = [], hs = pv.filter((p) => p.type === 'H').slice(-3), ls = pv.filter((p) => p.type === 'L').slice(-3)
  if (hs.length < 2 || ls.length < 2) return out
  const [h1, h2] = hs.slice(-2), [l1, l2] = ls.slice(-2)
  const shoulders = (a, s) => a.length === 3 && (a[1].price - a[0].price) * s > atr * 0.5 && (a[1].price - a[2].price) * s > atr * 0.5 && Math.abs(a[0].price - a[2].price) < atr
  if (shoulders(hs, 1)) out.push({ name: 'Head and shoulders', dir: -1 })
  if (shoulders(ls, -1)) out.push({ name: 'Inverse head and shoulders', dir: 1 })
  const dh = h2.price - h1.price, dl = l2.price - l1.price, t = atr * 0.4
  if (Math.abs(dh) < t && Math.abs(dl) < t) out.push({ name: 'Range / rectangle', dir: 0 })
  else if (Math.abs(dh) < t && dl > t) out.push({ name: 'Ascending triangle', dir: 1 })
  else if (Math.abs(dl) < t && dh < -t) out.push({ name: 'Descending triangle', dir: -1 })
  else if (Math.abs(dh) < t && price < h2.price) out.push({ name: 'Double top', dir: -1 })
  else if (Math.abs(dl) < t && price > l2.price) out.push({ name: 'Double bottom', dir: 1 })
  else if (dh < -t && dl > t) out.push({ name: 'Symmetrical triangle', dir: 0 })
  else if (dh > t && dl > t) out.push({ name: 'Rising channel', dir: 1 })
  else if (dh < -t && dl < -t) out.push({ name: 'Falling channel', dir: -1 })
  return out
}

function smartMoney(cs, pv, atr) {
  const n = cs.length, gaps = [], blocks = []
  for (let i = 2; i < n; i++) {
    const a = cs[i - 2], c = cs[i], later = cs.slice(i + 1)
    if (c.low - a.high > atr * 0.15 && !later.some((x) => x.low <= a.high)) gaps.push({ dir: 1, low: a.high, high: c.low })
    if (a.low - c.high > atr * 0.15 && !later.some((x) => x.high >= a.low)) gaps.push({ dir: -1, low: c.high, high: a.low })
  }
  // Order block: last opposite candle before a strong three-bar push.
  for (let i = 0; i < n - 3; i++) {
    const move = cs[i + 3].close - cs[i].close, c = cs[i], later = cs.slice(i + 4)
    if (c.close < c.open && move > atr * 2 && !later.some((x) => x.close < c.low)) blocks.push({ dir: 1, low: c.low, high: c.high })
    if (c.close > c.open && move < -atr * 2 && !later.some((x) => x.close > c.high)) blocks.push({ dir: -1, low: c.low, high: c.high })
  }
  let sweep = null
  for (let i = Math.max(1, n - 6); i < n; i++) pv.filter((p) => p.i < i - 2).slice(-6).forEach((p) => {
    if (p.type === 'L' && cs[i].low < p.price && cs[i].close > p.price && cs[i - 1].close > p.price) sweep = { dir: 1, price: p.price }
    if (p.type === 'H' && cs[i].high > p.price && cs[i].close < p.price && cs[i - 1].close < p.price) sweep = { dir: -1, price: p.price }
  })
  return { gaps: gaps.slice(-8), blocks: blocks.slice(-8), sweep }
}

function seeded(seed) {
  let s = seed
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/**
 * Replays this chart's own bars in random order (randomly mirrored, so the visible trend isn't
 * assumed to continue) and counts what happens to the order. `bias` (-1..1) adds a small drift.
 * A bar that touches both SL and TP counts as a loss. Spread and slippage are not included.
 */
export function simulate(cs, order, bias, { paths = 2000, horizon = 80 } = {}) {
  const bars = cs.slice(1).map((c, i) => { const p = cs[i].close; return { h: Math.max(0, c.high - p), l: Math.min(0, c.low - p), c: c.close - p } })
  const drift = bias * Math.sqrt(mean(bars.map((b) => b.c * b.c))) * 0.04
  const rand = seeded(12345), start = cs.at(-1).close, s = order.side === 'buy' ? 1 : -1
  let filled = 0, stopped = 0, open = 0
  const hits = order.tps.map(() => 0)
  for (let k = 0; k < paths; k++) {
    let p = start, age = -1, best = -1, done = false
    for (let t = 0; t < horizon || (age >= 0 && age < horizon); t++) {
      const b = bars[(rand() * bars.length) | 0], m = rand() < 0.5
      const hi = p + (m ? -b.l : b.h) + drift, lo = p + (m ? -b.h : b.l) + drift
      p += (m ? -b.c : b.c) + drift
      const fav = s > 0 ? hi : lo, adv = s > 0 ? lo : hi
      if (age < 0 && (adv - order.entry) * s > 0) continue
      const fresh = age < 0
      if (fresh) filled++
      age++
      if ((adv - order.sl) * s <= 0) { if (best < 0) stopped++; done = true; break }
      if (fresh) continue // unknown whether the favourable extreme came after the fill
      while (best + 1 < order.tps.length && (fav - order.tps[best + 1]) * s >= 0) hits[++best]++
      if (best === order.tps.length - 1) { done = true; break }
      if (age >= horizon) break
    }
    if (age >= 0 && !done && best < 0) open++
  }
  const pct = (v, d) => (d ? Math.round((100 * v) / d) : 0)
  return { fill: pct(filled, paths), filled, tp: hits.map((h) => pct(h, filled)), sl: pct(stopped, filled), open: pct(open, filled) }
}

export const pipSize = (p) => (p >= 500 ? 0.1 : p >= 20 ? 0.01 : 0.0001)
export const formatPrice = (p) => p.toFixed(p >= 500 ? 2 : p >= 20 ? 3 : 5)

export function analyze(cs) {
  const n = cs.length, close = cs.map((c) => c.close), price = close.at(-1)
  const atr = mean(trueRange(cs).slice(-14)) || price * 1e-6
  const e20 = ema(close, 20), e50 = ema(close, 50), r = rsi(close), adxV = adx(cs)
  const e26 = ema(close, 26), macd = ema(close, 12).map((v, i) => v - e26[i])
  const hist = macd.at(-1) - ema(macd, 9).at(-1)
  const last20 = close.slice(-20), mid = mean(last20), sd = Math.sqrt(mean(last20.map((v) => (v - mid) ** 2)))
  const upper = mid + 2 * sd, lower = mid - 2 * sd
  const pv = pivots(cs, n > 120 ? 4 : 3)
  const H = pv.filter((p) => p.type === 'H'), L = pv.filter((p) => p.type === 'L')

  // Each signal adds dir (-1..1) times its weight to the bias.
  const signals = []
  const add = (group, name, dir, weight, note) => signals.push({ group, name, dir, weight, note })

  let structure = 'Unclear', sDir = 0
  if (H.length >= 2 && L.length >= 2) {
    const hh = H.at(-1).price > H.at(-2).price, hl = L.at(-1).price > L.at(-2).price
    sDir = hh && hl ? 1 : !hh && !hl ? -1 : 0
    structure = sDir > 0 ? 'Uptrend (higher highs and higher lows)' : sDir < 0 ? 'Downtrend (lower highs and lower lows)' : hh ? 'Expanding range' : 'Contracting range'
  }
  add('Structure', 'Swing structure', sDir, 3, structure)
  if (H.length && price > H.at(-1).price) add('Structure', 'Break of structure', 1, 2, 'Closed above the last swing high')
  else if (L.length && price < L.at(-1).price) add('Structure', 'Break of structure', -1, 2, 'Closed below the last swing low')
  if (n >= 30) {
    add('Trend', 'EMA 20 / 50', e20.at(-1) > e50.at(-1) ? 1 : -1, 2, `EMA 20 is ${e20.at(-1) > e50.at(-1) ? 'above' : 'below'} EMA 50`)
    const slope = (e20.at(-1) - e20.at(-6)) / atr
    add('Trend', 'EMA 20 slope', clamp(slope, -1, 1), 1.5, Math.abs(slope) < 0.2 ? 'Flat' : slope > 0 ? 'Rising' : 'Falling')
    add('Trend', 'Price vs EMA 20', clamp((price - e20.at(-1)) / atr, -1, 1), 1, `Price is ${price > e20.at(-1) ? 'above' : 'below'} EMA 20`)
    add('Momentum', 'MACD', hist > 0 ? 1 : -1, 1, `Histogram ${hist > 0 ? 'positive' : 'negative'}`)
  }
  if (adxV != null) add('Trend', 'ADX 14', 0, 0, `${adxV.toFixed(0)}: ${adxV > 25 ? 'trending' : 'weak trend or ranging'}`)
  if (n >= 20) {
    const v = r.at(-1)
    add('Momentum', 'RSI 14', v > 70 ? -0.5 : v < 30 ? 0.5 : clamp((v - 50) / 20, -1, 1), 1, `${v.toFixed(0)}${v > 70 ? ' (overbought)' : v < 30 ? ' (oversold)' : ''}`)
    if (H.length >= 2 && n - H.at(-1).i < 20 && H.at(-1).price > H.at(-2).price && r[H.at(-1).i] < r[H.at(-2).i] - 3) add('Momentum', 'RSI divergence', -1, 1.5, 'Bearish: higher high in price, lower high in RSI')
    if (L.length >= 2 && n - L.at(-1).i < 20 && L.at(-1).price < L.at(-2).price && r[L.at(-1).i] > r[L.at(-2).i] + 3) add('Momentum', 'RSI divergence', 1, 1.5, 'Bullish: lower low in price, higher low in RSI')
    add('Volatility', 'Bollinger Bands', price > upper ? -0.5 : price < lower ? 0.5 : 0, 1, price > upper ? 'Above the upper band (stretched)' : price < lower ? 'Below the lower band (stretched)' : 'Inside the bands')
  }
  chartPatterns(pv, atr, price).forEach((p) => add('Pattern', p.name, p.dir, 1.5, 'Approximate match on recent swings'))
  candlePatterns(cs, atr).forEach((p) => add('Candles', p.name, p.dir, p.ago ? 0.5 : 1, p.ago ? `${p.ago} candle${p.ago > 1 ? 's' : ''} ago` : 'Latest candle'))
  const smc = smartMoney(cs, pv, atr)
  if (smc.sweep) add('Smart money', 'Liquidity sweep', smc.sweep.dir, 1.5, `${smc.sweep.dir > 0 ? 'Lows' : 'Highs'} near ${formatPrice(smc.sweep.price)} swept and rejected`)

  // Fibonacci and premium/discount on the recent range
  const recent = cs.slice(-80)
  const hi = Math.max(...recent.map((c) => c.high)), lo = Math.min(...recent.map((c) => c.low))
  const legUp = recent.findIndex((c) => c.low === lo) < recent.findIndex((c) => c.high === hi)
  const fib = [0.382, 0.5, 0.618, 0.786].map((f) => ({ f, price: legUp ? hi - (hi - lo) * f : lo + (hi - lo) * f }))
  const pos = (price - lo) / (hi - lo || 1)
  add('Smart money', 'Premium / discount', pos > 0.7 ? -0.5 : pos < 0.3 ? 0.5 : 0, 1, `Price is at ${Math.round(pos * 100)}% of the recent range`)

  const score = clamp(sum(signals.map((s) => s.dir * s.weight)) / (sum(signals.map((s) => s.weight)) || 1), -1, 1)
  const bias = score > 0.2 ? 'Bullish' : score < -0.2 ? 'Bearish' : 'Neutral'

  const levels = cluster(pv, atr)
  const point = (p, why, s) => ({ price: p, low: p, high: p, why, s })
  const candidates = [
    ...levels.map((z) => ({ ...z, why: `swing level (${z.touches} touch${z.touches > 1 ? 'es' : ''})`, s: Math.min(z.touches, 4) })),
    ...fib.map((f) => point(f.price, `Fib ${(f.f * 100).toFixed(1)}%`, f.f === 0.618 ? 1.5 : 1)),
    point(e50.at(-1), 'EMA 50', 1),
    ...smc.gaps.map((g) => ({ ...g, price: (g.low + g.high) / 2, why: 'fair value gap', s: 1.2, only: g.dir })),
    ...smc.blocks.map((b) => ({ ...b, price: (b.low + b.high) / 2, why: 'order block', s: 1.5, only: b.dir })),
  ]

  const setup = (dir) => {
    const ok = candidates.filter((c) => (!c.only || c.only === dir) && (price - c.price) * dir > atr * 0.4 && Math.abs(price - c.price) < atr * 8)
    let pick = null
    ok.forEach((c) => {
      const near = ok.filter((o) => Math.abs(o.price - c.price) < atr * 0.6)
      const strength = sum(near.map((o) => o.s)) - (Math.abs(price - c.price) / atr) * 0.35
      if (!pick || strength > pick.strength) pick = { near, strength, price: c.price }
    })
    const entry = pick ? pick.price : price - dir * atr * 1.5
    const near = pick ? pick.near : []
    const edge = dir > 0 ? Math.min(entry, ...near.map((o) => o.low)) : Math.max(entry, ...near.map((o) => o.high))
    const risk = clamp(Math.abs(entry - edge) + atr * 0.6, atr, atr * 2.5)
    const tps = [1, 2, 3].map((m) => {
      // Place the target just in front of a swing level close to this risk multiple.
      const fits = levels.map((l) => l.price - dir * atr * 0.1).filter((p) => { const x = ((p - entry) * dir) / risk; return x > m - 0.2 && x < m + 0.6 })
      const raw = entry + dir * risk * m
      return fits.sort((a, b) => Math.abs(a - raw) - Math.abs(b - raw))[0] ?? raw
    })
    const o = { side: dir > 0 ? 'buy' : 'sell', entry, sl: entry - dir * risk, tps }
    const rr = tps.map((t) => Math.abs(t - entry) / risk)
    return {
      ...o, rr, risk, odds: simulate(cs, o, score), breakEven: rr.map((x) => Math.round(100 / (1 + x))),
      why: pick ? [...new Set(near.map((x) => x.why))] : ['no clear level nearby, so 1.5 ATR from price is used'],
      withBias: bias === 'Neutral' ? null : score > 0 === dir > 0,
    }
  }

  const support = levels.filter((l) => l.price < price).sort((a, b) => b.price - a.price).slice(0, 4)
  const resistance = levels.filter((l) => l.price > price).sort((a, b) => a.price - b.price).slice(0, 4)
  const names = (s) => [...new Set(signals.filter((x) => x.weight && x.dir * score * s > 0 && Math.abs(x.dir) > 0.1).map((x) => x.name))].slice(0, 6).join(', ')
  const summary = [
    `The chart reads ${bias.toLowerCase()}, scoring ${Math.round(score * 100)} on a scale of -100 (bearish) to 100 (bullish). Structure: ${structure.toLowerCase()}.`,
    names(1) && `Supporting this: ${names(1)}.`,
    names(-1) && `Against it: ${names(-1)}.`,
    `Nearest support: ${support[0] ? formatPrice(support[0].price) : 'none visible'}. Nearest resistance: ${resistance[0] ? formatPrice(resistance[0].price) : 'none visible'}.`,
    bias === 'Neutral' ? 'Signals are mixed, so neither direction stands out.' : `The ${score > 0 ? 'buy' : 'sell'} limit follows the bias; the ${score > 0 ? 'sell' : 'buy'} limit goes against it.`,
  ].filter(Boolean)

  return { n, price, atr, score, bias, signals, summary, support, resistance, fib, buy: setup(1), sell: setup(-1), pip: pipSize(price) }
}
