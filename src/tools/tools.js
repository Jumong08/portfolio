import { lazy } from 'react'

// Each entry appears in the Tools menu and becomes a route. Pages load on demand.
export const tools = [
  { href: '#/tools/pdf-editor', label: 'PDF Editor', desc: 'Edit text, add images and sign PDFs', Page: lazy(() => import('../pages/PdfEditorPage.jsx')) },
  { href: '#/tools/forex-analyzer', label: 'Forex Chart Analyzer', desc: 'Read a chart image for levels and setups', Page: lazy(() => import('../pages/ForexAnalyzerPage.jsx')) },
]
