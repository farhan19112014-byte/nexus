/**
 * Creation Studio — a validated Deck → a real .pptx (editable text, shapes, tables and native charts) or a vector
 * .pdf, both drawn from the same layout primitives the browser previews (shared/deckLayout.ts).
 * Built in memory and returned as bytes; nothing is stored on the server.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { artPng } from './art';
import type { Gradient, Shadow } from '../../shared/deckLayout';
import type { Deck } from '../../shared/deck';
import { themeFor, slideTexts } from '../../shared/deck';
import { expandChart, layoutSlide, SLIDE_H, SLIDE_W, type Prim } from '../../shared/deckLayout';
import { fontInfo } from '../../shared/look';
import { freeFonts } from '../../shared/free';
import { devanagariFonts, fontFiles, fallbackChar, loadFontkit, needsUnicodeFont } from './fonts';

/* ------------------------------------------------------------------ PowerPoint */
export async function deckToPptx(deck: Deck): Promise<Buffer> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const p = new PptxGenJS();
  p.layout = 'LAYOUT_WIDE'; p.title = deck.title; p.author = 'NEXUS Creation Studio'; p.company = 'NEXUS';
  if (deck.subtitle) p.subject = deck.subtitle;
  const th = themeFor(deck.theme, deck.accent, deck.look);
  const face = (f: 'head' | 'body') => (f === 'head' ? th.headFont : th.bodyFont);
  deck.slides.forEach((s, i) => {
    const L = layoutSlide(s, deck, i + 1, deck.slides.length);
    const sl = p.addSlide(); sl.background = { color: L.bg };
    for (const q of L.prims) addPrim(p, sl, q, face);
    if (s.notes) sl.addNotes(s.notes);
  });
  return stripZipFolders(Buffer.from(await p.write({ outputType: 'nodebuffer' }) as ArrayBuffer));
}

/** pptxgenjs has no gradients: such shapes carry theirs in their name, and it is written into the file here */
const gradName = (g: Gradient) => `Shape nxg_${g.a}_${g.b}_${g.ball ? 'ball' : Math.round((((g.ang ?? 0) % 360) + 360) % 360)}`;
function gradients(xml: string): string {
  return xml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?name="Shape nxg_[\s\S]*?<\/p:sp>/g, (sp) => {
    const m = /name="Shape nxg_([0-9A-F]{6})_([0-9A-F]{6})_(ball|\d+)"/.exec(sp); if (!m) return sp; const mid = /<a:solidFill><a:srgbClr val="([0-9A-Fa-f]{6})"/.exec(sp)?.[1] ?? m[1];
    const stop = (pos: number, c: string) => `<a:gs pos="${pos}"><a:srgbClr val="${c}"/></a:gs>`;
    const fill = `<a:gradFill rotWithShape="1"><a:gsLst>${stop(0, m[1])}${m[3] === 'ball' ? stop(42000, mid) : ''}${stop(100000, m[2])}</a:gsLst>${m[3] === 'ball' ? '<a:path path="circle"><a:fillToRect l="34000" t="28000" r="66000" b="72000"/></a:path>' : `<a:lin ang="${Number(m[3]) * 60000}" scaled="0"/>`}</a:gradFill>`;
    return sp.replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/, fill).replace(m[0], 'name="Shape"');
  });
}
/** pptxgenjs writes folder entries into the zip; some cloud viewers refuse such files, so they are removed */
function stripZipFolders(buf: Buffer): Buffer {
  const files = unzipSync(new Uint8Array(buf));
  for (const k of Object.keys(files)) if (k.endsWith('/')) delete files[k];
  for (const k of Object.keys(files)) if (/^ppt\/slides\/slide\d+\.xml$/.test(k)) { const x = strFromU8(files[k]); if (x.includes('Shape nxg_')) files[k] = strToU8(gradients(x)); }
  return Buffer.from(zipSync(files, { level: 6 }));
}

