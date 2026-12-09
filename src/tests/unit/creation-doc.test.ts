/** Creation Studio — documents: the draft model, Markdown editing, commands and the styled Word / PDF files. */
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { blocksToMd, defaultStyle, docPlaceholders, DocDraftSchema, draftToSpec, isDocumentRequest, kindFromText, mdToBlocks, parseDocCommand, sectionRef, type DocDraft } from '../../../shared/docDraft';
import { DocSpecSchema } from '../../../shared/docSpec';
import { isPresentationRequest } from '../../../shared/deck';
import { createFile } from '../../../server/files/create';

const draft = (over: Partial<DocDraft> = {}): DocDraft => DocDraftSchema.parse({
  id: 'd1', title: 'Solar pump proposal', subtitle: 'For the school committee', style: defaultStyle('proposal'),
  sections: [
    { id: 'a', heading: 'Introduction', blocks: [{ type: 'paragraph', text: 'Our school needs water.' }] },
    { id: 'b', heading: 'Budget', blocks: [{ type: 'table', name: 'Budget', header: ['Item', 'Cost'], rows: [['Pump', '[Amount]']] }] },
    { id: 'c', heading: 'Next steps', blocks: [{ type: 'heading', text: 'Approvals', level: 1 }, { type: 'bullets', items: ['Get quotes', 'Vote'], ordered: true }] },
  ],
  ...over,
});
const text = async (buf: Buffer) => { const { getDocumentProxy, extractText } = await import('unpdf'); const doc = await getDocumentProxy(new Uint8Array(buf)); return (await extractText(doc, { mergePages: true })).text; };

describe('section text (light Markdown)', () => {
  it('round-trips headings, paragraphs, bullets, numbered lists and tables', () => {
    const md = '## Scope\n\nWe will install one pump.\nIt runs on sunlight.\n\n- Pump\n- Panel\n\n1. Survey\n2. Install\n\n| Item | Cost |\n| --- | --- |\n| Pump | [Amount] |\n| Panel | [Amount] |';
    const b = mdToBlocks(md);
    expect(b.map((x) => x.type)).toEqual(['heading', 'paragraph', 'bullets', 'bullets', 'table']);
    expect(b[0]).toMatchObject({ text: 'Scope', level: 2 });
    expect(b[1]).toMatchObject({ text: 'We will install one pump.\nIt runs on sunlight.' });
    expect(b[3]).toMatchObject({ ordered: true, items: ['Survey', 'Install'] });
    expect(b[4]).toMatchObject({ header: ['Item', 'Cost'], rows: [['Pump', '[Amount]'], ['Panel', '[Amount]']] });
    expect(mdToBlocks(blocksToMd(b))).toEqual(b);
  });
  it('a table without a rule line has no header; unknown syntax stays as text', () => {
    expect(mdToBlocks('| a | b |\n| c | d |')[0]).toMatchObject({ header: [], rows: [['a', 'b'], ['c', 'd']] });
    expect(mdToBlocks('> a quote line')[0]).toEqual({ type: 'paragraph', text: '> a quote line' });
  });
});

describe('draft → file spec', () => {
  it('section headings become level 1; inner headings move down a level; page breaks are kept', () => {
    const d = draft(); d.sections[2].pageBreak = true;
    const spec = DocSpecSchema.parse(draftToSpec(d));
    expect(spec.blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'heading', 'table', 'break', 'heading', 'heading', 'bullets']);
    expect(spec.blocks[6]).toMatchObject({ text: 'Approvals', level: 2 });
    expect(spec.style?.kind).toBe('proposal');
  });
  it('lists [placeholders] the user still has to fill', () => {
    expect(docPlaceholders(draft()).map((p) => p.text)).toEqual(['[Amount]']);
  });
});

