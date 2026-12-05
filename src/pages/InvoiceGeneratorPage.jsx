import ToolLayout from './ToolLayout.jsx'
import InvoiceGenerator from '../tools/invoice/InvoiceGenerator.jsx'
import '../tools/invoice/invoice.css'

export default function InvoiceGeneratorPage() {
  return (
    <ToolLayout
      title="Invoice & Quotation Generator"
      lead="Fill in the form and download a clean, professional PDF invoice or quotation. Your draft is saved in this browser so you can come back to it."
      features={['Invoice or quotation', 'Tax, discount and shipping', 'Your logo and colour', 'PDF download', 'Draft auto-saved']}
    >
      <InvoiceGenerator />
    </ToolLayout>
  )
}
