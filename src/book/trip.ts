/** Where NEXUS the teacher is: in his classroom, or inside the textbook, in the paper world a topic belongs to. */
import { placeOf, type Place } from '../scientist/journey';
import { lengthOf, type Film } from './film/script';

export const WORLDS = ['life', 'body', 'space', 'water', 'earth', 'matter', 'machine', 'past', 'numbers', 'words'] as const;
export type World = (typeof WORLDS)[number];
export const WORLD_NAME: Record<World, string> = { life: 'the living world', body: 'the body', space: 'space', water: 'the water', earth: 'the Earth', matter: 'matter and energy', machine: 'machines', past: 'the past', numbers: 'numbers', words: 'stories and ideas' };
const FROM: Record<Place, World> = { moon: 'space', planet: 'space', sun: 'space', galaxy: 'space', blackhole: 'space', ocean: 'water', cell: 'body', neurons: 'body', dna: 'body', atoms: 'matter', volcano: 'earth', earth: 'earth', forest: 'life', temple: 'past', circuit: 'machine' };
const NUMBERS = /\b(math\w*|algebra\w*|geometr\w*|trigonometr\w*|calculus|fractions?|decimals?|percent\w*|equations?|polynomials?|quadratic\w*|pythagoras|theorems?|triangles?|circles?|probabilit\w*|statistics|integers?|prime numbers?|numbers|ratios?|averages?|mean and median|arithmetic|interest|graphs?|matrices|matrix|vectors?|logarithms?|surface areas?)\b/i;
const WORDS = /\b(grammar|nouns?|verbs?|adjectives?|tenses?|poems?|poetry|stor(?:y|ies)|novels?|essays?|literature|letter writing|punctuation|vocabulary|english|hindi|sanskrit|urdu|figures of speech)\b/i;
const PAST = /\b(freedom (?:struggle|movement)|independence|gandhi\w*|nationalism|constitution|democracy|panchayat\w*|colonial\w*|british rule|partition|ashoka|nalanda|harappa\w*|vedic)\b/i;
const MATTER = /\b(motion|speed|velocity|accelerat\w*|forces?|friction|newton\w*|momentum|work and energy|pressure|sound|echo|current|voltage|lens(?:es)?|mirrors?|refraction|metals?|carbon|salts?|bases?|ph)\b/i;
export const worldFor = (topic: string): World => { if (WORDS.test(topic)) return 'words'; if (NUMBERS.test(topic)) return 'numbers'; if (PAST.test(topic)) return 'past'; const p = placeOf(topic); return p ? FROM[p] : MATTER.test(topic) ? 'matter' : 'words'; };

export interface Trip { at: 'class' | 'book'; phase: 'here' | 'film'; world: World; topic: string; film: Film }
const subs = new Set<() => void>(); let now: Trip = { at: 'class', phase: 'here', world: 'words', topic: '', film: 'full' }; let timer: ReturnType<typeof setTimeout> | undefined;
const set = (p: Partial<Trip>) => { now = { ...now, ...p }; subs.forEach((f) => f()); };
export const trip = {
  get: () => now, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** into the book, to the world of the topic; from topic to topic he only falls through the pages. The film itself says when it is over (skip) */
  enter(topic: string, calm = false) {
    clearTimeout(timer); const world = worldFor(topic); const film: Film = now.at === 'book' ? 'short' : 'full';
    if (calm) { set({ at: 'book', phase: 'here', world, topic, film }); return; }
    set({ at: 'book', phase: 'film', world, topic, film }); timer = setTimeout(() => set({ phase: 'here' }), lengthOf(film) * 1000 + 18_000);   // never stuck in it, whatever happens to the picture
  },
  skip() { clearTimeout(timer); if (now.phase !== 'here') set({ phase: 'here' }); },
  leave() { clearTimeout(timer); if (now.at === 'book') set({ at: 'class', phase: 'here' }); },
};
