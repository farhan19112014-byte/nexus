/** What stands up from the page: paper pieces on little feet, one after another; the one NEXUS is naming right now steps forward. */
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { companion } from '../core/runtime';
import { ArtView } from '../create/ArtView';
import { artFor, type ArtName } from '../../shared/art3d';
import { named, type Item, type Show } from '../../shared/show';
import type { ImageResult } from '../../shared/visual';
import { PAPER } from './worlds';
import type { World } from './trip';

/** the words on the pieces, in their order */
export function labelsOf(s: Show | null): string[] {
  if (!s) return []; switch (s.k) { case 'flow': case 'cycle': case 'parts': case 'things': return s.items.map((i) => i.label); case 'compare': return s.sides.map((x) => x.title.label); case 'timeline': return s.events.map((e) => `${e.date} ${e.item.label}`); case 'bars': return s.bars.map((b) => b.label); default: return []; }
}
const pictures = new Map<string, Promise<ImageResult | null>>();
/** asked for once; the next page's picture is fetched while this one is explained */
export function fetchPicture(q: string) { let p = pictures.get(q); if (!p) { p = companion.picture(q); pictures.set(q, p); void p.then((r) => { if (!r) pictures.delete(q); }); if (pictures.size > 60) pictures.delete(pictures.keys().next().value!); } return p; }

