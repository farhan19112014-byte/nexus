/** One lesson: he explains, then the student teaches and he is the pupil. No picture and no React here, so it can be tested. */
import { dayOf, dueToday, freshTopic, GAPS, inDays, inHindi, isCopied, LIFE_PROCESSES, markByWords, meter, readProgress, replyByWords, settle, topicById, type Heard, type Mark, type Point, type Progress, type Topic } from '../../shared/teach';

export type Mood = 'confused' | 'curious' | 'aha' | 'proud' | 'listening';
export type Stage = 'chapter' | 'explain' | 'teach' | 'done' | 'fix' | 'fixed';
export interface LessonState { stage: Stage; topic: Topic | null; /** the one point of a quick fix */ only: string | null; progress: Progress; /** his last words */ says: string; mood: Mood; busy: boolean; /** points that were just understood */ fresh: string[]; /** points he has looked up for the student */ shown: string[]; /** who judged last: the AI, or the word check while it is not there */ by: Heard['by'] | null; tries: number }
export interface Deps { ask: (body: unknown) => Promise<unknown>; say: (text: string, by: Heard['by'] | null) => void; heard: (text: string) => void; act: (m: Mood) => void; load: () => Promise<unknown>; save: (p: Progress, due: string | null) => void; changed: () => void; end: () => void; now?: () => Date }

const LEAVE = /^\s*(?:nexus[,\s]+)?(?:please )?(?:stop|exit|quit|leave|end|close|finish|band karo|bas|bye)(?: (?:the )?(?:lesson|class|teaching|chapter|karo|now|it))*[\s.!]*$/i;
const MINE = /^\s*(?:ok(?:ay)?[,\s]+)?(?:my turn|i(?:'|’)?m ready|ready|let me (?:teach|try|explain)|i(?:'|’)?ll (?:teach|try|explain)(?: you)?|(?:ab )?meri baari|main (?:padhata|padhati|samjhata|samjhati) hoo?n|start)[\s.!]*$/i;
const STUCK = /^\s*(?:i(?:'|’)?m stuck|stuck|help(?: me)?|hint|i (?:forgot|don(?:'|’)?t (?:know|remember))|bhool gaya|bhool gayi|yaad nahi|pata nahi)[\s.!]*$/i;

export class Session {
  s: LessonState = { stage: 'chapter', topic: null, only: null, progress: {}, says: '', mood: 'curious', busy: false, fresh: [], shown: [], by: null, tries: 0 };
  private talk: { who: 'student' | 'nexus'; text: string }[] = []; private waiting: string[] = []; private turn = 0; private ready: Promise<void>;
  constructor(private d: Deps) { this.ready = d.load().then((p) => { this.put({ progress: readProgress(p) }); }, () => undefined); }
  private now() { return this.d.now?.() ?? new Date(); }
  private put(p: Partial<LessonState>) { this.s = { ...this.s, ...p }; this.d.changed(); }
  get chapter() { return LIFE_PROCESSES; }
  topicState(id: string) { return this.s.progress[id] ?? freshTopic(); }
  /** the points he still does not understand */
  open(): Point[] { const { topic, only } = this.s; if (!topic) return []; if (only) return this.s.stage === 'fixed' ? [] : topic.points.filter((x) => x.id === only); const st = this.topicState(topic.id); return topic.points.filter((x) => !st.points[x.id]?.ok); }
  understood() { return this.s.topic ? meter(this.s.topic, this.topicState(this.s.topic.id)) : 0; }
  /** he is the pupil now */
  get pupil() { return this.s.stage === 'teach' || this.s.stage === 'fix'; }
  private keep(id: string, change: (t: ReturnType<typeof freshTopic>) => ReturnType<typeof freshTopic>) {
    const progress = { ...this.s.progress, [id]: change(structuredClone(this.topicState(id))) }; const due = Object.values(progress).flatMap((x) => (x.due ? [x.due] : [])).sort()[0] ?? null; this.put({ progress }); this.d.save(progress, due);
  }
  private speak(text: string, mood: Mood, by: Heard['by'] | null = null) { this.talk = [...this.talk, { who: 'nexus' as const, text }].slice(-6); this.put({ says: text, mood }); this.d.say(text, by); this.d.act(mood); }

  async menu() { await this.ready; this.stop(); this.put({ stage: 'chapter', topic: null, only: null, says: '', fresh: [], shown: [] }); }
  async explain(id: string) { await this.ready; const topic = topicById(id); if (!topic) return; this.stop(); this.put({ stage: 'explain', topic, only: null, says: '', fresh: [], shown: [], tries: 0 }); }
  /** "now you teach me": the board is wiped, and he sits down with an empty notebook; a topic already finished starts again */
  async swap(id = this.s.topic?.id) {
    await this.ready; const topic = id ? topicById(id) : null; if (!topic) return; this.stop(); if (meter(topic, this.topicState(topic.id)) === 1) this.keep(topic.id, (t) => ({ ...t, points: Object.fromEntries(Object.entries(t.points).map(([k, v]) => [k, { ...v, ok: false }])) }));
    this.talk = []; this.put({ stage: 'teach', topic, only: null, fresh: [], shown: [], tries: 0 }); this.speak(`Okay, now you are the teacher and I know nothing about ${topic.short.toLowerCase()}. ${this.open()[0].ask}`, 'curious');
  }
  /** a minute on one point from another day; false when nothing is due */
  async fix(): Promise<boolean> { await this.ready; const due = dueToday(this.s.progress, this.now()); if (!due) return false; this.stop(); this.talk = []; this.put({ stage: 'fix', topic: due.topic, only: due.point.id, fresh: [], shown: [], tries: 0 }); this.speak(due.point.ask, 'curious'); return true; }
  async due() { await this.ready; return dueToday(this.s.progress, this.now()); }
  /** not today: he asks again tomorrow, and says no more about it */
  async later() { const due = await this.due(); if (due) for (const [id, st] of Object.entries(this.s.progress)) if (st.due && st.due <= dayOf(this.now())) this.keep(id, (t) => ({ ...t, due: inDays(this.now(), 1) })); }
  /** marks lost in an exam answer: he comes back to those points tomorrow */
  async missed(id: string, points: string[]) { await this.ready; const topic = topicById(id); const ids = points.filter((x) => topic?.points.some((y) => y.id === x)); if (ids.length) this.keep(id, (t) => { for (const x of ids) t.points[x] = { ok: false, slips: (t.points[x]?.slips ?? 0) + 1 }; const tomorrow = inDays(this.now(), 1); return { ...t, due: t.due && t.due < tomorrow ? t.due : tomorrow }; }); }
  leave() { this.stop(); this.d.end(); }
  private stop() { this.turn++; this.waiting = []; if (this.s.busy) this.put({ busy: false }); }

