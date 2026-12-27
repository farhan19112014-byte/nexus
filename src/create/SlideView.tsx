/**
 * Creation Studio — a slide drawn in the browser from the same layout primitives the server turns into .pptx and
 * .pdf (shared/deckLayout.ts). Sizes are in container units, so one component renders thumbnails and the full
 * preview alike.
 */
import { memo, useEffect, type CSSProperties } from 'react';
import type React from 'react';
import type { Deck, Slide } from '../../shared/deck';
import { themeFor } from '../../shared/deck';
import { fontInfo, lookFonts } from '../../shared/look';
import { ArtView } from './ArtView';
import { freeFonts } from '../../shared/free';
import { needFont } from './fonts';
import { expandChart, layoutSlide, SLIDE_H, SLIDE_W, type Gradient, type Prim, type Shadow } from '../../shared/deckLayout';

const pct = (v: number, of: number) => `${(v / of) * 100}%`;
const cq = (pt: number) => `${((pt / 72) / SLIDE_W) * 100}cqw`;
const box = (x: number, y: number, w: number, h: number): CSSProperties => ({ position: 'absolute', left: pct(x, SLIDE_W), top: pct(y, SLIDE_H), width: pct(w, SLIDE_W), height: pct(h, SLIDE_H) });
/** a gradient or a plain colour; a ball is lit from the upper left */
const paint = (q: { fill?: string; g?: Gradient }) => (q.g ? q.g.ball ? `radial-gradient(circle at 34% 28%, ${hex(q.g.a)}, ${hex(q.fill)} 42%, ${hex(q.g.b)} 100%)` : `linear-gradient(${90 + (q.g.ang ?? 0)}deg, ${hex(q.g.a)}, ${hex(q.g.b)})` : hex(q.fill));
const shadow = (s?: Shadow) => (s ? `0 ${(s.dy / SLIDE_W) * 100}cqw ${(s.blur / SLIDE_W) * 100}cqw #${s.c}${Math.round(s.o * 255).toString(16).padStart(2, '0')}` : undefined);
const hex = (h?: string) => (h ? `#${h}` : 'transparent');

function TextPrim({ q, fonts }: { q: Extract<Prim, { k: 'text' }>; fonts: { head: string; body: string } }) {
  const st: CSSProperties = {
    ...box(q.x, q.y, q.w, q.h), color: hex(q.color), fontSize: cq(q.size), lineHeight: 1.22, fontWeight: q.bold ? 700 : 400, fontStyle: q.italic ? 'italic' : 'normal',
    fontFamily: q.face ? fontInfo(q.face).css : q.font === 'head' ? fonts.head : fonts.body, textAlign: q.align ?? 'left', display: 'flex', flexDirection: 'column',
    justifyContent: q.valign === 'middle' ? 'center' : q.valign === 'bottom' ? 'flex-end' : 'flex-start', overflow: 'hidden', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
  };
  if (!q.items) return <div style={st}>{q.text}</div>;
  return (
    <div style={st}>
      <ul className="cs-ul" style={{ gap: cq(q.gap ?? 6) }}>
        {q.items.map((t, i) => <li key={i}><span className={`cs-mark cs-${q.bullet ?? 'dot'}`} style={{ color: hex(q.bulletColor ?? q.color) }} aria-hidden>{q.bullet === 'num' ? `${i + 1}.` : q.bullet === 'check' ? '✓' : '●'}</span><span>{t}</span></li>)}
      </ul>
    </div>
  );
}

const Vec = ({ children }: { children: React.ReactNode }) => (
  <svg className="cs-svg" viewBox={`0 0 ${SLIDE_W} ${SLIDE_H}`} preserveAspectRatio="none" aria-hidden>{children}</svg>
);