/** scales an SVG path's coordinates, leaving arc rotation and flags alone */
export function scalePath(d: string, k: number): string {
  const tok = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: string[] = []; let cmd = ''; let i = 0;
  while (i < tok.length) {
    const t = tok[i];
    if (/[a-zA-Z]/.test(t)) { cmd = t.toUpperCase(); out.push(t); i++; continue; }
    if (cmd === 'A') { const [rx, ry, rot, la, sw, x, y] = tok.slice(i, i + 7); out.push(String(+rx * k), String(+ry * k), rot, la, sw, String(+x * k), String(+y * k)); i += 7; continue; }
    out.push(String(+t * k)); i++;
  }
  return out.join(' ');
}

type Pres = InstanceType<typeof import('pptxgenjs').default>;
type PSlide = ReturnType<Pres['addSlide']>;
const deep = (q: { g?: Gradient; sh?: Shadow }) => ({ ...(q.g ? { objectName: gradName(q.g) } : {}), ...(q.sh ? { shadow: { type: 'outer' as const, color: q.sh.c, opacity: q.sh.o, blur: Math.min(100, q.sh.blur * 72), offset: Math.max(0.5, q.sh.dy * 72), angle: 90 } } : {}) });
function addPrim(p: Pres, sl: PSlide, q: Prim, face: (f: 'head' | 'body') => string) {
  switch (q.k) {
    case 'rect':
      sl.addShape(q.r ? p.ShapeType.roundRect : p.ShapeType.rect, { x: q.x, y: q.y, w: q.w, h: q.h, ...deep(q), ...(q.r ? { rectRadius: q.r } : {}), fill: q.fill ? { color: q.fill, ...(q.o !== undefined ? { transparency: Math.round((1 - q.o) * 100) } : {}) } : { type: 'none' } as never, line: q.line ? { color: q.line, width: q.lineW ?? 1 } : { type: 'none' } as never });
      return;
    case 'ellipse':
      sl.addShape(p.ShapeType.ellipse, { x: q.x, y: q.y, w: q.w, h: q.h, ...deep(q), fill: q.fill ? { color: q.fill, ...(q.o !== undefined ? { transparency: Math.round((1 - q.o) * 100) } : {}) } : { type: 'none' } as never, line: q.line ? { color: q.line, width: q.lineW ?? 1 } : { type: 'none' } as never });
      return;
    case 'line':
      sl.addShape(p.ShapeType.line, { x: Math.min(q.x1, q.x2), y: Math.min(q.y1, q.y2), w: Math.abs(q.x2 - q.x1), h: Math.abs(q.y2 - q.y1), flipH: q.x2 < q.x1, flipV: q.y2 < q.y1, line: { color: q.color, width: q.w, ...(q.arrow ? { endArrowType: 'triangle' } : {}), ...(q.dash ? { dashType: 'dash' } : {}) } });
      return;
    case 'text': {
      const common = { x: q.x, y: q.y, w: q.w, h: q.h, fontFace: q.face ?? face(q.font), fontSize: q.size, color: q.color, bold: !!q.bold, italic: !!q.italic, align: q.align ?? 'left', valign: q.valign ?? 'top', margin: 0, isTextBox: true } as const;
      if (q.items) {
        const runs = q.items.map((t, k) => ({ text: t, options: { bullet: q.bullet === 'num' ? { type: 'number' as const } : q.bullet === 'check' ? { code: '2713' } : { code: '25CF' }, breakLine: k < q.items!.length - 1, paraSpaceAfter: q.gap ?? 6 } }));
        sl.addText(runs, common);
      } else sl.addText(q.text, common);
      return;
    }
    case 'art': { const b = artPng(q); if (b) sl.addImage({ data: `image/png;base64,${b.toString('base64')}`, x: q.x, y: q.y, w: q.w, h: q.h, altText: `3D picture: ${q.name}` }); return; }
    case 'image':
      sl.addImage({ data: q.data.replace(/^data:/, ''), x: q.x, y: q.y, w: q.w, h: q.h, sizing: { type: 'cover', w: q.w, h: q.h } });
      return;
    case 'table': {
      const rows = q.rows.map((r, ri) => r.map((t) => ({ text: t, options: ri === 0 ? { bold: true, color: q.headColor, fill: { color: q.headFill } } : { color: q.color, fill: { color: ri % 2 === 0 ? q.stripe : q.base } } })));
      sl.addTable(rows, { x: q.x, y: q.y, w: q.w, colW: q.colW, rowH: q.rowH, fontFace: face('body'), fontSize: q.size, valign: 'middle', margin: [0.04, 0.1, 0.04, 0.1], border: { type: 'solid', pt: 0.75, color: q.line }, autoPage: false });
      return;
    }
    case 'chart': {
      const pie = q.type === 'pie' || q.type === 'doughnut';
      const type = q.type === 'line' ? p.ChartType.line : q.type === 'pie' ? p.ChartType.pie : q.type === 'doughnut' ? p.ChartType.doughnut : q.depth ? p.ChartType.bar3d : p.ChartType.bar;
      const data = q.series.map((s) => ({ name: s.name, labels: q.labels, values: s.values }));
      sl.addChart(type, data, {
        x: q.x, y: q.y, w: q.w, h: q.h, ...(type === p.ChartType.bar || type === p.ChartType.bar3d ? { barDir: q.type === 'bar' ? 'bar' : 'col', barGapWidthPct: 60 } : {}), ...(type === p.ChartType.bar3d ? { v3DRotX: 12, v3DRotY: 14, v3DRAngAx: true, bar3DShape: 'box' } : {}),
        chartColors: pie ? q.labels.map((_, i) => q.colors[i % q.colors.length]) : q.colors.slice(0, Math.max(1, q.series.length)),
        showLegend: pie || q.series.length > 1, legendPos: pie ? 'r' : 't', legendFontFace: face('body'), legendFontSize: 11, legendColor: q.text,
        catAxisLabelColor: q.text, valAxisLabelColor: q.text, catAxisLabelFontFace: face('body'), valAxisLabelFontFace: face('body'), catAxisLabelFontSize: 11, valAxisLabelFontSize: 10,
        valGridLine: { color: q.grid, size: 0.75 }, catGridLine: { style: 'none' },
        ...(pie ? { showPercent: true, showValue: false, dataLabelColor: 'FFFFFF', dataLabelFontSize: 11 } : {}),
        ...(q.type === 'line' ? { lineSize: 2.5, lineDataSymbolSize: 7 } : {}),
        ...(q.unit && !pie ? { valAxisTitle: q.unit, showValAxisTitle: true, valAxisTitleColor: q.text, valAxisTitleFontSize: 10 } : {}),
      });
      return;
    }
    case 'path': {   // a shape with straight edges (PowerPoint draws the pie charts itself)
      if (/[AaCcQq]/.test(q.d)) return; const pts = [...q.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]); const xs = pts.map((v) => v[0]), ys = pts.map((v) => v[1]), x = Math.min(...xs), y = Math.min(...ys);
      sl.addShape('custGeom' as never, { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, fill: { color: q.fill }, line: q.line ? { color: q.line, width: q.lineW ?? 1 } : { type: 'none' } as never, points: [...pts.map((v, i) => ({ x: v[0] - x, y: v[1] - y, ...(i ? {} : { moveTo: true }) })), { close: true }] } as never); return;
    }
  }
}

