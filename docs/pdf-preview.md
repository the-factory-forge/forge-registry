# PDF preview

Install `@forge/pdf-preview` for a local PDF reader with continuous page scrolling, page navigation, zoom,
loading and error feedback. It uses PDF.js rather than the browser's native PDF
plugin, including when Chromium is configured to download PDFs automatically.
Accounting's PDF companion generates commercial documents and its existing
Preview action opens them in a new browser tab. This reader displays existing
bytes inside an application; it does not replace that generator or require
installing Accounting.

```tsx
import { PdfPreview } from "@/components/pdf-preview";

<PdfPreview content={base64Pdf} title="Invoice preview" />;
```

Pass the base64 PDF bytes already authorized by the host. Offer a download of
those same bytes beside the reader. Source selection, downloads, authorization,
filenames and document validation remain in the host. The reader changes no PDF.
`labels` accepts translations of its default English control and feedback text.
The page counter follows scrolling; its arrows scroll to the adjacent page.
Only nearby pages keep a rendered canvas, so reading a long document does not
retain a full-size bitmap for every page. The scroll region supports normal
keyboard scrolling as well as touch and mouse input.

Use `className` for the reader and `viewportClassName` for its scroll region.
For example, a host-owned document dialog can fill its available height with
`className="flex min-h-0 flex-1 flex-col"` and
`viewportClassName="min-h-0 max-h-none flex-1"`. Dialogs, triggers, close controls
and their focus management stay in the host's existing dialog component.

The consumer's bundler must support the Vite `?url` worker asset import. PDF.js
ships with the item; the worker is served locally. Preserve `worker-src 'self'`
and the host's existing worker policy. No external document service, blob fetch,
iframe permission or `object-src` relaxation is required. WASM is disabled, so
unusual documents requiring optional PDF.js codecs need separate acceptance.

`tests/pdf-preview.browser.mjs` covers native-viewer-disabled Chromium, restrictive
CSP, continuous scrolling, navigation, zoom, narrow/light/dark layouts and an invalid document. Customer
PDFs and the production/browser policy still require consumer verification.
