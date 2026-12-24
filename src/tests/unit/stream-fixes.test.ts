import { describe, expect, test } from 'vitest';
import { StreamParser } from '../../../shared/streamParser';
import { sseLines, type CompletionRequest, type LLMProvider, ProviderError } from '../../../server/providers/types';
import { RoutedProvider } from '../../../server/providers/router';
import { BrainService } from '../../../server/brainService';
import { readConfig } from '../../../server/config';
import { ChatRequestSchema } from '../../../shared/schema';

const run = (chunks: string[]) => { const p = new StreamParser(); let vis = ''; for (const c of chunks) vis += p.feed(c).delta; return { vis, r: p.end() }; };
describe('streamed replies', () => {
  test('a HEAD spread over several lines is parsed, however it is chunked', () => {
    const full = 'HEAD {\n  "expression": "happy",\n  "gesture": "wave"\n}\nHello there!';
    for (const chunks of [['HEAD {\n  "expression": "happy",\n', '  "gesture": "wave"\n}\nHello there!'], [...full], [full]]) {
      const { vis, r } = run(chunks);
      expect(r.head).toEqual({ expression: 'happy', gesture: 'wave' }); expect(vis).toBe('Hello there!'); expect(r.text).toBe('Hello there!');
    }
  });
  test('a broken HEAD is still dropped and the reply shown', () => {
    const one = run(['HEAD {"expression":"happy"\n', 'Hi friend']); expect(one.vis).toBe('Hi friend'); expect(one.r.headError).toBeTruthy();
    expect(run(['HEAD {\n "expression": "happy",\n', 'Hi friend']).vis).toBe('Hi friend');
  });
  test('sseLines yields a final data line that has no trailing newline', async () => {
    const out: string[] = []; for await (const l of sseLines(new Response('data: one\n\ndata: [DONE]'), new AbortController().signal)) out.push(l);
    expect(out).toEqual(['one', '[DONE]']);
  });
  test('after a fallback the reply names the provider that answered', async () => {
    const make = (id: string, f: () => Promise<string>): LLMProvider => ({ id, model: `${id}-m`, supportsStreaming: true, supportsVision: false, configured: () => ({ ok: true }), label: () => id, complete: f, stream: async (_r: CompletionRequest, _s, on) => { const t = await f(); on(t); return t; } });
    const p = new RoutedProvider('chat', [make('gemini', async () => { throw new ProviderError('down', 'network', 502, true); }), make('openai', async () => 'Hello!')]);
    const svc = new BrainService(readConfig({ LLM_PROVIDER: 'demo' }), p, null);
    const { meta } = await svc.handle(ChatRequestSchema.parse({ messages: [{ role: 'user', content: 'hi' }], stream: true }), new AbortController().signal);
    expect([meta.provider, meta.model]).toEqual(['openai', 'openai-m']);
  });
});
