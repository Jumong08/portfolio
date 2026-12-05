# John Mikhail Arazo — Portfolio

React + Vite + Framer Motion.

## Run
    npm install
    npm run dev

## Profile picture
Save your photo as `public/profile.jpg` (square image works best). Until then, your initials are shown.

## Edit content
All text (skills, experience, contact) lives in `src/data.js`.

## Build for hosting (Netlify, Vercel, GitHub Pages…)
    npm run build   # output in dist/

## Tools
- **PDF Editor** (`#/tools/pdf-editor`, under **Tools** in the nav): edit existing text, add text, images and a drawn, typed or uploaded (PNG/JPG) signature, then download the PDF. Add more tools to the `tools` list in `src/tools/tools.js`. Runs fully in the browser with pdf.js (rendering) and pdf-lib (saving); code is in `src/tools/pdf/` and is lazy-loaded so it doesn't slow the portfolio down.

- **Forex Chart Analyzer** (`#/tools/forex-analyzer`): reads candles from a chart screenshot and reports bias, levels, buy/sell limits and simulated TP/SL odds, plus a strategy library. Code is in `src/tools/forex/`. The image stays in the browser; tesseract.js downloads its OCR engine from a CDN on first use. Educational only.
- **Image Compressor** (`#/tools/image-compressor`): batch compress, resize and convert images (JPG, WebP, AVIF, PNG) with a before/after compare and ZIP download. Code is in `src/tools/image/`.
- **QR Code Generator** (`#/tools/qr-generator`): links, text, Wi-Fi, email, phone, SMS and vCard codes with custom colours, shapes and a logo; PNG or SVG download. Uses the `qrcode` package; code is in `src/tools/qr/`.
- **Invoice & Quotation Generator** (`#/tools/invoice-generator`): form with live preview, tax, discount and shipping, logo and accent colour, PDF via pdf-lib. The draft is kept in localStorage. Code is in `src/tools/invoice/`.
