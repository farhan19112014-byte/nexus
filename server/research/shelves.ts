/**
 * Each specialist mode has its own shelf: the places it looks things up, before the wider web. All are free and need no key.
 * Only the subject of a question is sent to them, never the conversation. A place that does not answer is left out; when the
 * whole shelf is silent, the general lookup (Wikipedia, or the configured search) answers instead.
 */
import type { Source } from '../../shared/schema';
import type { ModeId } from '../../shared/modes';
import { terms } from '../../shared/learning';
import { finalize, type ResearchProvider } from './index';

type Raw = { title: string; url: string; snippet: string; publishedAt?: string | null };
type Place = (q: string, signal: AbortSignal) => Promise<Raw[]>;
const UA = { 'user-agent': 'NEXUS-companion/2.0 (study companion; mode shelves)' };
const get = async (url: string, signal: AbortSignal) => { const r = await fetch(url, { signal, headers: UA }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; };
const enc = encodeURIComponent;
const entities = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, '&');
/** words that ask, instruct or chat, and so match every page or none */
const FILLER = new Set(('a an the this that these those it its i me my we our you your he she they them their is are was were be been being am do does did done can could should would will shall may might must have has had having '
  + 'what which who whom whose why how when where whether if then than so and or not no yes nor but of to in on for with without from by as at about into between during after before over under up down out off vs versus '
  + 'explain tell describe show give compare list help know understand learn teach mean means meaning please want need like use using used make made get gets put find ask asking say said call called choose pick keep happen happens happening work works working '
  + 'small short simple simply quick quickly brief basic basics easy detail detailed details step steps example examples table diagram picture code snippet word words sentence question questions answer answers thing things something anything everything some any all each every more most much many very just also only really '
  + 'difference differences different one two best good better right wrong way ways body doctor class grade standard chapter ncert cbse level kid kids child beginner beginners map person people someone filed practice cannot typeerror read reading property properties'
).split(' '));
/** technical words that are also everyday ones: kept when nothing else says what the question is about, or beside another subject */
const TECH = new Set(['list', 'table', 'code', 'call', 'get', 'put', 'find', 'for', 'if', 'while', 'with', 'this', 'map']);
/** the words to look up: these places search for keywords and find nothing for a whole sentence */
export function keywords(q: string, tech = false): string[] {
  const words = q.replace(/['’](?:s|t|re|ve|ll|d|m)\b/gi, '').split(/[^\p{L}\p{N}+#.-]+/u).map((w) => w.replace(/^[.-]+|[.-]+$/g, '')).filter(Boolean);
  // "compare a Python list and a tuple in a small table": the list is the subject, the table is how to show it
  const how = /\b(?:in|with|as|using)\s+(?:a|an|the)?\s*(?:\w+\s+){0,2}(?:table|list|code example|example|steps?|words?|diagram)\b.*$/i.exec(q); const end = how && how.index > 12 ? q.slice(0, how.index).toLowerCase() : null;
  const keep = words.filter((w) => { const l = w.toLowerCase(); if (end !== null && !end.includes(l)) return false; if (/^\d+(?:th|st|nd|rd)?$/.test(l) && /\b(?:class|grade|standard|chapter|std)\s*$/i.test(q.slice(0, q.toLowerCase().indexOf(l))) || /^\d+(?:th|st|nd|rd)$/.test(l)) return false; if (FILLER.has(l)) return tech && TECH.has(l) && (l === 'map' || new RegExp(`\\b(?:a|an|the|python|js|javascript|sql|java|html|react)\\s+${l}\\b`, 'i').test(q)); return l.length > 2 || /[\p{Lu}\d+#]/u.test(w); });
  return [...new Map(keep.map((w) => [w.toLowerCase(), w])).values()].slice(0, 5);
}
/** short names in law that mean something else to everyone else ("FIR" is also a tree) */
const LAW: Record<string, string> = { FIR: 'First information report', PIL: 'Public interest litigation', RTI: 'Right to Information Act', IPC: 'Indian Penal Code', BNS: 'Bharatiya Nyaya Sanhita', BNSS: 'Bharatiya Nagarik Suraksha Sanhita', BSA: 'Bharatiya Sakshya Adhiniyam', CRPC: 'Code of Criminal Procedure', CPC: 'Code of Civil Procedure', NDA: 'Non-disclosure agreement', POCSO: 'Protection of Children from Sexual Offences Act', LLP: 'Limited liability partnership', IPR: 'Intellectual property' };
export const lawWords = (q: string) => q.replace(/\b[A-Z][A-Za-z]{1,4}\b/g, (w) => LAW[w.toUpperCase()] ?? w);
/** the same word in British and American spelling, singular */
const plain = (s: string) => terms(s).map((w) => w.replace(/ae|oe/g, 'e').replace(/our$/, 'or'));
/** a page counts only when its title or text speaks about the subject */
const about = (q: string, r: Raw, all = false) => { const want = plain(q); const have = new Set(plain(all ? r.title : `${r.title} ${r.snippet}`)); return !want.length || (all ? want.every((x) => have.has(x)) : want.some((x) => have.has(x))); };
/** how many of the words are in the title */
const inTitle = (q: string, title: string) => { const have = new Set(plain(title)); return new Set(plain(q).filter((x) => have.has(x))).size; };
/** how much of a title is about the words (0–1): "Argparse python, remove subparser list in help menu" names Python and a list, and is about neither */
const focus = (q: string, title: string) => { const t = new Set(plain(title)); return t.size ? inTitle(q, title) / t.size : 0; };
const byTitle = <T extends { title: string }>(q: string, l: T[]) => l.map((x, i) => ({ x, i, n: inTitle(q, x.title) })).sort((a, b) => b.n - a.n || a.i - b.i);

/** MedlinePlus (US National Library of Medicine): health topics in plain language. XML, its text escaped once. */
export function readMedline(xml: string): Raw[] {
  return [...xml.matchAll(/<document\b[^>]*\burl="([^"]+)"[^>]*>([\s\S]*?)<\/document>/g)].map(([, url, body]) => { const field = (n: string) => entities(new RegExp(`<content name="${n}">([\\s\\S]*?)</content>`).exec(body)?.[1] ?? ''); return { url: entities(url), title: field('title'), snippet: field('FullSummary') || field('snippet') }; });
}
const medline = (base: string): Place => async (q, s) => {
  const k = keywords(q).join(' '); if (!k) return []; const found = readMedline(await (await get(`${base}/ws/query?db=healthTopics&term=${enc(k)}&retmax=8`, s)).text()).map((r) => ({ ...r, title: r.title.replace(/<[^>]+>/g, '') }));
  const ranked = byTitle(k, found).map((r) => r.x); return ranked.slice(0, 3);
};
/** Stack Overflow: accepted or well-voted answers */
const stack = (base: string): Place => async (q, s) => {
  const k = keywords(q, true).join(' '); if (!k) return [];
  const j = await (await get(`${base}/2.3/search/excerpts?order=desc&sort=relevance&site=stackoverflow&pagesize=20&q=${enc(k)}`, s)).json() as { items?: { item_type?: string; title?: string; excerpt?: string; question_id?: number; answer_id?: number; score?: number; is_accepted?: boolean; has_accepted_answer?: boolean; last_activity_date?: number }[] };
  const need = Math.min(2, new Set(plain(k)).size);   // a famous question that only mentions one of the words is not about them
  const good = (j.items ?? []).filter((x) => x.question_id && x.title && ((x.score ?? 0) >= 2 || x.is_accepted || x.has_accepted_answer)).map((x) => ({ ...x, title: entities(x.title!) }));
  const worth = (r: { n: number; x: { title: string; score?: number } }) => focus(k, r.x.title) * Math.log2(4 + Math.max(0, r.x.score ?? 0));
  return byTitle(k, good).filter((r) => r.n >= need && (r.n > 2 || focus(k, r.x.title) >= 0.4)).sort((a, b) => b.n - a.n || worth(b) - worth(a)).slice(0, 3).map((r) => r.x)
    .map((x) => ({ title: `${x.title} (Stack Overflow)`, url: x.answer_id ? `https://stackoverflow.com/a/${x.answer_id}` : `https://stackoverflow.com/questions/${x.question_id}`, snippet: entities(x.excerpt ?? ''), publishedAt: x.last_activity_date ? new Date(x.last_activity_date * 1000).toISOString() : null }));
};
/** Europe PMC: research papers with their summaries. Only papers whose title is about the subject. */
const papers = (base: string): Place => async (q, s) => {
  const j = await (await get(`${base}/europepmc/webservices/rest/search?query=${enc(`TITLE:(${terms(q).join(' AND ')}) AND HAS_ABSTRACT:Y`)}&format=json&resultType=core&pageSize=3`, s)).json() as { resultList?: { result?: { id?: string; source?: string; title?: string; abstractText?: string; firstPublicationDate?: string }[] } };
  return (j.resultList?.result ?? []).filter((x) => x.id && x.source && x.title && x.abstractText).map((x) => ({ title: x.title!, url: `https://europepmc.org/article/${x.source}/${x.id}`, snippet: x.abstractText!, publishedAt: x.firstPublicationDate ?? null })).filter((r) => about(q, r, true)).slice(0, 1);
};

/** Several places asked together: the best page of each first, then the second of each */
export class Shelf implements ResearchProvider {
  constructor(public id: string, private places: Place[], private general: ResearchProvider | null, private alongside = false, private say: (q: string) => string = (q) => q) {}
  configured() { return { ok: true }; }
  async search(q: string, signal: AbortSignal, o: { fresh?: boolean; study?: boolean } = {}): Promise<Source[]> {
    q = this.say(q); const k = keywords(q).join(' ') || q;
    const wide = async () => { if (!this.general?.configured().ok) return []; if (this.alongside) return this.general.search(q, signal, { ...o, study: true }); return (await this.general.search(k, signal, { ...o, study: true })).filter((r) => inTitle(k, r.title) > 0 && !/^lists? of\b/i.test(r.title)); };   // no source is better than one about something else, or than a list of links
    const [own, more] = await Promise.all([Promise.allSettled(this.places.map((p) => p(q, signal))), this.alongside ? wide().catch(() => []) : null]);
    const lists = own.map((x) => (x.status === 'fulfilled' ? x.value.filter((r) => about(q, r)) : [])); const mixed: Raw[] = []; for (let i = 0; i < 3; i++) for (const l of lists) if (l[i]) mixed.push(l[i]);
    const found = finalize(mixed, this.id); const all = found.length || more?.length ? [...(more ?? []).slice(0, 3), ...found] : this.alongside ? [] : await wide();
    return all.slice(0, 5).map((x, i) => ({ ...x, id: i + 1 }));
  }
}
export interface ShelfBases { medline: string; stack: string; papers: string }
const LIVE: ShelfBases = { medline: 'https://wsearch.nlm.nih.gov', stack: 'https://api.stackexchange.com', papers: 'https://www.ebi.ac.uk' };
/** simple: Wikipedia in simple English, for learners. law: a web search that is steered to official law pages. */
export function makeShelves(general: ResearchProvider | null, simple: ResearchProvider | null, law: ResearchProvider | null, bases: ShelfBases = LIVE): Partial<Record<ModeId, ResearchProvider>> {
  return { scientist: new Shelf('scientist shelf', [papers(bases.papers)], general, true), medical: new Shelf('medical shelf', [medline(bases.medline)], general), it: new Shelf('IT shelf', [stack(bases.stack)], general),
    education: new Shelf('education shelf', simple ? [async (q, s) => { const k = keywords(q).join(' ') || q; return (await simple.search(k, s, { study: true })).filter((r) => inTitle(k, r.title) > 0); }] : [], general), legal: new Shelf('legal shelf', law ? [(q, s) => law.search(`${q}. Prefer official law pages (indiacode.nic.in, courts, government and parliament sites).`, s)] : [], general, false, lawWords) };
}
