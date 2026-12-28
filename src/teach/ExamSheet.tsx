/** The exam question on the whiteboard: the question, the photo of the answer, and the marks point by point. */
import { useEffect, useRef, useState } from 'react';
import { kv } from '../core/runtime';
import { Icon } from '../components/Icon';
import { prepareImage } from '../vision/attach';
import { showMarks, total, weakTopics } from '../../shared/exam';
import { daysLeft, EXAMS, isBoard, type Board } from '../../shared/examDates';
import { topicById } from '../../shared/teach';
import type { Exam } from './exam';

function Countdown() {
  const [board, set] = useState<Board>('cbse'); useEffect(() => { void kv.get('kv', 'exam.board').then((b) => { if (isBoard(b)) set(b); }).catch(() => undefined); }, []);
  const days = daysLeft(board); if (days === null) return null;
  return <p className="x-days"><b>{days === 0 ? 'Today' : `${days} ${days === 1 ? 'day' : 'days'}`}</b> {days === 0 ? 'is the' : 'to the'} Science paper of <select aria-label="Your board" value={board} onChange={(e) => { const b = e.target.value as Board; set(b); void kv.put('kv', b, 'exam.board').catch(() => undefined); }}>{(Object.keys(EXAMS) as Board[]).map((k) => <option key={k} value={k}>{EXAMS[k].name}</option>)}</select></p>;
}
export function ExamSheet({ x }: { x: Exam }) {
  const { q, stage, result, photo, error, log } = x.s; const of = q.points.length; const [fix, setFix] = useState<string | null>(null); useEffect(() => { setFix(null); }, [result, stage]);
  const body = useRef<HTMLDivElement>(null); useEffect(() => { body.current?.scrollTo(0, 0); }, [stage]); const weak = weakTopics(log).slice(0, 3); const got = result ? total(result.marks) : 0;
  return (
    <div className="sb-body" tabIndex={0} ref={body}><div className="chalk x-sheet">
      {stage !== 'marked' && <Countdown />}
      <h2 className="cl cl-title on done t-title"><small>{topicById(q.topic)?.title}</small><span className="c-words">{stage === 'marked' ? <>{showMarks(got)} out of {of}</> : <>{of} marks</>}</span></h2>
      <p className="x-q">{q.text}</p>
      {error && <p className="x-err" role="alert">{error}</p>}
      {stage === 'ask' && <><p className="t-sub">Write the answer on paper, as in the exam. Then take a photo of it. You can also type it below.</p>
        <p className="t-small">The photo goes to NEXUS’s AI to be read, and NEXUS does not keep it. Leave your name off the page.</p>
        {weak.length > 0 && <p className="t-small">You lost the most marks in: {weak.map((t) => `${t.name} (${showMarks(t.got)} of ${t.of})`).join(', ')}.</p>}</>}
      {stage === 'marking' && <div className="x-wait" role="status">{photo && <img src={photo} alt="" />}<p>Reading your answer…</p></div>}
      {stage === 'marked' && result && <>
        <ul className="x-marks">{result.marks.map((m) => { const p = q.points.find((y) => y.id === m.id)!; return <li key={m.id} className={m.grade} data-grade={m.grade}><span className="x-m" aria-hidden>{m.grade === 'full' ? <Icon name="check" size={16} /> : m.grade === 'half' ? '½' : '0'}</span>
          <span><span className="sr-only">{m.grade === 'full' ? 'One mark: ' : m.grade === 'half' ? 'Half a mark: ' : 'No mark: '}</span><b>{p.text}</b>{m.quote && <q>{m.quote}</q>}{m.fix && !m.fix.startsWith('Write: ') && <em>{m.fix}</em>}</span></li>; })}</ul>
        <details className="x-read" open={result.unclear}><summary>What I read{result.unclear ? ': some words were hard to read' : ''}</summary>
          <div>{photo && <img src={photo} alt="Your answer" />}{fix === null ? <><p>{result.read}</p><button type="button" onClick={() => setFix(result.read)}>That is not what I wrote</button></>
            : <><textarea aria-label="Correct what NEXUS read" value={fix} maxLength={3000} rows={6} onChange={(e) => setFix(e.target.value)} /><button type="button" disabled={!fix.trim()} onClick={() => void x.text(fix, false)}>Mark it again</button></>}</div></details>
        <p className="t-small">{result.by === 'words' ? 'My AI is resting, so I only looked for key words. I may miss a good answer.' : 'This is my estimate. I am not a board examiner, and I can misread handwriting.'} The marking points are NEXUS’s own, based on the NCERT chapter.</p></>}
    </div></div>);
}
export function ExamButtons({ x }: { x: Exam }) {
  const file = useRef<HTMLInputElement>(null); const { stage } = x.s;
  const pick = async (f?: File) => { if (!f) return; const r = await prepareImage(f); if (r.ok) await x.photo(r.dataUrl); else x.fail(r.error); };
  return (<>
    <input ref={file} type="file" accept="image/*" hidden data-testid="exam-photo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pick(f); }} />
    {stage === 'ask' && <button type="button" className="dive" onClick={() => file.current?.click()} data-testid="exam-snap">Photo of my answer</button>}
    {stage === 'marked' && <button type="button" className="dive" onClick={() => void x.ask()} data-testid="exam-next">Next question</button>}
    {stage === 'marked' && <button type="button" onClick={() => void x.again()}>Try this one again</button>}
  </>);
}