describe('requests and commands', () => {
  it('recognises document requests and their kind, without stealing presentations or questions', () => {
    expect(isDocumentRequest('NEXUS, write a project proposal for a solar pump')).toBe(true);
    expect(isDocumentRequest('draft a leave application letter to my teacher')).toBe(true);
    expect(isDocumentRequest('make my resume')).toBe(true);
    expect(isDocumentRequest('create a 10-slide presentation about AI')).toBe(false);
    expect(isPresentationRequest('create a 10-slide presentation about AI')).toBe(true);
    expect(isDocumentRequest('how do I write a report?')).toBe(false);
    expect(kindFromText('write a leave application letter')).toBe('letter');
    expect(kindFromText('prepare the minutes of the meeting')).toBe('meeting');
    expect(kindFromText('make my CV')).toBe('resume');
    expect(kindFromText('write about rivers')).toBe('general');
  });
  it('finds sections by number, ordinal or heading', () => {
    const d = draft();
    expect(sectionRef('make section 2 shorter', d)).toBe(1);
    expect(sectionRef('rewrite the last section', d)).toBe(2);
    expect(sectionRef('make the budget more detailed', d)).toBe(1);
    expect(sectionRef('shorten the introduction', d)).toBe(0);
    expect(sectionRef('section 9', d)).toBeNull();
  });
  it('parses edits, style changes and exports', () => {
    const d = draft();
    expect(parseDocCommand('make section 2 more formal', d)).toMatchObject({ kind: 'rewrite', index: 1 });
    expect(parseDocCommand('remove the introduction', d)).toEqual({ kind: 'remove', index: 0 });
    expect(parseDocCommand('move section 3 to position 1', d)).toEqual({ kind: 'move', from: 2, to: 0 });
    expect(parseDocCommand('add a section about risks', d)).toEqual({ kind: 'add', after: 2, about: 'risks' });
    expect(parseDocCommand('use a serif font', d)).toEqual({ kind: 'font', font: 'serif' });
    expect(parseDocCommand('switch to a sans-serif font', d)).toEqual({ kind: 'font', font: 'sans' });
    expect(parseDocCommand('make the headings green', d)).toEqual({ kind: 'accent', accent: '2E7D4F' });
    expect(parseDocCommand('remove page numbers', d)).toEqual({ kind: 'pageNumbers', on: false });
    expect(parseDocCommand('export this as a PDF', d)).toEqual({ kind: 'export', format: 'pdf' });
    expect(parseDocCommand('download it as a word file', d)).toEqual({ kind: 'export', format: 'docx' });
    expect(parseDocCommand('make the whole document more concise', d)).toMatchObject({ kind: 'rewriteAll' });
    expect(parseDocCommand('hello there', d).kind).toBe('unknown');
  });
});

describe('styled Word and PDF files', () => {
  it('Word: header, footer, "Page X of Y", heading colour and serif font', async () => {
    const d = draft(); d.style = { ...d.style, font: 'serif', accent: '2E7D4F', header: 'Confidential', footer: 'Gaya School', pageNumbers: true };
    const z = unzipSync(new Uint8Array(await createFile('docx', DocSpecSchema.parse(draftToSpec(d)))));
    const names = Object.keys(z);
    const header = names.find((n) => /word\/header\d*\.xml/.test(n)), footer = names.find((n) => /word\/footer\d*\.xml/.test(n));
    expect(header && strFromU8(z[header])).toContain('Confidential');
    const f = strFromU8(z[footer!]); expect(f).toContain('Gaya School'); expect(f).toContain('PAGE'); expect(f).toContain('NUMPAGES');
    const styles = strFromU8(z['word/styles.xml']); expect(styles).toContain('Cambria'); expect(styles).toContain('2E7D4F');
    expect(strFromU8(z['word/document.xml'])).toContain('[Amount]');
  });
  it('Word: a letter has a subject line and no title style; plain specs stay without header/footer', async () => {
    const d = draft({ title: 'Leave for two days', style: { ...defaultStyle('letter'), author: 'Farhan Khan', date: '9 December 2026' } });
    const xml = strFromU8(unzipSync(new Uint8Array(await createFile('docx', DocSpecSchema.parse(draftToSpec(d)))))['word/document.xml']);
    expect(xml).toContain('Subject: '); expect(xml).toContain('Farhan Khan'); expect(xml).not.toContain('w:val="Title"');
    const plain = unzipSync(new Uint8Array(await createFile('docx', { title: 'x', subtitle: '', blocks: [{ type: 'paragraph', text: 'y' }] })));
    expect(Object.keys(plain).some((n) => /footer/.test(n))).toBe(false);
  });
  it('PDF: page numbers on every page, running header and footer, resume name centred', async () => {
    const d = draft(); d.style = { ...d.style, header: 'Draft', footer: 'NEXUS', pageNumbers: true };
    d.sections[1].pageBreak = true; d.sections[2].pageBreak = true;
    const t = await text(await createFile('pdf', DocSpecSchema.parse(draftToSpec(d))));
    expect(t).toContain('Page 1 of 3'); expect(t).toContain('Page 3 of 3'); expect(t).toContain('Draft'); expect(t).toContain('NEXUS');
    const r = draft({ title: 'Md Farhan Khan', subtitle: 'Gaya, Bihar · [email]', style: defaultStyle('resume') });
    const rt = await text(await createFile('pdf', DocSpecSchema.parse(draftToSpec(r))));
    expect(rt).toContain('Md Farhan Khan'); expect(rt).toContain('Page 1 of 1');
  });
});
