/** Where NEXUS the developer is: in his server den, or inside the computer, at the place a question is about. */
import { lengthOf, type Film } from './film/script';

export const PLACES = ['code', 'cpu', 'memory', 'net', 'data', 'screen', 'vault', 'mind'] as const;
export type ChipPlace = (typeof PLACES)[number];
export const CHIP_NAME: Record<ChipPlace, string> = { code: 'the canyon of code', cpu: 'the processor', memory: 'the memory', net: 'the network', data: 'the database', screen: 'behind the screen', vault: 'the vault', mind: 'a neural network' };
/** first match wins: what a thing is for before the words it shares with others */
const ABOUT: [RegExp, ChipPlace][] = [
  [/\b(secur\w*|passwords?|encrypt\w*|decrypt\w*|cryptograph\w*|hash(?:ing|es)?|hack\w*|malware|virus(?:es)?|ransomware|phishing|firewalls?|auth(?:entication|orization|orisation)?|oauth|jwt|tokens?|api keys?|vpn|2fa|xss|csrf|sql injection|vulnerabilit\w*|ssl|tls|cyber\w*|privacy)\b/i, 'vault'],
  [/\b(ai|artificial intelligence|machine learning|deep learning|neural\w*|llms?|gpt|chatbots?|transformers?|training data|computer vision|nlp|embeddings?|gemini|language models?|perceptrons?|gradient descent|robots?)\b/i, 'mind'],
  [/\b(databases?|sql|nosql|mongodb|postgres\w*|mysql|sqlite|firebase|tables?|joins?|indexes|indexing|transactions?|backups?|storage|hard (?:disk|drive)s?|ssds?|files?|file systems?|big data|redis|normali[sz]ation)\b/i, 'data'],
  [/\b(html|css|react|vue|angular|svelte|front.?end|ui|ux|dom|web ?pages?|web design|responsive|pixels?|screens?|browsers?|rendering|graphics|gpus?|animations?|flexbox|tailwind|buttons?|three\.?js|webgl)\b/i, 'screen'],
  [/\b(internet|network\w*|https?|apis?|rest|graphql|dns|ip address\w*|tcp|udp|wi-?fi|routers?|servers?|clouds?|web ?sockets?|domains?|hosting|deploy\w*|docker|kubernetes|aws|microservices?|load balanc\w*|latency|bandwidth|cdn|5g|blockchains?|back.?end|webhooks?|n8n)\b/i, 'net'],
  [/\b(memory|ram|rom|cache|caching|variables?|pointers?|arrays?|lists?|linked lists?|stacks?|queues?|heaps?|trees?|hash ?maps?|dictionar\w*|data structures?|garbage collect\w*|data types?|strings?|bits?|bytes?|registers?)\b/i, 'memory'],
  [/\b(cpus?|processors?|cores?|algorithms?|sort\w*|binary search|search algorithms?|big.?o|complexity|performance|threads?|multi.?thread\w*|concurren\w*|async\w*|operating systems?|kernel|linux|process(?:es)?|binary|logic gates?|transistors?|assembly|hardware|computers?|motherboards?|clock speed|quantum comput\w*|chips?|compilers?)\b/i, 'cpu'],
];
/** a question that names none of these is about code itself */
export const chipPlaceFor = (topic: string): ChipPlace => ABOUT.find(([r]) => r.test(topic))?.[1] ?? 'code';

export interface Signal { at: 'den' | 'chip'; phase: 'here' | 'film'; place: ChipPlace; topic: string; film: Film }
const subs = new Set<() => void>(); let now: Signal = { at: 'den', phase: 'here', place: 'code', topic: '', film: 'full' }; let timer: ReturnType<typeof setTimeout> | undefined;
const set = (p: Partial<Signal>) => { now = { ...now, ...p }; subs.forEach((f) => f()); };
export const signal = {
  get: () => now, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** into the computer, to the place of the topic; from place to place only the ride. The film itself says when it is over (skip) */
  enter(topic: string, calm = false) {
    clearTimeout(timer); const place = chipPlaceFor(topic); const film: Film = now.at === 'chip' ? 'short' : 'full';
    if (calm || (now.at === 'chip' && place === now.place)) { set({ at: 'chip', phase: 'here', place, topic, film }); return; }
    set({ at: 'chip', phase: 'film', place, topic, film }); timer = setTimeout(() => set({ phase: 'here' }), lengthOf(film) * 1000 + 18_000);   // never stuck in it, whatever happens to the picture
  },
  skip() { clearTimeout(timer); if (now.phase !== 'here') set({ phase: 'here' }); },
  leave() { clearTimeout(timer); if (now.at === 'chip') set({ at: 'den', phase: 'here' }); },
};
