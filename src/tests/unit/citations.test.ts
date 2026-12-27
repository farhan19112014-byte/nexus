/** [A203] The reference check: a mark stays only where the page that was read supports the sentence. */
import { describe, expect, it } from 'vitest';
import { checkCitations } from '../../../shared/citations';
import { BrainService } from '../../../server/brainService';
import { readConfig } from '../../../server/config';
import { ChatRequestSchema } from '../../../shared/schema';
import type { CompletionRequest, LLMProvider } from '../../../server/providers/types';
import type { ResearchProvider } from '../../../server/research';

// written for this test
const PAGES = [
  { id: 1, title: 'Volcano', snippet: 'A volcano is an opening in the crust of a planet that lets hot lava, ash and gases escape from a magma chamber below. Most lie where tectonic plates move apart or together. Large eruptions can cool the climate, because ash and sulfuric acid droplets hide the Sun.' },
  { id: 2, title: 'Shield volcano', snippet: 'A shield volcano is a wide volcano with gentle slopes, built by very fluid lava with low viscosity that travels far. Mauna Loa in Hawaii rises 4,169 metres above sea level.' },
  { id: 3, title: 'Cascade Volcanoes', snippet: 'The Cascade Volcanoes are volcanoes in western North America, from British Columbia to California. Mount St. Helens erupted in 1980.' },
];
const marks = (t: string) => checkCitations(t, PAGES);
describe('[A203] the reference check', () => {
  it('[A203] supported sentences keep their marks, in other words too', () => {
    for (const t of ['- Hot **lava** and gases escape through an opening in the crust [1].', '- Volcanoes form where tectonic plates separate or collide together [1].', '- Fluid lava with low **viscosity** builds gentle slopes [2].', '- Mount St. Helens erupted in 1980 [3].', '- Mauna Loa rises 4169 metres [2].'])
      expect(marks(t), t).toMatchObject({ text: t, removed: 0 });
  });
  it('[A203] the mistake seen on the live site: undersea volcanoes near Tonga do not rest on a page about North America', () => {
    const r = marks('Cruising along the active Tonga-Kermadec arc, we peer down at deep-sea hydrothermal fields and towering underwater stratovolcanoes [3].');
    expect(r).toEqual({ text: 'Cruising along the active Tonga-Kermadec arc, we peer down at deep-sea hydrothermal fields and towering underwater stratovolcanoes.', kept: [], removed: 1 });
  });
  it('[A203] a wrong name, year or figure loses its mark; so does a page that does not exist', () => {
    expect(marks('- Mount St. Helens erupted in 1983 [3].').removed).toBe(1); expect(marks('- Krakatoa in Indonesia erupted with ash [1].').removed).toBe(1); expect(marks('- Mauna Loa rises 9,000 metres [2].').removed).toBe(1); expect(marks('- Hot lava and gases escape from the crust [7].').text).toBe('- Hot lava and gases escape from the crust.');
  });
  it('[A203] each mark is judged with its own sentence, and in a group only the wrong ones go', () => {
    const r = marks('Fluid lava with low viscosity travels far [2]. Bees dance to share directions [2].'); expect(r.text).toBe('Fluid lava with low viscosity travels far [2]. Bees dance to share directions.');
    expect(marks('- Fluid lava with low viscosity travels far [2, 3].').text).toBe('- Fluid lava with low viscosity travels far [2].'); expect(marks('A sentence without marks.').removed).toBe(0);
  });
  it('[A203] an answer in Hindi is not stripped only because its pages are in English; its figures are still checked', () => {
    expect(marks('- ज्वालामुखी से लावा और गैस निकलती है [1].').removed).toBe(0); expect(marks('- यह ज्वालामुखी 1995 में फटा [3].').removed).toBe(1); expect(marks('- यह ज्वालामुखी 1980 में फटा [3].').removed).toBe(0);
  });
  it('[A203] the server sends only checked marks in scientist mode', async () => {
    const reply = '# Volcanoes\n- Hot lava and gases escape through an opening in the crust [1].\n- The Tonga arc hides towering underwater peaks [3].';
    class Fake implements LLMProvider { readonly id = 'fake'; readonly model = 'f'; readonly supportsStreaming = false; readonly supportsVision = false; configured() { return { ok: true }; } label() { return 'fake'; } async complete(_r: CompletionRequest) { return JSON.stringify({ reply, expression: 'happy', citations: [1, 3] }); } async stream() { return ''; } }
    const lib: ResearchProvider = { id: 'wikipedia', configured: () => ({ ok: true }), search: async () => PAGES.map((p) => ({ ...p, url: `https://en.wikipedia.org/wiki/${p.id}`, provider: 'wikipedia', retrievedAt: new Date().toISOString(), publishedAt: null })) };
    const b = new BrainService(readConfig({ LLM_PROVIDER: 'openai', OPENAI_API_KEY: 'k' } as NodeJS.ProcessEnv), new Fake(), null, null, lib);
    const { response } = await b.handle(ChatRequestSchema.parse({ messages: [{ role: 'user', content: 'deep dive in volcanoes' }], mode: 'scientist' }), new AbortController().signal);
    expect(response.reply).toContain('crust [1].'); expect(response.reply).toContain('underwater peaks.'); expect(response.citations).toEqual([1]);
  });
});
