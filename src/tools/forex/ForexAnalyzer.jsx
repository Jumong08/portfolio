import { useEffect, useMemo, useRef, useState } from 'react'
import { loadChart, detectColors, readCandles, readPriceAxis } from './chartReader.js'
import { analyze, formatPrice } from './analysis.js'
import { drawSample } from './sampleChart.js'

const MIN_CANDLES = 25
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const defaultPlot = (c) => ({ left: 0, right: Math.round(c.width * 0.91), top: Math.round(c.height * 0.04), bottom: Math.round(c.height * 0.94) })
const pixelsOf = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height)

export default function ForexAnalyzer() {
  const [chart, setChart] = useState(null) // { canvas, src }
  const [plot, setPlot] = useState(null)
  const [colors, setColors] = useState(null)
  const [cal, setCal] = useState(null) // two { y, price } axis points
  const [ocr, setOcr] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const input = useRef(null), stage = useRef(null), job = useRef(0), results = useRef(null)

  const start = async (canvas) => {
    const id = ++job.current
    const p = defaultPlot(canvas)
    setChart({ canvas, src: canvas.toDataURL() }); setPlot(p); setResult(null); setError('')
    setColors(detectColors(pixelsOf(canvas), p) || { bull: '#26a69a', bear: '#ef5350' })
    setCal([{ y: Math.round(canvas.height * 0.15), price: '' }, { y: Math.round(canvas.height * 0.8), price: '' }])
    setOcr('Reading the price scale…')
    try {
      const labels = await readPriceAxis(canvas)
      if (id !== job.current) return
      if (labels) {
        setCal([labels[0], labels[labels.length - 1]].map((l) => ({ y: Math.round(l.y), price: l.text })))
        setPlot((q) => ({ ...q, right: clamp(Math.round(Math.min(...labels.map((l) => l.x))) - 6, q.left + 60, canvas.width) }))
        setOcr(`Price scale read from ${labels.length} labels. Check that the two orange lines match the chart.`)
      } else setOcr('The price scale could not be read. Drag the two orange lines onto known prices and type them in.')
    } catch {
      if (id === job.current) setOcr('Automatic reading is unavailable. Drag the two orange lines onto known prices and type them in.')
    }
  }

  const openFile = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { setError('Please choose an image (PNG, JPG or WebP).'); return }
    try { await start(await loadChart(file)) } catch (e) { setError(e.message) }
  }
  const openRef = useRef(openFile)
  openRef.current = openFile

  useEffect(() => {
    const onPaste = (e) => {
      const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'))
      if (f) { e.preventDefault(); openRef.current(f) }
    }
    window.addEventListener('paste', onPaste)
    return () => { window.removeEventListener('paste', onPaste); job.current++ }
  }, [])

  const read = useMemo(() => (chart && plot && colors ? readCandles(pixelsOf(chart.canvas), plot, colors) : null), [chart, plot, colors])
  useEffect(() => { setResult(null) }, [read, cal])

  const run = () => {
    setError('')
    const [a, b] = cal.map((c) => ({ y: c.y, price: parseFloat(String(c.price)) }))
    if (!(a.price > 0 && b.price > 0)) return setError('Enter a price for both orange lines.')
    if (Math.abs(a.y - b.y) < 20 || (b.price - a.price) * (b.y - a.y) >= 0) return setError('The higher line must have the higher price. Check the two prices and line positions.')
    if (read.candles.length < MIN_CANDLES) return setError(`Only ${read.candles.length} candles were found and at least ${MIN_CANDLES} are needed. Check the candle colours and chart area, or use a clearer screenshot.`)
    const k = (b.price - a.price) / (b.y - a.y)
    const toPrice = (y) => a.price + (y - a.y) * k
    const cs = read.candles.map((c) => ({ x: c.x, open: toPrice(c.open), close: toPrice(c.close), high: toPrice(c.high), low: toPrice(c.low) }))
    if (cs.some((c) => c.low <= 0)) return setError('This price scale gives negative prices. Check the two prices.')
    setResult({ ...analyze(cs), toY: (p) => a.y + (p - a.price) / k })
    requestAnimationFrame(() => results.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  // Drag plot edges and calibration lines.
  const dragLine = (apply) => (e) => {
    e.preventDefault()
    const move = (ev) => {
      const r = stage.current.getBoundingClientRect(), s = chart.canvas.width / r.width
      apply(Math.round((ev.clientX - r.left) * s), Math.round((ev.clientY - r.top) * s))
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  const setCalAt = (i, v) => setCal((c) => c.map((x, j) => (j === i ? { ...x, ...v } : x)))

  if (!chart) return (
    <div className="fx-card">
      <button
        className={`fx-drop ${dragOver ? 'over' : ''}`} onClick={() => input.current.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }} onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); openFile(e.dataTransfer.files[0]) }}
      >
        <strong>Upload a forex chart</strong>
        <span>Click, drop or paste a screenshot. Filled two-colour candles and a visible price scale work best.</span>
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { openFile(e.target.files[0]); e.target.value = '' }} />
      <div className="fx-row"><button className="btn btn-secondary btn-sm" onClick={() => start(drawSample())}>Try a sample chart</button></div>
      {error && <p className="fx-error" role="alert">{error}</p>}
    </div>
  )

  const { width: W, height: H } = chart.canvas
  const px = W / 900 // keeps lines and text a steady size on large images
  const quality = read.quality > 0.75 ? 'Good' : read.quality > 0.5 ? 'Fair' : 'Poor'
  const edges = [
    ['left', { x1: plot.left, x2: plot.left, y1: plot.top, y2: plot.bottom }, (x) => setPlot((p) => ({ ...p, left: clamp(x, 0, p.right - 60) }))],
    ['right', { x1: plot.right, x2: plot.right, y1: plot.top, y2: plot.bottom }, (x) => setPlot((p) => ({ ...p, right: clamp(x, p.left + 60, W) }))],
    ['top', { x1: plot.left, x2: plot.right, y1: plot.top, y2: plot.top }, (_, y) => setPlot((p) => ({ ...p, top: clamp(y, 0, p.bottom - 60) }))],
    ['bottom', { x1: plot.left, x2: plot.right, y1: plot.bottom, y2: plot.bottom }, (_, y) => setPlot((p) => ({ ...p, bottom: clamp(y, p.top + 60, H) }))],
  ]
  const marks = result ? ['buy', 'sell'].flatMap((k) => {
    const s = result[k], n = k === 'buy' ? 'Buy' : 'Sell'
    return [[`${n} limit`, s.entry, k], [`${n} SL`, s.sl, 'sl'], ...s.tps.map((t, i) => [`${n} TP${i + 1}`, t, 'tp'])]
  }).map(([label, price, cls], i) => ({ label, price, cls, y: result.toY(price), i })).filter((m) => m.y > 0 && m.y < H) : []

  return (
    <div className="fx">
      <div className="fx-card">
        <div className="fx-stage" ref={stage}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Uploaded chart with detected candles and levels">
            <image href={chart.src} width={W} height={H} />
            {!result && <>
              {read.candles.map((c, i) => <circle key={i} cx={c.x} cy={c.dir > 0 ? c.low + 5 * px : c.high - 5 * px} r={1.6 * px} className="fx-dot" />)}
              {edges.map(([name, l, apply]) => (
                <g key={name} className={`fx-edge ${name}`} onPointerDown={dragLine(apply)}>
                  <line {...l} className="fx-hit" strokeWidth={16 * px} /><line {...l} strokeWidth={1.5 * px} strokeDasharray={`${6 * px}`} />
                </g>
              ))}
              {cal.map((c, i) => (
                <g key={i} className="fx-cal" onPointerDown={dragLine((_, y) => setCalAt(i, { y: clamp(y, 0, H) }))}>
                  <line x1="0" x2={W} y1={c.y} y2={c.y} className="fx-hit" strokeWidth={16 * px} /><line x1="0" x2={W} y1={c.y} y2={c.y} strokeWidth={1.5 * px} />
                  <text x={6 * px} y={c.y - 5 * px} fontSize={13 * px}>{i ? 'B' : 'A'}: {c.price || 'enter price'}</text>
                </g>
              ))}
            </>}
            {marks.map((m) => (
              <g key={m.label} className={`fx-mark ${m.cls}`}>
                <line x1={plot.left} x2={plot.right} y1={m.y} y2={m.y} strokeWidth={1.5 * px} strokeDasharray={m.cls === 'tp' ? `${5 * px}` : undefined} />
                <text x={plot.left + (6 + (m.i % 5) * 88) * px} y={m.y - 4 * px} fontSize={11 * px}>{m.label}</text>
              </g>
            ))}
          </svg>
        </div>

        <div className="fx-setup">
          <p className="fx-status" aria-live="polite">{ocr}</p>
          <div className="fx-row">
            {cal.map((c, i) => (
              <label key={i}>Price at line {i ? 'B' : 'A'}
                <input className="fx-input" inputMode="decimal" value={c.price} placeholder="1.08500" onChange={(e) => setCalAt(i, { price: e.target.value.replace(',', '.') })} />
              </label>
            ))}
            <label>Bullish <input type="color" value={colors.bull} onChange={(e) => setColors({ ...colors, bull: e.target.value })} /></label>
            <label>Bearish <input type="color" value={colors.bear} onChange={(e) => setColors({ ...colors, bear: e.target.value })} /></label>
          </div>
          <p className="fx-status"><b>{read.candles.length}</b> candles found. Reading quality: <b>{quality}</b>. Each dot marks one candle; drag the blue edges to leave out volume bars, buttons and axes.</p>
          <div className="fx-row">
            {result
              ? <button className="btn btn-secondary btn-sm" onClick={() => setResult(null)}>Adjust chart reading</button>
              : <button className="btn btn-primary btn-sm" onClick={run}>Analyze chart</button>}
            <button className="btn btn-secondary btn-sm" onClick={() => { job.current++; setChart(null); setResult(null); setError('') }}>Use another chart</button>
          </div>
          {error && <p className="fx-error" role="alert">{error}</p>}
        </div>
      </div>

      {result && (
        <div ref={results} className="fx-results">
          {quality !== 'Good' && <p className="fx-error">Reading quality is {quality.toLowerCase()}, so treat these levels with extra caution.</p>}
          <div className="fx-card fx-pad">
            <h2>Summary <span className={`fx-badge ${result.bias.toLowerCase()}`}>{result.bias}</span></h2>
            {result.summary.map((s) => <p key={s}>{s}</p>)}
            <p className="fx-status">Last price {formatPrice(result.price)}. ATR {(result.atr / result.pip).toFixed(1)} pips. {result.n} candles used.</p>
          </div>
          <div className="fx-grid">
            <Setup s={result.buy} title="Buy limit" r={result} />
            <Setup s={result.sell} title="Sell limit" r={result} />
          </div>
          <details className="fx-card fx-pad" open>
            <summary>What the percentages mean</summary>
            <p>They come from 2,000 simulations that replay this chart's own candles in random order, with a small tilt for the bias. "Fill" is the chance the limit is reached within 80 candles. TP and SL figures apply after a fill: TP is the chance of reaching that target before SL within 80 candles, and SL is the chance of being stopped before TP1. Spread, slippage and news are not included, and the figures are estimates from one image, not measured win rates.</p>
          </details>
          <div className="fx-card fx-pad">
            <h2>Signals checked</h2>
            <div className="fx-table"><table>
              <thead><tr><th>Group</th><th>Signal</th><th>Reading</th><th>Lean</th></tr></thead>
              <tbody>{result.signals.map((s, i) => (
                <tr key={i}><td>{s.group}</td><td>{s.name}</td><td>{s.note}</td><td className={s.dir > 0.1 ? 'up' : s.dir < -0.1 ? 'down' : ''}>{s.dir > 0.1 ? 'Bullish' : s.dir < -0.1 ? 'Bearish' : 'Neutral'}</td></tr>
              ))}</tbody>
            </table></div>
          </div>
          <div className="fx-card fx-pad">
            <h2>Key levels</h2>
            <p><b>Resistance:</b> {result.resistance.map((l) => `${formatPrice(l.price)} (×${l.touches})`).join(', ') || 'none visible'}</p>
            <p><b>Support:</b> {result.support.map((l) => `${formatPrice(l.price)} (×${l.touches})`).join(', ') || 'none visible'}</p>
            <p><b>Fibonacci:</b> {result.fib.map((f) => `${(f.f * 100).toFixed(1)}% ${formatPrice(f.price)}`).join(', ')}</p>
          </div>
        </div>
      )}
    </div>
  )
}

