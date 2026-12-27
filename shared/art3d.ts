/**
 * The 3D objects on slides: pictures rendered once (public/art3d, 560 × 560) whose pixels are numbers in a palette —
 * three parts (A, B, and white/black) times 72 steps from shade to shine. Putting other colours in the palette recolours
 * the object without touching a pixel, so it follows the look of the presentation everywhere: preview, PDF, PowerPoint.
 */
import { luminance, mix } from './look';

export const ART = ['atom', 'ball', 'balls', 'bolt', 'book', 'bulb', 'cap', 'chart', 'clock', 'coins', 'drop', 'flask', 'food', 'gear', 'globe', 'heart', 'laptop', 'moon', 'music', 'pencil', 'planet', 'plant', 'puzzle', 'ribbon', 'robot', 'rocket', 'shapes', 'shield', 'sun', 'target', 'temple', 'trophy', 'volcano'] as const;
export type ArtName = (typeof ART)[number];
/** first match wins, so the special ones come first */
const ABOUT: [RegExp, ArtName][] = [
  [/\b((?:world|asia|champions?) (?:cup|trophy)|trophy|trophies)\b/i, 'trophy'], [/\b(food|cooking|recipes?|eat\w*|nutrition|diet|cakes?|sweets?|desserts?|restaurants?|honey)\b/i, 'food'], [/\b(music|songs?|sounds?|instruments?|dance|singing|audio|podcast)\b/i, 'music'],
  [/\b(volcan\w*|lava|magma|eruptions?|earthquakes?|tectonic\w*)\b/i, 'volcano'], [/\b(rockets?|launch\w*|start-?ups?|astronauts?|isro|nasa|spacecrafts?|apollo|space missions?)\b/i, 'rocket'],
  [/\b(moon|lunar|night|sleep\w*|dreams?)\b/i, 'moon'], [/\b(planets?|space|universe|solar system|galax\w*|stars?|astronomy|black holes?|saturn|mars|jupiter|cosmos)\b/i, 'planet'], [/\b(missions?|landings?|landed|explor\w*|journeys?)\b/i, 'rocket'],
  [/\b(ai|artificial intelligence|robots?|robotics|machine learning|chatbots?|automation|nexus)\b/i, 'robot'], [/\b(solar|sun|sunlight|weather|summer|climate|heat|temperature)\b/i, 'sun'],
  [/\b(electric\w*|energy|power|batter(?:y|ies)|voltage|current|lightning|fast\w*|speed)\b/i, 'bolt'], [/\b(environment\w*|plants?|trees?|nature|forests?|farm\w*|agricultur\w*|green|ecolog\w*|garden\w*|photosynthesis|recycl\w*|sustainab\w*|bees?|animals?|life|growth)\b/i, 'plant'],
  [/\b(water|rivers?|ocean|seas?|rain\w*|drops?|hygiene|pollution|blood|liquid)\b/i, 'drop'], [/\b(hearts?|health\w*|medical|medicine|hospitals?|doctors?|fitness|exercise|love|care|disease|body)\b/i, 'heart'],
  [/\b(sports?|football|cricket|basketball|games?|gaming|play\w*|teams?|olympics?)\b/i, 'ball'], [/\b(win\w*|awards?|champions?|achievements?|success\w*|best|results?|medals?|victory)\b/i, 'trophy'],
  [/\b(money|finance\w*|bank\w*|invest\w*|budgets?|costs?|prices?|econom\w*|savings?|income|tax\w*|profits?|coins?|crypto\w*)\b/i, 'coins'], [/\b(sales|marketing|business|markets?|statistics|data|trends?|revenue|compan(?:y|ies)|analytics|numbers|increase)\b/i, 'chart'],
  [/\b(history|histor\w*|ancient|empires?|heritage|culture|government|democracy|constitution|kings?|museums?|temples?|monuments?|civili[sz]ations?)\b/i, 'temple'], [/\b(countr(?:y|ies)|world|global\w*|earth|geography|travel\w*|tourism|india|continents?|languages?|international)\b/i, 'globe'],
  [/\b(atoms?|physics|quantum|nuclear|particles?|molecules?|science|gravity|theor\w*)\b/i, 'atom'], [/\b(chemistry|chemicals?|experiments?|lab\w*|acids?|reactions?|biology|research|vaccines?|cells?)\b/i, 'flask'],
   
  [/\b(security|safety|safe|protect\w*|privacy|cyber\w*|passwords?|defen[cs]e|insurance|trust)\b/i, 'shield'], [/\b(computers?|coding|programming|software|internet|websites?|apps?|digital|technology|phones?|online|social media)\b/i, 'laptop'],
  [/\b(engineering|machines?|mechanic\w*|industr\w*|factor(?:y|ies)|process\w*|how it works|works|engines?|cars?|vehicles?|systems?)\b/i, 'gear'], [/\b(graduat\w*|college|university|careers?|degrees?|scholarships?|education|schools?|students?|exams?)\b/i, 'cap'],
  [/\b(books?|reading|literature|novels?|poetry|poems?|stor(?:y|ies)|librar\w*|stud(?:y|ying|ies)|learn\w*|lessons?|facts?|introduction|overview)\b/i, 'book'], [/\b(time\w*|dates?|schedule|deadlines?|minutes|hours|day|today|years?|future|when)\b/i, 'clock'],
  [/\b(goals?|targets?|aims?|objectives?|focus|purpose|strateg\w*|plans?|next steps?)\b/i, 'target'], [/\b(ideas?|creativ\w*|innovat\w*|think\w*|inventions?|solutions?|tips?|why|key|important|benefits?|advantages?)\b/i, 'bulb'],
  [/\b(problems?|challenges?|parts?|together|puzzles?|types?|kinds?|compar\w*|difference\w*|connect\w*)\b/i, 'puzzle'], [/\b(art|drawing|design\w*|writing|write|painting|craft\w*|notes)\b/i, 'pencil'],
];
const PLAIN: ArtName[] = ['shapes', 'balls', 'ribbon', 'bulb', 'puzzle', 'target'];
export const artFor = (text: string): ArtName | null => ABOUT.find(([r]) => r.test(text))?.[1] ?? null;
/** an object for each slide: what it is about, else what the presentation is about, never the same one twice in a row */
export function artPlan(deck: { title: string; slides?: { title?: string; layout?: string }[] }): ArtName[] {
  const main = artFor(deck.title); const out: ArtName[] = []; let k = 0; const n = deck.slides?.length ?? 0;
  (deck.slides ?? []).forEach((s, i) => {
    const own = i === 0 || i === n - 1 ? main ?? artFor(s.title ?? '') : artFor(s.title ?? '');
    let a = own && !(i > 0 && out[i - 1] === own) ? own : null;
    while (!a) { const c: ArtName = PLAIN[k++ % PLAIN.length]; if (c !== out[i - 1]) a = c; }
    out.push(a);
  });
  return out;
}

