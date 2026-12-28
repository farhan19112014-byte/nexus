/** The lesson on the whiteboard: the chapter, his explanation, then his notebook that fills as the student teaches him. */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { companion, kv, memory, api } from '../core/runtime';
import { useSnapshot } from '../components/hooks';
import { Icon } from '../components/Icon';
import { Line } from '../scientist/Whiteboard';
import { parseBoard } from '../scientist/board';
import { meter } from '../../shared/teach';
import { lesson } from './gate';
import { offerText, Session, type Mood } from './session';
import { Exam } from './exam';
import { ExamButtons, ExamSheet } from './ExamSheet';
import './teach.css';

const FACE: Record<Mood, [string, string | null, number]> = { confused: ['confused', 'confused', 7], curious: ['curious', 'head_tilt', 7], aha: ['excited', 'nod', 4], proud: ['success', 'celebrate', 6], listening: ['interested', null, 12] };
const act = (m: Mood) => { if (memory.settings.quietMode) return; const [face, move, seconds] = FACE[m]; companion.setExpression(face, { seconds }); if (move && !memory.settings.reducedMotion) void companion.playSkill(move); };
let v = 0; const subs = new Set<() => void>(); const changed = () => { v++; subs.forEach((f) => f()); lesson.changed(); };
export const session = new Session({
  ask: (b) => api.task('/api/teach/listen', b, undefined, 25_000), heard: (t) => { companion.localTurn(t); }, act, changed, end: () => { companion.stopSpeaking(); lesson.set(null); },
  say: (t, by) => companion.announce(t, by === 'ai' ? { note: 'NEXUS as your pupil (AI).' } : {}),
  load: () => kv.get('kv', 'teach.progress'), save: (p, due) => { void kv.put('kv', p, 'teach.progress').catch(() => companion.notifications.push('error', 'Your lesson could not be saved on this device.', { react: false })); void kv.put('kv', due, 'teach.due').catch(() => undefined); },
});
export const exam = new Exam({
  mark: (b) => api.task('/api/exam/mark', b, undefined, 60_000), heard: (t) => { companion.localTurn(t); }, act: (m) => act(m), changed, missed: (id, ids) => { void session.missed(id, ids); },
  say: (t, by) => companion.announce(t, by === 'ai' ? { note: 'Marked by NEXUS (AI). An estimate.' } : {}),
  load: () => kv.get('kv', 'exam.log'), save: (l) => { void kv.put('kv', l, 'exam.log').catch(() => companion.notifications.push('error', 'Your marks could not be saved on this device.', { react: false })); },
});
let paper = false;   // an exam question is on the board instead of the lesson
const LEAVE = /^\s*(?:nexus[,\s]+)?(?:please )?(?:stop|exit|quit|leave|end|close|finish|band karo|bas|bye)(?: (?:the )?(?:exam|test|question|lesson|now|it))*[\s.!]*$/i;
const leaveAll = () => { exam.stop(); paper = false; session.leave(); };
export async function startExam(id?: string) { await session.menu(); paper = true; await enter(); await exam.ask(id); }
const toChapter = async () => { exam.stop(); paper = false; companion.stopSpeaking(); await session.menu(); };
const use = () => { useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => v); return session.s; };
const enter = async () => { await companion.setMode('scientist'); lesson.set({ hear: (t) => { if (!paper) return session.hear(t); if (LEAVE.test(t)) { companion.localTurn(t); leaveAll(); return true; } if (exam.s.stage !== 'ask') return false; void exam.text(t); return true; }, pupil: () => (paper ? exam.s.stage !== 'marked' : session.pupil), leave: leaveAll }); };
export async function startLesson() { exam.stop(); paper = false; await session.menu(); await enter(); }
export async function startFix() { exam.stop(); paper = false; if (await session.fix()) await enter(); }
/** a topic from another day: he speaks first, once a day, and takes no for an answer */
export async function offer(): Promise<string | null> { const due = await session.due(); return due ? offerText(due) : null; }

