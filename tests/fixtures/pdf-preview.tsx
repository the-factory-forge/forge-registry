import { useState } from "react";
import { createRoot } from "react-dom/client";

import { PdfPreview } from "@/components/pdf-preview";

import "../../src/styles/globals.css";

// Small valid two-page PDF; no remote fixtures, server data or PDF generator dependency.
const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ...["Invoice preview", "Report second page"].map((text) => {
    const stream = `BT /F1 20 Tf 50 750 Td (${text}) Tj ET`;
    return `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  }),
];
let pdf = "%PDF-1.4\n";
const offsets = [0];
for (const [index, object] of objects.entries()) {
  offsets.push(pdf.length);
  pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
}
const xref = pdf.length;
pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
pdf += offsets
  .slice(1)
  .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
  .join("");
pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

function PreviewFixture() {
  const [content, setContent] = useState(btoa(pdf));
  return (
    <>
      <button type="button" onClick={() => setContent(btoa("invalid PDF"))}>
        Invalid document
      </button>
      <PdfPreview title="Document preview" content={content} />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<PreviewFixture />);
