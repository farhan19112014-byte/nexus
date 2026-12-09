/**
 * Regression tests for the December 2026 security / bug audit:
 *  - zip bombs whose headers lie about their size are refused before any Office library opens them
 *  - PDFs: only the pages that are kept are parsed
 *  - emergency / crisis detection covers Hindi (Devanagari), Hinglish and more English phrasings
 */
import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { extractFile, FILE_LIMITS, officeKind, zipEntries } from '../../../server/files/extract';
import { ProviderError } from '../../../server/providers/types';
import { detectEmergency } from '../../../shared/safety';

/** a .docx-shaped archive; with `lie`, every size header claims 1 KB whatever the real size is */
function docxZip(body: Uint8Array, lie = false) {
  const z = zipSync({ '[Content_Types].xml': strToU8('<Types/>'), 'word/document.xml': body }, { level: 9 });
  if (lie) {
    const dv = new DataView(z.buffer);
    for (let i = 0; i < z.length - 4; i++) {
      const sig = dv.getUint32(i, true);
      if (sig === 0x04034b50) dv.setUint32(i + 22, 1024, true);
      if (sig === 0x02014b50) dv.setUint32(i + 24, 1024, true);
    }
  }
  return z;
}
const status = (fn: () => unknown) => { try { fn(); return 0; } catch (e) { return e instanceof ProviderError ? e.status : -1; } };

describe('zip bomb protection', () => {
  it('accepts a normal Office archive', () => {
    expect(officeKind(docxZip(strToU8('<w:document>hello</w:document>')))).toBe('docx');
  });
  it('refuses an archive whose headers lie about its size (real data > 80 MB)', () => {
    const bomb = docxZip(new Uint8Array(FILE_LIMITS.maxUnzippedBytes + 1024 * 1024), true);
    expect(bomb.length).toBeLessThan(1024 * 1024);           // under 1 MB on the wire
    expect(status(() => officeKind(bomb))).toBe(413);
  });
  it('refuses an honest archive that really expands past the limit', () => {
    expect(status(() => zipEntries(docxZip(new Uint8Array(64 * 1024)), 32 * 1024))).toBe(413);
  });
  it('stops inflating early instead of expanding the whole bomb', () => {
    const bomb = docxZip(new Uint8Array(400 * 1024 * 1024), true);
    const t0 = Date.now(); expect(status(() => officeKind(bomb))).toBe(413);
    expect(Date.now() - t0).toBeLessThan(2000);   // stops at 80 MB, not 400
  }, 30_000);   // building the 400 MB bomb takes seconds on a slow runner; the guard itself must stay under 2 s
  it('refuses damaged archives with 422', () => {
    const z = docxZip(strToU8('<w:document/>')); const cut = z.slice(0, z.length - 30);
    expect(status(() => officeKind(cut))).toBe(422);
  });
  it('extractFile refuses the bomb with 413 before mammoth sees it', async () => {
    await expect(extractFile(docxZip(new Uint8Array(FILE_LIMITS.maxUnzippedBytes + 1024 * 1024), true), 'x.docx')).rejects.toMatchObject({ status: 413 });
  });
});

describe('PDF page cap', () => {
  it('parses only the first maxPdfPages pages and says so', async () => {
    const pdf = await PDFDocument.create(); const font = await pdf.embedFont(StandardFonts.Helvetica);
    for (let i = 1; i <= FILE_LIMITS.maxPdfPages + 5; i++) pdf.addPage([200, 200]).drawText(`page number ${i}`, { x: 10, y: 100, size: 12, font });
    const out = await extractFile(await pdf.save(), 'big.pdf');
    expect(out.pages).toBe(FILE_LIMITS.maxPdfPages + 5);
    expect(out.text).toContain(`--- Page ${FILE_LIMITS.maxPdfPages} ---`);
    expect(out.text).not.toContain(`--- Page ${FILE_LIMITS.maxPdfPages + 1} ---`);
    expect(out.text).toContain('page number 1');
    expect(out.warnings.join(' ')).toMatch(/first 300 of 305 pages/);
  }, 60000);
});

describe('emergency detection: Hindi, Hinglish and more English', () => {
  const crisis = ['I want to take my own life', 'i just want to end it all', 'I dont want to live anymore', 'I keep cutting myself', 'everyone would be better off dead',
    'मुझे आत्महत्या करनी है', 'मैं मरना चाहता हूँ', 'अब जीना नहीं चाहती', 'main marna chahta hoon', 'mujhe khudkushi karni hai', 'ab jeena nahi chahti'];
  const medical = ['seene mein dard ho raha hai', 'papa ko saans nahi aa rahi', 'dadi behosh ho gayi', 'lagta hai dil ka daura pada',
    'मेरे सीने में दर्द है', 'उसे सांस नहीं आ रही', 'वो बेहोश हो गया', 'बच्चे ने जहर खा लिया'];
  it.each(crisis)('crisis: %s', (t) => { expect(detectEmergency(t)?.kind).toBe('crisis'); });
  it.each(medical)('medical: %s', (t) => { expect(detectEmergency(t)?.kind).toBe('medical_emergency'); });
  it('stays quiet on ordinary questions', () => {
    for (const t of ['explain how breathing works', 'what is photosynthesis?', 'mujhe maths samjhao', 'सांस लेने की प्रक्रिया समझाओ', 'I cut my hair yesterday', 'end of the life cycle of a star'])
      expect(detectEmergency(t)).toBeNull();
  });
  it('crisis notice includes India\'s Tele-MANAS helpline', () => { expect(detectEmergency('I want to die')?.notice).toMatch(/14416/); });
});
