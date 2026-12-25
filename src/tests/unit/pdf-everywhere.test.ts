/** A PDF of anything: asked for by topic, from an answer, from a spreadsheet, from a poster. */
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { routeMessage } from '../../create/chatIntent';
import { answerToDraft, formatIn } from '../../create/chatCreate';
import { picturePdf } from '../../create/picturePdf';
import { BookSchema, bookToDoc } from '../../../shared/sheetBook';
import { DocDraftSchema, draftToSpec } from '../../../shared/docDraft';
import { createFile } from '../../../server/files/create';

const none = { current: null, fresh: false, awaitingTopic: null };
const made = (kind: 'deck' | 'design' | 'sheet', state: 'ready' | 'outline' = 'ready', fresh = true) => ({ current: { ref: 'r', kind, state, request: 'x' }, fresh, awaitingTopic: null });
describe('asking', () => {
  it('by topic', () => { expect(routeMessage('make a pdf about bees', none)).toMatchObject({ type: 'new', kind: 'document' }); expect(routeMessage('create a PDF presentation on bees', none)).toMatchObject({ kind: 'deck' }); expect(routeMessage('make a pdf', none)?.type).toBe('ask-topic'); });
  it.each(['save that as a pdf', 'turn your answer into a PDF', 'can you make a pdf of this', 'convert it to pdf', 'give me your last answer as a pdf'])('%s → the last answer', (t) => { expect(routeMessage(t, none)?.type).toBe('answer-pdf'); expect(routeMessage(t, made('deck', 'ready', false))?.type).toBe('answer-pdf'); });
  it('what was just made', () => { expect(routeMessage('make it a pdf', made('design'))).toEqual({ type: 'change', text: 'download the pdf' }); expect(routeMessage('make it a pdf', made('deck', 'outline'))?.type).toBe('approve'); expect(formatIn('download the pdf', 'sheet')).toBe('pdf'); });
  it('not everything with "pdf" in it', () => { for (const t of ['what is a pdf?', 'how do I edit a pdf', 'is this pdf safe']) expect(routeMessage(t, none), t).toBeNull(); });
});
it('an answer keeps its words, headings, lists and tables', async () => {
  const d = answerToDraft('Bees are **insects**.\n\n## Jobs\n- Collect nectar\n- Make `honey`\n\n| Bee | Job |\n|---|---|\n| Queen | Lays eggs |', 'tell me about bees'); expect(DocDraftSchema.safeParse(d).success).toBe(true);
  expect(d.title).toBe('Bees'); expect(d.sections.map((s) => s.heading)).toEqual(['', 'Jobs']); expect(d.sections[1].blocks.map((b) => b.type)).toEqual(['bullets', 'table']); expect(JSON.stringify(d)).toContain('Bees are insects.');
  expect((await createFile('pdf', draftToSpec(d))).subarray(0, 5).toString()).toBe('%PDF-');
});
it('a spreadsheet: values, totals, wide pages', async () => {
  const b = BookSchema.parse({ title: 'B', sheets: [{ name: 'A', columns: ['Item', 'a', 'b', 'c', 'd', 'e', 'f'].map((name, i) => ({ name, type: i ? 'currency' : 'text' })), rows: [['x', 1, 2, 3, 4, 5, 6], ['y', 1, 2, 3, 4, 5, 6]], totals: 'sum' }] });
  const doc = bookToDoc(b); const t = doc.blocks.find((x) => x.type === 'table')!; expect(t.type === 'table' && t.rows.at(-1)![0]).toBe('Total'); expect(t.type === 'table' && t.rows.at(-1)![1]).toMatch(/2/);
  const p = await PDFDocument.load(new Uint8Array(await createFile('pdf', doc))); expect(p.getPage(0).getWidth()).toBeGreaterThan(p.getPage(0).getHeight());
});
it('a poster: one page of the right size that readers accept', async () => { const b = picturePdf(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 10, 14, 595.28, 841.89); const p = await PDFDocument.load(new Uint8Array(await b.arrayBuffer()), { throwOnInvalidObject: true }); expect(p.getPageCount()).toBe(1); expect(p.getPage(0).getHeight()).toBeCloseTo(841.89); });
