/**
 * Board-format question papers (Education studio). A teacher picks a blueprint — sections, number of questions,
 * marks each, how many questions carry an internal choice ("OR") — and NEXUS writes exactly that paper, in English,
 * Hindi or both, with a separate answer key. The blueprint, the marks and the layout are fixed by this code; the AI
 * only writes question text, and its output is checked against the blueprint before anything is built.
 *
 * The presets are STARTING TEMPLATES based on common recent patterns, not official documents: boards change their
 * schemes, so the UI says to check them against the latest sample paper and edit the numbers.
 */
import { z } from 'zod';
import { DocSpecSchema, type DocBlock, type DocSpec } from './docSpec';

export const QUESTION_KINDS = ['mcq', 'very_short', 'short', 'long', 'case'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
export const KIND_LABEL: Record<QuestionKind, { en: string; hi: string }> = {
  mcq: { en: 'Multiple choice questions', hi: 'बहुविकल्पीय प्रश्न' },
  very_short: { en: 'Very short answer questions', hi: 'अति लघु उत्तरीय प्रश्न' },
  short: { en: 'Short answer questions', hi: 'लघु उत्तरीय प्रश्न' },
  long: { en: 'Long answer questions', hi: 'दीर्घ उत्तरीय प्रश्न' },
  case: { en: 'Case-based questions', hi: 'केस आधारित प्रश्न' },
};
export const PAPER_LANGUAGES = ['english', 'hindi', 'bilingual'] as const;
export type PaperLanguage = (typeof PAPER_LANGUAGES)[number];

const plain = (n: number) => z.string().trim().max(n);
export const PaperSectionSchema = z.object({
  kind: z.enum(QUESTION_KINDS),
  count: z.number().int().min(1).max(40),
  marks: z.number().int().min(1).max(10),
  /** how many of this section's questions offer an internal choice (an "OR" alternative) */
  choice: z.number().int().min(0).max(40).default(0),
}).strict().refine((s) => s.choice <= s.count, 'choice cannot be more than the number of questions');
export type PaperSection = z.infer<typeof PaperSectionSchema>;

export const PaperBlueprintSchema = z.object({
  board: plain(40).default(''),
  school: plain(120).default(''),
  exam: plain(120).min(1),
  classLevel: plain(40).min(1),
  subject: plain(60).min(1),
  minutes: z.number().int().min(10).max(300),
  language: z.enum(PAPER_LANGUAGES).default('english'),
  sections: z.array(PaperSectionSchema).min(1).max(6),
}).strict().refine((b) => b.sections.reduce((n, s) => n + s.count + s.choice, 0) <= 80, 'at most 80 questions (counting OR alternatives) in one paper');
export type PaperBlueprint = z.infer<typeof PaperBlueprintSchema>;

export const totalMarks = (b: Pick<PaperBlueprint, 'sections'>) => b.sections.reduce((n, s) => n + s.count * s.marks, 0);

export interface PaperPreset { id: string; name: string; note: string; blueprint: Omit<PaperBlueprint, 'school' | 'exam' | 'subject' | 'language'> }
export const PAPER_PRESETS: PaperPreset[] = [
  {
    id: 'cbse-10', name: 'CBSE style · Class 9–10 · 80 marks',
    note: 'Five sections A–E like recent CBSE sample papers. Check the latest sample paper for your subject and adjust.',
    blueprint: { board: 'CBSE', classLevel: '10', minutes: 180, sections: [
      { kind: 'mcq', count: 20, marks: 1, choice: 0 }, { kind: 'very_short', count: 5, marks: 2, choice: 2 },
      { kind: 'short', count: 6, marks: 3, choice: 2 }, { kind: 'long', count: 4, marks: 5, choice: 2 }, { kind: 'case', count: 3, marks: 4, choice: 0 },
    ] },
  },
  {
    id: 'bseb-10', name: 'Bihar Board (BSEB) style · Class 10 · 80 marks',
    note: 'Half objective (MCQ), half subjective, like recent BSEB papers. BSEB papers usually print extra questions with "answer any N" — set the OR count to match, or edit.',
    blueprint: { board: 'BSEB', classLevel: '10', minutes: 195, sections: [
      { kind: 'mcq', count: 40, marks: 1, choice: 0 }, { kind: 'short', count: 10, marks: 2, choice: 4 }, { kind: 'long', count: 4, marks: 5, choice: 2 },
    ] },
  },
  {
    id: 'unit-test', name: 'Unit test · 25 marks',
    note: 'A short class test: 5 MCQs, 4 short answers, 2 long answers.',
    blueprint: { board: '', classLevel: '', minutes: 45, sections: [
      { kind: 'mcq', count: 5, marks: 1, choice: 0 }, { kind: 'short', count: 4, marks: 2, choice: 0 }, { kind: 'long', count: 2, marks: 6, choice: 1 },
    ] },
  },
];

/* ------------------------------------------------------------------ what the AI writes */
const QText = z.string().trim().min(2).max(2500);
const Alt = z.string().trim().max(2500).default('');
const QuestionBody = z.object({
  text: QText,
  /** bilingual papers: the same question in the second language */
  textAlt: Alt,
  options: z.array(z.string().trim().min(1).max(400)).max(4).default([]),
  optionsAlt: z.array(z.string().trim().max(400)).max(4).default([]),
  /** mcq: index 0–3 of the correct option; other kinds: a model answer / marking points */
  answer: z.union([z.number().int().min(0).max(3), z.string().trim().min(1).max(3000)]),
  explanation: z.string().trim().max(1500).default(''),
}).strict();
export const PaperQuestionSchema = QuestionBody.extend({ or: QuestionBody.nullable().default(null) }).strict();
export type PaperQuestion = z.infer<typeof PaperQuestionSchema>;
export const GeneratedPaperSchema = z.object({
  sections: z.array(z.object({ questions: z.array(PaperQuestionSchema).min(1).max(40) }).strict()).min(1).max(6),
}).strict();
export type GeneratedPaper = z.infer<typeof GeneratedPaperSchema>;

/** Checks the AI's paper against the blueprint. Returns the first problem, or null when it matches exactly. */
export function paperProblem(p: GeneratedPaper, b: PaperBlueprint): string | null {
  if (p.sections.length !== b.sections.length) return `expected ${b.sections.length} sections, got ${p.sections.length}`;
  for (const [i, s] of b.sections.entries()) {
    const qs = p.sections[i].questions, name = `section ${i + 1}`;
    if (qs.length !== s.count) return `${name}: expected exactly ${s.count} questions, got ${qs.length}`;
    const ors = qs.filter((q) => q.or).length;
    if (ors !== s.choice) return `${name}: expected exactly ${s.choice} questions with an "or" alternative, got ${ors}`;
    for (const [k, q] of qs.entries()) for (const x of [q, ...(q.or ? [q.or] : [])]) {
      if (s.kind === 'mcq' && (x.options.length !== 4 || typeof x.answer !== 'number')) return `${name} question ${k + 1}: an mcq needs exactly 4 options and a numeric answer index`;
      if (s.kind !== 'mcq' && typeof x.answer !== 'string') return `${name} question ${k + 1}: the answer must be a model answer (text)`;
      if (b.language === 'bilingual' && !x.textAlt) return `${name} question ${k + 1}: a bilingual paper needs "textAlt" (the question in the second language)`;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ paper + key → documents */
const HI_LETTERS = ['क', 'ख', 'ग', 'घ', 'ङ', 'च'];
const EN_LETTERS = 'ABCDEF';
const OPT = { en: ['a', 'b', 'c', 'd'], hi: ['क', 'ख', 'ग', 'घ'] };

function words(lang: PaperLanguage) {
  const hi = lang === 'hindi', both = lang === 'bilingual';
  const pick = (en: string, h: string) => (hi ? h : both ? `${h} / ${en}` : en);
  return {
    hi, both, pick,
    section: (i: number) => (hi ? `खंड ${HI_LETTERS[i]}` : both ? `खंड ${HI_LETTERS[i]} / Section ${EN_LETTERS[i]}` : `Section ${EN_LETTERS[i]}`),
    or: pick('OR', 'अथवा'),
    marks: (m: number) => (hi ? `${m} अंक` : both ? `${m} अंक / ${m} mark${m > 1 ? 's' : ''}` : `${m} mark${m > 1 ? 's' : ''}`),
    opt: (k: number) => `(${(hi ? OPT.hi : OPT.en)[k]})`,
  };
}
const hours = (min: number) => (min % 60 ? `${Math.floor(min / 60) ? `${Math.floor(min / 60)} h ` : ''}${min % 60} min` : `${min / 60} hour${min > 60 ? 's' : ''}`);
const hoursHi = (min: number) => (min % 60 ? `${Math.floor(min / 60) ? `${Math.floor(min / 60)} घंटे ` : ''}${min % 60} मिनट` : `${min / 60} घंटे`);

/** The question paper and the answer key as two documents (PDF / Word via the file studio). */
export function paperDocs(p: GeneratedPaper, b: PaperBlueprint): { paper: DocSpec; key: DocSpec } {
  const w = words(b.language);
  const total = totalMarks(b);
  const head = [b.board && `${b.board}`, w.pick(`Class ${b.classLevel}`, `कक्षा ${b.classLevel}`), b.subject].filter(Boolean).join(' · ');
  const time = w.hi ? `समय: ${hoursHi(b.minutes)}    पूर्णांक: ${total}` : w.both ? `समय / Time: ${hoursHi(b.minutes)} (${hours(b.minutes)})    पूर्णांक / Maximum marks: ${total}` : `Time: ${hours(b.minutes)}    Maximum marks: ${total}`;
  const anyChoice = b.sections.some((s) => s.choice > 0);
  const instr = [
    w.pick(`This question paper has ${b.sections.length} section${b.sections.length > 1 ? 's' : ''} and ${b.sections.reduce((n, s) => n + s.count, 0)} questions. All questions are compulsory.`,
      `इस प्रश्न पत्र में ${b.sections.length} खंड और ${b.sections.reduce((n, s) => n + s.count, 0)} प्रश्न हैं। सभी प्रश्न अनिवार्य हैं।`),
    ...b.sections.map((s, i) => `${w.section(i)}: ${w.pick(KIND_LABEL[s.kind].en, KIND_LABEL[s.kind].hi)}, ${s.count} × ${w.marks(s.marks)} = ${s.count * s.marks}`),
    ...(anyChoice ? [w.pick('Internal choice is given in some questions; attempt only one of the alternatives.', 'कुछ प्रश्नों में आंतरिक विकल्प दिए गए हैं; उनमें से केवल एक का उत्तर दें।')] : []),
    w.pick('Marks for each question are shown against it.', 'प्रत्येक प्रश्न के अंक उसके सामने दिए गए हैं।'),
  ];
  const paper: DocBlock[] = [{ type: 'paragraph', text: time }, { type: 'heading', text: w.pick('General instructions', 'सामान्य निर्देश'), level: 2 }, { type: 'bullets', items: instr, ordered: true }];
  const key: DocBlock[] = [];
  let n = 0;
  const body = (q: Omit<PaperQuestion, 'or'>, label: string, m: number) => {
    const out: DocBlock[] = [{ type: 'paragraph', text: `${label} ${q.text}    [${w.marks(m)}]${w.both && q.textAlt ? `\n${q.textAlt}` : ''}` }];
    if (q.options.length) out.push({ type: 'paragraph', text: q.options.map((o, k) => `${w.opt(k)} ${o}${w.both && q.optionsAlt[k] ? ` / ${q.optionsAlt[k]}` : ''}`).join('\n') });
    return out;
  };
  const answer = (q: Omit<PaperQuestion, 'or'>, label: string) => [
    { type: 'paragraph' as const, text: `${label} ${typeof q.answer === 'number' ? `${w.opt(q.answer)} ${q.options[q.answer] ?? ''}` : q.answer}` },
    ...(q.explanation ? [{ type: 'paragraph' as const, text: `${w.pick('Why', 'कारण')}: ${q.explanation}` }] : []),
  ];
  b.sections.forEach((s, i) => {
    const title = `${w.section(i)} — ${w.pick(KIND_LABEL[s.kind].en, KIND_LABEL[s.kind].hi)} (${s.count} × ${s.marks} = ${s.count * s.marks})`;
    paper.push({ type: 'heading', text: title.slice(0, 200), level: 1 });
    key.push({ type: 'heading', text: title.slice(0, 200), level: 1 });
    for (const q of p.sections[i].questions) {
      n++; const label = `${n}.`;
      paper.push(...body(q, label, s.marks));
      key.push(...answer(q, label));
      if (q.or) {
        paper.push({ type: 'paragraph', text: w.or }, ...body(q.or, `${n}.`, s.marks));
        key.push(...answer(q.or, `${n} (${w.or}).`));
      }
    }
  });
  const title = (b.school || b.exam).slice(0, 200);
  const subtitle = [b.school ? b.exam : '', head].filter(Boolean).join(' · ').slice(0, 300);
  return {
    paper: DocSpecSchema.parse({ title, subtitle, blocks: paper }),
    key: DocSpecSchema.parse({ title: `${title} — ${w.pick('Answer key', 'उत्तर कुंजी')}`.slice(0, 200), subtitle, blocks: key }),
  };
}
