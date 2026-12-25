/**
 * Creation Studio — the document being written: sections (a heading and its blocks) that can be edited, reordered and
 * rewritten one at a time, plus the page style. It becomes a DocSpec (shared/docSpec.ts) for the Word and PDF files.
 * Section text is edited as light Markdown (## subheading, - bullet, 1. item, | table |) and converted both ways here.
 */
import { asEnglishAsk } from './hinglish';
import { z } from 'zod';
import { DOC_KINDS, DocBlockSchema, DocStyleSchema, type DocBlock, type DocKind, type DocSpec, type DocStyle } from './docSpec';

export { DOC_KINDS, type DocKind };
export const DOC_KIND_LABEL: Record<DocKind, string> = {
  report: 'Report', proposal: 'Proposal', letter: 'Letter', project: 'Project document', meeting: 'Meeting summary', notes: 'Notes', resume: 'Resume', general: 'Document',
};
/** what each kind is made of (shown to the model when it plans) */
export const DOC_KIND_GUIDE: Record<DocKind, string> = {
  report: 'Executive summary, background, findings (with tables where real data exists), analysis, recommendations, conclusion.',
  proposal: 'Summary, problem or opportunity, proposed solution, scope and deliverables, timeline, budget (only figures given by the user), team, next steps.',
  letter: 'A letter: salutation, 2–4 short body paragraphs, closing and signature. Sections have EMPTY headings (letters have no section titles). The title is the subject line.',
  project: 'Overview, goals, scope (in / out), requirements, architecture or approach, milestones, risks and mitigations, responsibilities.',
  meeting: 'Meeting details (date, attendees — only those given), agenda, discussion summary, decisions, action items as a table (action | owner | due), next meeting.',
  notes: 'Study or working notes: clear headings, short explanations, key terms, examples, a summary at the end.',
  resume: 'A resume: the title is the person\'s name, the subtitle their contact line. Sections such as Summary, Experience, Education, Skills, Projects, Achievements. Use ONLY facts given by the user; missing details become placeholders in square brackets like [Company name].',
  general: 'Sections that suit the request.',
};
export const LENGTHS = { short: [1, 3], medium: [3, 6], long: [6, 10] } as const;
export type DocLength = keyof typeof LENGTHS;

const S = (n: number) => z.string().max(n);
export const DocBriefSchema = z.object({
  prompt: z.string().trim().min(3).max(2000),
  kind: z.enum(DOC_KINDS).default('general'),
  length: z.enum(['short', 'medium', 'long']).default('medium'),
  tone: z.enum(['formal', 'neutral', 'friendly']).default('neutral'),
  audience: z.string().trim().max(120).default(''),
  /** facts the user gives: names, dates, figures, contact details, attendees… (used verbatim; never invented) */
  details: z.string().max(4000).default(''),
  source: z.string().max(60_000).default(''), sourceName: z.string().max(120).default(''),
}).strict();
export type DocBrief = z.infer<typeof DocBriefSchema>;

export const DocPlanSchema = z.object({
  title: S(200).min(1), subtitle: S(300).default(''),
  sections: z.array(z.object({ heading: S(200).default(''), intent: S(300).default('') }).strict()).min(1).max(20),
}).strict();
export type DocPlan = z.infer<typeof DocPlanSchema>;

const SectionBlock = DocBlockSchema.refine((b) => b.type !== 'break', 'page breaks are set per section');
export const DocSectionSchema = z.object({
  id: S(40).default(''),
  heading: S(200).default(''),
  blocks: z.array(SectionBlock).max(80),
  /** start this section on a new page */
  pageBreak: z.boolean().default(false),
}).strict();
export type DocSection = z.infer<typeof DocSectionSchema>;

export const DocDraftSchema = z.object({
  id: S(40).default(''),
  title: S(200).min(1), subtitle: S(300).default(''),
  project: S(80).default(''),
  style: DocStyleSchema,
  sections: z.array(DocSectionSchema).min(1).max(30),
}).strict();
export type DocDraft = z.infer<typeof DocDraftSchema>;

