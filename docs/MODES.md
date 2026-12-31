# NEXUS modes

One NEXUS, five operational modes: **Default** (the original companion), **Educational**, **Medical**, **Legal** and **IT**.

## How it fits together

| Piece | Where | What it does |
|---|---|---|
| Mode registry | `shared/modes.ts` | The five modes: name, icon, description, outfit, permissions, scope notice, the one option each mode uses. Shared by browser and server. |
| Mode Manager (browser) | `src/core/companion.ts` (`mode`, `setMode`, `outfit`, `previewOutfit`) | Switches mode without a reload, keeps the conversation, tags every message with its mode, sends `mode`, `modeOptions` and `conversationId` with each request. |
| Validation (server) | `shared/schema.ts` (`ChatRequestSchema`) + `resolveMode` | Unknown modes, unsafe option text and malformed conversation ids are rejected (400). A disabled mode runs as Default. |
| Instructions | `server/modes/prompts.ts` | Only the active mode's block is added to the ONE shared system prompt (same Gemini integration, same streaming contract, voice and body). Default adds nothing. The platform safety rules stay last. |
| Permissions | `server/modes/permissions.ts` | Enforced on the model's output, not by the prompt: research, pictures (all / diagrams only), animation proposals, memory. Removed parts are listed in `meta.withheld`. |
| Safety | `shared/safety.ts` | Deterministic emergency / crisis detection in every mode; the server sets `meta.safety`, the browser shows the notice at once. Medical and Legal answers carry a fixed scope notice. |
| Context | `src/ai/context.ts` | History is kept across switches; answers given in another mode are sent as `[answered in X mode] …` so they are context, not instructions. |
| Selector | `src/modes/ModeSwitch.tsx` (top bar) + `ModeLauncher.tsx` (lazy panel) | Five cards (radio group), active indicator, the active mode's option (jurisdiction / language / level), keyboard and phone friendly. |
| Accents | `src/modes/accents.css` | A thin accent line under the top bar and on mode tags — the theme, layout and robot stay the original NEXUS. |
| Outfits | `src/character3d/outfits/*` | Procedural clothing on the existing 3D model's nodes (no textures, no model changes), one lazy chunk per outfit, ~400 ms cross-fade. Settings → Appearance: auto switch, fixed outfit, accessories, preview, restore original. |

## Tests
- Unit: `src/tests/unit/modes.test.ts`, `src/tests/integration/companion.test.ts` (`[A150]`).
- Browser: `npm run build && npm run test:e2e:modes` — real Gemini SDK against a mock endpoint, mock ElevenLabs, WebGL outfits.

## The deep dive of Educational mode: into the textbook

"Deep dive in …" (or the button **Go into the book** under an answer) takes NEXUS into the textbook: a 39-second film (`src/book/film`, skippable, left out under reduced motion; the book takes him in as a flat drawing, he pops up round and flies on a paper plane through a land of pencils, an eraser (`film/eraser.ts`) takes him for a scribble and rubs out everything behind him, until he draws it a smile and brings the colours back with one stroke, with two comic pages in `film/pages.ts`; from topic to topic only the fall and the new world), then a page for every part of his answer (`src/book/Study.tsx`). Under each heading the model writes one show line (`@flow Sunlight [sun] > Leaf [plant] > Sugar`), read by `shared/show.ts` and drawn as a paper pop-up (`src/book/PopUp.tsx`); it is never spoken or shown as text (`shared/showLines.ts`). The pages turn with his voice, and the piece he names lights up. The ten paper worlds are drawn in `src/book/worlds.ts`.

## The deep dive of Medical mode: into the body

"Deep dive in …" (or the button **Go inside the body** under an answer) takes NEXUS into the body in a tiny capsule: a 37-second film (`src/body/film`, skippable; a giant white blood cell takes him for a germ and hunts him until he shows his visitor pass, with two comic pages, `src/body/film/pages.ts`, for the slams and the catch), only the ride from organ to organ. `src/body/voyage.ts` picks one of ten places from the question; the pictures come from `tools/body`. The answer is written and shown in the same pages as the textbook's (`src/book/Book.tsx`), on the capsule's screen. The rules of Medical mode hold there too: no diagnosis, no medicines or doses, no photos; a message that sounds like an emergency gets its notice at once and no film.

## IT: the deep dive

"Deep dive in …" (or the button **Go inside the computer** under an answer) takes NEXUS into the computer: a 38-second film (`src/chip/film`, skippable; something eats his code, a laser turns him into light, he surfs his own mouse through a city of chips, a bug (`film/bug.ts`) eats the road behind him until he patches it, with two comic pages in `film/pages.ts`), only the ride from place to place. `src/chip/signal.ts` picks one of eight places from the question; the pictures come from `tools/chip`. The answer is shown in the same pages as the textbook's (`src/book/Book.tsx`), in a window; one page may hold a short piece of code. No photos and no charts. Code is left alone by everything that cleans an answer (`words` in `shared/showLines.ts`, `checkCitations`).

## Legal: the deep dive

"Deep dive in …" (or the button **Open the case file** under an answer) takes NEXUS into the law: a 38-second film (`src/law/film`, skippable; the wall of his library is a door, his case file flies off through a hidden archive, he follows on a trolley, the paperwork (`film/paperwork.ts`) hunts him until he stamps it FILED, and a wig lands on his head, with two comic pages in `film/pages.ts`), only the ride from place to place. `src/law/brief.ts` picks one of eight places from the question; the pictures come from `tools/law`. The answer is shown as the pages of a case file. The rules of Legal mode hold there too: no legal advice, no invented laws or cases, the jurisdiction is named; no photos, no charts. In every mode a message that sounds like an emergency gets its notice at once and no film. What all film sets share is in `src/book/film/craft.ts`.

## Default: the deep dive into his mind

"Deep dive in …" (or the button **Go inside my mind** under an answer) works in Default mode too, which has no room of its own: `RobotView` opens his mind (`src/mind`) with the first deep dive and closes it with **Back out**. Because one says all sorts of things in Default mode, only the words themselves count (`isMindDive` in `shared/scientist.ts`: not "go deeper", "in depth", scuba, or a file to be made). A 37-second film (`src/mind/film`, skippable: a bright idea, a bulb with a swing, carries him through a sky of thoughts; a notification as big as a house (`film/pinger.ts`) puts his idea out, until he slides the moon switch and it falls asleep; two comic pages in `film/pages.ts`), only the flight from place to place. `src/mind/thought.ts` picks one of eight places from the question; the pictures come from `tools/mind`. The server adds the page rules to the prompt only for such a message (`modeBlock(…, asked)`); otherwise Default mode adds nothing.
