/**
 * One neutral document description used by every studio: the AI (or a converter) fills it, the server turns it into
 * a real .docx, .xlsx, .pptx or .pdf file. Validated at every boundary; nothing in it is executed.
 */
import { z } from 'zod';
import { FONT_NAME } from './look';

export const DOC_FORMATS = ['docx', 'xlsx', 'pptx', 'pdf'] as const;
export type DocFormat = (typeof DOC_FORMATS)[number];
export const DOC_MIME: Record<DocFormat, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pdf: 'application/pdf',
};

const Text = (n: number) => z.string().max(n);
export const DocBlockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('heading'), text: Text(200).min(1), level: z.number().int().min(1).max(3).default(1) }).strict(),
  z.object({ type: z.literal('paragraph'), text: Text(4000).min(1) }).strict(),
  z.object({ type: z.literal('bullets'), items: z.array(Text(600).min(1)).min(1).max(60), ordered: z.boolean().default(false) }).strict(),
  z.object({ type: z.literal('table'), name: Text(60).default('Table'), header: z.array(Text(200)).max(30).default([]), rows: z.array(z.array(Text(500)).max(30)).max(2000) }).strict(),
  /** starts a new slide in a presentation, a new page in a PDF / Word file */
  z.object({ type: z.literal('break') }).strict(),
]);
export type DocBlock = z.infer<typeof DocBlockSchema>;

/** Kinds of document the Creation Studio writes; the kind changes how the first page is laid out (a letter has a
 *  subject line, a resume a centred name). */
export const DOC_KINDS = ['report', 'proposal', 'letter', 'project', 'meeting', 'notes', 'resume', 'general'] as const;
export type DocKind = (typeof DOC_KINDS)[number];
/** Optional page styling for Word and PDF (older callers leave it out and get the plain look). */
export const DocStyleSchema = z.object({
  kind: z.enum(DOC_KINDS).default('general'),
  font: z.enum(['sans', 'serif']).default('sans'),
  accent: z.string().regex(/^[0-9A-Fa-f]{6}$/).default('1E40AF'),
  /** any font by name, and the colours of the text and the paper */
  face: z.string().regex(FONT_NAME).optional(), ink: z.string().regex(/^[0-9A-Fa-f]{6}$/).optional(), paper: z.string().regex(/^[0-9A-Fa-f]{6}$/).optional(),
  header: Text(120).default(''),
  footer: Text(120).default(''),
  pageNumbers: z.boolean().default(true),
  /** wide pages (tables with many columns), in PDFs */
  landscape: z.boolean().optional(),
  author: Text(80).default(''),
  date: Text(40).default(''),
}).strict();
export type DocStyle = z.infer<typeof DocStyleSchema>;

export const DocSpecSchema = z.object({
  title: Text(200).min(1),
  subtitle: Text(300).default(''),
  blocks: z.array(DocBlockSchema).max(400),
  style: DocStyleSchema.optional(),
}).strict();
export type DocSpec = z.infer<typeof DocSpecSchema>;

export const CreateFileRequestSchema = z.object({ format: z.enum(DOC_FORMATS), doc: DocSpecSchema }).strict();

/** A safe download name from a title. */
export const fileNameFor = (title: string, f: DocFormat) => `${(title.normalize('NFKD').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'NEXUS document')}.${f}`;

/** Plain-text sections + tables (an extracted file) → a DocSpec, so any readable file can be converted. */
export function specFromExtracted(name: string, text: string, tables: { name: string; rows: string[][] }[]): DocSpec {
  const blocks: DocBlock[] = [];
  const isTableText = tables.length > 0 && !/--- (Page|Slide) /.test(text) && text.trim().startsWith('## ');
  if (!isTableText) {
    for (const chunk of text.split(/\n{2,}/).map((c) => c.trim()).filter(Boolean).slice(0, 300)) {
      const m = /^--- (Page|Slide) (\d+) ---\n?([\s\S]*)$/.exec(chunk);
      if (m) { if (blocks.length) blocks.push({ type: 'break' }); blocks.push({ type: 'heading', text: `${m[1]} ${m[2]}`, level: 2 }); if (m[3].trim()) blocks.push({ type: 'paragraph', text: m[3].trim().slice(0, 4000) }); continue; }
      const lines = chunk.split('\n');
      if (lines.length > 1 && lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) blocks.push({ type: 'bullets', items: lines.slice(0, 60).map((l) => l.replace(/^\s*([-*•]|\d+[.)])\s+/, '').slice(0, 600) || '-'), ordered: /^\s*\d/.test(lines[0]) });
      else blocks.push({ type: 'paragraph', text: chunk.slice(0, 4000) });
    }
  }
  for (const t of tables.slice(0, 20)) {
    const [header = [], ...rows] = t.rows;
    blocks.push({ type: 'table', name: t.name.slice(0, 60) || 'Table', header: header.slice(0, 30), rows: rows.slice(0, 2000).map((r) => r.slice(0, 30)) });
  }
  return { title: name.replace(/\.[a-z0-9]+$/i, '').slice(0, 200) || 'Document', subtitle: '', blocks: blocks.slice(0, 400) };
}