export const defaultStyle = (kind: DocKind = 'general'): DocStyle => ({ kind, font: kind === 'letter' || kind === 'resume' ? 'serif' : 'sans', accent: '1E40AF', header: '', footer: '', pageNumbers: kind !== 'letter', author: '', date: '' });

/** The DocSpec the file builders take: section headings become level-1 headings, headings inside a section move down one level. */
export function draftToSpec(d: DocDraft): DocSpec {
  const blocks: DocBlock[] = [];
  d.sections.forEach((s, i) => {
    if (s.pageBreak && i > 0) blocks.push({ type: 'break' });
    if (s.heading.trim()) blocks.push({ type: 'heading', text: s.heading.trim(), level: 1 });
    for (const b of s.blocks) blocks.push(b.type === 'heading' ? { ...b, level: Math.min(3, b.level + (s.heading.trim() ? 1 : 0)) } : b);
  });
  return { title: d.title, subtitle: d.subtitle, blocks: blocks.slice(0, 400), style: d.style };
}

/* ------------------------------------------------------------------ Markdown ⇄ blocks */
const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const isRule = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);
/** Light Markdown → blocks. Unknown syntax stays as text; nothing is lost. */
export type SectionBlock = Exclude<DocBlock, { type: 'break' }>;
export function mdToBlocks(md: string): SectionBlock[] {
  const out: SectionBlock[] = [];
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];
  const flush = () => { const t = para.join('\n').trim(); if (t) out.push({ type: 'paragraph', text: t.slice(0, 4000) }); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) { flush(); continue; }
    const h = /^(#{1,3})\s+(.+)$/.exec(l.trim());
    if (h) { flush(); out.push({ type: 'heading', text: h[2].trim().slice(0, 200), level: Math.min(3, h[1].length) }); continue; }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
      flush(); const ordered = /^\s*\d/.test(l); const items: string[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) && /^\s*\d/.test(lines[i]) === ordered) { items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, '').trim().slice(0, 600) || '-'); i++; }
      i--; out.push({ type: 'bullets', items: items.slice(0, 60), ordered }); continue;
    }
    if (l.trim().startsWith('|')) {
      flush(); const rows: string[][] = []; let ruled = false;
      while (i < lines.length && lines[i].trim().startsWith('|')) { if (isRule(lines[i])) ruled ||= rows.length === 1; else rows.push(cells(lines[i]).map((c) => c.slice(0, 500)).slice(0, 30)); i++; }
      i--;
      const [header, ...rest] = rows;
      out.push(ruled ? { type: 'table', name: 'Table', header, rows: rest.slice(0, 2000) } : { type: 'table', name: 'Table', header: [], rows: rows.slice(0, 2000) });
      continue;
    }
    para.push(l);
  }
  flush();
  return out.slice(0, 80);
}
const esc = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');
export function blocksToMd(blocks: DocBlock[]): string {
  return blocks.map((b) => {
    switch (b.type) {
      case 'heading': return `${'#'.repeat(b.level)} ${b.text}`;
      case 'paragraph': return b.text;
      case 'bullets': return b.items.map((it, i) => (b.ordered ? `${i + 1}. ${it}` : `- ${it}`)).join('\n');
      case 'table': {
        const width = Math.max(b.header.length, ...b.rows.map((r) => r.length), 1);
        const pad = (r: string[]) => `| ${Array.from({ length: width }, (_, k) => esc(r[k] ?? '')).join(' | ')} |`;
        return b.header.length ? [pad(b.header), `|${' --- |'.repeat(width)}`, ...b.rows.map(pad)].join('\n') : b.rows.map(pad).join('\n');
      }
      default: return '';
    }
  }).filter(Boolean).join('\n\n');
}