  /** what the student says; false = this is not for the lesson (a question while he explains goes to the normal conversation) */
  hear(text: string): boolean {
    if (LEAVE.test(text)) { this.d.heard(text); this.leave(); return true; }
    if (this.s.stage === 'explain' && MINE.test(text)) { this.d.heard(text); void this.swap(); return true; }
    if (!this.pupil) return false; this.d.heard(text); if (STUCK.test(text)) { this.stuck(); return true; }
    if (this.s.busy) { this.waiting.push(text); return true; } void this.listen(text); return true;
  }
  /** he looks it up in his book and shows it; the student still has to say it */
  stuck() {
    const pt = this.open().find((x) => !this.s.shown.includes(x.id)) ?? this.open()[0]; const topic = this.s.topic; if (!pt || !topic) return;
    this.keep(topic.id, (t) => ({ ...t, points: { ...t.points, [pt.id]: { ok: false, slips: (t.points[pt.id]?.slips ?? 0) + 1 } }, due: t.due && t.due > dayOf(this.now()) ? t.due : inDays(this.now(), 1) }));
    this.put({ shown: [...new Set([...this.s.shown, pt.id])] }); this.speak('No problem, I looked it up in the book. It is on the board. Can you tell me the same thing in your own words?', 'curious');
  }
  async listen(said: string): Promise<void> {
    const topic = this.s.topic; if (!topic) return; const turn = ++this.turn, open = this.open().map((x) => x.id); this.put({ busy: true, fresh: [] }); this.d.act('listening');
    let r: Heard; const before = this.talk.slice(-4);
    try { const raw = await this.d.ask({ topic: topic.id, open, said: said.slice(0, 1500), before }) as Heard; if (typeof raw?.reply !== 'string' || !Array.isArray(raw.marks)) throw new Error('bad answer'); r = { marks: settle(topic, open, said, raw.marks), reply: raw.reply, by: 'ai' }; }
    catch { const marks = isCopied(said, topic) ? null : markByWords(topic, open, said); r = { marks: marks ?? [], by: 'words', reply: marks ? replyByWords(topic, open, said, marks) : inHindi(said) ? 'Yeh toh board wali lines hain! Apne shabdon mein samjhao na.' : 'Hey, that is what the board said! Can you tell me in your own words?' }; }
    if (turn !== this.turn) return; this.talk = [...this.talk, { who: 'student' as const, text: said.slice(0, 600) }]; this.take(topic, r); this.put({ busy: false }); const next = this.waiting.splice(0).join(' '); if (next && this.pupil) await this.listen(next);
  }
  private take(topic: Topic, r: Heard) {
    const clear = r.marks.filter((m) => m.verdict === 'clear').map((m) => m.id), wrong = r.marks.filter((m: Mark) => m.verdict === 'wrong').map((m) => m.id); const one = this.s.only; const tomorrow = inDays(this.now(), 1);
    this.keep(topic.id, (t) => { for (const id of clear) t.points[id] = { ok: true, slips: t.points[id]?.slips ?? 0 }; for (const id of wrong) t.points[id] = { ok: false, slips: (t.points[id]?.slips ?? 0) + 1 }; if ((clear.length || wrong.length) && !one) t.due = tomorrow; return t; });
    this.put({ fresh: clear, by: r.by, tries: clear.length ? 0 : this.s.tries + 1 });
    if (one && clear.includes(one)) {
      this.keep(topic.id, (t) => { const all = meter(topic, t) === 1; t.points[one] = { ok: true, slips: Math.max(0, t.points[one].slips - 1) }; t.due = all ? inDays(this.now(), GAPS[Math.min(GAPS.length - 1, t.round + 1)]) : tomorrow; if (all) t.round++; return t; });
      this.put({ stage: 'fixed' }); this.speak(r.reply, 'proud', r.by); return;
    }
    if (!one && !this.open().length) { this.keep(topic.id, (t) => ({ ...t, doneAt: this.now().getTime(), round: 0, due: tomorrow })); this.put({ stage: 'done' }); this.speak(r.reply, 'proud', r.by); return; }
    this.speak(r.reply, clear.length ? 'aha' : wrong.length ? 'confused' : this.s.tries > 1 ? 'confused' : 'curious', r.by);
  }
}
/** how he brings it up on another day */
export function offerText(due: { topic: Topic; point: Point; why: 'slipped' | 'open' | 'again' }): string {
  const about = due.topic.short.toLowerCase(); return due.why === 'slipped' ? `One part of ${about} was tricky last time. Shall we fix it in 60 seconds?` : due.why === 'open' ? `I still don’t get one thing about ${about}. Can you explain it to me in 60 seconds?` : `You taught me ${about}. Let’s see if we both still remember it. 60 seconds?`;
}
