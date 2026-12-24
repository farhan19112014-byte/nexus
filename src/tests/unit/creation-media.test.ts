/** Creation Studio — media: one plan → script / storyboard / shot list files; timing; audio notes; commands. */
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { MediaPlanSchema, audioToDoc, clock, formatFromText, isMediaRequest, mediaToBook, mediaToDeck, mediaToDoc, parseMediaCommand, secondsFromText, timingIssues, totalSeconds, viewFromText, type MediaPlan } from '../../../shared/media';
import { DeckSchema, exportIssues } from '../../../shared/deck';
import { DocSpecSchema } from '../../../shared/docSpec';
import { BookSchema, bookIssues } from '../../../shared/sheetBook';
import { deckToPptx } from '../../../server/files/deckRender';
import { bookToXlsx } from '../../../server/files/sheetRender';
import { createFile } from '../../../server/files/create';
import { isDocumentRequest } from '../../../shared/docDraft';

const plan = (): MediaPlan => MediaPlanSchema.parse({ id: 'm', title: 'How solar panels work', logline: 'A short explainer', format: 'youtube', targetSeconds: 60, scenes: [
  { id: 'a', heading: 'Hook', seconds: 8, visual: 'Sun over a rooftop', narration: 'What if your roof paid your bills?', onScreenText: 'Free power?', shots: [{ type: 'aerial', move: 'dolly', description: 'Drone over the roof', seconds: 4 }, { type: 'close-up', move: 'static', description: 'Panel surface', seconds: 4 }] },
  { id: 'b', heading: 'How it works', seconds: 30, visual: 'Diagram of a cell', narration: 'Light knocks electrons loose and they flow as current.', frame: { data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAE0lEQVR4nGP4z8DwnwGM/zMwAAAf7gP9NRsAMwAAAABJRU5ErkJggg==', alt: 'sketch' } },
  { id: 'c', heading: 'Outro', seconds: 22, narration: 'Subscribe for more.' },
] });

describe('one plan, three files', () => {
  it('the script is a valid document with timings', () => {
    const d = DocSpecSchema.parse(mediaToDoc(plan(), 'script'));
    expect(d.blocks.filter((b) => b.type === 'heading').map((b) => (b as { text: string }).text)).toEqual(['1. Hook  (0:00–0:08)', '2. How it works  (0:08–0:38)', '3. Outro  (0:38–1:00)']);
    expect(JSON.stringify(d)).toContain('VOICE / DIALOGUE: What if your roof paid your bills?');
  });
  it('the shot list has running start times, as a document and as a spreadsheet', async () => {
    const d = DocSpecSchema.parse(mediaToDoc(plan(), 'shotlist'));
    const t = d.blocks.find((b) => b.type === 'table') as { rows: string[][] };
    expect(t.rows.map((r) => [r[0], r[1]])).toEqual([['1.1', '0:00'], ['1.2', '0:04'], ['2.1', '0:08'], ['3.1', '0:38']]);
    const book = BookSchema.parse(mediaToBook(plan())); expect(bookIssues(book)).toEqual([]);
    const z = unzipSync(new Uint8Array(await bookToXlsx(book)));
    expect(strFromU8(z['xl/sharedStrings.xml'])).toContain('Drone over the roof'); expect(strFromU8(z['xl/worksheets/sheet1.xml'])).toContain('SUM(F2:F5)');
  });
  it('the storyboard becomes slides: frames as pictures, other scenes as see / hear', async () => {
    const deck = DeckSchema.parse(mediaToDeck(plan()));
    expect(exportIssues(deck)).toEqual([]);
    expect(deck.slides.map((s) => s.layout)).toEqual(['title', 'two-column', 'image', 'two-column']);
    const z = unzipSync(new Uint8Array(await deckToPptx(deck))); expect(Object.keys(z).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))).toHaveLength(4);
  });
  it('audio notes become a document with the summary first and the transcript after a page break', async () => {
    const d = DocSpecSchema.parse(audioToDoc({ name: 'Staff meeting', transcript: 'We agreed to start at nine.\n\nRavi will book the hall.', focus: 'meeting', createdAt: Date.UTC(2026, 11, 9), summary: { title: 'Staff meeting', summary: 'Start time agreed.', keyPoints: ['Start at nine'], decisions: ['Start at nine'], actions: [{ task: 'Book the hall', owner: 'Ravi', due: '' }], questions: [] } }));
    expect(d.blocks.map((b) => b.type)).toContain('break');
    expect(d.subtitle).toMatch(/speech recognition/);
    expect((await createFile('pdf', d)).byteLength).toBeGreaterThan(1000);
  });
});

describe('timing', () => {
  it('flags a plan far from its target and narration that cannot fit its scene', () => {
    const p = plan(); expect(totalSeconds(p)).toBe(60); expect(timingIssues(p)).toEqual([]);
    p.targetSeconds = 120; expect(timingIssues(p)[0]).toMatch(/add up to 1:00; the target is 2:00/);
    const q = plan(); q.scenes[0].narration = 'word '.repeat(60); expect(timingIssues(q).some((x) => /Scene 1: the narration needs about 24s/.test(x))).toBe(true);
    expect(clock(75)).toBe('1:15');
  });
});

describe('requests and commands', () => {
  it('recognises media requests without taking documents', () => {
    expect(isMediaRequest('NEXUS, write a 60-second reel script about our bakery')).toBe(true);
    expect(isMediaRequest('make a storyboard for my short film')).toBe(true);
    expect(isMediaRequest('create a shot list for the interview')).toBe(true);
    expect(isMediaRequest('how do I write a video script?')).toBe(false);
    expect(isDocumentRequest('write a report about solar panels')).toBe(true);
    expect(isMediaRequest('write a report about solar panels')).toBe(false);
    expect(viewFromText('make a storyboard')).toBe('storyboard'); expect(viewFromText('a shot list')).toBe('shotlist');
    expect(formatFromText('a reel for instagram')).toBe('reel'); expect(formatFromText('a youtube short')).toBe('short');
    expect(secondsFromText('a 3-minute video')).toBe(180); expect(secondsFromText('60 second reel')).toBe(60); expect(secondsFromText('no time')).toBeNull();
  });
  it('parses scene edits, views and exports', () => {
    const p = plan();
    expect(parseMediaCommand('make the hook punchier', p)).toMatchObject({ kind: 'rewrite', index: 0 });
    expect(parseMediaCommand('shorten scene 2', p)).toMatchObject({ kind: 'rewrite', index: 1 });
    expect(parseMediaCommand('remove the last scene', p)).toEqual({ kind: 'remove', index: 2 });
    expect(parseMediaCommand('add a scene about safety', p)).toEqual({ kind: 'add', after: 2, about: 'safety' });
    expect(parseMediaCommand('show the storyboard', p)).toEqual({ kind: 'view', view: 'storyboard' });
    expect(parseMediaCommand('export as powerpoint', p)).toEqual({ kind: 'export', format: 'pptx' });
    expect(parseMediaCommand('download the shot list in excel', p)).toEqual({ kind: 'export', format: 'xlsx' });
    expect(parseMediaCommand('export this as a PDF', p)).toEqual({ kind: 'export', format: 'pdf' });
  });
});
