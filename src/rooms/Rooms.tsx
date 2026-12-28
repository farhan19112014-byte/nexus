/**
 * The rooms of the specialist modes: a classroom (Educational), a clinic (Medical), a law library (Legal) and a server den
 * (IT). Each has its picture by day and by night, its own desk in front of NEXUS, and its own surface for the answers: a
 * chalkboard, a tablet, a parchment, a screen. The layout is the lab's (scientist.css); the pictures come from tools/rooms.
 */
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useResolvedTheme } from '../themeHook';
import { attention, rectPoint } from '../character3d/attention';
import { Air } from '../scientist/Air';
import { Icon, type IconName } from '../components/Icon';
import { Message } from '../components/ChatPanel';
import { VisualBody } from '../visual/VisualPanel';
import { useSnapshot } from '../components/hooks';
import { companion } from '../core/runtime';
import { lesson } from '../teach/gate';
import type { UIMessage } from '../ai/context';
import type { RoomId } from './space';
import '../scientist/scientist.css';
import './rooms.css';

const pic = (n: string) => `${import.meta.env.BASE_URL}rooms/${n}`;
interface Room { title: string; icon: IconName; hello: string; how: string; ask: string[]; /** the light it throws on him: by day, at night */ glow: [string, string]; /** the front of the desk, below its picture */ desk: string }
export const ROOMS: Record<RoomId, Room> = {
  education: { title: 'Classroom', icon: 'book', hello: 'What shall we learn today?', how: 'Tell me the topic and your class. We go step by step.', ask: ['Explain fractions with a pizza', 'Help me make a revision plan for my exams', 'Give me 5 practice questions on motion'], glow: ['#ffe9b8', '#ffc27a'], desk: '#b9793f' },
  medical: { title: 'Clinic', icon: 'medical', hello: 'How can I help you understand it?', how: 'Ask about a medical word, a report or a common condition. I explain. I don’t diagnose.', ask: ['What does a haemoglobin test show?', 'What happens in the body during a fever?', 'What should I ask my doctor about high blood pressure?'], glow: ['#e4fbff', '#7fe9e0'], desk: '#d5e3e8' },
  legal: { title: 'Law library', icon: 'scales', hello: 'What would you like to understand?', how: 'Ask about a legal word, a document or a procedure. I explain the law. I don’t replace a lawyer.', ask: ['What is an FIR and how is one filed?', 'What should a rent agreement include?', 'How does a consumer court in India work?'], glow: ['#ffdca6', '#ffb765'], desk: '#4a2618' },
  it: { title: 'Server den', icon: 'code', hello: 'What are we building?', how: 'Paste an error, ask how something works, or describe what you want to make.', ask: ['Explain recursion with a short Python example', 'SQL or NoSQL: how do I choose?', 'How do I keep an API key safe?'], glow: ['#a9e4ff', '#c86bff'], desk: '#171c2e' },
};
export function RoomBehind({ of }: { of: RoomId }) {
  const dark = useResolvedTheme() === 'dark';
  return <div className="sci-behind at-room" data-testid="room" data-room={of} data-time={dark ? 'night' : 'day'} aria-hidden><img className="rm-wall" key={of} src={pic(`${of}-${dark ? 'night' : 'day'}.jpg`)} alt="" /><Air key={`air-${of}`} of={of} /></div>;
}
export function RoomFront({ of }: { of: RoomId }) {
  const dark = useResolvedTheme() === 'dark'; const r = ROOMS[of];
  return (<>
    <i className="sc-light" style={{ '--glow': r.glow[dark ? 1 : 0] } as CSSProperties} aria-hidden />
    <div className="sci-front at-room" aria-hidden><picture><source media="(max-width: 899px)" srcSet={pic(`${of}-desk-m.webp`)} /><img key={of} src={pic(`${of}-desk.webp`)} alt="" /></picture><i className="sc-fill" style={{ background: r.desk }} /><i className="sc-shade" /></div>
  </>);
}
/** a picture or a drawing beside the answer; a drawing without its empty margins, a long low one across the whole width */
function Beside({ v }: { v: Parameters<typeof VisualBody>[0]['v'] }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current, svg = el?.querySelector<SVGSVGElement>('svg.diagram, .vp-figure svg'); if (!el || !svg || typeof svg.getBBox !== 'function') return;
    const b = svg.getBBox(); if (!b.width || !b.height) return; svg.setAttribute('viewBox', `${b.x - 6} ${b.y - 6} ${b.width + 12} ${b.height + 12}`); el.classList.toggle('wide', b.width / b.height > 2.6);
  }, [v.id, v.status]);
  return <div className="rm-visual" ref={ref}><VisualBody v={v} /></div>;
}
/** where the answers appear; the message itself is the one the chat shows, with all its buttons */
export function RoomBoard({ of, m, asked }: { of: RoomId; m: UIMessage | null; asked?: string }) {
  const snap = useSnapshot(); const r = ROOMS[of]; const box = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null);
  const live = m?.status === 'sending' || m?.status === 'streaming'; const v = snap.visual && m && snap.visual.msgId === m.id ? snap.visual : null;
  useEffect(() => { attention.set('visual', { label: r.title, point: () => rectPoint(box.current, 0.3, 0.4) }); return () => attention.set('visual', null); }, [r.title]);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; if (!m || !live) return; const t = setTimeout(() => attention.focus('visual'), 500); return () => clearTimeout(t); }, [m?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className={`rm-board rm-${of}`} key={of} ref={box} aria-label={r.title} data-testid="room-board">
      <header className="rm-head"><Icon name={r.icon} size={18} /><b>{r.title}</b>{of === 'medical' && <svg className="rm-beat" viewBox="0 0 200 30" preserveAspectRatio="none" aria-hidden><path d="M0 16h52l6-5 6 5h10l5 5 7-19 8 24 6-10h14l7-6 8 6h71" /></svg>}{of === 'it' && <span className="rm-dots" aria-hidden><i /><i /><i /></span>}</header>
      <div className="rm-body" ref={body} tabIndex={0} aria-live="polite">
        {!m ? <div className="rm-hello"><h2>{r.hello}</h2><p>{r.how}</p><ul>{r.ask.map((q) => <li key={q}><button type="button" onClick={() => void companion.send(q)}>{q}</button></li>)}{of === 'education' && <li><button type="button" onClick={() => lesson.start()}>Learn a chapter by teaching me</button></li>}</ul></div>
          : <>{asked && <p className="rm-asked"><span className="sr-only">You asked: </span>{asked}</p>}{v && v.status !== 'failed' && <Beside v={v} />}<div className="cap-reply" key={m.id}><Message m={m} lastAssistant={!snap.busy} /></div></>}
      </div>
      {of === 'education' && <footer className="rm-ledge" aria-hidden><i /><i /><i /><b /></footer>}
    </section>
  );
}
