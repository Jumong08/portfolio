import { lazy } from 'react'

// Each entry appears in the Tools menu and becomes a route. Pages load on demand.
export const tools = [
  { href: '#/tools/pdf-editor', label: 'PDF Editor', desc: 'Edit text, add images and sign PDFs', Page: lazy(() => import('../pages/PdfEditorPage.jsx')) },
  { href: '#/tools/image-compressor', label: 'Image Compressor', desc: 'Shrink, resize and convert images', Page: lazy(() => import('../pages/ImageCompressorPage.jsx')) },
  { href: '#/tools/qr-generator', label: 'QR Code Generator', desc: 'Links, Wi-Fi and contacts, with your logo', Page: lazy(() => import('../pages/QrGeneratorPage.jsx')) },
  { href: '#/tools/invoice-generator', label: 'Invoice & Quotation', desc: 'Create a professional PDF in minutes', Page: lazy(() => import('../pages/InvoiceGeneratorPage.jsx')) },
  { href: '#/tools/forex-analyzer', label: 'Forex Chart Analyzer', desc: 'Read a chart image for levels and setups', Page: lazy(() => import('../pages/ForexAnalyzerPage.jsx')) },
]
