/** One exam question: written on paper, photographed, marked. No React here, so it can be tested. */
import { markTextByWords, nextQuestion, questionById, readLog, showMarks, total, type ExamLog, type ExamQuestion, type Marked } from '../../shared/exam';

export interface ExamState { stage: 'ask' | 'marking' | 'marked'; q: ExamQuestion; log: ExamLog; result: Marked | null; /** the photo, shown next to what was read; never saved */ photo: string | null; error: string }
export interface ExamDeps { mark: (body: unknown) => Promise<unknown>; say: (t: string, by: 'ai' | 'words' | null) => void; heard: (t: string) => void; act: (m: 'curious' | 'proud' | 'confused' | 'listening') => void; load: () => Promise<unknown>; save: (l: ExamLog) => void; /** points of the lesson to come back to on another day */ missed: (topic: string, ids: string[]) => void; changed: () => void; now?: () => number }

export class Exam {
  s: ExamState = { stage: 'ask', q: nextQuestion({}), log: {}, result: null, photo: null, error: '' }; private turn = 0; private ready: Promise<void>;
  constructor(private d: ExamDeps) { this.ready = d.load().then((x) => { this.put({ log: readLog(x) }); }, () => undefined); }
  private put(p: Partial<ExamState>) { this.s = { ...this.s, ...p }; this.d.changed(); }
  /** a new question: the one asked for, or the one that is due */
  async ask(id?: string) {
    await this.ready; this.turn++; const q = (id && questionById(id)) || nextQuestion(this.s.log, this.s.stage === 'marked' ? this.s.q.id : null); this.put({ stage: 'ask', q, result: null, photo: null, error: '' });
    this.d.say(`${q.text} This one is for ${q.points.length} marks. Write it on paper and show me a photo.`, null); this.d.act('curious');
  }
  again() { return this.ask(this.s.q.id); }
  stop() { this.turn++; if (this.s.stage === 'marking') this.put({ stage: 'ask' }); }
  fail(error: string) { this.put({ stage: this.s.result ? 'marked' : 'ask', error }); }
  /** a photo (data URL) */
  photo(url: string) { return this.run({ image: url }, url); }
  /** an answer in words: typed, spoken, or the reading of the photo put right */
  text(t: string, heard = true) { if (heard) this.d.heard(t); return this.run({ text: t.trim().slice(0, 3000) }, this.s.photo); }
  private async run(body: { image: string } | { text: string }, photo: string | null): Promise<void> {
    await this.ready; const q = this.s.q, turn = ++this.turn; this.put({ stage: 'marking', photo, error: '' }); this.d.act('listening'); let r: Marked;
    try { const raw = await this.d.mark({ question: q.id, ...body }) as Marked; if (typeof raw?.read !== 'string' || !Array.isArray(raw.marks)) throw new Error('The answer from the server was not complete.'); r = raw; }
    catch (e) {
      if (turn !== this.turn) return;
      if ('image' in body) { this.fail(`I could not mark the photo. ${(e as Error).message} You can also type your answer.`); this.d.act('confused'); return; }
      r = { read: body.text, marks: markTextByWords(q, body.text), by: 'words', unclear: false };
    }
    if (turn !== this.turn) return;
    if (!r.read.trim()) { this.fail('I could not find an answer in that photo. Try again in better light, with the whole page in the picture.'); this.d.act('confused'); return; }
    const got = total(r.marks), old = this.s.log[q.id]; const log = { ...this.s.log, [q.id]: { best: Math.max(got, old?.best ?? 0), last: got, at: this.d.now?.() ?? Date.now(), n: (old?.n ?? 0) + 1 } }; this.d.save(log); this.put({ stage: 'marked', result: r, log });
    const lost = r.marks.filter((m) => m.grade !== 'full'); this.d.missed(q.topic, [...new Set(lost.flatMap((m) => q.points.find((p) => p.id === m.id)?.from ?? []))]);
    this.d.say(!lost.length ? `Full marks! ${q.points.length} out of ${q.points.length}.` : `I would give this ${showMarks(got)} out of ${q.points.length}. ${lost[0].fix.replace(/^Write: /, 'You could add: ')}`, r.by); this.d.act(lost.length ? 'curious' : 'proud');
  }
}
