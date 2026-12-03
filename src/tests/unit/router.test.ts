import { describe, expect, it } from 'vitest';
import { RoutedProvider, chainFor, readRouting, shouldFallBack } from '../../../server/providers/router';
import { ProviderError, type CompletionRequest, type LLMProvider } from '../../../server/providers/types';
import { makeRouted } from '../../../server/app';
import { readConfig } from '../../../server/config';

type Behaviour = 'ok' | ProviderError | ((onText?: (t: string) => void) => Promise<string>);
function fake(id: string, b: Behaviour, o: { vision?: boolean; configured?: boolean; streaming?: boolean } = {}) {
  const calls: CompletionRequest[] = [];
  const p: LLMProvider & { calls: CompletionRequest[] } = {
    id, model: `${id}-model`, supportsStreaming: o.streaming ?? true, supportsVision: o.vision ?? true, calls,
    configured: () => ({ ok: o.configured ?? true, note: o.configured === false ? `${id} not configured` : undefined }),
    label: () => id,
    async complete(req) { calls.push(req); if (b === 'ok') return `${id} says hi`; if (b instanceof ProviderError) throw b; return b(); },
    async stream(req, _s, onText) { calls.push(req); if (b === 'ok') { onText(`${id} `); onText('streamed'); return `${id} streamed`; } if (b instanceof ProviderError) throw b; return b(onText); },
  };
  return p;
}
const req = (images = false): CompletionRequest => ({ system: 's', messages: [{ role: 'user', content: 'hi' }], maxTokens: 10, temperature: 0, json: false, ...(images ? { images: [{ mime: 'image/png', data: 'AAAA' }] } : {}) });
const sig = () => new AbortController().signal;

describe('model router (Department 1)', () => {
  it('reads per-task routes and fallbacks, ignoring unknown names and the demo brain', () => {
    const r = readRouting({ LLM_FALLBACK_PROVIDERS: 'openai, demo, nonsense, anthropic, openai', LLM_ROUTE_VISION: 'gemini', LLM_ROUTE_CHAT: 'demo' });
    expect(r.fallback).toEqual(['openai', 'anthropic']);
    expect(r.routes).toEqual({ vision: 'gemini' });
    expect(chainFor('vision', 'openai', r)).toEqual(['gemini', 'openai', 'anthropic']);
    expect(chainFor('chat', 'openai', r)).toEqual(['openai', 'anthropic']);
  });

  it('with no routing configured behaves exactly like the single provider', async () => {
    const cfg = readConfig({ LLM_PROVIDER: 'demo' });
    const p = makeRouted(cfg, 'chat');
    expect(p.id).toBe('demo');
    expect(p.providers()).toHaveLength(1);
  });

  it('falls back to the next provider on an overload / network / rate-limit error and reports who answered', async () => {
    const a = fake('gemini', new ProviderError('overloaded', 'provider', 503, true));
    const b = fake('openai', 'ok');
    const r = new RoutedProvider('chat', [a, b]);
    expect(await r.complete(req(), sig())).toBe('openai says hi');
    expect(r.lastServedBy).toBe('openai');
    expect(r.model).toBe('openai-model');
    expect(r.id).toBe('gemini');
  });

  it('does not fall back on malformed output, cancellation or an aborted request', async () => {
    expect(shouldFallBack(new ProviderError('bad', 'malformed'), sig())).toBe(false);
    expect(shouldFallBack(new ProviderError('x', 'cancelled'), sig())).toBe(false);
    const ctl = new AbortController(); ctl.abort('client');
    expect(shouldFallBack(new ProviderError('x', 'network'), ctl.signal)).toBe(false);
    const b = fake('openai', 'ok');
    const r = new RoutedProvider('chat', [fake('gemini', new ProviderError('bad json', 'malformed')), b]);
    await expect(r.complete(req(), sig())).rejects.toThrow('bad json');
    expect(b.calls).toHaveLength(0);
  });

  it('never switches provider after streamed text reached the user', async () => {
    const a = fake('gemini', async (onText) => { onText?.('half an ans'); throw new ProviderError('dropped', 'network', 502, true); });
    const b = fake('openai', 'ok');
    const r = new RoutedProvider('chat', [a, b]);
    const seen: string[] = [];
    await expect(r.stream(req(), sig(), (t) => seen.push(t))).rejects.toThrow('dropped');
    expect(seen.join('')).toBe('half an ans');
    expect(b.calls).toHaveLength(0);
  });

  it('streams from the fallback when the first fails before any text', async () => {
    const r = new RoutedProvider('chat', [fake('gemini', new ProviderError('429', 'rate_limited', 429, true)), fake('openai', 'ok')]);
    const seen: string[] = [];
    expect(await r.stream(req(), sig(), (t) => seen.push(t))).toBe('openai streamed');
    expect(seen.join('')).toBe('openai streamed');
  });

  it('skips unconfigured fallbacks and providers that cannot see when the request has images', async () => {
    const blind = fake('openai', 'ok', { vision: false });
    const off = fake('anthropic', 'ok', { configured: false });
    const eyes = fake('gemini', 'ok', { vision: true });
    const r = new RoutedProvider('vision', [blind, off, eyes]);
    expect(await r.complete(req(true), sig())).toBe('gemini says hi');
    expect(blind.calls).toHaveLength(0);
    expect(off.calls).toHaveLength(0);
    expect(await r.complete(req(false), sig())).toBe('openai says hi');
  });

  it('throws the last error when every provider fails', async () => {
    const r = new RoutedProvider('tasks', [fake('gemini', new ProviderError('down', 'network', 502, true)), fake('openai', new ProviderError('also down', 'network', 502, true))]);
    await expect(r.complete(req(), sig())).rejects.toThrow('also down');
  });
});
