/** [A161] Board-format question papers: blueprint checks, paper + answer-key documents, and Hindi PDFs. */
import { describe, expect, it } from 'vitest';
import { createFile, pdfSafe } from '../../../server/files/create';
import { extractFile } from '../../../server/files/extract';
import { fallbackChar, needsUnicodeFont } from '../../../server/files/fonts';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { DocSpecSchema } from '../../../shared/docSpec';
import { GeneratedPaperSchema, PAPER_PRESETS, PaperBlueprintSchema, paperDocs, paperProblem, totalMarks, type GeneratedPaper, type PaperBlueprint } from '../../../shared/paper';

const bp = (o: Partial<PaperBlueprint> = {}): PaperBlueprint => PaperBlueprintSchema.parse({
  exam: 'Unit test', classLevel: '10', subject: 'Science', minutes: 45, language: 'english',
  sections: [{ kind: 'mcq', count: 2, marks: 1, choice: 0 }, { kind: 'short', count: 2, marks: 3, choice: 1 }], ...o,
});
const mcq = (t: string, alt = '') => ({ text: t, textAlt: alt, options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], optionsAlt: alt ? ['ऑक्सीजन', 'नाइट्रोजन', 'कार्बन डाइऑक्साइड', 'हीलियम'] : [], answer: 2, explanation: 'Plants take in CO2.' });
const short = (t: string, alt = '') => ({ text: t, textAlt: alt, answer: 'Light energy is converted to chemical energy.' });
const good = (alt = ''): GeneratedPaper => GeneratedPaperSchema.parse({ sections: [
  { questions: [mcq('Which gas do plants take in for photosynthesis?', alt), mcq('Which gas is most common in air?', alt)] },
  { questions: [{ ...short('Explain photosynthesis.', alt), or: short('Explain respiration.', alt) }, short('What is a stoma?', alt)] },
] });

describe('[A161] question-paper blueprint', () => {
  it('presets are valid blueprints and the board templates total 80 marks', () => {
    for (const p of PAPER_PRESETS) {
      const b = PaperBlueprintSchema.parse({ ...p.blueprint, classLevel: p.blueprint.classLevel || '8', exam: 'x', subject: 'y', language: 'english' });
      if (p.id !== 'unit-test') expect(totalMarks(b)).toBe(80); else expect(totalMarks(b)).toBe(25);
    }
  });
  it('rejects a blueprint with more OR choices than questions, or too many questions', () => {
    expect(PaperBlueprintSchema.safeParse({ ...bp(), sections: [{ kind: 'mcq', count: 2, marks: 1, choice: 3 }] }).success).toBe(false);
    expect(PaperBlueprintSchema.safeParse({ ...bp(), sections: [{ kind: 'mcq', count: 40, marks: 1 }, { kind: 'mcq', count: 40, marks: 1 }, { kind: 'mcq', count: 1, marks: 1 }] }).success).toBe(false);
  });
  it('accepts a paper that matches the blueprint exactly, and names the first mismatch otherwise', () => {
    expect(paperProblem(good(), bp())).toBeNull();
    const fewer = { sections: [good().sections[0], { questions: [good().sections[1].questions[1]] }] };
    expect(paperProblem(GeneratedPaperSchema.parse(fewer), bp())).toMatch(/section 2: expected exactly 2 questions/);
    const noOr = { sections: [good().sections[0], { questions: good().sections[1].questions.map((q) => ({ ...q, or: null })) }] };
    expect(paperProblem(GeneratedPaperSchema.parse(noOr), bp())).toMatch(/"or" alternative/);
    const badMcq = { sections: [{ questions: [{ ...mcq('Q1'), options: ['a', 'b'] }, mcq('Q2')] }, good().sections[1]] };
    expect(paperProblem(GeneratedPaperSchema.parse(badMcq), bp())).toMatch(/exactly 4 options/);
    expect(paperProblem(good(), bp({ language: 'bilingual' }))).toMatch(/textAlt/);
  });
});

