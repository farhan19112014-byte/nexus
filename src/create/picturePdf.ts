/** One JPEG on one page: the smallest correct PDF, made in the browser (posters and other designs). Sizes in points. */
export function picturePdf(jpg: Uint8Array, pxW: number, pxH: number, w: number, h: number): Blob {
  const enc = new TextEncoder(); const parts: Uint8Array[] = []; let at = 0; const starts: number[] = []; const n = (v: number) => String(Math.round(v * 100) / 100);
  const add = (x: string | Uint8Array) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); at += b.length; };
  const obj = (body: string, data?: Uint8Array) => { starts.push(at); add(`${starts.length} 0 obj\n${body}\n`); if (data) { add('stream\n'); add(data); add('\nendstream\n'); } add('endobj\n'); };
  add('%PDF-1.4\n');
  obj('<< /Type /Catalog /Pages 2 0 R >>'); obj('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(w)} ${n(h)}] /Resources << /XObject << /P 4 0 R >> >> /Contents 5 0 R >>`);
  obj(`<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
  const draw = enc.encode(`q ${n(w)} 0 0 ${n(h)} 0 0 cm /P Do Q`); obj(`<< /Length ${draw.length} >>`, draw);
  const xref = at; add(`xref\n0 6\n0000000000 65535 f \n${starts.map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}
