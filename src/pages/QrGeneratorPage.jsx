import ToolLayout from './ToolLayout.jsx'
import QrGenerator from '../tools/qr/QrGenerator.jsx'
import '../tools/qr/qr.css'

export default function QrGeneratorPage() {
  return (
    <ToolLayout
      title="QR Code Generator"
      lead="Create QR codes for links, Wi-Fi, contacts, email, phone and SMS. Style the colours and shapes, add your logo, and download as PNG or SVG."
      features={['Link, Wi-Fi, vCard and more', 'Custom colours and shapes', 'Logo in the centre', 'PNG and SVG']}
    >
      <QrGenerator />
    </ToolLayout>
  )
}
