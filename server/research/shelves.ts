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
/** a page counts only when its title or text speaks about the subject */
const about = (q: string, r: Raw, all = false) => { const want = terms(q); const have = new Set(terms(all ? r.title : `${r.title} ${r.snippet}`)); return !want.length || (all ? want.every((x) => have.has(x)) : want.some((x) => have.has(x))); };

/** MedlinePlus (US National Library of Medicine): health topics in plain language. XML, its text escaped once. */
export function readMedline(xml: string): Raw[] {
  return [...xml.matchAll(/<document\b[^>]*\burl="([^"]+)"[^>]*>([\s\S]*?)<\/document>/g)].map(([, url, body]) => { const field = (n: string) => entities(new RegExp(`<content name="${n}">([\\s\\S]*?)</content>`).exec(body)?.[1] ?? ''); return { url: entities(url), title: field('title'), snippet: field('FullSummary') || field('snippet') }; });
}
const medline = (base: string): Place => async (q, s) => readMedline(await (await get(`${base}/ws/query?db=healthTopics&term=${enc(q)}&retmax=3`, s)).text());
/** Stack Overflow: accepted or well-voted answers */
const stack = (base: string): Place => async (q, s) => {
  const j = await (await get(`${base}/2.3/search/excerpts?order=desc&sort=relevance&site=stackoverflow&pagesize=8&q=${enc(q)}`, s)).json() as { items?: { item_type?: string; title?: string; excerpt?: string; question_id?: number; answer_id?: number; score?: number; is_accepted?: boolean; has_accepted_answer?: boolean; last_activity_date?: number }[] };
  return (j.items ?? []).filter((x) => x.question_id && x.title && ((x.score ?? 0) >= 2 || x.is_accepted || x.has_accepted_answer)).sort((a, b) => Number(!!b.is_accepted) - Number(!!a.is_accepted)).slice(0, 3)
    .map((x) => ({ title: `${entities(x.title!)} (Stack Overflow)`, url: x.answer_id ? `https://stackoverflow.com/a/${x.answer_id}` : `https://stackoverflow.com/questions/${x.question_id}`, snippet: entities(x.excerpt ?? ''), publishedAt: x.last_activity_date ? new Date(x.last_activity_date * 1000).toISOString() : null }));
};
/** Europe PMC: research papers with their summaries. Only papers whose title is about the subject. */
const papers = (base: string): Place => async (q, s) => {
  const j = await (await get(`${base}/europepmc/webservices/rest/search?query=${enc(`TITLE:(${terms(q).join(' AND ')}) AND HAS_ABSTRACT:Y`)}&format=json&resultType=core&pageSize=3`, s)).json() as { resultList?: { result?: { id?: string; source?: string; title?: string; abstractText?: string; firstPublicationDate?: string }[] } };
  return (j.resultList?.result ?? []).filter((x) => x.id && x.source && x.title && x.abstractText).map((x) => ({ title: x.title!, url: `https://europepmc.org/article/${x.source}/${x.id}`, snippet: x.abstractText!, publishedAt: x.firstPublicationDate ?? null })).filter((r) => about(q, r, true)).slice(0, 1);
};

/** Several places asked together: the best page of each first, then the second of each */
export class Shelf implements ResearchProvider {
  constructor(public id: string, private places: Place[], private general: ResearchProvider | null, private alongside = false) {}
  configured() { return { ok: true }; }
  async search(q: string, signal: AbortSignal, o: { fresh?: boolean; study?: boolean } = {}): Promise<Source[]> {
    const wide = () => (this.general?.configured().ok ? this.general.search(q, signal, { ...o, study: true }) : Promise.resolve([] as Source[]));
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
    education: new Shelf('education shelf', simple ? [(q, s) => simple.search(q, s, { study: true })] : [], general), legal: new Shelf('legal shelf', law ? [(q, s) => law.search(`${q}. Prefer official law pages (indiacode.nic.in, courts, government and parliament sites).`, s)] : [], general) };
}
