/** Above the message box: what NEXUS brings up by himself (a topic from another day), or the way into the lesson for someone new. */
import { useEffect, useState } from 'react';
import { companion, kv } from '../core/runtime';
import { dayOf } from './day';
import { lesson } from './gate';
import { daysLeft, isBoard, type Board } from '../../shared/examDates';

let asked: string | null | undefined;   // once per visit
export default function Offer({ quiet, lab }: { quiet: boolean; lab: boolean }) {
  const [text, setText] = useState<string | null>(asked ?? null);
  const [board, setBoard] = useState<Board>('cbse'); useEffect(() => { void kv.get('kv', 'exam.board').then((b) => { if (isBoard(b)) setBoard(b); }).catch(() => undefined); }, []);
  useEffect(() => {
    if (asked !== undefined) return; asked = null;
    void companion.init().then(async () => {
      const due = await kv.get<string | null>('kv', 'teach.due').catch(() => null); if (!due || due > dayOf(new Date())) return;
      const t = await (await import('../scientist/Room')).offer(); if (!t) return; asked = t; setText(t); companion.announce(t);
    }).catch(() => undefined);
  }, []);
  const close = () => { asked = null; setText(null); };
  if (text) return (
    <div className="t-offer" data-testid="lesson-offer">
      <button type="button" className="primary" onClick={() => { close(); void import('../scientist/Room').then((m) => m.startFix()); }}>Fix it in 60 seconds</button>
      <button type="button" onClick={() => { close(); void import('../scientist/Room').then((m) => m.lessonSession.later()); }}>Not today</button>
    </div>);
  if (quiet || lab) return null;
  const days = daysLeft(board);
  return <p className="t-start"><button type="button" className="t-exam" onClick={() => lesson.exam()} data-testid="exam-start">{days ? <b>{days} {days === 1 ? 'day' : 'days'} to Class 10 Science.</b> : <b>Class 10 Science.</b>} Write an answer, snap it, see your marks</button>
    <button type="button" onClick={() => lesson.start()} data-testid="teach-start">Learn a chapter by teaching me</button></p>;
}
