/**
 * The whiteboard: NEXUS writes his whole explanation on it by hand — words appear one after another, with the grain of
 * chalk — next to a hand-drawn diagram, and the real references (the sources the answer used) at the bottom.
 */
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { useSnapshot } from '../components/hooks';
import { companion, memory } from '../core/runtime';
import { attention, rectPoint } from '../character3d/attention';
import { DiagramView } from '../visual/DiagramView';
import type { UIMessage } from '../ai/context';
import type { Source } from '../../shared/schema';
import { isDeepDive, subjectOf } from '../../shared/scientist';
import { nothingToPicture } from '../../shared/visual';
import { checkCitations } from '../../shared/citations';
import { citedIn, pagesOf, parseBoard, wobble, type Block, type Word } from './board';
import { journey, type Journey } from './journey';
import { lesson } from '../teach/gate';

const TICK = 70;
const W = memo(function W({ w, on, refs }: { w: Word; on: boolean; refs: Map<number, number> }) {
  const q = wobble(w.at);
  return <span className={`cw${on ? ' on' : ''}`} style={{ transform: `translateY(${q.y.toFixed(2)}px) rotate(${q.r.toFixed(2)}deg)` }}>{w.bits.map((b, i): ReactNode => {
    if (b.m === 'cite') { const n = refs.get(b.n!); return n ? <sup key={i} className="c-cite">[{n}]</sup> : null; }
    const t = b.href ? <a href={b.href} target="_blank" rel="noreferrer noopener">{b.t}</a> : b.t;
    return b.m === 'b' ? <b key={i}>{t}</b> : b.m === 'i' ? <i key={i}>{t}</i> : b.m === 'sup' ? <sup key={i}>{t}</sup> : b.m === 'sub' ? <sub key={i}>{t}</sub> : <Fragment key={i}>{t}</Fragment>;
  })}</span>;
});
const TAG = { title: 'h2', head: 'h3', p: 'p', li: 'p', step: 'p', formula: 'p', key: 'p' } as const;
export function Line({ b, pen, refs }: { b: Block; pen: number; refs: Map<number, number> }) {
  const Tag = TAG[b.k]; const on = pen > b.from;
  return <Tag className={`cl cl-${b.k}${on ? ' on' : ''}${pen >= b.to ? ' done' : ''}`}>{b.k === 'step' && <span className="c-num" aria-hidden>{b.num}</span>}{b.k === 'li' && <span className="c-dash" aria-hidden />}<span className="c-words">{b.words.map((w, i) => <Fragment key={w.at}>{i > 0 && ' '}<W w={w} on={w.at < pen} refs={refs} /></Fragment>)}</span></Tag>;
}
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
function References({ list, refs, none, on }: { list: Source[]; refs: Map<number, number>; none: boolean; on: boolean }) {
  if (!list.length && !none) return null;
  return (
    <section className={`c-refs${on ? ' on' : ''}`} aria-hidden={!on} aria-label="References" data-testid="board-references">
      <h4>References</h4>
      {list.length ? <ol>{list.map((s) => <li key={s.id}><span>[{refs.get(s.id)}]</span> <a href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a> — {/wikipedia\.org$/.test(host(s.url)) ? 'Wikipedia' : host(s.url)}, read {new Date(s.retrievedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</li>)}</ol>
        : <p>No page I read backs this one up. It comes from what I have learned, so please check it.</p>}
    </section>
  );
}
/** the drawing without its empty margins, so it is as large as the board allows; a long low one takes the whole width */
function Drawing({ diagram }: { diagram: Parameters<typeof DiagramView>[0]['diagram'] }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const f = ref.current, svg = f?.querySelector('svg'); if (!f || !svg || typeof svg.getBBox !== 'function') return;
    const b = svg.getBBox(); if (!b.width || !b.height) return; svg.setAttribute('viewBox', `${b.x - 8} ${b.y - 8} ${b.width + 16} ${b.height + 16}`); f.classList.toggle('wide', b.width / b.height > 2.6);
  }, [diagram]);
  return <figure className="c-draw diagram" ref={ref}><DiagramView diagram={diagram} /></figure>;
}
function Welcome({ dive }: { dive: () => void }) {
  return <div className="c-welcome"><h2 className="cl cl-title on done"><span className="c-words">Welcome to my lab!</span></h2><p className="cl cl-p"><span className="c-words">Ask me anything. I’ll write it on this board.</span></p>
    <p className="cl cl-li"><span className="c-dash" aria-hidden /><button type="button" onClick={() => void companion.send('How do black holes form?')}>How do black holes form?</button></p><p className="cl cl-li"><span className="c-dash" aria-hidden /><button type="button" onClick={() => void companion.send('How does photosynthesis work?')}>How does photosynthesis work?</button></p>
    <p className="cl cl-li"><span className="c-dash" aria-hidden /><button type="button" onClick={() => lesson.start()}>Life Processes, Class 10: I explain, then you teach me</button></p>
    <p className="cl cl-key"><span className="c-words">Say <button type="button" onClick={dive}>“deep dive in volcanoes”</button> and we fly there.</span></p></div>;
}