const amount = (v: number) => (v >= 1e9 ? `${+(v / 1e9).toFixed(1)} billion` : v >= 1e6 ? `${+(v / 1e6).toFixed(1)} million` : v >= 1e4 ? v.toLocaleString('en-IN') : String(+v.toFixed(2)));
export function PopUp({ show, head, topic = '', world, said, talking, ready }: { show: Show | null; head: string; /** what the whole chapter is about */ topic?: string; world: World; /** the sentence he is saying */ said: string; talking: boolean; /** false while the film plays: nothing stands up yet */ ready: boolean }) {
  const labels = labelsOf(show); const [lit, setLit] = useState<number[]>([]); const [tick, setTick] = useState(0);
  useEffect(() => { const hit = talking && said ? named(said, labels) : []; if (hit.length) setLit(hit); }, [said, talking]); // eslint-disable-line react-hooks/exhaustive-deps
  // without a voice the pieces are shown one after the other, once
  useEffect(() => { if (talking || !ready || !labels.length || tick >= labels.length) return; const t = setTimeout(() => { setLit([tick]); setTick(tick + 1); }, tick ? 1500 : 1300 + labels.length * 130); return () => clearTimeout(t); }, [talking, ready, tick, labels.length]);
  const query = show?.k === 'picture' ? show.query : null; const [pic, setPic] = useState<ImageResult | null | undefined>(undefined);
  useEffect(() => { if (!query) return; let on = true; void fetchPicture(query).then((r) => { if (on) setPic(r); }); return () => { on = false; }; }, [query]);
  const [a, b] = PAPER[world].art; const art = (name: ArtName | null, i = 0) => (name ? <ArtView q={{ k: 'art', name, a: i % 2 ? b : a, b: i % 2 ? a : b, c: 'FFFDF6' } as Parameters<typeof ArtView>[0]['q']} style={{}} /> : null);
  const cls = (i: number, more = '') => `pu${lit.includes(i) ? ' lit' : ''}${more}`; const nth = (i: number, more: CSSProperties = {}) => ({ '--i': i, ...more }) as CSSProperties;
  const card = (it: Item, i: number, more?: CSSProperties) => <li className={cls(i, it.art ? '' : ' bare')} key={i} style={nth(i, more)}><span className="pu-card">{art(it.art, i)}<b>{it.label}</b></span></li>;
  const big = (name: ArtName | null, label: string): ReactNode => <div className="pu-one pu" style={nth(0)}><span className="pu-card">{art(name ?? 'book', 0)}<b>{label}</b></span></div>;
  let body: ReactNode = null;
  if (!show || (show.k === 'picture' && pic === null)) body = big((show?.k === 'picture' ? show.art : null) ?? artFor(`${head} ${query ?? ''}`) ?? artFor(topic), show?.k === 'picture' ? show.query : head);
  else if (show.k === 'picture') body = pic ? <figure className="pu-photo pu" style={nth(0)}><span className="pu-card"><img src={pic.url} alt={show.caption || pic.title} referrerPolicy="no-referrer" decoding="async" /><figcaption>{show.caption || pic.title}<small><a href={pic.fileUrl} target="_blank" rel="noopener noreferrer">{pic.author !== 'Unknown' ? pic.author : 'Author unknown'}, {pic.license}</a></small></figcaption></span></figure> : <p className="pu-wait" role="status">Finding a picture of “{show.query}”…</p>;
  else if (show.k === 'flow') body = <ol className={`pu-flow n${show.items.length}`}>{show.items.map((it, i) => card(it, i))}</ol>;
  else if (show.k === 'things') body = <ol className={`pu-flow things n${show.items.length}`}>{show.items.map((it, i) => card(it, i))}</ol>;
  else if (show.k === 'cycle' || show.k === 'parts') { const n = show.items.length, turn = show.k === 'parts' && n % 2 === 0 ? Math.PI / n : 0; body = <div className={`pu-round ${show.k}`}><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>{show.k === 'cycle' ? <ellipse cx="50" cy="50" rx="36" ry="33" /> : show.items.map((_, i) => { const g = -Math.PI / 2 + turn + (i / n) * Math.PI * 2; return <line key={i} x1="50" y1="50" x2={50 + Math.cos(g) * 38} y2={50 + Math.sin(g) * 34} />; })}</svg>{show.k === 'parts' && <div className="pu pu-mid" style={nth(0)}><span className="pu-card">{art(show.whole.art ?? artFor(head), 0)}<b>{show.whole.label}</b></span></div>}<ol>{show.items.map((it, i) => { const g = -Math.PI / 2 + turn + (i / n) * Math.PI * 2; return card(it, i, { left: `${50 + Math.cos(g) * 38}%`, top: `${50 + Math.sin(g) * 34}%` }); })}</ol></div>; }
  else if (show.k === 'compare') body = <ol className="pu-two">{show.sides.map((s, i) => <li className={cls(i)} key={i} style={nth(i)}><div className="pu-card">{art(s.title.art, i)}<b>{s.title.label}</b><ul>{s.points.map((p) => <li key={p}>{p.split(' ').map((w, j) => <Fragment key={j}>{j > 0 && ' '}{scripts(w)}</Fragment>)}</li>)}</ul></div></li>)}</ol>;
  else if (show.k === 'timeline') body = <ol className="pu-time">{show.events.map((e, i) => <li className={cls(i)} key={i} style={nth(i)}><span className="pu-card">{art(e.item.art, i)}<em>{e.date}</em><b>{e.item.label}</b></span></li>)}</ol>;
  else if (show.k === 'sum') body = <p className="pu-sum" aria-label={show.text}>{show.text.split(/\s+/).map((w, i) => <span className="pu" key={i} style={nth(i)} aria-hidden><span className="pu-card">{scripts(w)}</span></span>)}</p>;
  else if (show.k === 'bars') { const top = Math.max(...show.bars.map((x) => x.value)); body = <><ol className="pu-bars">{show.bars.map((x, i) => <li className={cls(i)} key={i} style={nth(i, { '--h': Math.max(0.06, x.value / top) } as CSSProperties)}><span className="pu-card"><em>{amount(x.value)}</em><i /><b>{x.label}</b></span></li>)}</ol>{show.unit && <small className="pu-unit">{show.unit}, about</small>}</>; }
  return <div className={`pu-stage${ready ? ' up' : ''}${lit.length ? ' naming' : ''}`} data-testid="pop-up" data-show={show?.k ?? 'object'} data-lit={lit.join(',')} style={{ '--sky1': PAPER[world].sky[0], '--sky2': PAPER[world].sky[1] } as CSSProperties}>{body}</div>;
}
/** "6CO2", "x^2", "H_2O": small numbers where they belong */
function scripts(w: string): ReactNode {
  const out: ReactNode[] = []; let last = 0; const formula = /^\d*(?:\(?[A-Z][a-z]?\)?\d*)+(?:\^?[+\-−]\d?)?$/.test(w) && /[A-Z]/.test(w);
  for (const m of w.matchAll(formula ? /(?<=[A-Za-z)])_?(\d+)/g : /\^\{?([\w+−-]{1,4})\}?|_\{?(\w{1,3})\}?/g)) { out.push(w.slice(last, m.index)); const t = m[1] ?? m[2]; out.push(!formula && m[1] ? <sup key={m.index}>{t}</sup> : <sub key={m.index}>{t}</sub>); last = m.index + m[0].length; }
  out.push(w.slice(last)); return out;
}
