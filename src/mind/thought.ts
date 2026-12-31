/** Where NEXUS is in Default mode: out here with you, or inside his own mind, at the place a question is about. */
import { lengthOf, type Film } from './film/script';

export const PLACES = ['idea', 'wonder', 'garden', 'count', 'story', 'art', 'play', 'heart'] as const;
export type MindPlace = (typeof PLACES)[number];
export const MIND_NAME: Record<MindPlace, string> = { idea: 'where bright ideas light up', wonder: 'the sky of wonder', garden: 'the garden of curiosity', count: 'the counting clouds', story: 'the shelf of stories', art: 'the corner of colours and sounds', play: 'the playground', heart: 'the warm heart' };
/** first match wins */
const ABOUT: [RegExp, MindPlace][] = [
  [/\b(space|stars?|planets?|galax\w*|univers\w*|black holes?|moon|mars|jupiter|saturn|sun|solar|cosmo\w*|astronom\w*|rockets?|nasa|isro|chandrayaan|time travel|aliens?|gravity|quantum\w*|relativity|big bang|sky|auroras?|satellites?)\b/i, 'wonder'],
  [/\b(photosynthesis|plants?|trees?|flowers?|forests?|animals?|birds?|insects?|bees?|dogs?|cats?|tigers?|elephants?|whales?|dinosaurs?|oceans?|seas?|rivers?|rain|monsoons?|weather|climate|nature|environment|evolution|biology|cells?|dna|farm\w*|soil|gardens?|volcano\w*|earthquakes?|mountains?|food|cooking|recipes?|tea|coffee|chocolate|fruits?|vegetables?|water)\b/i, 'garden'],
  [/\b(maths?|mathematic\w*|numbers?|algebra|geometry|calculus|equations?|fractions?|probabilit\w*|statistics|percent\w*|pi|infinity|money|bank\w*|econom\w*|inflation|invest\w*|stocks?|budget\w*|business|startups?|market\w*|prices?|taxes|crypto\w*|bitcoin|chess|logic|puzzles?)\b/i, 'count'],
  [/\b(histor\w*|empires?|kings?|queens?|wars?|ancient|civili[sz]ations?|mughals?|maury\w*|ashoka|gandhi|independence|revolutions?|egypt\w*|rome|romans?|greek|pyramids?|taj mahal|monuments?|temples?|books?|novels?|stor(?:y|ies)|poems?|poetry|writ(?:er|ing)|literature|myth\w*|languages?|grammar|words?|alphabets?|geograph\w*|countr(?:y|ies)|india|bihar|cit(?:y|ies)|cultures?|festivals?|diwali|holi|eid|christmas)\b/i, 'story'],
  [/\b(art|arts|painting|draw\w*|colou?rs?|design\w*|music|songs?|singing|guitar|piano|tabla|instruments?|danc\w*|films?|movies?|cinema|bollywood|animation|anime|manga|manhwa|photograph\w*|cameras?|fashion|architecture|theatre|youtube|video editing|content creat\w*)\b/i, 'art'],
  [/\b(games?|gaming|minecraft|sports?|cricket|football|soccer|kabaddi|hockey|tennis|badminton|basketball|olympics?|athlet\w*|run(?:ning)?|gym|workouts?|toys?|lego|magic tricks?|jokes?|fun|hobb(?:y|ies)|travel\w*|holidays?|cycling|swimming|yoga)\b/i, 'play'],
  [/\b(friend\w*|famil\w*|parents?|mothers?|fathers?|love|feelings?|emotions?|happ(?:y|iness)|anger|angry|sad(?:ness)?|fears?|courage|confidence|habits?|motivation|discipline|focus|procrastinat\w*|psycholog\w*|dreams?|sleep\w*|memory|minds?|mindset|personalit\w*|kindness|empathy|leadership|communication|relationships?|philosoph\w*|ethics|meaning|life|success|stress)\b/i, 'heart'],
];
/** a question that names none of these goes where new ideas come from */
export const mindPlaceFor = (topic: string): MindPlace => ABOUT.find(([r]) => r.test(topic))?.[1] ?? 'idea';

export interface Thought { at: 'out' | 'mind'; phase: 'here' | 'film'; place: MindPlace; topic: string; film: Film }
const subs = new Set<() => void>(); let now: Thought = { at: 'out', phase: 'here', place: 'idea', topic: '', film: 'full' }; let timer: ReturnType<typeof setTimeout> | undefined;
const set = (p: Partial<Thought>) => { now = { ...now, ...p }; subs.forEach((f) => f()); };
export const thought = {
  get: () => now, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** into his mind, to the place of the topic; from place to place only the flight. The film itself says when it is over (skip) */
  enter(topic: string, calm = false) {
    clearTimeout(timer); const place = mindPlaceFor(topic); const film: Film = now.at === 'mind' ? 'short' : 'full';
    if (calm || (now.at === 'mind' && place === now.place)) { set({ at: 'mind', phase: 'here', place, topic, film }); return; }
    set({ at: 'mind', phase: 'film', place, topic, film }); timer = setTimeout(() => set({ phase: 'here' }), lengthOf(film) * 1000 + 18_000);   // never stuck in it, whatever happens to the picture
  },
  skip() { clearTimeout(timer); if (now.phase !== 'here') set({ phase: 'here' }); },
  leave() { clearTimeout(timer); if (now.at === 'mind') set({ at: 'out', phase: 'here' }); },
};
