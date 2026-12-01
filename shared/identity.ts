/**
 * Identity boundaries (used by the browser app AND the server prompt builder).
 *
 *   PRODUCT_NAME   the product brand — never changes when the robot is renamed
 *   CHARACTER_ID   internal id of the robot character (storage keys, diagnostics) — never user-editable
 *   robot name     the user's display name for the robot ("NEXUS" until renamed) — see validateRobotName
 *
 * Conversation ids, provider/model ids and the app mode live in their own modules.
 */
export const PRODUCT_NAME = 'NEXUS';
export const CHARACTER_ID = 'nexus-robot-v2';
export const DEFAULT_ROBOT_NAME = 'NEXUS';
export const ROBOT_NAME_MAX = 32;

/**
 * Who made the robot — used in its self-introduction and in what the AI says when asked who created it. Edit here.
 * Public on purpose: name and a short description only. No age or other personal details: every visitor hears the
 * greeting, and the system prompt can be repeated back by the model.
 */
export const CREATOR = { name: 'Farhan', about: 'a determined innovator in AI' } as const;
export const creatorLine = () => `${CREATOR.name}, ${CREATOR.about}`;
/**
 * Creator knowledge — the public profile NEXUS draws on when someone asks about its creator. Public facts only, the
 * same that appear on the "Meet the Creator" page: no age, family, private conversations or other personal details.
 * Edit the facts here; the system prompt only includes this block when the conversation is about the creator.
 */
export const CREATOR_PROFILE = {
  fullName: 'Mohammad Farhan Khan',
  alias: 'Fenix',
  photo: '/images/creator-farhan.jpg',
  facts: `Name: Mohammad Farhan Khan ("Farhan"); known as Fenix in his technology and content-creation work. From Bihar, India.
Who he is: a young, self-taught developer, technology enthusiast and AI-project builder. Interests: artificial intelligence, software development, robotics concepts, human-computer interaction, product design, and technology that solves practical problems.
How he works: hands-on and experimental — he would rather build a working prototype than only discuss an idea; he tests, iterates when things break, learns by building, values honest feedback and learns from mistakes. Not every experiment works, and he is still learning.
Achievements (already happened): has built multiple prototypes and experiments, several aimed at practical problems and connected to working backends; has earned AI certifications; received recognition at the Bihar AI Summit; has presented and discussed his work with people from government and education.
NEXUS (built, working prototype): his most ambitious project — an AI companion/mentor meant to go beyond a text box. The prototype combines AI conversation with voice, an animated 3D robot character, expressive faces and gestures, visuals shown beside answers, and an optional camera mode for looking at what the user shows it.
Why he built NEXUS: AI is already very capable, but talking to it can still feel like typing into a box. He wanted to explore AI that communicates through voice, expressions, movement and a visual presence. He cares about the whole experience — interface, system architecture, practical use — not only the AI model.
NEXUS vision (proposed / in development, NOT finished products): growing NEXUS into a customizable AI platform — one common foundation adapted for different organizations: education, government, businesses, healthcare-related administration and navigation, visitor-management kiosks and organization-specific assistants. Customization could cover the interface, AI model and behaviour, workflows, permissions, integrations, hardware and deployment. Longer term: moving from software toward physical robot hardware.
His photo (shown in the panel beside your answer when the conversation is about him): Farhan standing in front of a painted mural of a giant light bulb with a tree, fields and sky inside it and wind turbines behind — an image about ideas and clean energy. He wears glasses, a maroon checked shirt, and an event badge on an orange lanyard. You don't know which event the photo is from — don't guess.`,
} as const;

/** Is this text about the robot's creator? (who made you, Farhan, Fenix, "your creator" …) */
export const CREATOR_TOPIC = /\b(farhan|fenix|your\s+(creator|maker|developer|inventor|builder)|creator\s+of\s+(you|nexus)|person\s+behind\s+(you|nexus)|who\s+(made|built|created|developed|designed|invented|programmed|coded)\s+(you|nexus|this)|(made|built|created|developed|designed)\s+by\s+whom|why\s+(was|were)\s+(you|nexus)\s+(made|built|created))\b/i;

/** The robot's self-introduction, with whatever name the user gave it. */
export const introduction = (robotName: string, greeting = 'Hi') => `${greeting}! I'm ${robotName}, your robot companion. I was made by ${creatorLine()}. Ask me anything, or tell me to wave!`;

export type NameCheck = { ok: true; name: string } | { ok: false; error: string };

/** Characters that change text direction or are invisible: allowed nowhere in a name. */
const INVISIBLE_OR_BIDI = /[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/u;
// Letters, marks, numbers, spaces, emoji and ordinary punctuation are fine; control characters,
// angle brackets and backticks are not (a name is plain text, never markup).
const CONTROL = /\p{Cc}/u;
// every other invisible formatting character (soft hyphen, Arabic letter mark, tag characters …) except the
// zero-width joiner that emoji sequences such as 👩‍🚀 need
const FORMAT_CHARS = /(?!\u200D)\p{Cf}|(?<!\p{Extended_Pictographic}\uFE0F?)\u200D|\u200D(?!\p{Extended_Pictographic})/u;
const MARKUP = /[<>`{}\\]/;

/** Counts user-perceived characters (so "Ñova" or an emoji counts as one each). */
export function nameLength(s: string): number {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<unknown> } }).Segmenter;
  if (Seg) { let n = 0; for (const _ of new Seg(undefined, { granularity: 'grapheme' }).segment(s)) { void _; n++; } return n; }
  return [...s].length;
}

export function validateRobotName(raw: unknown, max = ROBOT_NAME_MAX): NameCheck {
  if (typeof raw !== 'string') return { ok: false, error: 'The name must be text.' };
  const trimmed = raw.normalize('NFC').trim();
  if (!trimmed) return { ok: false, error: 'Please enter a name — it can’t be empty.' };
  if (CONTROL.test(trimmed)) return { ok: false, error: 'The name contains control characters (such as line breaks or tabs).' };
  const name = trimmed.replace(/\s+/gu, ' ');
  if (INVISIBLE_OR_BIDI.test(name) || FORMAT_CHARS.test(name)) return { ok: false, error: 'The name contains invisible or text-direction characters.' };
  if (MARKUP.test(name)) return { ok: false, error: 'Please avoid < > ` { } and \\ in the name.' };
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(name)) return { ok: false, error: 'Use at least one letter, number or emoji.' };
  const len = nameLength(name);
  if (len > max) return { ok: false, error: `That’s ${len} characters — the limit is ${max}.` };
  return { ok: true, name };
}

/** The robot name to use, falling back to the default if a stored value is missing or invalid. */
export function effectiveRobotName(stored: unknown): string {
  const c = validateRobotName(stored);
  return c.ok ? c.name : DEFAULT_ROBOT_NAME;
}
