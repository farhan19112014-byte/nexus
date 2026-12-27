/**
 * Creation Studio — how a presentation or design looks: any colour for each part, the fonts, and the decoration.
 * Whatever is not chosen is worked out from what is (a black background gets light text by itself), so every
 * combination stays readable. Also understands a look described in words ("black background with gold headings").
 */
import { z } from 'zod';

const HEX = /^[0-9A-Fa-f]{6}$/;
const Hex = z.string().regex(HEX).transform((s) => s.toUpperCase());
export interface FontInfo { id: string; label: string; css: string; /** how wide it runs compared with Arial */ wide: number; /** a font every PDF reader has; any other is loaded and embedded */ pdf?: 'sans' | 'serif' | 'mono' }
const web = (id: string, label: string, wide = 1.05, fallback = 'Arial, sans-serif'): FontInfo => ({ id, label: `${id} — ${label}`, css: `'NX ${id}', ${fallback}`, wide });
/** the first choices in menus. Any other Google Font can be used by its name. */
export const LOOK_FONTS: FontInfo[] = [
  { id: 'Arial', label: 'Arial — plain', css: 'Arial, Helvetica, sans-serif', pdf: 'sans', wide: 1 },
  web('Poppins', 'modern', 1.12), web('Montserrat', 'bold and clean', 1.16), web('Oswald', 'tall and strong', 0.9),
  { id: 'Times New Roman', label: 'Times — formal', css: "'Times New Roman', Times, serif", pdf: 'serif', wide: 0.95 },
  web('Playfair Display', 'elegant', 1.04, 'Georgia, serif'), web('Lora', 'warm serif', 1.05, 'Georgia, serif'),
  { id: 'Courier New', label: 'Courier — typewriter', css: "'Courier New', Courier, monospace", pdf: 'mono', wide: 1.22 },
  web('Caveat', 'handwritten', 0.85, 'cursive'), web('Archivo Black', 'poster', 1.27), web('Righteous', 'neon sign', 1.08),
];
/** suggestions while typing a font's name; the ones after "Hind" also have Hindi letters */
export const MORE_FONTS = ['Roboto', 'Open Sans', 'Lato', 'Inter', 'Nunito', 'Raleway', 'Work Sans', 'DM Sans', 'Rubik', 'Quicksand', 'Comfortaa', 'Josefin Sans', 'Bebas Neue', 'Anton', 'Orbitron', 'Audiowide', 'Press Start 2P', 'Bangers', 'Fredoka', 'Lobster', 'Pacifico', 'Dancing Script', 'Great Vibes', 'Satisfy', 'Shadows Into Light', 'Patrick Hand', 'Indie Flower', 'Permanent Marker', 'Merriweather', 'EB Garamond', 'Cormorant Garamond', 'Libre Baskerville', 'DM Serif Display', 'Abril Fatface', 'Cinzel', 'Bitter', 'Roboto Slab', 'Space Grotesk', 'Space Mono', 'JetBrains Mono', 'Special Elite', 'Creepster', 'Monoton', 'Hind', 'Mukta', 'Baloo 2', 'Kalam', 'Khand', 'Rajdhani', 'Teko', 'Laila', 'Martel', 'Yatra One', 'Rozha One', 'Tiro Devanagari Hindi', 'Noto Sans Devanagari', 'Noto Serif Devanagari'];
export const FONT_NAME = /^[A-Za-z][A-Za-z0-9 ]{1,39}$/;
export type LookFont = string;
export const fontInfo = (id: string): FontInfo => LOOK_FONTS.find((f) => f.id === id) ?? (id === 'Calibri' ? { ...LOOK_FONTS[0], id } : id === 'Cambria' ? { ...LOOK_FONTS[4], id } : FONT_NAME.test(id) ? web(id, 'Google Font', 1.08) : LOOK_FONTS[0]);

