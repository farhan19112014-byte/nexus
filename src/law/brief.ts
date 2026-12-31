/** Where NEXUS the lawyer is: in his law library, or at the place of the law that a question is about. */
import { lengthOf, type Film } from './film/script';

export const LAW_PLACES = ['archive', 'court', 'contract', 'rights', 'home', 'market', 'family', 'ideas'] as const;
export type LawPlace = (typeof LAW_PLACES)[number];
export const LAW_NAME: Record<LawPlace, string> = { archive: 'the hidden archive', court: 'the courtroom', contract: 'the hall of contracts', rights: 'the house of the first law', home: 'the street of homes', market: 'the fair market', family: 'the family tree', ideas: 'the museum of ideas' };
/** first match wins: what a law protects before the words it shares with others */
const ABOUT: [RegExp, LawPlace][] = [
  [/\b(copyrights?|patents?|trade ?marks?|intellectual property|ipr?|plagiari\w*|piracy|licen[cs](?:e|es|ing)|inventions?|cyber ?(?:law|crime|security)?|hacking|data protection|privacy|defamation|social media|it act|fair use)\b/i, 'ideas'],
  [/\b(marriages?|marry|divorces?|alimony|maintenance|custody|adopt\w*|inherit\w*|wills?|succession|dowry|guardian\w*|child(?:ren)?|domestic violence|hindu marriage act|family law|juvenile\w*)\b/i, 'family'],
  [/\b(tenan(?:t|ts|cy)|landlords?|rent(?:al|ed)?|leases?|property|land|evict\w*|house|flats?|mortgages?|real estate|registry|sale deed|neighbou?rs?|encroachment|rera)\b/i, 'home'],
  [/\b(consumers?|refunds?|warrant(?:y|ies)|defective|products?|shops?|sellers?|e-?commerce|compan(?:y|ies)|business(?:es)?|start-?ups?|partnerships?|gst|tax(?:es|ation)?|invoices?|insolvency|bankruptcy|competition law|cheques?)\b/i, 'market'],
  [/\b(contracts?|agreements?|ndas?|clauses?|terms and conditions|breach|consideration|offer and acceptance|employment|employ(?:er|ee)s?|labou?r|wages?|salary|notice period|memorandum|signatures?|bonds?|loans?|guarantee)\b/i, 'contract'],
  [/\b(constitution\w*|fundamental (?:rights?|duties)|rights?|rti|information act|parliament|amendments?|article \d+|writs?|habeas corpus|pil|public interest litigation|equality|freedom|liberty|democracy|citizenship|elections?|directive principles|preamble|human rights|reservations?|government|separation of powers)\b/i, 'rights'],
  [/\b(courts?|trials?|judges?|jury|fir|bail|arrest\w*|police|crim(?:e|es|inal)|ipc|bns|bnss|crpc|cpc|evidence|witness\w*|appeals?|petitions?|summons|warrants?|lawyers?|advocates?|prosecut\w*|theft|murder|fraud|punishments?|sentences?|offen[cs]es?|litigation|lok adalat|tribunals?|civil|procedure|legal aid|suits?|lawsuits?)\b/i, 'court'],
];
/** a question that names none of these begins in the archive, where every law is kept */
export const lawPlaceFor = (topic: string): LawPlace => ABOUT.find(([r]) => r.test(topic))?.[1] ?? 'archive';

export interface Brief { at: 'library' | 'law'; phase: 'here' | 'film'; place: LawPlace; topic: string; film: Film }
const subs = new Set<() => void>(); let now: Brief = { at: 'library', phase: 'here', place: 'archive', topic: '', film: 'full' }; let timer: ReturnType<typeof setTimeout> | undefined;
const set = (p: Partial<Brief>) => { now = { ...now, ...p }; subs.forEach((f) => f()); };
export const brief = {
  get: () => now, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** through the hidden archive to the place of the topic; from place to place only the ride. The film itself says when it is over (skip) */
  enter(topic: string, calm = false) {
    clearTimeout(timer); const place = lawPlaceFor(topic); const film: Film = now.at === 'law' ? 'short' : 'full';
    if (calm || (now.at === 'law' && place === now.place)) { set({ at: 'law', phase: 'here', place, topic, film }); return; }
    set({ at: 'law', phase: 'film', place, topic, film }); timer = setTimeout(() => set({ phase: 'here' }), lengthOf(film) * 1000 + 18_000);   // never stuck in it, whatever happens to the picture
  },
  skip() { clearTimeout(timer); if (now.phase !== 'here') set({ phase: 'here' }); },
  leave() { clearTimeout(timer); if (now.at === 'law') set({ at: 'library', phase: 'here' }); },
};
