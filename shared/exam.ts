/**
 * Exam answers: a question with fixed marking points (one mark each), written by NEXUS from the NCERT chapter. The AI reads
 * the photo and compares, but it cannot give marks freely: a point counts only when the student's own words are there (settleMarks).
 * This is an estimate, not a board's marking scheme, and the app says so. Shared by the browser and the server. Pure; tested.
 */
import { z } from 'zod';
import { topicById } from './teach';

export interface MarkPoint { id: string; /** the idea that earns the mark, as a line the student could write */ text: string; /** each group must be met without an AI; one must be met before an AI's mark is believed */ need: RegExp[]; /** the point of the lesson behind it, so that it is asked again on another day */ from?: string }
export interface ExamQuestion { id: string; topic: string; text: string; points: MarkPoint[] }
const w = (s: string) => new RegExp(`(?<![a-z])(?:${s})`, 'i');
const m = (id: string, text: string, need: RegExp[], from?: string): MarkPoint => ({ id, text, need, ...(from ? { from } : {}) });

export const QUESTIONS: ExamQuestion[] = [
  { id: 'photo-raw', topic: 'photosynthesis', text: 'Where does a plant get each of the things it needs for photosynthesis?', points: [
    m('co2', 'It takes carbon dioxide from the air through the stomata.', [w('carbon ?di ?oxide|co2|co₂'), w('air|atmosphere|stomata')], 'stomata'),
    m('water', 'It takes water from the soil through its roots.', [w('water|h2o'), w('soil|root|ground')], 'raw'),
    m('light', 'It gets light energy from the sun, which chlorophyll absorbs.', [w('sun|light'), w('chlorophyl|absorb|trap|energy')], 'light')] },
  { id: 'photo-steps', topic: 'photosynthesis', text: 'Describe the three main events that take place during photosynthesis.', points: [
    m('absorb', 'Chlorophyll absorbs light energy.', [w('chlorophyl'), w('absorb|trap|captur|catch|light')], 'light'),
    m('split', 'Light energy changes into chemical energy, and water splits into hydrogen and oxygen.', [w('water|h2o'), w('split|break|hydrogen')]),
    m('reduce', 'Carbon dioxide is reduced to carbohydrate (glucose).', [w('carbon ?di ?oxide|co2|co₂'), w('carbohydrate|glucose|sugar|reduc')], 'out')] },
  { id: 'acid', topic: 'digestion', text: 'What is the role of the acid in our stomach?', points: [
    m('medium', 'It makes the stomach acidic, so that the enzyme pepsin can work.', [w('acidic|acid|medium'), w('pepsin|enzyme')], 'stomach'),
    m('germs', 'It kills the germs that come in with the food.', [w('kill|destroy'), w('germ|bacteria|microb|micro-?organism')])] },
  { id: 'villi', topic: 'digestion', text: 'How is the small intestine designed to absorb digested food?', points: [
    m('fingers', 'Its inner lining has many finger-like projections called villi.', [w('vill[iu]|finger')], 'villi'),
    m('area', 'The villi increase the surface area for absorption.', [w('surface|area'), w('increase|large|more|huge|big')], 'villi'),
    m('vessels', 'The villi are richly supplied with blood vessels, which take the food to every cell.', [w('blood|capillar'), w('cell|vessel|suppl|carr|transport|capillar')], 'villi')] },
  { id: 'aero', topic: 'respiration', text: 'Give three differences between aerobic and anaerobic respiration.', points: [
    m('oxygen', 'Aerobic respiration uses oxygen; anaerobic respiration takes place without it.', [w('oxygen|o2|air'), w('without|absen|no |not |lack')], 'aerobic'),
    m('products', 'Aerobic gives carbon dioxide and water; anaerobic gives ethanol and carbon dioxide, or lactic acid.', [w('water|h2o'), w('ethanol|alcohol|lactic')], 'yeast'),
    m('energy', 'Aerobic sets free much more energy than anaerobic.', [w('energy|atp'), w('more|less|greater|large|high|low')], 'aerobic')] },
  { id: 'cramps', topic: 'respiration', text: 'Why do our muscles get cramps during sudden, hard activity?', points: [
    m('lack', 'The muscle cells do not get enough oxygen.', [w('oxygen|o2'), w('lack|less|not|enough|short|absen|without')], 'cramps'),
    m('lactic', 'Pyruvate is then broken down into lactic acid.', [w('lactic')], 'cramps'),
    m('build', 'The lactic acid builds up in the muscles and causes cramps.', [w('build|built|accumulat|collect|deposit|store'), w('cramp|lactic|pain')], 'cramps')] },
  { id: 'alveoli', topic: 'breathing', text: 'How are the alveoli designed to make the exchange of gases as large as possible?', points: [
    m('area', 'There are very many balloon-like alveoli, which give a very large surface.', [w('surface|area|many|million|balloon'), w('large|increase|huge|big|more|million|maxim')], 'alveoli'),
    m('thin', 'Their walls are very thin, so gases pass through easily.', [w('thin')], 'alveoli'),
    m('vessels', 'They are covered with a dense network of blood vessels.', [w('blood|capillar')], 'exchange')] },
  { id: 'double', topic: 'heart', text: 'What is double circulation, and why is it necessary in human beings?', points: [
    m('twice', 'Blood passes through the heart twice in one complete round of the body.', [w('twice|two times|2 times|double')], 'double'),
    m('path', 'Once it goes to the lungs for oxygen, and once to the rest of the body.', [w('lung'), w('body|organ')], 'left'),
    m('why', 'It keeps the two kinds of blood apart, so the body gets a rich supply of oxygen for its high energy needs.', [w('separat|apart|mix|not mix'), w('oxygen|energy')], 'apart')] },
  { id: 'arteries', topic: 'heart', text: 'Give three differences between arteries and veins.', points: [
    m('way', 'Arteries carry blood away from the heart; veins bring it back.', [w('away|from'), w('back|towards?|to the heart')], 'pipes'),
    m('wall', 'Arteries have thick, elastic walls because the pressure is high; the walls of veins are thinner.', [w('thick|elastic'), w('thin|pressure')], 'pipes'),
    m('valves', 'Veins have valves so that blood cannot flow backwards; arteries do not.', [w('valve')], 'pipes')] },
  { id: 'xylem', topic: 'plant-transport', text: 'Give three differences between transport in xylem and transport in phloem.', points: [
    m('what', 'Xylem carries water and minerals; phloem carries food.', [w('water|mineral'), w('food|sugar|sucrose|glucose')], 'xylem'),
    m('ways', 'Xylem carries upwards only; phloem carries both up and down.', [w('up|one'), w('both|down')], 'ways'),
    m('energy', 'Phloem uses energy from ATP; xylem depends on transpiration pull and root pressure.', [w('energy|atp'), w('transpiration|pull|pressure|physical|no energy|without|not')], 'energy')] },
  { id: 'transpiration', topic: 'plant-transport', text: 'Give two ways in which transpiration helps a plant.', points: [
    m('pull', 'It creates a pull that draws water and minerals up from the roots.', [w('pull|suction|upward|absor|rise|up'), w('water|mineral')], 'pull'),
    m('cool', 'It cools the plant.', [w('cool|temperature|heat')])] },
  { id: 'nephron', topic: 'excretion', text: 'Describe the structure of a nephron and how it makes urine.', points: [
    m('cup', 'A nephron has a cup-shaped Bowman’s capsule at one end.', [w('bowman|cup|capsule')], 'nephron'),
    m('glom', 'Inside the cup lies a bunch of thin-walled capillaries, the glomerulus.', [w('glomerul|capillar')], 'nephron'),
    m('filter', 'Blood is filtered here, and the filtrate collects in the capsule.', [w('filt')], 'nephron'),
    m('back', 'Glucose, amino acids, salts and most of the water are taken back as the liquid flows along the tubule.', [w('re-?absor|taken back|absorb'), w('glucose|amino|salt|water')], 'back'),
    m('out', 'What is left is urine, which goes through the collecting duct to the ureter.', [w('urine'), w('duct|ureter|collect|left|remain')], 'path')] },
  { id: 'amount', topic: 'excretion', text: 'How is the amount of urine we make controlled?', points: [
    m('water', 'It depends on how much extra water is in the body: with more extra water, less is taken back.', [w('water'), w('excess|extra|more|re-?absor|how much')], 'back'),
    m('waste', 'It depends on how much dissolved waste, such as urea, has to be removed.', [w('waste|urea'), w('dissolv|remov|excret|how much|amount')], 'what')] },
];
export const questionById = (id: string) => QUESTIONS.find((q) => q.id === id);

