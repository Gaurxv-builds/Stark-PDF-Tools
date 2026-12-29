# Stark PDF Tools — Gaurxv PDF Verse

Browser-based PDF utilities with an animated reactor dashboard and optional device-local SQLite vault. No server-side file processing or account required.

## Development
- Node.js 22 or later; `npm ci`
- `npm run build` generates the static `dist/` directory.
- `npm test` performs source syntax checks.
- `npm run dev` serves the built app on port 4173.
- Vercel: use the included configuration. Cloudflare Pages: build command `npm run build`, output `dist`.

## Scope and limitations
32 tools, including merge, page ranges, crop, flatten, OCR, conversion, compression and pipeline chaining. Save results to the vault only by clicking Save to vault; SQLite data resides in browser IndexedDB and is not encrypted. Clearing site data removes it. Keep independent backups. Browser storage has quota limits.
Raster conversions lose searchable text, vectors, links and signatures. Office conversions are approximate. Target compression is best-effort, not guaranteed. Password encryption/decryption, secure redaction and digital signing are not included. Password-protected PDFs may fail to open. Large files are limited by available browser memory. OCR uses English language data. Do not treat metadata editing as comprehensive sanitization.
All runtime libraries, OCR model and PDF assets are served with the app; documents are not sent to a processing server.
Architecture informed by [BentoPDF](https://github.com/alam00000/bentopdf) and [PDF.js](https://github.com/mozilla/pdf.js); app implementation is adapted from the supplied Gaurxv PDF Verse source. Third-party dependencies retain their own licenses.