export function Whiteboard({ m, asked, at }: { m: UIMessage | null; asked?: string; at: Journey }) {
  const snap = useSnapshot(); const live = m?.status === 'sending' || m?.status === 'streaming'; const calm = memory.settings.reducedMotion;
  const away = at.phase !== 'here' && !(at.at === 'lab' && at.phase === 'landing');   // nothing is written while the ship is flying
  const deep = !!asked && isDeepDive(asked); const text = m?.text ?? '';
  // a mark shows only where the page supports the sentence (the server checks too; this covers the writing as it arrives)
  const checked = useMemo(() => checkCitations(text, m?.sources ?? []).text, [text, m?.sources]); const blocks = useMemo(() => parseBoard(checked), [checked]); const pages = useMemo(() => pagesOf(blocks, deep || text.length > 1500), [blocks, deep, text.length]); const total = blocks.at(-1)?.to ?? 0;
  // the pen: a message that was already there is simply on the board; a new one is written out
  const [pen, setPen] = useState(() => (live ? 0 : 1e9)); const id = useRef(m?.id); const goal = useRef(total); goal.current = total;
  if (id.current !== m?.id) { id.current = m?.id; setPen(live && !calm ? 0 : 1e9); }
  const writing = pen < total || live;
  useEffect(() => {
    if (!writing || away) return; if (calm) { setPen(1e9); return; }
    const t = setInterval(() => setPen((p) => { const left = goal.current - p; return left <= 0 ? p : p + (left > 160 ? 3 : left > 50 ? 2 : 1); }), TICK); return () => clearInterval(t);
  }, [writing, away, calm]);
  // while he explains he puts his coat straight: at the start, and now and then after that
  const explaining = writing && !away && !calm && !!m; useEffect(() => { if (!explaining) return; const tug = () => void companion.playSkill('adjust_outfit'); const a = setTimeout(tug, 1400), b = setInterval(tug, 15_000); return () => { clearTimeout(a); clearInterval(b); }; }, [explaining, m?.id]);
  // the board in view follows the pen, until the reader turns to another one
  const [turned, setTurned] = useState<number | null>(null); const [forMsg, setForMsg] = useState(m?.id); if (forMsg !== m?.id) { setForMsg(m?.id); setTurned(null); }
  const under = pages.findIndex((p) => pen <= p.to); const page = Math.min(pages.length - 1, turned ?? (pen >= 1e9 ? 0 : under < 0 ? pages.length - 1 : under)); const P = pages[page];
  const done = !live && pen >= total;
  // references: only what the answer cites (all that was read, if it cites nothing), in the order written here
  const cited = useMemo(() => citedIn(blocks), [blocks]); const sources = useMemo(() => m?.sources ?? [], [m?.sources]);
  const list = sources.filter((s) => cited.has(s.id)); const refs = useMemo(() => new Map(sources.filter((s) => cited.has(s.id)).map((s, i) => [s.id, i + 1])), [sources, cited]);
  const llm = !!m?.meta?.isLLM && !!asked && !nothingToPicture(asked) && blocks.some((b) => b.k !== 'p');
  const v = snap.visual && m && snap.visual.msgId === m.id ? snap.visual : null; const showV = !!v && v.status === 'ready' && (page === 0) && (pen > 3 || total === 0);
  const here = useMemo(() => { const c = citedIn(P?.blocks ?? []); return list.filter((s) => c.has(s.id)); }, [P, refs]); // eslint-disable-line react-hooks/exhaustive-deps
  // his eyes follow the writing
  const box = useRef<HTMLDivElement>(null); const body = useRef<HTMLDivElement>(null); const part = total ? Math.min(1, pen / total) : 0; const partRef = useRef(part); partRef.current = part;
  useEffect(() => { if (away) { attention.set('visual', null); return; } attention.set('visual', { label: 'whiteboard', point: () => rectPoint(box.current, 0.35, 0.2 + 0.5 * partRef.current) }); return () => attention.set('visual', null); }, [away]);
  useEffect(() => { if (m && live && !away) { const t = setTimeout(() => attention.focus('visual'), 500); return () => clearTimeout(t); } }, [m?.id, away]); // eslint-disable-line react-hooks/exhaustive-deps
  // a full board is written a little smaller, so that all of it can be seen
  const chalk = useRef<HTMLDivElement>(null); const [size, setSize] = useState(0);
  useEffect(() => { const el = body.current; if (!el || typeof ResizeObserver !== 'function') return; const ro = new ResizeObserver(() => setSize(el.clientHeight * 1e4 + el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  useLayoutEffect(() => { const el = body.current, c = chalk.current; if (!el || !c) return; const roomy = el.clientWidth > 620 && c.querySelectorAll('.c-sec').length > 1;
    // first as it is, then in two columns (a wide board has the space), and only then in smaller writing
    const tries: [boolean, number][] = [[false, 1], [false, 0.95], ...(roomy ? [1, 0.95, 0.9, 0.85].map((k): [boolean, number] => [true, k]) : []), ...[0.9, 0.85, 0.8, 0.75, 0.7].map((k): [boolean, number] => [roomy, k])];
    for (const [two, k] of tries) { c.classList.toggle('two', two); c.style.setProperty('--fit', k.toFixed(2)); if (el.scrollHeight <= el.clientHeight + 1) break; } }, [text.length, page, showV, size, live, here.length, m?.id]);
  // long boards scroll along with the pen
  useEffect(() => { const el = body.current; if (!el || turned !== null || pen >= 1e9) return; const w = el.querySelectorAll('.cw.on'); const last = w[w.length - 1]; if (!last) return; const r = last.getBoundingClientRect(), q = el.getBoundingClientRect(); if (r.bottom > q.bottom - 24) el.scrollBy({ top: r.bottom - q.bottom + 90, behavior: calm ? 'auto' : 'smooth' }); }, [pen, turned, calm]);
  useEffect(() => { body.current?.scrollTo({ top: 0 }); }, [page, m?.id]);
  const topic = (asked && subjectOf(asked)) || blocks.find((b) => b.k === 'title')?.words.map((w) => w.bits.map((b) => b.t).join('')).join(' ') || '';
  const [copied, setCopied] = useState(false);
  const status = away ? null : live && !total ? (m?.stage === 'researching' ? 'Looking it up…' : 'Thinking…') : null;
  // the drawing goes under the title and the opening line
  const spot = P ? (P.blocks.findIndex((b) => b.k !== 'title' && b.k !== 'p') + P.blocks.length + 1) % (P.blocks.length + 1) : 0; const drawing = showV && v.request.kind === 'diagram' ? <Drawing key={v.id} diagram={v.request.diagram} /> : null;
  const sections = useMemo(() => { const out: Block[][] = []; for (const b of P?.blocks.slice(spot) ?? []) { if (b.k === 'head' || !out.length) out.push([]); out[out.length - 1].push(b); } return out; }, [P, spot]);
  // the chalk in his hand is where the last word was written
  const stick = useRef<HTMLSpanElement>(null); const busy = writing && !away && !calm && pen > 0 && pen < total && turned === null;
  useLayoutEffect(() => {
    const el = stick.current, f = body.current; if (!el || !f || !busy) return; const w = f.querySelectorAll('.cw.on'); const last = w[w.length - 1]; if (!last) return;
    const r = last.getBoundingClientRect(), q = f.parentElement!.getBoundingClientRect(); el.style.transform = `translate(${(r.right - q.left).toFixed(0)}px, ${(Math.min(r.bottom, q.bottom - 8) - q.top - r.height * 0.42).toFixed(0)}px)`;
  }, [pen, busy]);
  // a new board in a deep dive: he turns to it and points
  const seen = useRef(page); useEffect(() => { if (seen.current === page) return; seen.current = page; if (page > 0 && writing && !calm && turned === null) void companion.playSkill('point_right'); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`sci-board${away ? ' away' : ''}`} ref={box} role="region" aria-label="Whiteboard" data-testid="whiteboard" data-writing={writing && !away ? '1' : '0'} data-page={page + 1}>
      <div className="sb-face">
        <div className="sb-body" ref={body} tabIndex={0}><div className="chalk" ref={chalk}>
          {!m ? <Welcome dive={() => void companion.send('Deep dive in volcanoes')} /> : <>
            {asked && <p className="c-asked"><span className="sr-only">You asked: </span>{asked}</p>}
            {showV && v.request.kind === 'image' && v.image && <figure className="c-draw image" key={v.id}><img src={v.image.url} alt={v.request.caption || v.image.title} referrerPolicy="no-referrer" /><figcaption>{v.request.caption || v.image.title}<small><a href={v.image.fileUrl} target="_blank" rel="noopener noreferrer">{v.image.author !== 'Unknown' ? v.image.author : 'Author unknown'}, {v.image.license}</a></small></figcaption></figure>}
            {status && <p className="c-status" role="status">{status}</p>}
            {P?.blocks.slice(0, spot).map((b) => <Line key={b.from} b={b} pen={pen} refs={refs} />)}{drawing}
            <div className="c-cols">{sections.map((sec) => <section className="c-sec" key={sec[0].from}>{sec.map((b) => <Line key={b.from} b={b} pen={pen} refs={refs} />)}</section>)}</div>
            {!live && total > 0 && <References list={here} refs={refs} none={llm && !list.length && page === pages.length - 1} on={!!P && pen >= P.to} />}
          </>}
        </div></div>
        {busy && <span className="sb-stick" ref={stick} aria-hidden><i /></span>}
        <i className="sb-shine" aria-hidden />
      </div>
      <div className="sb-tray">
        <i className="ch ch1" aria-hidden /><i className="ch ch2" aria-hidden /><i className="ch ch3" aria-hidden /><i className="sb-duster" aria-hidden />
        {pages.length > 1 && <span className="sb-pages"><button type="button" aria-label="Previous board" disabled={page === 0} onClick={() => setTurned(page - 1)}>‹</button><span aria-live="polite"><i>Board </i>{page + 1} of {pages.length}</span><button type="button" aria-label="Next board" disabled={page >= pages.length - 1} onClick={() => setTurned(page + 1)}>›</button></span>}
        <span className="sb-acts">
          {m && !done && total > 0 && !away && <button type="button" onClick={() => setPen(1e9)}>Write it all</button>}
          {m && done && total > 0 && <button type="button" className="ic" aria-label="Copy the board" title={copied ? 'Copied' : 'Copy'} onClick={() => { void navigator.clipboard?.writeText(`${text}${list.length ? `\n\nReferences\n${list.map((s, i) => `[${i + 1}] ${s.title} — ${s.url}`).join('\n')}` : ''}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}><Icon name={copied ? 'check' : 'copy'} size={16} /></button>}
          {m && done && text && companion.tts.supported && <button type="button" className="ic" aria-label="Read the board aloud" title="Read aloud" onClick={() => companion.readAloud(text)}><Icon name="speaker" size={16} /></button>}
          {at.at === 'ship' && <button type="button" aria-label="Back to the lab" onClick={() => journey.home(calm)} data-testid="to-lab"><Icon name="flask" size={16} /> <span><i>Back to the </i><b>lab</b></span></button>}
          {done && llm && !deep && topic && <button type="button" className="dive" onClick={() => void companion.send(`Deep dive into ${topic}`)} data-testid="deep-dive"><Icon name="rocket" size={16} /> Deep dive</button>}
        </span>
      </div>
    </div>
  );
}