export const COLOUR_PARTS = ['cover', 'page', 'head', 'text', 'accent', 'accent2'] as const;
export type ColourPart = (typeof COLOUR_PARTS)[number];
export const PART_LABEL: Record<ColourPart, string> = { cover: 'Cover', page: 'Background', head: 'Headings', text: 'Text', accent: 'Accent', accent2: 'Second accent' };
const colours = { cover: Hex.optional(), page: Hex.optional(), head: Hex.optional(), text: Hex.optional(), accent: Hex.optional(), accent2: Hex.optional() };
export const STYLE_IDS = ['3d', 'pop', 'gradient', 'neon', 'classic'] as const;
export type StyleId = (typeof STYLE_IDS)[number];
export const LookSchema = z.object({ ...colours, /** the mode of a presentation (shared/deckStyle.ts) */ style: z.enum(STYLE_IDS).optional(), headFont: z.string().regex(FONT_NAME).optional(), bodyFont: z.string().regex(FONT_NAME).optional(), shapes: z.boolean().optional(), /** text size, 1 = as designed */ scale: z.number().min(0.5).max(1.8).optional() }).strict();
export type Look = z.infer<typeof LookSchema>;
/** the fonts a mode uses when none was chosen */
const STYLE_FONTS: Partial<Record<StyleId, [string, string]>> = { '3d': ['Poppins', 'Poppins'], pop: ['Archivo Black', 'Poppins'], gradient: ['Montserrat', 'Montserrat'], neon: ['Righteous', 'Poppins'] };
export const lookFonts = (l: Look | undefined): { headFont?: string; bodyFont?: string } => { const s = l?.style ? STYLE_FONTS[l.style] : undefined; return { ...(l?.headFont ?? s ? { headFont: l?.headFont ?? s![0] } : {}), ...(l?.bodyFont ?? s ? { bodyFont: l?.bodyFont ?? s![1] } : {}) }; };
/** one slide can have its own colours; fonts belong to the whole deck */
export const SlideLookSchema = z.object(colours).strict();
export type SlideLook = z.infer<typeof SlideLookSchema>;