/* ------------------------------------------------------------------ checks */
const PLACEHOLDER = /\[[^\]\n]{2,60}\]/g;
/** Square-bracket placeholders left for the user to fill ([Your name], [amount]) — shown before export, not hidden. */
export function docPlaceholders(d: DocDraft): { section: number; text: string }[] {
  const out: { section: number; text: string }[] = [];
  const scan = (s: string, i: number) => { for (const m of s.match(PLACEHOLDER) ?? []) if (!out.some((o) => o.text === m)) out.push({ section: i, text: m }); };
  scan(`${d.title} ${d.subtitle}`, -1);
  d.sections.forEach((s, i) => { scan(s.heading, i); scan(blocksToMd(s.blocks), i); });
  return out;
}
export const docFileName = (title: string, ext: 'docx' | 'pdf') => `${(title.normalize('NFKD').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'NEXUS document')}.${ext}`;
export const docWords = (d: DocDraft) => `${d.title} ${d.subtitle} ${d.sections.map((s) => `${s.heading} ${blocksToMd(s.blocks)}`).join(' ')}`.split(/\s+/).filter((w) => /\w/.test(w)).length;

/* ------------------------------------------------------------------ requests and commands */
const KIND_WORDS: [RegExp, DocKind][] = [
  [/\b(resume|résumé|cv|curriculum vitae)\b/, 'resume'], [/\b(letter|application for|cover note)\b/, 'letter'],
  [/\b(meeting (summary|minutes|notes)|minutes of)\b/, 'meeting'], [/\bproposal\b/, 'proposal'],
  [/\b(project (document|doc|plan|charter|spec)|requirements document|srs|prd)\b/, 'project'], [/\breport\b/, 'report'],
  [/\b(notes|study guide|summary notes)\b/, 'notes'],
];
export function kindFromText(text: string): DocKind { const t = text.toLowerCase(); return KIND_WORDS.find(([r]) => r.test(t))?.[1] ?? 'general'; }
/** "NEXUS, write a project proposal for …" in the conversation → a document request (for the hand-off). */
export function isDocumentRequest(text: string): boolean {
  const t = asEnglishAsk(text).toLowerCase();
  if (/\bhow (do|can|to)\b/.test(t) || /\b(presentation|slides?|deck|powerpoint|spreadsheet|excel|xlsx)\b/.test(t)) return false;
  return /\b(write|create|make|draft|prepare|generate|compose)\b/.test(t)
    && /\b(document|doc|pdfs?|word (file|document)|docx|report|proposal|letter|resume|résumé|cv|meeting (summary|minutes|notes)|minutes|project (document|plan|charter)|study notes|notes)\b/.test(t);
}

export type DocCommand =
  | { kind: 'export'; format: 'docx' | 'pdf' }
  | { kind: 'font'; font: 'sans' | 'serif' }
  | { kind: 'accent'; accent: string }
  | { kind: 'pageNumbers'; on: boolean }
  | { kind: 'remove'; index: number }
  | { kind: 'move'; from: number; to: number }
  | { kind: 'add'; after: number; about: string }
  | { kind: 'rewrite'; index: number; instruction: string }
  | { kind: 'rewriteAll'; instruction: string }
  | { kind: 'unknown'; text: string };