const rgb = (h: string) => [0, 2, 4].map((o) => parseInt(h.slice(o, o + 2), 16));
/** one part's 72 colours, from its shade over the colour itself to the shine */
function ramp(c: string, mid: number, deep: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < 72; i++) { const v = i / 71; out.push(...rgb(v < mid ? mix(deep, c, (v / mid) ** 1.15) : mix(c, 'FFFFFF', ((v - mid) / (1 - mid)) ** 1.5 * 0.92))); }
  return out;
}
/** a warm shade is redder, a cold one bluer: plain black would make the colours dull */
const shade = (c: string) => { const [r, , b] = rgb(c); return mix(mix(c, '000000', 0.62), r > b ? '7A0F3C' : '1B1470', 0.3); };
let table: Uint32Array | null = null;
function crc(b: Uint8Array, from: number, to: number): number {
  if (!table) { table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } }
  let c = 0xffffffff; for (let i = from; i < to; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
}
/** the same picture in other colours */
export function tintArt(png: Uint8Array, a: string, b: string, c = 'F4F6FB'): Uint8Array {
  const out = png.slice(); const v = new DataView(out.buffer, out.byteOffset, out.byteLength); let at = 8;
  while (at + 12 <= out.length) {
    const len = v.getUint32(at); const type = String.fromCharCode(...out.subarray(at + 4, at + 8));
    if (type === 'PLTE') {
      const edge = [a, b, luminance(c) > 0.4 ? mix(c, '000000', 0.2) : c].map((x, i) => rgb(i < 2 ? mix(x, shade(x), 0.22) : x));
      const pal = [0, 0, 0, ...ramp(a, 0.76, shade(a)), ...ramp(b, 0.76, shade(b)), ...ramp(c, 0.93, '14161C'), ...edge.flatMap((e) => Array.from({ length: 13 }, () => e).flat())];
      out.set(pal.slice(0, len), at + 8); v.setUint32(at + 8 + len, crc(out, at + 4, at + 8 + len)); return out;
    }
    at += 12 + len;
  }
  return out;
}