const plain = (board: string) => board.split('\n').filter((l) => !l.startsWith('=')).map((l) => l.replace(/^#+ |^- |^> |^\d+\. /, '').replace(/\*\*/g, '')).map((l) => (/[.?!:]$/.test(l) ? l : `${l}.`)).join(' ');
const NONE = new Map<number, number>();
function Meter({ k, big }: { k: number; big?: boolean }) { const n = Math.round(k * 100); return <span className={`t-meter${big ? ' big' : ''}`} role="meter" aria-label="What NEXUS understands" aria-valuemin={0} aria-valuemax={100} aria-valuenow={n}><i style={{ width: `${n}%` }} /></span>; }

function Explain({ board }: { board: string }) {
  const blocks = useMemo(() => parseBoard(board), [board]), total = blocks.at(-1)?.to ?? 0; const calm = memory.settings.reducedMotion; const [pen, setPen] = useState(calm ? 1e9 : 0); const voice = memory.settings.voiceOutput && companion.tts.supported;
  useEffect(() => { if (voice) companion.readAloud(plain(board)); return () => companion.stopSpeaking(); }, [board]); // eslint-disable-line react-hooks/exhaustive-deps
  const writing = pen < total; useEffect(() => { if (!writing) return; const t = setInterval(() => setPen((p) => p + 1), voice ? 300 : 110); return () => clearInterval(t); }, [writing, voice]);
  useEffect(() => { if (calm) return; void companion.playSkill('point_right'); const t = setTimeout(() => void companion.playSkill('adjust_outfit'), 6000); return () => clearTimeout(t); }, [board, calm]);
  // a question in between is answered on a note, and the lesson stays on the board
  const snap = useSnapshot(); const [since] = useState(Date.now); const a = [...snap.messages].reverse().find((m) => m.role === 'assistant' && m.at > since); const [shut, setShut] = useState(''); const note = a && a.id !== shut && (a.text || a.status !== 'complete') ? a : null;
  return (<>
    <div className="sb-body" tabIndex={0}><div className="chalk t-explain">{blocks.map((b) => <Line key={b.from} b={b} pen={pen} refs={NONE} />)}
      {!writing && <p className="t-src">From <a href={session.chapter.source.url} target="_blank" rel="noreferrer noopener">{session.chapter.source.title}</a></p>}</div></div>
    {note && <div className="t-note" role="status"><button type="button" aria-label="Close" onClick={() => setShut(note.id)}><Icon name="close" size={14} /></button><p>{note.text.replace(/^#+ .*$/gm, '').replace(/^[-=>]\s*/gm, '').replace(/[*#]|\[\d+\]/g, '').replace(/\n{2,}/g, '\n').trim() || 'Thinking…'}</p></div>}
    {writing && <button type="button" className="t-skip" onClick={() => setPen(1e9)}>Write it all</button>}
  </>);
}

export function LessonBoard() {
  const s = use(); const topic = s.topic; const st = topic ? session.topicState(topic.id) : null; const open = session.open(); const chapter = session.chapter; const k = session.understood();
  const next = chapter.topics.find((x) => x.id !== topic?.id && meter(x, s.progress[x.id]) < 1);
  if (paper) return (
    <div className="sci-board t-board" role="region" aria-label="Exam question" data-testid="exam" data-stage={exam.s.stage}>
      <div className="sb-face"><ExamSheet x={exam} /></div>
      <div className="sb-tray"><span className="sb-acts"><ExamButtons x={exam} /><button type="button" onClick={() => void toChapter()}>Learn the chapter</button><button type="button" onClick={leaveAll} data-testid="leave-lesson">Leave</button></span></div>
    </div>);
  return (
    <div className="sci-board t-board" role="region" aria-label="Lesson" data-testid="lesson" data-stage={s.stage} data-busy={s.busy ? '1' : '0'}>
      <div className="sb-face">
        {s.stage === 'chapter' && <div className="sb-body" tabIndex={0}><div className="chalk">
          <h2 className="cl cl-title on done"><span className="c-words">{chapter.title}</span></h2><p className="t-sub">{chapter.className}. I explain a topic, then you teach it back to me.</p>
          <ol className="t-topics">{chapter.topics.map((x) => { const m = meter(x, s.progress[x.id]); return <li key={x.id}><button type="button" onClick={() => void session.explain(x.id)} data-testid={`topic-${x.id}`}><b>{x.title}</b><Meter k={m} /><small>{m === 1 ? 'I got it all' : m ? `${Math.round(m * x.points.length)} of ${x.points.length}` : 'New'}</small></button></li>; })}</ol></div></div>}
        {s.stage === 'explain' && topic && <Explain key={topic.id} board={topic.board} />}
        {(session.pupil || s.stage === 'done' || s.stage === 'fixed') && topic && <div className="sb-body" tabIndex={0}><div className="chalk t-teach">
          <h2 className="cl cl-title on done t-title"><small>{topic.title}</small><span className="c-words">{s.only ? 'One minute' : s.stage === 'done' ? 'Now I get it!' : 'You are the teacher'}</span></h2>
          {!s.only && <div className="t-head"><span>What I understand</span><Meter k={k} big /><b>{Math.round(k * 100)}%</b></div>}
          <div className={`t-says ${s.mood}`} role="status" data-testid="pupil-says">{s.busy ? <p className="t-dots" aria-label="NEXUS is thinking about it"><i /><i /><i /></p> : <p>{s.says}</p>}</div>
          <h3 className="cl cl-head on done"><span className="c-words">My notebook</span></h3>
          <ul className="t-notes">{topic.points.filter((x) => !s.only || x.id === s.only).map((x) => { const ok = s.only ? s.stage === 'fixed' : !!st?.points[x.id]?.ok; const peek = !ok && s.shown.includes(x.id); const now = !ok && open[0]?.id === x.id;
            return <li key={x.id} className={`${ok ? 'ok' : peek ? 'peek' : ''}${s.fresh.includes(x.id) ? ' t-new' : ''}${now ? ' now' : ''}`}><span className="t-tick" aria-hidden>{ok ? <Icon name="check" size={16} /> : '?'}</span>{ok ? x.text : peek ? <><span className="sr-only">From the book: </span>{x.text}</> : <span className="t-blank">Not yet</span>}</li>; })}</ul>
          {s.stage === 'done' && <p className="t-sub">{topic.points.some((x) => st?.points[x.id]?.slips) ? `The hardest part was: ${[...topic.points].sort((a, b) => (st?.points[b.id]?.slips ?? 0) - (st?.points[a.id]?.slips ?? 0))[0].text} ` : ''}I’ll ask you about it tomorrow, so that we don’t forget.</p>}
          {s.by === 'words' && session.pupil && <p className="t-small">My AI is resting, so I only check for the key words. I may miss a good answer.</p>}
        </div></div>}
      </div>
      <div className="sb-tray"><span className="sb-acts">
        {s.stage === 'chapter' && <button type="button" className="dive" onClick={() => void startExam()} data-testid="to-exam">Exam question</button>}
        {s.stage === 'explain' && <button type="button" className="dive" onClick={() => void session.swap()} data-testid="my-turn">My turn to teach</button>}
        {session.pupil && <button type="button" onClick={() => session.stuck()} disabled={s.busy} data-testid="stuck">I’m stuck</button>}
        {session.pupil && !s.only && topic && <button type="button" onClick={() => void session.explain(topic.id)}>Explain again</button>}
        {s.stage === 'done' && next && <button type="button" className="dive" onClick={() => void session.explain(next.id)} data-testid="next-topic">Next: {next.short}</button>}
        {s.stage === 'fixed' && <button type="button" className="dive" onClick={() => void session.menu()}>Open the chapter</button>}
        {s.stage !== 'chapter' && s.stage !== 'fixed' && <button type="button" onClick={() => void session.menu()}>All topics</button>}
        <button type="button" onClick={() => session.leave()} data-testid="leave-lesson">Leave</button>
      </span></div>
    </div>
  );
}