const ORD: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, last: -1 };
const COLOURS: [RegExp, string][] = [[/\bnavy\b/, '1E2761'], [/\bblue\b/, '1E40AF'], [/\bgreen\b/, '2E7D4F'], [/\bred\b/, 'B42318'], [/\bpurple\b/, '5B3CC4'], [/\b(black|grey|gray|charcoal)\b/, '333B47'], [/\bteal\b/, '0F766E'], [/\borange\b/, 'C2560C']];
/** which section a phrase points at: "section 3", "the third section", "the introduction" (by heading), "the last section" */
export function sectionRef(t: string, d: Pick<DocDraft, 'sections'>): number | null {
  const n = /\b(?:section|part|para(?:graph)?)\s+(\d{1,2})\b/.exec(t)?.[1];
  if (n) { const k = Number(n) - 1; return k >= 0 && k < d.sections.length ? k : null; }
  const o = /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)\s+(?:section|part)\b/.exec(t)?.[1];
  if (o) { const k = ORD[o] === -1 ? d.sections.length - 1 : ORD[o] - 1; return k < d.sections.length ? k : null; }
  const named = d.sections.findIndex((s) => { const h = s.heading.toLowerCase().trim(); return h.length >= 4 && new RegExp(`\\b(the )?${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( section)?\\b`).test(t); });
  if (named >= 0) return named;
  if (/\bintro(duction)?\b/.test(t)) { const k = d.sections.findIndex((s) => /intro|overview|summary|background/i.test(s.heading)); return k >= 0 ? k : 0; }
  if (/\bconclusion\b/.test(t)) { const k = d.sections.findIndex((s) => /conclusion|next steps|closing/i.test(s.heading)); return k >= 0 ? k : d.sections.length - 1; }
  return null;
}
export function parseDocCommand(text: string, d: Pick<DocDraft, 'sections'>, current = 0): DocCommand {
  const t = text.toLowerCase().replace(/^(nexus|hey nexus|ok nexus)[,:]?\s*/, '').trim();
  if (/\b(export|download|save)\b/.test(t) && /\bpdf\b/.test(t)) return { kind: 'export', format: 'pdf' };
  if (/\b(export|download|save)\b/.test(t) && /\b(word|docx|doc)\b/.test(t)) return { kind: 'export', format: 'docx' };
  if (/\b(font|typeface|typography)\b/.test(t) && /\bserif\b/.test(t)) return { kind: 'font', font: /\bsans[- ]?serif\b/.test(t) ? 'sans' : 'serif' };
  if (/\b(font|typeface)\b/.test(t) && /\b(sans|modern|clean)\b/.test(t)) return { kind: 'font', font: 'sans' };
  if (/\bpage numbers?\b/.test(t)) return { kind: 'pageNumbers', on: !/\b(remove|hide|no|without|turn off|delete)\b/.test(t) };
  if (/\b(colou?r|accent|headings?)\b/.test(t) && /\b(change|make|use|set|switch)\b/.test(t)) { const hex = /#?\b([0-9a-f]{6})\b/i.exec(t); if (hex) return { kind: 'accent', accent: hex[1].toUpperCase() }; const c = COLOURS.find(([r]) => r.test(t)); if (c) return { kind: 'accent', accent: c[1] }; }
  const ref = sectionRef(t, d);
  const target = ref ?? (/\b(this|current) section\b/.test(t) ? current : null);
  if (/\b(remove|delete|drop|get rid of)\b/.test(t) && target !== null) return { kind: 'remove', index: target };
  const mv = /\bmove\b.*?\bto\s+(?:position\s+|section\s+)?(\d{1,2})\b/.exec(t);
  if (mv && target !== null) return { kind: 'move', from: target, to: Math.min(d.sections.length, Math.max(1, Number(mv[1]))) - 1 };
  if (/\b(add|insert|include|append)\b/.test(t) && /\b(section|part|paragraph|chapter|table)\b/.test(t)) {
    const about = (/\b(?:about|on|for|covering|with)\s+(.{3,200})$/.exec(t)?.[1] ?? text).trim();
    return { kind: 'add', after: target ?? (/\b(after this|here)\b/.test(t) ? current : d.sections.length - 1), about };
  }
  if (target !== null && /\b(make|rewrite|regenerate|redo|improve|shorten|simplify|expand|change|update|fix|polish|add)\b/.test(t)) return { kind: 'rewrite', index: target, instruction: text.trim().slice(0, 400) };
  if (/\b(whole|entire|all of the|the) (document|report|letter|proposal|resume|cv|notes)\b/.test(t) && /\b(make|rewrite|shorten|simplify|polish|improve|change)\b/.test(t)) return { kind: 'rewriteAll', instruction: text.trim().slice(0, 400) };
  return { kind: 'unknown', text };
}
