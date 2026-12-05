import '../tools/tool-page.css'

export default function ToolLayout({ title, lead, features = [], children }) {
  return (
    <section className="tool-page">
      <div className="container-wide">
        <div className="tool-head">
          <a href="#home" className="tool-back">← Back to portfolio</a>
          <span className="eyebrow" style={{ display: 'block' }}>Free tool</span>
          <h1 className="section-title">{title}</h1>
          <p className="tool-lead">{lead}</p>
          <ul className="tool-features">{features.map((f) => <li key={f} className="tag">{f}</li>)}</ul>
        </div>
        {children}
      </div>
    </section>
  )
}