function Setup({ s, title, r }) {
  const pips = (p) => (Math.abs(p - s.entry) / r.pip).toFixed(1)
  return (
    <div className={`fx-card fx-pad fx-order ${s.side}`}>
      <h2>{title} <span className="fx-badge">{s.withBias == null ? 'Mixed signals' : s.withBias ? 'With bias' : 'Counter-trend'}</span></h2>
      <div className="fx-table"><table>
        <thead><tr><th>Level</th><th>Price</th><th>Pips</th><th>R</th><th>Chance</th></tr></thead>
        <tbody>
          <tr><td>Entry</td><td>{formatPrice(s.entry)}</td><td>–</td><td>–</td><td>{s.odds.fill}% fill</td></tr>
          <tr><td>SL</td><td>{formatPrice(s.sl)}</td><td>{pips(s.sl)}</td><td>1.0</td><td className="down">{s.odds.filled ? `${s.odds.sl}%` : 'n/a'}</td></tr>
          {s.tps.map((t, i) => (
            <tr key={i}><td>TP{i + 1}</td><td>{formatPrice(t)}</td><td>{pips(t)}</td><td>{s.rr[i].toFixed(1)}</td><td>{s.odds.filled ? <><span className="up">{s.odds.tp[i]}%</span> <small>needs {s.breakEven[i]}%</small></> : 'n/a'}</td></tr>
          ))}
        </tbody>
      </table></div>
      <p className="fx-status">Based on: {s.why.join(', ')}. "Needs" is the break-even win rate for that target before costs. {s.odds.open}% of filled trades reach neither SL nor TP1 in time.</p>
    </div>
  )
}