describe('[A161] paper and answer key documents', () => {
  it('numbers questions across sections, prints marks, OR, time and total, and keeps answers out of the paper', () => {
    const { paper, key } = paperDocs(good(), bp({ school: 'Govt. High School', board: 'BSEB' }));
    expect(() => DocSpecSchema.parse(paper)).not.toThrow();
    const text = JSON.stringify(paper.blocks);
    expect(paper.title).toBe('Govt. High School');
    expect(paper.subtitle).toBe('Unit test · BSEB · Class 10 · Science');
    expect(text).toContain('Maximum marks: 8');
    expect(text).toContain('Section A');
    expect(text).toContain('4. What is a stoma?');
    expect(text).toContain('[3 marks]');
    expect(text).toContain('"OR"');
    expect(text).toContain('(c) Carbon dioxide');
    expect(text).not.toContain('Light energy is converted');
    const k = JSON.stringify(key.blocks);
    expect(key.title).toMatch(/Answer key/);
    expect(k).toContain('1. (c) Carbon dioxide');
    expect(k).toContain('3 (OR). Light energy');
  });
  it('writes Hindi labels for a Hindi paper and both languages for a bilingual one', () => {
    const hi = JSON.stringify(paperDocs(good(), bp({ language: 'hindi' })).paper);
    expect(hi).toContain('खंड क'); expect(hi).toContain('अथवा'); expect(hi).toContain('पूर्णांक: 8'); expect(hi).toContain('सामान्य निर्देश');
    const both = JSON.stringify(paperDocs(good('पौधे कौन सी गैस लेते हैं?'), bp({ language: 'bilingual' })).paper);
    expect(both).toContain('खंड क / Section A'); expect(both).toContain('अथवा / OR'); expect(both).toContain('पौधे कौन सी गैस लेते हैं?'); expect(both).toContain('Carbon dioxide / कार्बन डाइऑक्साइड');
  });
});

/** The BaseFont names a PDF uses (its objects are compressed, so the raw bytes do not show them). */
const fontsOf = async (buf: Buffer) => (await PDFDocument.load(buf)).context.enumerateIndirectObjects()
  .map(([, o]) => (o instanceof PDFDict ? o.get(PDFName.of('BaseFont'))?.toString() ?? '' : '')).filter(Boolean).join(' ');

describe('[A161] PDFs with Hindi text', () => {
  it('detects text the standard PDF fonts cannot draw', () => {
    expect(needsUnicodeFont(['Plain English – with “quotes”…'])).toBe(false);
    expect(needsUnicodeFont(['प्रश्न पत्र'])).toBe(true);
  });
  it('embeds the Devanagari font for a Hindi paper instead of printing "?"', async () => {
    const { paper } = paperDocs(good(), bp({ language: 'hindi', school: 'राजकीय उच्च विद्यालय' }));
    const buf = await createFile('pdf', paper);
    const fonts = await fontsOf(buf);
    expect(fonts).toMatch(/NotoSansDevanagari/);
    expect(fonts).not.toMatch(/Helvetica/);
    const x = await extractFile(new Uint8Array(buf), 'paper.pdf');
    expect(x.text).toMatch(/Which gas do plants take in/); // Latin text still reads back
    expect(x.text).not.toMatch(/\?\?\?/);
  }, 30000);
  it('prints chemical subscripts and powers readably instead of "?"', () => {
    expect(pdfSafe('CO₂ and H₂O; x² ≥ 4')).toBe('CO2 and H2O; x² >= 4'); // ² is in the standard font
    expect(fallbackChar('²')).toBe('^2'); expect(fallbackChar('₂')).toBe('2'); expect(fallbackChar('🙂')).toBe('?');
  });
  it('keeps the standard font for English-only PDFs', async () => {
    const buf = await createFile('pdf', paperDocs(good(), bp()).paper);
    const fonts = await fontsOf(buf);
    expect(fonts).toMatch(/Helvetica/); expect(fonts).not.toMatch(/NotoSansDevanagari/);
  }, 30000);
  it('makes a Word answer key for a Hindi paper', async () => {
    const buf = await createFile('docx', paperDocs(good(), bp({ language: 'hindi' })).key);
    const x = await extractFile(new Uint8Array(buf), 'key.docx');
    expect(x.text).toContain('उत्तर कुंजी');
  }, 30000);
});