/* ------------------------------------------------------------------ colour maths */
const ch = (h: string) => [0, 2, 4].map((o) => parseInt(h.slice(o, o + 2), 16));
const hex = (c: number[]) => c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const mix = (a: string, b: string, k: number) => { const x = ch(a), y = ch(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
export const luminance = (h: string) => { const [r, g, b] = ch(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const saturation = (h: string) => { const c = ch(h); return (Math.max(...c) - Math.min(...c)) / 255; };
/** white or near-black, whichever reads on this colour (white is kept while it is clear enough) */
export const inkOn = (bg: string) => (contrast('FFFFFF', bg) >= 2.6 ? 'FFFFFF' : '15171C');
/** the colour itself, moved towards black or white only as far as it takes to be seen on `bg` */
export function visibleOn(c: string, bg: string, min: number): string {
  if (contrast(c, bg) >= min) return c;
  const to = luminance(bg) > 0.35 ? '000000' : 'FFFFFF';
  for (let k = 0.1; k < 1; k += 0.1) { const m = mix(c, to, k); if (contrast(m, bg) >= min) return m; }
  return to;
}

/* ------------------------------------------------------------------ looks from one or two colours */
/** the whole deck in a colour ("make it pink"), or two ("black and gold") */
export function paletteFrom(main: string, second?: string): Look {
  const L = luminance(main);
  if (L < 0.03) return { cover: main, page: main, accent: second ?? 'E6E6E6', accent2: second ? mix(second, 'FFFFFF', 0.4) : '9A9A9A' };
  if (L > 0.8 && saturation(main) < 0.15) return { cover: main, page: main, accent: second ?? '222222', accent2: second ? mix(second, '000000', 0.35) : '777777' };
  return { cover: main, page: 'FFFFFF', accent: main, accent2: second ?? mix(main, luminance(main) > 0.4 ? '000000' : 'FFFFFF', 0.45) };
}
const slidePalette = (main: string, second?: string): SlideLook => ({ cover: main, page: main, accent: second ?? inkOn(main), accent2: second ?? mix(inkOn(main), main, 0.35) });
const p = (name: string, look: Look) => ({ name, look });
export const LOOK_PRESETS: { name: string; look: Look }[] = [
  p('Crimson', { cover: '8C1C2B', page: 'FFFFFF', accent: 'C8283D', accent2: 'E8A33D' }),
  p('Forest', { cover: '1F3B2D', page: 'FFFFFF', accent: '2E8B57', accent2: 'C8A951' }),
  p('Amber', { cover: 'F2A900', page: 'FFFDF6', accent: 'D98200', accent2: '3B2F1E' }),
  p('Plum', { cover: '4A1942', page: 'FFFFFF', accent: '9B2F86', accent2: 'F2836B' }),
  p('Teal', { cover: '0F4C4A', page: 'FFFFFF', accent: '14857F', accent2: 'F08A4B' }),
  p('Black and gold', { cover: '101010', page: '161616', accent: 'D4AF37', accent2: 'F1DFA0' }),
  p('Coral', { cover: 'F26B5B', page: 'FFFFFF', accent: 'E0503F', accent2: '2D4059' }),
  p('Sand', { cover: 'EADFCB', page: 'FAF6EE', accent: '9A5B34', accent2: '5E6B4E' }),
  p('Violet night', { cover: '1E1442', page: '181230', accent: '9D7BFF', accent2: '4FE0C6' }),
  p('Navy', { cover: '0B1433', page: 'FFFFFF', accent: '2F6BFF', accent2: '22C7E8' }),
  p('Clean white', { cover: 'FFFFFF', page: 'FFFFFF', accent: '111111', accent2: 'E4572E' }),
  p('Rose', { cover: 'D6336C', page: 'FFF7FA', accent: 'C2255C', accent2: '5F3DC4' }),
];
const TOPICS: [RegExp, string][] = [
  [/\b(solar|sun|energy|electric\w*|summer|bees?|honey|food|cooking|recipes?)\b/i, 'Amber'], [/\b(environment|nature|forests?|plants?|trees?|farm\w*|agricultur\w*|climate|recycl\w*|ecology|animals?)\b/i, 'Forest'],
  [/\b(space|universe|planets?|stars?|galax\w*|black holes?|astronomy|moon|quantum|artificial intelligence|ai|robot\w*)\b/i, 'Violet night'], [/\b(history|culture|heritage|ancient|empire|museum|literature|philosophy)\b/i, 'Sand'],
  [/\b(health|medical|medicine|hospital|water|rivers?|ocean|biology|hygiene)\b/i, 'Teal'], [/\b(sports?|cricket|football|fitness|heart|blood|emergency|safety)\b/i, 'Crimson'],
  [/\b(luxury|awards?|gala|premium|jewell?ery)\b/i, 'Black and gold'], [/\b(art|fashion|music|dance|creative|design)\b/i, 'Coral'], [/\b(finance|business|company|startup|investors?|bank\w*|corporate|government)\b/i, 'Navy'],
];
/** a first look that suits the subject, so new work does not always start in the same colours */
export function lookForTopic(text: string): Look {
  const hit = TOPICS.find(([r]) => r.test(text))?.[1]; const byName = LOOK_PRESETS.find((x) => x.name === hit); if (byName) return byName.look;
  let h = 7; for (const c of text.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return LOOK_PRESETS[h % 8].look;
}
/** the next preset that is clearly a different colour from the one in use */
export function nextLook(coverNow: string, from?: { name: string; look: Look }[]): { name: string; look: Look } {
  const list = from?.length ? from : LOOK_PRESETS; const at = list.findIndex((x) => x.look.cover === coverNow);
  return list[(at + 1) % list.length];
}

/* ------------------------------------------------------------------ looks in words */
const NAMES: Record<string, string> = {
  red: 'D32F2F', crimson: 'B0122B', maroon: '7B1E2B', burgundy: '6D1A36', scarlet: 'E0301E', orange: 'F57C00', coral: 'F26B5B', peach: 'FFB38A', saffron: 'F4A300', amber: 'FFB300', gold: 'D4AF37', golden: 'D4AF37', yellow: 'FFD600', mustard: 'D9A404', lemon: 'FFF176',
  green: '2E8B57', emerald: '0E9F6E', olive: '7A7B2A', mint: '98E2C6', lime: 'A4D31D', teal: '14857F', turquoise: '30C5BB', cyan: '12B5D4', aqua: '3FD0E0', blue: '1D6FD8', 'sky blue': '56B4F0', 'navy blue': '14235A', navy: '14235A', 'royal blue': '2B4FD8', indigo: '4338CA',
  purple: '7B3FC4', violet: '7C4DFF', lavender: 'B9A5EC', lilac: 'C8A2C8', plum: '7A2E6E', magenta: 'D5179A', pink: 'EC5C9A', 'hot pink': 'FF2E88', rose: 'D6336C', brown: '7A4B2A', chocolate: '5C3317', beige: 'EFE3CC', cream: 'FFF8E7', ivory: 'FFFDF2', tan: 'CFAE7E', bronze: 'A9713A', copper: 'B66A3C',
  black: '101010', charcoal: '2B2F36', grey: '7D838C', gray: '7D838C', silver: 'BFC4CA', white: 'FFFFFF',
};
const NAME_RE = Object.keys(NAMES).sort((a, b) => b.length - a.length).join('|');
const COLOUR_RE = new RegExp(`(?:\\b(very |really )?(light|dark|deep|pale|pastel|soft|bright|neon|vivid)[ -]+)?\\b(${NAME_RE})\\b|#([0-9a-f]{6}|[0-9a-f]{3})\\b|\\b((?=[a-f]*\\d)[0-9a-f]{6})\\b`, 'gi');
function colourOf(shade: string | undefined, name: string | undefined, h: string | undefined): string {
  if (h) return (h.length === 3 ? [...h].map((c) => c + c).join('') : h).toUpperCase();
  const c = NAMES[name!.toLowerCase()];
  switch (shade) { case 'light': case 'soft': return mix(c, 'FFFFFF', 0.5); case 'pale': case 'pastel': return mix(c, 'FFFFFF', 0.65); case 'dark': case 'deep': return mix(c, '000000', 0.45); default: return c; }
}
const TARGETS: [ColourPart, RegExp][] = [
  ['cover', /\b(cover|title slide|first slide|title page|front page|front slide|cover slide)\b/], ['head', /\b(headings?|titles?|headers?|headlines?)\b/],
  ['accent2', /\b(second(?:ary)? (?:accent|colou?r))\b/], ['accent', /\b(accents?|highlights?|numbers?|circles?|lines?|icons?|shapes?|buttons?|bullets?)\b/],
  ['page', /\b(back ?grounds?|bg|backdrop|pages?|papers?|cells?)\b/], ['text', /\b(texts?|words?|letters?|writing|body|fonts?)\b/],
];
const FONT_WORDS: [RegExp, LookFont][] = [
  [/\bpoppins\b/, 'Poppins'], [/\bmontserrat\b/, 'Montserrat'], [/\boswald\b/, 'Oswald'], [/\bplayfair(?: display)?\b/, 'Playfair Display'], [/\blora\b/, 'Lora'], [/\bcaveat\b/, 'Caveat'], [/\btimes(?: new roman)?\b/, 'Times New Roman'], [/\bcourier(?: new)?\b/, 'Courier New'], [/\b(arial|helvetica|calibri)\b/, 'Arial'], [/\b(georgia|cambria|garamond)\b/, 'Lora'],
  [/\b(hand ?written|handwriting|cursive|script|comic(?: sans)?)\b/, 'Caveat'], [/\b(typewriter|monospaced?|mono|code)\b/, 'Courier New'], [/\b(sans[- ]serif|plain|simple)\b/, 'Arial'], [/\b(elegant|classy|fancy|luxury)\b/, 'Playfair Display'], [/\b(modern|rounded|clean)\b/, 'Poppins'], [/\b(tall|narrow|condensed|strong)\b/, 'Oswald'], [/\b(serif|formal|classic|traditional)\b/, 'Times New Roman'],
];
const FILLER = /\b(hey|ok|okay|nexus|please|can|could|would|you|i|want|need|like|to|be|the|this|that|it|its|a|an|all|of|my|every|each|everything|make|change|use|set|turn|switch|apply|put|give|have|has|keep|get|do|let'?s|is|should|just|now|also|instead|and|or|with|in|on|for|into|as|by|using|colou?r(?:ed|s)?|theme|themes|scheme|palette|look|style|slides?|presentation|deck|ppt|pptx|pdf|powerpoint|poster|banner|flyer|infographic|flow ?chart|mind ?map|diagram|design|whole|entire|full|complete(?:ly)?|new|yes|yeah|but|then|only|more|very|really|bit|little|here|me|main|base|number)\b|[^a-z]+/g;

const NOT_COLOUR = `(?![ -]+(?:${NAME_RE})\\b)`;
const STYLE_WORDS: [StyleId, RegExp, string][] = [
  ['3d', /\b(?:3[ -]?d|three[- ]d(?:imensional)?)\b/, '3D'], ['neon', new RegExp(`\\b(?:neon${NOT_COLOUR}|cyberpunk|synthwave|glowing|glow)\\b`), 'Neon'], ['gradient', /\bgradients?\b/, 'Gradient'],
  ['classic', /\b(?:classic|plain|flat|formal|professional|minimal(?:ist)?|serious|old|normal) (?=(?:style|look|design|mode|theme|version)\b)/, 'Classic'],
  ['pop', new RegExp(`\\b(?:pop(?: art)?|cartoon(?:ish)?|comic|funky|playful|colou?rful|bright(?:er)?${NOT_COLOUR}(?! ?(?:theme|background|mode))|vibrant|vivid${NOT_COLOUR}|boring|dull|bland)\\b`), 'Pop'],
];
export interface LookChange { look: Look; /** "another style": the next mode */ nextStyle?: boolean; /** the whole look was named, not one part of it */ whole: boolean; colours: number; say: string; shuffle?: boolean; /** text bigger or smaller by this much */ grow?: number }
const plainName = (h: string) => Object.entries(NAMES).find(([, v]) => v === h)?.[0] ?? `#${h}`;
/**
 * Reads a look out of a message, or returns null. Strict: once colours, fonts and the words around them are taken
 * away nothing may be left, so "change slide 2 to Green Revolution" or "a slide about red blood cells" is not a look.
 */
export function parseLook(message: string): LookChange | null {
  let t = message.toLowerCase().replace(/[’‘]/g, "'").trim(); if (!t || t.length > 300) return null;
  if (/\b(?:don'?t|do not|never) (?:change|touch)\b|\bkeep (?:the|these|this)\b/.test(t)) return null;
  // "red instead of blue", "from blue to red": the colour being left behind is not a wish
  if ([...t.matchAll(new RegExp(COLOUR_RE.source, 'gi'))].length > 1) t = t.replace(new RegExp(`\\b(?:instead of|rather than|not|from)\\s+(?:the\\s+)?(?:${NAME_RE})\\b`, 'g'), ' ');
  if (/\b(another|different|next|new|other|change the)\b[^,]*\b(styles?|modes?)\b/.test(t) && !/\b(colou?rs?|fonts?|about)\b/.test(t)) return { look: {}, whole: true, colours: 0, say: '', shuffle: true, nextStyle: true };
  if (/\b(different|other|another|new|random|surprise)\b.*\b(colou?rs?|themes?|look|style|palette)\b|\b(?:why|always|(?:it'?s|is) only|too|not|don'?t|dont|do not|hate|instead of)\b.*\b(?:blue|this colou?r|these colou?rs|same colou?r|colou?rs?)\b/.test(t) && !/\b(about|on the topic)\b/.test(t)) {
    const wanted = [...t.matchAll(new RegExp(COLOUR_RE.source, 'gi'))].length; const negative = /\b(?:why|always|(?:it'?s|is) only|too|not|don'?t|dont|do not|hate|instead of)\b/.test(t);
    if (wanted === 0 || (negative && wanted === 1)) return { look: {}, whole: true, colours: 0, say: '', shuffle: true };
  }
  const look: Look = {}; const said: string[] = [];
  // the mode: "make it 3D", "neon style", "brighter", "not so boring" (words beside a colour or a font belong to those)
  if (!/\b(font|typeface|lettering)\b/.test(t)) for (const [id, r, name] of STYLE_WORDS) { const m = r.exec(t); if (m) { look.style = id; said.push(`switched to the ${name} style`); t = t.replace(m[0], ' ').replace(/'s\b/g, ' ').replace(/\b(modes?|objects?|effects?|less|too|not|so|art|cool(?:er)?|fun)\b/g, ' '); break; } }
  // decoration
  const shape = /\b(remove|hide|no|without|delete|drop|add|show|bring back)\b[^,]*?\b(circles?|rings?|shapes?|decorations?)\b/.exec(t);
  if (shape && !/#|\b(?:colou?r|red|blue|green)\b/.test(shape[0])) { look.shapes = /add|show|bring/.test(shape[1]); said.push(look.shapes ? 'put the shapes back' : 'removed the shapes'); t = t.replace(shape[0], ' ').replace(/\bback\b/g, ' '); }
  // text size
  let grow: number | undefined; const big = /\b(?:(much|a lot|a bit|slightly|a little) )?(bigger|larger|smaller|increase|decrease|enlarge|reduce)\b/.exec(t);
  if (big && /\b(texts?|fonts?|letters?|words?|writing|font size|text size)\b/.test(t)) { const k = /much|a lot/.test(big[1] ?? '') ? 0.35 : /bit|slight|little/.test(big[1] ?? '') ? 0.08 : 0.18; grow = /smaller|decrease|reduce/.test(big[2]) ? 1 / (1 + k) : 1 + k; said.push(`made the text ${grow > 1 ? 'bigger' : 'smaller'}`); t = t.replace(big[0], ' ').replace(/\bsizes?\b/g, ' '); }
  // fonts: a font's own name, or a kind of font next to the word "font"
  const known = MORE_FONTS.map((x) => [new RegExp(`\\b${x.toLowerCase()}\\b`), x] as const).filter(([r]) => r.test(t)).sort((a, b) => b[1].length - a[1].length)[0];
  const fontWord = /\b(font|typeface|typography|lettering|handwriting|handwritten)\b/.test(t);
  let f: readonly [RegExp, LookFont] | undefined = known && (fontWord || known[1].includes(' ')) ? known : FONT_WORDS.slice(0, fontWord ? undefined : 9).find(([r]) => r.test(t));
  // any other name: "use the Chewy font", "change the font to Bungee Shade" (looked up before it is used)
  if (!f && fontWord && !grow) {
    const m = /\b(?:font|typeface)s?\s+(?:to|called|named|as|is|:)\s*(?:the\s+)?([a-z][a-z0-9 ]{2,38})$/.exec(t.replace(/[.!?]+$/, '')) ?? /\b(?:use|in|with|to|try)\s+(?:the\s+|a\s+)?([a-z][a-z0-9 ]{2,38}?)\s+(?:font|typeface)\b/.exec(t);
    const name = m?.[1].trim(); if (name && !new RegExp(`\\b(?:${NAME_RE}|different|other|another|better|new|nice|good|bold|italic|same|size|colou?r|heading|headings|title|body|text|my|own|any)\\b`).test(name)) f = [new RegExp(`\\b${name}\\b`), name.replace(/\b[a-z]/g, (x) => x.toUpperCase())];
  }
  if (f) {
    const head = /\b(headings?|titles?|headers?|headlines?)\b/.test(t), body = /\b(body|texts?|bullets?|points?)\b/.test(t);
    if (head || !body) look.headFont = f[1]; if (body || !head) look.bodyFont = f[1];
    said.push(`set ${head && !body ? 'the headings' : body && !head ? 'the text' : 'the font'} in ${f[1]}`); t = t.replace(f[0], ' ').replace(/\b(font|typeface|typography|lettering)\b/g, ' ');
  }
  // colours, clause by clause: each belongs to the part named beside it
  const said2 = new Map<string, string>(); const nameOf = (h: string) => said2.get(h) ?? plainName(h);
  const found: string[] = []; t = t.replace(COLOUR_RE, (_m, _very, shade, name, h1, h2) => { const h = colourOf(shade?.toLowerCase(), name, h1 ?? h2); found.push(h); if (shade && name) said2.set(h, `${shade} ${name}`); return ` §${found.length - 1}§ `; });
  let whole = false; const loose: string[] = []; let waiting: ColourPart[] = [];
  for (const clause of t.split(/,|;|\band\b|\bwith\b|\bbut\b|\bon (?:an? )?(?=§)/)) {
    const cols = [...clause.matchAll(/§(\d+)§/g)].map((m) => found[Number(m[1])]); const part = TARGETS.find(([, r]) => r.test(clause))?.[0];
    if (!cols.length) { if (part) waiting.push(part); continue; }
    const parts = part ? [...waiting, part] : waiting; waiting = [];
    if (parts.length) { for (const q of parts) look[q] = cols[0]; said.push(`made the ${parts.map((q) => PART_LABEL[q].toLowerCase()).join(' and ')} ${nameOf(cols[0])}`); loose.push(...cols.slice(1)); }
    else loose.push(...cols);
  }
  // "a black background" means every slide, the cover included, unless the cover was named
  if (look.page && !look.cover) look.cover = look.page;
  const targeted = COLOUR_PARTS.some((q) => look[q]);
  if (loose.length) {
    if (targeted) { const free = (['accent', 'accent2'] as const).filter((q) => !look[q]); loose.slice(0, free.length).forEach((c, i) => { look[free[i]] = c; }); }
    else { whole = true; Object.assign(look, paletteFrom(loose[0], loose[1])); if (loose[2]) look.accent = loose[2]; said.push(`changed the colours to ${loose.slice(0, 3).map(nameOf).join(' and ')}`); }
  } else if (!targeted && !f && /\b(dark|night|black)(?: mode| theme| look| style| background)?\b/.test(t)) { whole = true; Object.assign(look, { cover: '0E1014', page: '15181E' }); said.push('switched to a dark look'); t = t.replace(/\b(dark|night|mode|background)\b/g, ' '); }
  else if (!targeted && !f && /\b(light|bright)(?: mode| theme| look| style| background)\b/.test(t)) { whole = true; Object.assign(look, { cover: 'FFFFFF', page: 'FFFFFF' }); said.push('switched to a light look'); t = t.replace(/\b(light|bright|mode|background)\b/g, ' '); }
  if (!said.length) return null;
  // what is left must say nothing
  let rest = t.replace(/§\d+§/g, ' ').replace(/\bslide\s*(?:number\s*)?#?\s*\d+\b|\b(?:last|closing)\s+slide\b/g, ' '); for (const [, r] of TARGETS) rest = rest.replace(new RegExp(r.source, 'g'), ' ');
  if (rest.replace(FILLER, '') !== '') return null;
  if (grow) look.scale = grow;
  const say = said.join(', '); return { look, whole, colours: found.length, say: `${say.charAt(0).toUpperCase()}${say.slice(1)}.`, ...(grow ? { grow } : {}) };
}
/** modes (3D, Pop, Neon…) belong to presentations: for anything else only the colours and fonts of a look count */
export function withoutMode(c: LookChange | null): LookChange | null {
  if (!c?.look.style) return c?.nextStyle ? { ...c, nextStyle: false } : c; const { style: _s, ...look } = c.look; return Object.keys(look).length ? { ...c, look } : null;
}
/** the same change for a single slide: its background becomes the colour, not its accents */
export function forSlide(c: LookChange): SlideLook {
  const { headFont: _h, bodyFont: _b, shapes: _s, scale: _k, style: _y, ...cols } = c.look;
  if (!c.whole || !cols.cover) return cols;
  if (c.colours === 0) return cols;
  return slidePalette(cols.cover, cols.accent2 && c.colours > 1 ? (cols.accent !== cols.cover ? cols.accent : cols.accent2) : undefined);
}
/** a look asked for inside a request for something new ("a red presentation about bees", "… with a black background") */
export function lookInRequest(text: string): Look | null {
  const head = text.split(/\b(?:about|on|regarding|for|explaining|showing)\b/i)[0]; const out: Look = {};
  const tail = /\b(?:in|with|using|use|make it)\s+((?:(?!\b(?:in|with|using)\b).)*(?:colou?rs?|theme|background|text|font|headings?|palette|look)\b.*|(?:(?:light|dark)\s+)?(?:[a-z]+)(?:\s+and\s+[a-z]+)?)[.!]?$/i.exec(text)?.[1];
  const h = parseLook(head.replace(/\b(create|build|generate|prepare|write|draft|\d+)\b/gi, ' ').replace(/\s*-\s*/g, ' ')); if (h && !h.shuffle) Object.assign(out, h.look);
  const x = tail ? parseLook(tail) : null; if (x && !x.shuffle) Object.assign(out, x.look);
  return Object.keys(out).length ? out : null;
}