/* ------------------------------------------------------------------ PDF */
export async function deckToPdf(deck: Deck): Promise<Buffer> {
  const pdf = await import('pdf-lib');
  const { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, rectangle, clip, endPath, LineCapStyle, LineJoinStyle, moveTo, lineTo, appendBezierCurve, closePath, setLineJoin, PDFOperator, PDFName, PDFDict } = pdf;
  const doc = await PDFDocument.create(); doc.setTitle(deck.title); doc.setCreator('NEXUS Creation Studio'); doc.setProducer('NEXUS');
  const th = themeFor(deck.theme, deck.accent, deck.look);
  const texts = [deck.title, ...deck.slides.flatMap(slideTexts)]; const uni = needsUnicodeFont(texts);
  type F = import('pdf-lib').PDFFont; type Three = [F, F, F];
  /** the characters an embedded font has (the standard PDF fonts have Latin only) */
  const has = new Map<F, Set<number>>(); const F3 = StandardFonts; let kit = false;
  const STD = { sans: [F3.Helvetica, F3.HelveticaBold, F3.HelveticaOblique], serif: [F3.TimesRoman, F3.TimesRomanBold, F3.TimesRomanItalic], mono: [F3.Courier, F3.CourierBold, F3.CourierOblique] };
  const embed = async (f: { regular: Uint8Array; bold: Uint8Array }): Promise<Three> => {
    if (!kit) { doc.registerFontkit(await loadFontkit()); kit = true; }
    const r = await doc.embedFont(f.regular, { subset: true }), b = f.bold === f.regular ? r : await doc.embedFont(f.bold, { subset: true });
    for (const x of [r, b]) if (!has.has(x)) has.set(x, new Set(x.getCharacterSet())); return [r, b, r];
  };
  const letters = uni ? [...new Set(Array.from(texts.join('')).filter((ch) => /[\u0900-\u097F]/.test(ch)))] : [];
  const made = new Map<string, Promise<Three>>(); let hindi: Promise<Three> | null = null;
  /** regular, bold and italic of a font: one every reader has, or a font embedded in the file. Hindi needs a font with its letters. */
  const family = (id: string): Promise<Three> => {
    const hit = made.get(id); if (hit) return hit;
    const p = (async (): Promise<Three> => {
      const info = fontInfo(id);
      if (!info.pdf) { const f = await fontFiles(id, { allScripts: uni }); if (f) { const t = await embed(f); const set = has.get(t[0])!; if (letters.every((ch) => set.has(ch.codePointAt(0)!))) return t; } }
      if (uni) { const d = devanagariFonts(); if (d) return (hindi ??= embed(d)); }
      const s3 = STD[info.pdf ?? 'sans']; return [await doc.embedFont(s3[0]), await doc.embedFont(s3[1]), await doc.embedFont(s3[2])];
    })();
    made.set(id, p); return p;
  };
  const headId = th.serif ? 'Times New Roman' : th.headFont, h3 = await family(headId), b3 = await family(th.bodyFont);
  const faces = new Map<string, Three>(); for (const s of deck.slides) if (s.free) for (const f of freeFonts(s.free)) if (!faces.has(f)) faces.set(f, await family(f));
  const pick = (q: { font: 'head' | 'body'; face?: string; bold?: boolean; italic?: boolean }) => { const t = (q.face && faces.get(q.face)) || (q.font === 'head' ? h3 : b3); return q.bold ? t[1] : q.italic ? t[2] : t[0]; };
  const fonts = { body: b3[0], bodyB: b3[1] };
  const safe = (s: string, f: F) => { const set = has.get(f); return set
    ? Array.from(s.normalize('NFC')).map((ch) => (ch === '\n' || set.has(ch.codePointAt(0)!) ? ch : fallbackChar(ch))).join('')
    : s.normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7E\xA0-\xFF\n]/gu, fallbackChar); };
  const W = SLIDE_W * 72, H = SLIDE_H * 72, P = (v: number) => v * 72;
  const col = (h: string) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
  const images = new Map<string, import('pdf-lib').PDFImage>();
  const imageFor = async (data: string) => {
    const hit = images.get(data); if (hit) return hit;
    const bytes = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    const img = data.startsWith('data:image/png') ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    images.set(data, img); return img;
  };
  const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
    r = Math.min(r, w / 2, h / 2);
    return r <= 0 ? `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z` : `M ${x + r} ${y} H ${x + w - r} A ${r} ${r} 0 0 1 ${x + w} ${y + r} V ${y + h - r} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} H ${x + r} A ${r} ${r} 0 0 1 ${x} ${y + h - r} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`;
  };
  type Page = import('pdf-lib').PDFPage; let shades = 0; const unit = (h: string) => [0, 2, 4].map((o) => parseInt(h.slice(o, o + 2), 16) / 255);
  /** the outline of a rounded box (or an oval) in page units, y upwards */
  const outline = (x: number, y: number, w: number, h: number, rx: number, ry: number) => {
    const k = 0.5523; rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
    if (rx <= 0) return [rectangle(x, y, w, h)];
    const c = (a: number, b: number, d: number, e: number, f: number, g: number) => appendBezierCurve(a, b, d, e, f, g); const X = x + w, Y = y + h;
    return [moveTo(x + rx, y), lineTo(X - rx, y), c(X - rx + k * rx, y, X, y + ry - k * ry, X, y + ry), lineTo(X, Y - ry), c(X, Y - ry + k * ry, X - rx + k * rx, Y, X - rx, Y), lineTo(x + rx, Y), c(x + rx - k * rx, Y, x, Y - ry + k * ry, x, Y - ry), lineTo(x, y + ry), c(x, y + ry - k * ry, x + rx - k * rx, y, x + rx, y), closePath()];
  };
  /** a real PDF gradient inside a box or an oval */
  const gradient = (page: Page, q: { x: number; y: number; w: number; h: number; fill?: string }, g: Gradient, rx: number, ry: number) => {
    const x = P(q.x), w = P(q.w), h = P(q.h), y = H - P(q.y) - h; const part = (a: string, b: string) => ({ FunctionType: 2, Domain: [0, 1], C0: unit(a), C1: unit(b), N: 1 });
    let shade: Record<string, unknown>;
    if (g.ball) shade = { ShadingType: 3, Coords: [x + w * 0.34, y + h * 0.72, 0, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.55], Function: { FunctionType: 3, Domain: [0, 1], Functions: [part(g.a, q.fill ?? g.a), part(q.fill ?? g.b, g.b)], Bounds: [0.45], Encode: [0, 1, 0, 1] } };
    else { const a = ((g.ang ?? 0) * Math.PI) / 180, dx = Math.cos(a), dy = -Math.sin(a), l = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = x + w / 2, cy = y + h / 2; shade = { ShadingType: 2, Coords: [cx - dx * l, cy - dy * l, cx + dx * l, cy + dy * l], Function: part(g.a, g.b) }; }
    const name = `NXS${++shades}`; const res = page.node.normalizedEntries().Resources; let all = res.lookupMaybe(PDFName.of('Shading'), PDFDict); if (!all) { all = doc.context.obj({}); res.set(PDFName.of('Shading'), all); }
    all.set(PDFName.of(name), doc.context.obj({ ...shade, ColorSpace: 'DeviceRGB', Extend: [true, true] } as never));
    page.pushOperators(pushGraphicsState(), ...outline(x, y, w, h, rx, ry), clip(), endPath(), PDFOperator.of('sh' as never, [PDFName.of(name)]), popGraphicsState());
  };
  /** a soft shadow: many faint boxes, each a little larger */
  const shadow = (page: Page, q: { x: number; y: number; w: number; h: number }, s: Shadow, r: number, oval: boolean) => {
    const N = 9; for (let i = N; i > 0; i--) { const e = P(s.blur) * (i / N - 0.45), x = P(q.x) - e, y = P(q.y + s.dy) - e, w = P(q.w) + 2 * e, h = P(q.h) + 2 * e; if (w <= 0 || h <= 0) continue; page.drawSvgPath(roundRect(x, y, w, h, oval ? Math.min(w, h) / 2 : Math.max(0, r + e)), { x: 0, y: H, color: col(s.c), opacity: s.o / N * 1.35 }); }
  };
  const wrap = (text: string, f: F, size: number, width: number) => {
    const out: string[] = [];
    for (const para of safe(text, f).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const t = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(t, size) <= width) { line = t; continue; }
        if (line) out.push(line);
        let w = word; while (f.widthOfTextAtSize(w, size) > width && w.length > 1) { let k = w.length; while (k > 1 && f.widthOfTextAtSize(w.slice(0, k), size) > width) k--; out.push(w.slice(0, k)); w = w.slice(k); }
        line = w;
      }
      out.push(line);
    }
    return out;
  };

  for (const [si, s] of deck.slides.entries()) {
    const L = layoutSlide(s, deck, si + 1, deck.slides.length);
    const page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: col(L.bg) });
    const draw = async (q: Prim): Promise<void> => {
      switch (q.k) {
        case 'rect':
          if (q.sh) shadow(page, q, q.sh, P(q.r ?? 0), false);
          if (q.g) { gradient(page, q, q.g, P(q.r ?? 0), P(q.r ?? 0)); if (!q.line) return; }
          page.drawSvgPath(roundRect(P(q.x), P(q.y), P(q.w), P(q.h), P(q.r ?? 0)), { x: 0, y: H, ...(q.fill && !q.g ? { color: col(q.fill) } : {}), ...(q.line ? { borderColor: col(q.line), borderWidth: q.lineW ?? 1 } : {}), ...(q.o !== undefined ? { opacity: q.o, borderOpacity: q.o } : {}) });
          return;
        case 'art': { const b = artPng(q); if (!b) return; const id = `art:${q.name}:${q.a}:${q.b}:${q.c}`; const img = images.get(id) ?? await doc.embedPng(b); images.set(id, img); page.drawImage(img, { x: P(q.x), y: H - P(q.y) - P(q.h), width: P(q.w), height: P(q.h) }); return; }
        case 'ellipse': {
          if (q.sh) shadow(page, q, q.sh, 0, true);
          if (q.g) { gradient(page, q, q.g, P(q.w) / 2, P(q.h) / 2); if (!q.line) return; }
          const rx = P(q.w) / 2, ry = P(q.h) / 2, cx = P(q.x) + rx, cy = P(q.y) + ry;
          page.drawSvgPath(`M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`, { x: 0, y: H, ...(q.fill && !q.g ? { color: col(q.fill) } : {}), ...(q.line ? { borderColor: col(q.line), borderWidth: q.lineW ?? 1 } : {}), ...(q.o !== undefined ? { opacity: q.o, borderOpacity: q.o } : {}) });
          return;
        }
        case 'line': {
          page.drawLine({ start: { x: P(q.x1), y: H - P(q.y1) }, end: { x: P(q.x2), y: H - P(q.y2) }, thickness: q.w, color: col(q.color), lineCap: LineCapStyle.Round, ...(q.dash ? { dashArray: [4, 3] } : {}) });
          if (q.arrow) {
            const a = Math.atan2(q.y2 - q.y1, q.x2 - q.x1), s2 = 7 + q.w * 1.5, x = P(q.x2), y = P(q.y2);
            page.drawSvgPath(`M ${x} ${y} L ${x - s2 * Math.cos(a - 0.45)} ${y - s2 * Math.sin(a - 0.45)} L ${x - s2 * Math.cos(a + 0.45)} ${y - s2 * Math.sin(a + 0.45)} Z`, { x: 0, y: H, color: col(q.color) });
          }
          return;
        }
        case 'path':
          if (q.line) page.pushOperators(setLineJoin(LineJoinStyle.Round));
          page.drawSvgPath(scalePath(q.d, 72), { x: 0, y: H, color: col(q.fill), ...(q.line ? { borderColor: col(q.line), borderWidth: q.lineW ?? 1 } : {}) });
          return;
        case 'image': {
          const img = await imageFor(q.data);
          const sc = Math.max(P(q.w) / img.width, P(q.h) / img.height), iw = img.width * sc, ih = img.height * sc;
          const bx = P(q.x), by = H - P(q.y) - P(q.h);
          page.pushOperators(pushGraphicsState(), rectangle(bx, by, P(q.w), P(q.h)), clip(), endPath());
          page.drawImage(img, { x: bx + (P(q.w) - iw) / 2, y: by + (P(q.h) - ih) / 2, width: iw, height: ih });
          page.pushOperators(popGraphicsState());
          return;
        }
        case 'text': {
          const f = pick(q);
          const items = q.items ?? [q.text]; const indent = q.items ? 22 : 0;
          // fit with the real font metrics: shrink, then drop overflowing lines (never draw outside the box)
          let size = q.size, blocks: string[][] = [];
          const measure = () => { blocks = items.map((t) => wrap(t, f, size, P(q.w) - indent)); return blocks.reduce((n, b) => n + b.length, 0) * size * 1.2 + (items.length - 1) * (q.gap ?? 0); };
          while (measure() > P(q.h) + 1 && size > 8) size -= 0.5;
          const total = Math.min(measure(), P(q.h));
          let y = H - P(q.y) - (q.valign === 'middle' ? (P(q.h) - total) / 2 : q.valign === 'bottom' ? P(q.h) - total : 0);
          const floor = H - P(q.y) - P(q.h) - 1.5;
          for (const [bi, lines] of blocks.entries()) {
            for (const [li, line] of lines.entries()) {
              if (y - size * 1.2 < floor) break;
              y -= size * 1.2;
              const lw = f.widthOfTextAtSize(line, size);
              const x = P(q.x) + indent + (q.align === 'center' ? (P(q.w) - indent - lw) / 2 : q.align === 'right' ? P(q.w) - indent - lw : 0);
              if (li === 0 && q.items) {
                const bc = col(q.bulletColor ?? q.color), by = y + size * 0.32;
                if (q.bullet === 'num') page.drawText(`${bi + 1}.`, { x: P(q.x), y: y + size * 0.22, size, font: fonts.bodyB, color: bc });
                else if (q.bullet === 'check') page.drawSvgPath(`M ${P(q.x) + 2} ${H - by} L ${P(q.x) + 6} ${H - by + 4} L ${P(q.x) + 13} ${H - by - 5}`, { x: 0, y: H, borderColor: bc, borderWidth: 2 });
                else page.drawCircle({ x: P(q.x) + 6, y: by, size: Math.max(2.2, size * 0.16), color: bc });
              }
              page.drawText(line, { x, y: y + size * 0.22, size, font: f, color: col(q.color) });
            }
            y -= q.gap ?? 0;
          }
          return;
        }
        case 'table': {
          const x0 = P(q.x); let y = H - P(q.y); const rh = P(q.rowH);
          for (const [ri, r] of q.rows.entries()) {
            const head = ri === 0;
            page.drawRectangle({ x: x0, y: y - rh, width: P(q.w), height: rh, color: col(head ? q.headFill : ri % 2 === 0 ? q.stripe : q.base), borderColor: col(q.line), borderWidth: 0.6 });
            let cx = x0;
            for (const [ci, t] of r.entries()) {
              const cw = P(q.colW[ci]); const f = head ? fonts.bodyB : fonts.body; let size = q.size;
              let lines = wrap(t, f, size, cw - 12); while (lines.length * size * 1.15 > rh - 4 && size > 7) { size -= 0.5; lines = wrap(t, f, size, cw - 12); }
              const maxL = Math.max(1, Math.floor((rh - 4) / (size * 1.15))); lines = lines.slice(0, maxL);
              let ty = y - (rh - lines.length * size * 1.15) / 2;
              for (const l of lines) { ty -= size * 1.15; page.drawText(l, { x: cx + 6, y: ty + size * 0.25, size, font: f, color: col(head ? q.headColor : q.color) }); }
              cx += cw;
            }
            y -= rh;
          }
          return;
        }
        case 'chart':
          for (const c of expandChart(q)) await draw(c);
          return;
      }
    };
    for (const q of L.prims) await draw(q);
  }
  return Buffer.from(await doc.save());
}
