import { useState } from 'react'
import ForexAnalyzer from '../tools/forex/ForexAnalyzer.jsx'
import { knowledge } from '../tools/forex/knowledge.js'
import '../tools/tool-page.css'
import '../tools/forex/forex.css'

const features = ['Chart image analysis', 'Buy and sell limits', 'TP / SL percentages', 'Strategy library', 'Private: your image stays in your browser']

export default function ForexAnalyzerPage() {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const groups = knowledge
    .map((g) => ({ ...g, items: g.items.filter((i) => !q || `${g.title} ${i.name} ${i.text}`.toLowerCase().includes(q)) }))
    .filter((g) => g.items.length)

  return (
    <section className="tool-page">
      <div className="container-wide">
        <div className="tool-head">
          <a href="#home" className="tool-back">← Back to portfolio</a>
          <span className="eyebrow" style={{ display: 'block' }}>Free tool</span>
          <h1 className="section-title">Forex Chart Analyzer</h1>
          <p className="tool-lead">
            Upload a candlestick chart to get a summary, key levels, and possible limit entries with TP and SL estimates.
          </p>
          <ul className="tool-features">{features.map((f) => <li key={f} className="tag">{f}</li>)}</ul>
        </div>
        <p className="fx-note"><b>For education only, not financial advice.</b> Results come from fixed rules applied to one image. They cannot see news, spread or other timeframes, and they can be wrong. Forex trading can lose more than you expect.</p>
        <ForexAnalyzer />
        <div className="fx-library">
          <h2>Strategy library</h2>
          <input className="fx-input fx-search" type="search" aria-label="Search the strategy library" placeholder="Search strategies and concepts" value={query} onChange={(e) => setQuery(e.target.value)} />
          {groups.map((g) => (
            <details key={g.title + (q ? 'q' : '')} className="fx-card fx-pad" open={q ? true : undefined}>
              <summary>{g.title} ({g.items.length})</summary>
              <div className="fx-topics">
                {g.items.map((i) => (
                  <div key={i.name}>
                    <h3>{i.name} {i.auto && <span className="fx-badge">Used in analysis</span>}</h3>
                    <p>{i.text}</p>
                  </div>
                ))}
              </div>
            </details>
          ))}
          {!groups.length && <p className="fx-status">Nothing matches that search.</p>}
        </div>
      </div>
    </section>
  )
}
