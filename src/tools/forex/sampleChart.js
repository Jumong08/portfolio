// Draws a made-up EUR/USD-like chart so the tool can be tried without a screenshot.
export function sampleCandles(n = 90) {
  let s = 42
  const rand = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
  let p = 1.082
  return Array.from({ length: n }, (_, i) => {
    const open = p, close = open + (rand() - 0.5) * 0.0024 + Math.sin(i / 9) * 0.0007 + 0.00012
    p = close
    return { open, close, high: Math.max(open, close) + rand() * 0.0007, low: Math.min(open, close) - rand() * 0.0007 }
  })
}

export function drawSample() {
  const cs = sampleCandles(), W = 1200, H = 640, right = 1100, top = 30, bottom = 600
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#131722'; ctx.fillRect(0, 0, W, H)
  const hi = Math.max(...cs.map((c) => c.high)) + 0.001, lo = Math.min(...cs.map((c) => c.low)) - 0.001
  const y = (p) => Math.round(top + ((hi - p) / (hi - lo)) * (bottom - top))
  ctx.font = '13px Arial, sans-serif'; ctx.textBaseline = 'middle'
  const step = [0.001, 0.002, 0.0025, 0.005, 0.01].find((v) => (hi - lo) / v < 12)
  for (let v = Math.ceil(lo / step) * step; v < hi; v += step) {
    ctx.fillStyle = '#232938'; ctx.fillRect(0, y(v), right, 1)
    ctx.fillStyle = '#d1d4dc'; ctx.fillText(v.toFixed(5), right + 16, y(v))
  }
  cs.forEach((c, i) => {
    const x = 20 + i * 12, up = c.close >= c.open
    ctx.fillStyle = up ? '#26a69a' : '#ef5350'
    ctx.fillRect(x + 4, y(c.high), 1, Math.max(1, y(c.low) - y(c.high)))
    ctx.fillRect(x, y(Math.max(c.open, c.close)), 9, Math.max(1, Math.abs(y(c.open) - y(c.close))))
  })
  return canvas
}
