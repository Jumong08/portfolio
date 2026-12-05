import ToolLayout from './ToolLayout.jsx'
import ImageCompressor from '../tools/image/ImageCompressor.jsx'
import '../tools/image/image.css'

export default function ImageCompressorPage() {
  return (
    <ToolLayout
      title="Image Compressor"
      lead="Shrink, resize and convert images for the web. Compare before and after, then download one by one or all at once. Your images never leave your browser."
      features={['Batch compress', 'JPG, WebP, AVIF, PNG', 'Resize', 'Before / after compare', 'ZIP download']}
    >
      <ImageCompressor />
    </ToolLayout>
  )
}