/* ------------------------------------------------------------------ marking */
export type Grade = 'full' | 'half' | 'none';
export interface PointMark { id: string; grade: Grade; /** the student's words */ quote: string; /** what to add for the full mark */ fix: string }
export interface Marked { /** the answer as it was read */ read: string; marks: PointMark[]; by: 'ai' | 'words'; /** words the AI could not make out */ unclear: boolean }
export const WORTH: Record<Grade, number> = { full: 1, half: 0.5, none: 0 };
export const total = (marks: { grade: Grade }[]) => marks.reduce((n, x) => n + WORTH[x.grade], 0);
export const showMarks = (n: number) => (n % 1 ? `${Math.floor(n) || ''}½` : String(n));
export const MarkRequestSchema = z.object({ question: z.string().max(40), /** a photo of the handwritten answer… */ image: z.string().max(900_000).optional(), /** …or the answer as text */ text: z.string().trim().max(3000).optional() }).strict().refine((r) => !!r.image !== !!r.text, 'send a photo or a text');
export type MarkRequest = z.infer<typeof MarkRequestSchema>;

const flat = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
/** What the AI gives is checked: its quote must stand in the answer and hold a word the point is about, or the mark is not given. Points it left out get none. */
export function settleMarks(q: ExamQuestion, read: string, raw: PointMark[]): PointMark[] {
  const all = ` ${flat(read)} `;
  return q.points.map((p) => {
    const g = raw.find((x) => x.id === p.id); const fix = (g?.fix ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || `Write: ${p.text}`; const quote = (g?.quote ?? '').trim().slice(0, 240); const f = flat(quote);
    if (!g || g.grade === 'none') return { id: p.id, grade: 'none', quote: '', fix };
    if (!f || !all.includes(` ${f} `) || !p.need.some((r) => r.test(quote))) return { id: p.id, grade: 'none', quote: '', fix };
    return { id: p.id, grade: g.grade, quote, fix: g.grade === 'full' ? '' : fix };
  });
}
/** without an AI (typed answers only): by the words a right answer needs */
export function markTextByWords(q: ExamQuestion, text: string): PointMark[] {
  const parts = text.split(/(?<=[.!?\n])\s*/).filter((x) => x.trim() && !/\b(?:do ?n[o']?t|do not|dont) know\b|\bno idea\b|\bpata nahi\b/i.test(x));
  return q.points.map((p) => {
    const best = parts.map((s) => ({ s: s.trim(), n: p.need.filter((r) => r.test(s)).length })).sort((a, b) => b.n - a.n)[0]; const long = text.trim().split(/\s+/).length >= 3;
    const grade: Grade = !best || !long || !best.n ? 'none' : best.n === p.need.length ? 'full' : 'half';
    return { id: p.id, grade, quote: grade === 'none' ? '' : best.s.slice(0, 240), fix: grade === 'full' ? '' : `Write: ${p.text}` };
  });
}

/* ------------------------------------------------------------------ what is kept on the device */
export interface Tried { /** best result so far */ best: number; last: number; at: number; /** how often */ n: number }
export type ExamLog = Record<string, Tried>;
const LogSchema = z.record(z.string().max(40), z.object({ best: z.number().min(0).max(10), last: z.number().min(0).max(10), at: z.number(), n: z.number().int().min(1).max(9999) }));
export const readLog = (x: unknown): ExamLog => { const r = LogSchema.safeParse(x); return r.success ? Object.fromEntries(Object.entries(r.data).filter(([k]) => questionById(k))) : {}; };
/** the next question: one never tried, else the one that went worst (the oldest of equals); never the one just answered */
export function nextQuestion(log: ExamLog, after: string | null = null): ExamQuestion {
  const rest = QUESTIONS.filter((q) => q.id !== after); const fresh = rest.find((q) => !log[q.id]); if (fresh) return fresh;
  return [...rest].sort((a, b) => log[a.id].last / a.points.length - log[b.id].last / b.points.length || log[a.id].at - log[b.id].at)[0];
}
/** topics where marks were lost in the latest answers, the weakest first */
export function weakTopics(log: ExamLog): { id: string; name: string; got: number; of: number }[] {
  const by = new Map<string, { got: number; of: number }>(); for (const q of QUESTIONS) { const t = log[q.id]; if (!t) continue; const x = by.get(q.topic) ?? { got: 0, of: 0 }; by.set(q.topic, { got: x.got + t.last, of: x.of + q.points.length }); }
  return [...by].filter(([, x]) => x.got / x.of < 0.8).sort((a, b) => a[1].got / a[1].of - b[1].got / b[1].of).map(([id, x]) => ({ id, name: topicById(id)!.short, ...x }));
}