/** Every primitive is drawn in list order so the stacking matches the exported files. */
function Prims({ prims, fonts }: { prims: Prim[]; fonts: { head: string; body: string } }) {
  const out: React.ReactNode[] = [];
  const draw = (q: Prim, key: string) => {
    switch (q.k) {
      case 'rect': out.push(<div key={key} style={{ ...box(q.x, q.y, q.w, q.h), background: paint(q), boxShadow: shadow(q.sh), border: q.line ? `${cq(q.lineW ?? 1)} solid ${hex(q.line)}` : undefined, borderRadius: q.r ? `${(q.r / SLIDE_W) * 100}cqw` : undefined, boxSizing: 'border-box', opacity: q.o }} />); break;
      case 'art': out.push(<ArtView key={key} q={q} style={box(q.x, q.y, q.w, q.h)} />); break;
      case 'ellipse': out.push(<div key={key} style={{ ...box(q.x, q.y, q.w, q.h), background: paint(q), boxShadow: shadow(q.sh), border: q.line ? `${cq(q.lineW ?? 1)} solid ${hex(q.line)}` : undefined, borderRadius: '50%', boxSizing: 'border-box', opacity: q.o }} />); break;
      case 'text': out.push(<TextPrim key={key} q={q} fonts={fonts} />); break;
      case 'image': out.push(<img key={key} src={q.data} alt="" style={{ ...box(q.x, q.y, q.w, q.h), objectFit: 'cover', borderRadius: q.r ? `${(q.r / SLIDE_W) * 100}cqw` : undefined }} />); break;
      case 'line': out.push(<Vec key={key}><line x1={q.x1} y1={q.y1} x2={q.x2} y2={q.y2} stroke={hex(q.color)} strokeWidth={q.w / 72} strokeLinecap="round" strokeDasharray={q.dash ? '0.06 0.04' : undefined} />{q.arrow && <Arrow q={q} />}</Vec>); break;
      case 'path': out.push(<Vec key={key}><path d={q.d} fill={hex(q.fill)} stroke={q.line ? hex(q.line) : 'none'} strokeWidth={(q.lineW ?? 1) / 72} strokeLinejoin="round" /></Vec>); break;
      case 'table': {
        const n = q.rows.length;
        out.push(
          <table key={key} className="cs-table" style={{ ...box(q.x, q.y, q.w, q.rowH * n), fontSize: cq(q.size), fontFamily: fonts.body }}>
            <tbody>{q.rows.map((r, ri) => (
              <tr key={ri} style={{ height: `${100 / n}%`, background: ri === 0 ? hex(q.headFill) : ri % 2 === 0 ? hex(q.stripe) : hex(q.base), color: ri === 0 ? hex(q.headColor) : hex(q.color), fontWeight: ri === 0 ? 700 : 400 }}>
                {r.map((c, ci) => <td key={ci} style={{ width: pct(q.colW[ci] ?? 0, q.w), borderColor: hex(q.line) }}>{c}</td>)}
              </tr>))}</tbody>
          </table>);
        break;
      }
      case 'chart': expandChart(q).forEach((p, k) => draw(p, `${key}.${k}`)); break;
    }
  };
  prims.forEach((q, i) => draw(q, String(i)));
  return <>{out}</>;
}

/** Arrow head at the end of a line, in slide inches. */
function Arrow({ q }: { q: Extract<Prim, { k: 'line' }> }) {
  const a = Math.atan2(q.y2 - q.y1, q.x2 - q.x1), s = 0.12;
  const p1 = [q.x2 - s * Math.cos(a - 0.45), q.y2 - s * Math.sin(a - 0.45)], p2 = [q.x2 - s * Math.cos(a + 0.45), q.y2 - s * Math.sin(a + 0.45)];
  return <path d={`M${q.x2} ${q.y2} L${p1[0]} ${p1[1]} L${p2[0]} ${p2[1]} Z`} fill={hex(q.color)} />;
}

/** One slide, scaled to its container's width. */
export const SlideView = memo(function SlideView({ slide, deck, index, label }: { slide: Slide; deck: Pick<Deck, 'title' | 'theme' | 'accent' | 'look' | 'slides'>; index: number; label?: string }) {
  const L = layoutSlide(slide, deck, index + 1, deck.slides.length);
  const th = themeFor(deck.theme, deck.accent, { ...deck.look, ...slide.look });
  const own = lookFonts(deck.look);
  const fonts = { head: own.headFont ? fontInfo(th.headFont).css : `${th.headFont}, ${th.serif ? 'Georgia, serif' : 'Arial, Helvetica, sans-serif'}`, body: own.bodyFont ? fontInfo(th.bodyFont).css : `${th.bodyFont}, Carlito, Arial, Helvetica, sans-serif` };
  const used = [own.headFont, own.bodyFont, ...(slide.free ? freeFonts(slide.free) : [])].filter(Boolean).join('|');
  useEffect(() => { for (const f of used.split('|')) if (f) void needFont(f); }, [used]);
  return (
    <div className="cs-slide" style={{ background: hex(L.bg) }} role="img" aria-label={label ?? `Slide ${index + 1}: ${slide.title || slide.layout}`}>
      <Prims prims={L.prims} fonts={fonts} />
    </div>
  );
});

/** A chart on its own (the spreadsheet maker's preview), drawn with the same chart geometry as the slides. */
export const ChartBox = memo(function ChartBox({ type, labels, series, unit = '', label }: { type: 'column' | 'bar' | 'line' | 'pie' | 'doughnut'; labels: string[]; series: { name: string; values: number[] }[]; unit?: string; label: string }) {
  const prim: Prim = { k: 'chart', x: 0.35, y: 0.3, w: SLIDE_W - 0.7, h: SLIDE_H - 0.6, type, labels, series, unit, colors: ['2563EB', '0EA5E9', 'F59E0B', '10B981', '8B5CF6', 'EF4444', '64748B', 'EC4899', '14B8A6', 'A3A3A3', '6366F1', 'F97316'], text: '333B47', grid: 'E5E7EB', bg: 'FFFFFF' };
  return <div className="cs-slide cs-chartbox" style={{ background: '#fff' }} role="img" aria-label={label}><Prims prims={[prim]} fonts={{ head: 'Arial, Helvetica, sans-serif', body: 'Calibri, Carlito, Arial, sans-serif' }} /></div>;
});
