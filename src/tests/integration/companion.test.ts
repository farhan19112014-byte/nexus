/**
 * [A97] Integration: the companion orchestrator with the real engine, expressions, registry, memory and
 * learning modules; only the network client and the browser speech engines are faked.
 */
import { describe, expect, it, vi } from 'vitest';
import { AnimationEngine, seeded } from '../../animation/engine';
import { ExpressionController } from '../../expressions/expressionController';
import { BUILTIN_EXPRESSIONS } from '../../expressions/presets';
import { CharacterRuntime } from '../../core/characterRuntime';
import { MemoryKV } from '../../storage/db';
import { ChatStore } from '../../core/chats';
import { ReminderStore } from '../../core/reminders';
import { SkillRegistry } from '../../skills/registry';
import { LearningSystem } from '../../skills/learning';
import { MemoryStore } from '../../memory/store';
import { Companion } from '../../core/companion';
import { ApiError, type ApiClient, type ChatHandlers, type ChatResult } from '../../ai/apiClient';
import { demoBrain } from '../../../shared/demoBrain';
import { BrainResponseSchema, ChatRequestSchema, type BrainResponse, type ChatRequestInput, type ResponseMeta } from '../../../shared/schema';
import type { CompanionState } from '../../core/stateMachine';
import type { SpeechIn } from '../../voice/serverVoice';
import type { ListenCallbacks } from '../../voice/recognition';

/** a server-transcription microphone: records, reports "transcribing", then delivers the transcript it is given */
class FakeServerMic implements SpeechIn {
  readonly supported = true; readonly kind = 'server'; listening = false; private cb: ListenCallbacks | null = null;
  start(cb: ListenCallbacks) { this.cb = cb; this.listening = true; cb.onState(true); }
  say(text: string) { const cb = this.cb!; this.listening = false; cb.onTranscribing?.(); cb.onFinal(text); }
  stop() { this.listening = false; } abort() { this.listening = false; }
}

const META: ResponseMeta = { provider: 'fake', model: null, isLLM: true, latencyMs: 1, streamed: true, repaired: false, droppedFields: [], degraded: false, historySent: 1, promptVersion: 't', research: { used: false, provider: null, count: 0 } };
type Script = (req: ReturnType<typeof ChatRequestSchema.parse>, signal: AbortSignal, h: ChatHandlers) => Promise<ChatResult>;
const demo: Script = async (req, _s, h) => { const r = demoBrain(req); h.onHead?.(r); h.onDelta?.(r.reply); return { response: r, meta: { ...META, isLLM: false }, offline: false }; };
const streamed = (r: Partial<BrainResponse> & { reply: string }, delayMs = 20): Script => async (_req, signal, h) => {
  const resp = BrainResponseSchema.parse(r); h.onHead?.(resp);
  for (const w of resp.reply.split(' ')) { await new Promise((ok, no) => { const t = setTimeout(ok, delayMs); signal.addEventListener('abort', () => { clearTimeout(t); no(new ApiError('Cancelled', 'cancelled')); }); }); h.onDelta?.(`${w} `); }
  return { response: resp, meta: META, offline: false };
};

function rig(script: Script = demo, o: { greeted?: boolean; restAfterMs?: number; kv?: MemoryKV; stores?: boolean; clock?: () => number; stt?: SpeechIn } = {}) {
  const kv = o.kv ?? new MemoryKV();
  const chats = o.stores ? new ChatStore(kv) : undefined; const reminders = o.stores ? new ReminderStore(kv, o.clock) : undefined;
  const engine = new AnimationEngine(seeded(2)); const expressions = new ExpressionController(BUILTIN_EXPRESSIONS);
  const runtime = new CharacterRuntime(engine, expressions);
  const registry = new SkillRegistry(kv); const memory = new MemoryStore(kv); const learning = new LearningSystem(registry, kv);
  let calls = 0; const requests: ReturnType<typeof ChatRequestSchema.parse>[] = [];
  const api = { offline: false, status: async () => ({ provider: 'fake', label: 'fake', model: 'm', isLLM: true, configured: true, streaming: true, promptVersion: 't', runtimeConfig: false, research: { provider: 'none', configured: false } }),
    chat: async (input: ChatRequestInput, s: AbortSignal, h: ChatHandlers) => { calls++; const req = ChatRequestSchema.parse(input); requests.push(req); return script(req, s, h); }, summarize: async () => 'summary' } as unknown as ApiClient;
  const c = new Companion({ runtime, registry, memory, learning, api, persistent: false, silentMsPerChar: 0, restAfterMs: o.restAfterMs ?? 60_000, chats, reminders, ...(o.stt ? { stt: o.stt } : {}) });
  const states: CompanionState[] = []; c.sm.on((s) => states.push(s));
  const started: string[] = []; engine.on('start', (e) => started.push(e.skillId));
  const timer = setInterval(() => runtime.step(0.1), 2);
  return { c, api, engine, expressions, registry, memory, learning, chats, reminders, kv, states, started, requests, calls: () => calls, stop: () => { clearInterval(timer); reminders?.stop(); c.dispose(); },
    async ready() { await memory.ready; if (o.greeted !== false) await memory.updateSettings({ greeted: true }); await c.init(); } };
}
const until = async (f: () => boolean, ms = 5000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 5)); } };
const idle = (c: Companion) => until(() => c.sm.state === 'idle' && !c.getSnapshot().busy);

describe('[A97] companion integration', () => {
  it('[A119] server voice input never leaves the robot stuck "thinking": a spoken stop command, a reminder or a repeated phrase returns it to idle', async () => {
    const mic = new FakeServerMic(); const t = rig(demo, { stt: mic, stores: true }); await t.ready();
    for (const phrase of ['stop', 'remind me in 10 minutes to stretch']) {
      t.c.startListening(); expect(t.c.sm.state).toBe('listening');
      mic.say(phrase);
      await until(() => t.c.sm.state === 'idle', 1500);
      expect(t.expressions.current()).not.toBe('thinking');
    }
    // the same sentence twice within a second (duplicate guard): the second one does nothing, and nothing is stuck
    await t.c.send('hello there'); await idle(t.c);
    t.c.startListening(); mic.say('hello there');
    await until(() => t.c.sm.state === 'idle' && !t.c.getSnapshot().busy, 1500);
    t.stop();
  });
  it('[A31] greeting plays on the first session only', async () => {
    const t = rig(demo, { greeted: false }); await t.ready();
    expect(t.started).toContain('greeting'); expect(t.memory.settings.greeted).toBe(true);
    const t2 = rig(); await t2.ready(); expect(t2.started).not.toContain('greeting'); t.stop(); t2.stop();
  });
  it('[A14] [A37] thinking face + waiting loop only while pending; both stop on first text', async () => {
    const t = rig(streamed({ reply: 'One two three four.', expression: 'happy' }, 60)); await t.ready();
    const p = t.c.send('hello there');
    await until(() => t.expressions.current() === 'thinking');
    await until(() => t.engine.active().some((a) => a.skillId === 'waiting'));
    await until(() => t.c.sm.state === 'responding');
    await until(() => !t.engine.active().some((a) => a.skillId === 'waiting' && a.phase !== 'out'));
    expect(t.expressions.current()).not.toBe('thinking');
    await p; await idle(t.c); expect(t.states).toEqual(expect.arrayContaining(['processing', 'responding', 'idle'])); t.stop();
  });
  it('[A43] streamed text appears incrementally in the message before completion', async () => {
    const t = rig(streamed({ reply: 'alpha beta gamma delta epsilon' }, 30)); await t.ready();
    const p = t.c.send('stream please');
    await until(() => (t.c.getSnapshot().messages.at(-1)?.text ?? '').includes('beta'));
    const mid = t.c.getSnapshot().messages.at(-1)!; expect(mid.status).toBe('streaming'); expect(mid.text).not.toContain('epsilon');
    await p; expect(t.c.getSnapshot().messages.at(-1)!.status).toBe('complete'); t.stop();
  });
  it('[A46] cancellation: request aborted, message marked cancelled (never complete), newer turn wins', async () => {
    const t = rig(streamed({ reply: 'this is a long slow answer that will be cancelled', expression: 'happy' }, 40)); await t.ready();
    const p1 = t.c.send('first question');
    await until(() => t.c.getSnapshot().messages.at(-1)!.status === 'streaming');
    t.c.cancel(); await p1;
    const m = t.c.getSnapshot().messages.find((x) => x.role === 'assistant')!; expect(m.status).toBe('cancelled');
    expect(t.c.getSnapshot().busy).toBe(false);
    const p2 = t.c.send('second question'); const p3 = t.c.send('third question'); await Promise.all([p2, p3]); await idle(t.c);
    const asst = t.c.getSnapshot().messages.filter((x) => x.role === 'assistant');
    expect(asst.at(-1)!.status).toBe('complete'); expect(asst.at(-2)!.status).toBe('cancelled'); t.stop();
  });
  it('[A35] [A47] provider failure: error face + reaction + actionable message; retry succeeds', async () => {
    let fail = true;
    const t = rig(async (req, s, h) => { if (fail) throw new ApiError('The AI provider did not respond in time.', 'timeout', true); return demo(req, s, h); }); await t.ready();
    await t.c.send('hello');
    const m = t.c.getSnapshot().messages.at(-1)!;
    expect(t.c.sm.state).toBe('error'); expect(t.expressions.current()).toBe('error'); expect(m.status).toBe('failed'); expect(m.error).toMatchObject({ code: 'timeout', retryable: true });
    expect(t.c.getSnapshot().speaking).toBe(false); await until(() => t.started.includes('error_react'));
    fail = false; await t.c.retry(m.id); await idle(t.c);
    const msgs = t.c.getSnapshot().messages; expect(msgs.filter((x) => x.role === 'user')).toHaveLength(1); expect(msgs.at(-1)!.status).toBe('complete'); t.stop();
  });
  it('[A33] speaking: TTS word boundaries open the mouth; speaking state ends when speech ends', async () => {
    const t = rig(streamed({ reply: 'Hello friend. How are you today?' }, 5)); await t.ready();
    const fakeTts = t.c.tts as unknown as { supported: boolean; enqueue: (x: string) => void; speaking: boolean };
    let q: string[] = [];
    Object.defineProperty(t.c.tts, 'supported', { value: true });
    Object.defineProperty(t.c.tts, 'speaking', { get: () => q.length > 0 });
    (t.c.tts as unknown as { stop: () => void }).stop = () => { if (q.length) { q = []; t.c.tts.hooks.onIdle?.(); } };
    fakeTts.enqueue = (x: string) => { q.push(x); if (q.length === 1) { t.c.tts.hooks.onStart?.(); setTimeout(() => { t.c.tts.hooks.onWord?.('hello'); }, 10); setTimeout(() => { q = []; t.c.tts.hooks.onIdle?.(); }, 250); } };
    await t.memory.updateSettings({ voiceOutput: true });
    const p = t.c.send('talk to me');
    await until(() => t.states.includes('speaking')).catch((e) => { console.log('STATES', t.states, t.c.getSnapshot().messages.at(-1)); throw e; });
    await until(() => t.engine.values['mouth.open'] > 0.3);
    await p; await idle(t.c); expect(t.engine.isSpeaking()).toBe(false); expect(t.c.getSnapshot().speaking).toBe(false); t.stop();
  });
  it('[A119] PAUSED: pausing holds the reply with the mouth closed; resume continues; a new message while paused cancels the old reply', async () => {
    const t = rig(streamed({ reply: 'A long answer that keeps talking for a while.' }, 2)); await t.ready();
    let q: string[] = []; const ev: string[] = [];
    Object.defineProperty(t.c.tts, 'supported', { value: true });
    Object.defineProperty(t.c.tts, 'speaking', { get: () => q.length > 0 });
    const tts = t.c.tts as unknown as { stop: () => void; enqueue: (x: string) => void; pause: () => void; resume: () => void };
    tts.stop = () => { ev.push('stop'); if (q.length) { q = []; t.c.tts.hooks.onIdle?.(); } };
    tts.pause = () => ev.push('pause'); tts.resume = () => ev.push('resume');
    tts.enqueue = (x: string) => { q.push(x); if (q.length === 1) t.c.tts.hooks.onStart?.(); };   // keeps "playing" until stopped
    await t.memory.updateSettings({ voiceOutput: true });
    void t.c.send('talk to me');
    await until(() => t.c.sm.state === 'speaking');
    expect(t.c.pauseSpeech()).toBe(true); expect(t.c.sm.state).toBe('paused'); expect(t.engine.isSpeaking()).toBe(false);
    expect(t.c.resumeSpeech()).toBe(true); expect(t.c.sm.state).toBe('speaking'); expect(t.engine.isSpeaking()).toBe(true);
    t.c.pauseSpeech();
    const stopsBefore = ev.filter((x) => x === 'stop').length;
    const p2 = t.c.send('something else'); await until(() => ev.filter((x) => x === 'stop').length > stopsBefore);   // the newer request stops the paused reply
    await until(() => t.c.sm.state === 'speaking');                                   // now speaking the NEW reply
    expect(t.c.getSnapshot().messages.filter((m) => m.role === 'assistant').at(-1)?.replyTo).toBe(t.c.getSnapshot().messages.filter((m) => m.role === 'user').at(-1)?.id);
    expect(ev.filter((x) => x !== 'stop')).toEqual(['pause', 'resume', 'pause']);
    t.c.stopSpeaking(); await p2; await idle(t.c); t.stop();
  }, 15000);
  it('[A119] ERROR → RECOVERING (reassuring face, limbs settle) → IDLE, and the robot never stays stuck', async () => {
    const t = rig(async () => { throw new ApiError('Provider is down', 'provider', true); }); await t.ready();
    await t.c.send('hello');
    await until(() => t.c.sm.state === 'recovering', 6000);
    expect(t.expressions.current()).toBe('reassuring');
    await until(() => t.c.sm.state === 'idle', 3000);
    const i = t.states.indexOf('error'); expect(t.states.slice(i, i + 3)).toEqual(['error', 'recovering', 'idle']);
    t.stop();
  }, 15000);
  it('[A53] [A79] [A80] memory: explicit request saved & verified; inferred → consent; changes disclosed', async () => {
    const t = rig(streamed({ reply: 'Noted!', memoryCandidates: [{ text: 'User enjoys chess', category: 'preference', explicit: false, reason: '' }] }, 1)); await t.ready();
    await t.c.send('I played chess today'); await idle(t.c);
    expect(t.memory.active()).toHaveLength(0); expect(t.memory.suggestions.map((s) => s.text)).toEqual(['User enjoys chess']);
    const m = t.c.getSnapshot().messages.at(-1)!; expect(m.changes!.map((x) => x.scope)).toEqual(expect.arrayContaining(['conversation', 'memory']));
    await t.c.acceptSuggestion(t.memory.suggestions[0].id); expect(t.memory.active()).toHaveLength(1);
    const t2 = rig(); await t2.ready(); await t2.c.send('remember that my favourite colour is teal'); await idle(t2.c);
    expect(t2.memory.active()[0]).toMatchObject({ text: 'my favourite colour is teal', source: 'explicit_request', key: 'favourite_colour' });
    t.stop(); t2.stop();
  });
  it('[A36] success reaction only after verified results (approval), never on submission', async () => {
    const t = rig(); await t.ready();
    await t.c.send('invent a new greeting'); await idle(t.c);
    const l = t.c.getSnapshot().messages.at(-1)!.learn!; expect(l.status).toBe('proposed');
    expect(t.started).not.toContain('celebrate');
    expect(await t.c.approve(l.skillId!, l.version!)).toBe(true);
    await until(() => t.started.includes('celebrate'));
    expect(t.registry.get(l.skillId!)).toBeDefined(); t.stop();
  });
  it('[A39] [A20] user playback: approved skills play; unknown/unapproved report unavailable; approved expressions register', async () => {
    const t = rig(); await t.ready();
    expect(await t.c.playSkill('nod')).toBe('played'); expect(await t.c.playSkill('moonwalk')).toBe('unavailable');
    await t.c.send('invent a new expression'); await idle(t.c);
    const l = t.c.getSnapshot().messages.at(-1)!.learn!; expect(l.kind).toBe('expression');
    expect(await t.c.playSkill(l.skillId!)).toBe('unavailable');
    await t.c.approve(l.skillId!, l.version!); expect(t.expressions.has(l.skillId!)).toBe(true); expect(await t.c.playSkill(l.skillId!)).toBe('played'); t.stop();
  });
  it('[A70] feedback in conversation refines the last motion (proposal awaiting approval by default)', async () => {
    const t = rig(); await t.ready();
    await t.c.send('wave'); await idle(t.c); await t.c.send('that was too fast'); await idle(t.c);
    const l = t.c.getSnapshot().messages.at(-1)!.learn!; expect(l).toMatchObject({ status: 'proposed', skillId: 'wave' });
    expect(t.registry.get('wave')!.params.speed.default).toBe(1); await t.c.approve('wave', l.version!); expect(t.registry.get('wave')!.params.speed.default).toBeCloseTo(0.7); t.stop();
  });
  it('[A34] [A89] completion reaction respects its setting and quiet mode; essential errors still show', async () => {
    const t = rig(); await t.ready();
    await t.c.send('hello'); await idle(t.c); await until(() => t.started.includes('complete_nod'));
    t.started.length = 0; await t.memory.updateSettings({ quietMode: true }); t.c.applySettings();
    await t.c.send('thanks'); await idle(t.c); await new Promise((r) => setTimeout(r, 50));
    expect(t.started).not.toContain('complete_nod');
    t.c.notifications.push('skill', 'proposal ready', { react: true, sound: true });
    expect(t.started).not.toContain('notify'); expect(t.c.notifications.suppressed.reactions).toBeGreaterThan(0); expect(t.c.notifications.suppressed.sounds).toBeGreaterThan(0);
    t.c.notifications.push('error', 'disk full', { essential: true }); expect(t.c.notifications.notices.at(-1)!.text).toBe('disk full'); t.stop();
  });
  it('[A38] notification reactions play when enabled', async () => {
    const t = rig(); await t.ready(); t.c.notifications.push('skill', 'proposal ready', { react: true });
    await until(() => t.started.includes('notify')); t.stop();
  });
  it('[A32] [A84] listening state, interim text, voice "stop" command cancels instead of sending', async () => {
    const t = rig(streamed({ reply: 'a slow streaming reply that keeps going on' }, 40)); await t.ready();
    let cb: Parameters<typeof t.c.stt.start>[0] | null = null;
    Object.defineProperty(t.c.stt, 'supported', { value: true });
    t.c.stt.start = (c) => { cb = c; c.onState(true); };
    const p = t.c.send('tell me a story'); await until(() => t.c.sm.state === 'responding');
    t.c.startListening();
    expect(t.c.sm.state).toBe('listening'); expect(t.expressions.current()).toBe('listening'); await until(() => t.started.includes('listen_lean'));
    cb!.onInterim('st'); expect(t.c.getSnapshot().interim).toBe('st');
    cb!.onFinal('stop'); cb!.onState(false); await p;
    expect(t.calls()).toBe(1); expect(t.c.getSnapshot().messages.filter((m) => m.role === 'user')).toHaveLength(1);
    t.stop();
  });
  it('[A82] voice transcript is offered for review before sending (configurable)', async () => {
    const t = rig(); await t.ready(); Object.defineProperty(t.c.stt, 'supported', { value: true });
    let cb: Parameters<typeof t.c.stt.start>[0] | null = null; t.c.stt.start = (c) => { cb = c; c.onState(true); };
    t.c.startListening(); cb!.onFinal('wave then nod'); expect(t.c.getSnapshot().draft).toBe('wave then nod'); expect(t.calls()).toBe(0);
    await t.memory.updateSettings({ reviewTranscript: false }); t.c.startListening(); cb!.onFinal('wave'); await until(() => t.calls() === 1); t.stop();
  });
  it('[A57] [A88] preferences change real behaviour: prompt profile, animation intensity, reduced motion', async () => {
    const t = rig(); await t.ready();
    await t.memory.updateSettings({ responseStyle: 'concise', language: 'Hindi', animationIntensity: 0.5, reducedMotion: true }); t.c.applySettings();
    await t.c.send('hello'); await idle(t.c);
    expect(t.requests.at(-1)!.profile).toEqual({ responseStyle: 'concise', language: 'Hindi', robotName: 'NEXUS', personality: { humour: 'light', energy: 'balanced', curiosity: 'normal', formality: 'neutral' }, visuals: 'always' });
    expect(t.engine.intensity).toBe(0.5); expect(t.engine.reducedMotion).toBe(true); expect(t.engine.idleEnabled).toBe(false);
    const full = new AnimationEngine(seeded(1)); full.rateLimit = false; const small = new AnimationEngine(seeded(1)); small.rateLimit = false; small.intensity = 0.5; small.reducedMotion = true;
    const wave = t.registry.get('wave')!; full.play(wave); small.play(wave);
    for (let i = 0; i < 40; i++) { full.update(1 / 60); small.update(1 / 60); }
    expect(small.values['armR.raise']).toBeLessThan(full.values['armR.raise'] * 0.5); t.stop();
  });
  it('[A19] resting after inactivity; any interaction wakes NEXUS', async () => {
    const t = rig(demo, { restAfterMs: 60 }); await t.ready();
    await until(() => t.c.sm.state === 'resting'); expect(t.expressions.current()).toBe('resting'); expect(t.engine.getPose()).toBe('resting');
    await t.c.playSkill('nod'); expect(t.c.sm.state).not.toBe('resting'); t.stop();
  });
  it('[A40] [A30] reset recovers from any state', async () => {
    const t = rig(streamed({ reply: 'long long long reply here' }, 40)); await t.ready();
    void t.c.send('go'); await until(() => t.c.sm.state === 'responding');
    t.c.resetCharacter(); expect(t.c.sm.state).toBe('idle'); expect(t.c.getSnapshot().busy).toBe(false);
    await until(() => t.engine.active().length === 0); t.stop();
  });
  it('[A103] rename: saved, sent to the model, used in the intro — conversation, skills and memories untouched', async () => {
    const t = rig(); await t.ready();
    await t.c.send('remember that my favourite colour is teal'); await idle(t.c);
    await t.c.send('invent a new greeting'); await idle(t.c);
    const msgsBefore = t.c.getSnapshot().messages.length; const skillsBefore = t.registry.list().map((r) => `${r.id}@${r.activeVersion}`).join();
    const memBefore = t.memory.active().length;
    expect(await t.c.renameRobot('   ')).toMatchObject({ ok: false });
    expect(t.c.robotName).toBe('NEXUS');
    const [a, b] = await Promise.all([t.c.renameRobot('Nova'), t.c.renameRobot('Nova')]);
    expect(a).toMatchObject({ ok: true, name: 'Nova', changed: true }); expect(b).toMatchObject({ ok: false, error: expect.stringMatching(/already being saved/) });
    expect(t.c.robotName).toBe('Nova'); expect(t.memory.settings.robotName).toBe('Nova');
    expect(t.c.getSnapshot().messages.length).toBe(msgsBefore);
    expect(t.registry.list().map((r) => `${r.id}@${r.activeVersion}`).join()).toBe(skillsBefore);
    expect(t.memory.active().length).toBe(memBefore);
    await t.c.send('hello'); await idle(t.c);
    expect(t.requests.at(-1)!.profile.robotName).toBe('Nova');
    expect(t.c.getSnapshot().messages.at(-1)!.text).toMatch(/I'm Nova/);
    expect(await t.c.renameRobot('Nova')).toMatchObject({ ok: true, changed: false });
    t.stop();
  });
  it('[A103] a storage failure during rename is reported and the old name stays', async () => {
    const t = rig(); await t.ready();
    (t.memory as unknown as { kv: MemoryKV }).kv.failWrites = true;
    const r = await t.c.renameRobot('Pixel');
    expect(r.ok).toBe(false); if (!r.ok) expect(r.error).toMatch(/keeps its previous name/);
    expect(t.c.robotName).toBe('NEXUS'); t.stop();
  });
  it('[A104] greeting style and "greet every session" choose the real greeting motion; init runs once', async () => {
    const t = rig(demo, { greeted: false }); await t.memory.ready; await t.memory.updateSettings({ greetingStyle: 'bounce' });
    await Promise.all([t.c.init(), t.c.init()]);
    expect(t.started.filter((x) => x === 'bounce')).toHaveLength(1); expect(t.started).not.toContain('greeting');
    const t2 = rig(demo, { greeted: false }); await t2.memory.ready; await t2.memory.updateSettings({ greetingStyle: 'none' }); await t2.c.init();
    expect(t2.started).toHaveLength(0);
    const t3 = rig(); await t3.memory.ready; await t3.memory.updateSettings({ greeted: true, greetEverySession: true, greetingStyle: 'nod' }); await t3.c.init();
    expect(t3.started).toContain('nod');
    t.stop(); t2.stop(); t3.stop();
  });
  it('[A109] reminder requests are handled on this device — the AI is not called — and fire into the chat', async () => {
    let t = Date.now(); const tt = rig(demo, { stores: true, clock: () => t }); await tt.ready();
    const before = tt.calls();
    await tt.c.send('remind me in 10 minutes to stretch'); await idle(tt.c);
    expect(tt.calls()).toBe(before);
    const reply = tt.c.getSnapshot().messages.at(-1)!;
    expect(reply.meta?.provider).toBe('on-device'); expect(reply.text).toMatch(/remind you to \*\*stretch\*\*/);
    expect(tt.reminders!.pending()).toHaveLength(1);
    t += 11 * 60_000; await tt.reminders!.tick();
    expect(tt.c.getSnapshot().messages.at(-1)!.text).toMatch(/⏰ Reminder: stretch/);
    expect(tt.c.notifications.notices.some((n) => n.kind === 'reminder')).toBe(true);
    await tt.c.send('remind me what my favourite colour is'); await idle(tt.c);
    expect(tt.calls()).toBe(before + 1); // not a reminder → goes to the brain as usual
    tt.stop();
  });
  it('New chat starts completely fresh: no messages, no picture, no camera memory', async () => {
    const t = rig(demo, { stores: true, kv: new MemoryKV() }); await t.ready();
    await t.c.send('hello'); await idle(t.c);
    t.c.presentVisual({ kind: 'diagram', diagram: { title: 'Old topic', type: 'flow', nodes: [{ id: 'a', label: 'A' }], edges: [] } } as never, t.c.getSnapshot().messages.at(-1)!.id, (t.c as unknown as { token: number }).token);
    expect(t.c.getSnapshot().visual).not.toBeNull();
    let forgot = 0; t.c.visionReset = () => { forgot++; };
    await t.c.newChat();
    expect(t.c.getSnapshot().messages.filter((m) => m.role !== 'system')).toHaveLength(0);
    expect(t.c.getSnapshot().visual).toBeNull(); expect(forgot).toBe(1);
    t.stop();
  });
  it('[A107] [A108] the conversation survives a reload; new chat keeps the old one; regenerate and edit replace the right messages', async () => {
    const kv = new MemoryKV();
    const a = rig(demo, { stores: true, kv }); await a.ready();
    await a.c.send('hello'); await idle(a.c); await a.c.send('wave'); await idle(a.c);
    await a.c.persistNow(); a.stop();
    const b = rig(demo, { stores: true, kv }); await b.ready();
    const texts = b.c.getSnapshot().messages.filter((m) => m.role !== 'system').map((m) => m.text);
    expect(texts[0]).toBe('hello'); expect(texts).toContain('wave');
    const callsBefore = b.calls();
    expect(await b.c.regenerate()).toBe(true); await idle(b.c);
    expect(b.calls()).toBe(callsBefore + 1);
    expect(b.c.getSnapshot().messages.filter((m) => m.role === 'user').map((m) => m.text)).toEqual(['hello', 'wave']);
    await b.c.editLast('nod'); await idle(b.c);
    expect(b.c.getSnapshot().messages.filter((m) => m.role === 'user').map((m) => m.text)).toEqual(['hello', 'nod']);
    expect(b.requests.at(-1)!.messages.at(-1)!.content).toBe('nod');
    await b.c.newChat();
    expect(b.c.getSnapshot().messages.filter((m) => m.role === 'user')).toHaveLength(0);
    expect(b.chats!.chats).toHaveLength(1);
    expect(await b.c.openChat(b.chats!.chats[0].id)).toBe(true);
    expect(b.c.getSnapshot().messages.filter((m) => m.role === 'user').map((m) => m.text)).toEqual(['hello', 'nod']);
    // a message typed while "New chat" is still summarising the old conversation belongs to the NEW chat
    const oldId = b.chats!.currentId; const oldTexts = b.chats!.chats.find((c) => c.id === oldId)!.messages.map((m) => m.text);
    let release!: () => void; const slow = new Promise<void>((r) => { release = r; });
    const realSummarize = b.api.summarize.bind(b.api); b.api.summarize = async (m) => { await slow; return realSummarize(m); };
    await b.memory.updateSettings({ memoryEnabled: true });
    const nc = b.c.newChat(); await new Promise((r) => setTimeout(r, 20));
    await b.c.send('dance'); await idle(b.c); await b.c.persistNow();
    release(); await nc;
    expect(b.chats!.chats.find((c) => c.id === oldId)!.messages.map((m) => m.text)).toEqual(oldTexts);
    expect(b.chats!.currentId).not.toBe(oldId);
    b.api.summarize = realSummarize;
    await b.memory.updateSettings({ saveChats: false });
    await b.c.send('clap'); await idle(b.c); await b.c.persistNow();
    expect(b.chats!.chats[0].messages.some((m) => m.text === 'clap')).toBe(false); // saving off → nothing new stored
    b.stop();
  });
  it('[A110] liveliness: typing makes the robot attentive; ambient behaviours respect quiet mode; daily greeting once per day', async () => {
    const t = rig(demo, { stores: true }); await t.ready();
    t.c.noteTyping(true); expect(t.expressions.current()).toBe('listening');
    t.c.noteTyping(false); t.expressions.update(1); expect(t.expressions.current()).not.toBe('listening');
    await t.memory.updateSettings({ quietMode: true }); expect(await t.c.ambient()).toBeNull();
    await t.memory.updateSettings({ quietMode: false }); t.c.applySettings();
    await until(() => t.engine.active().length === 0);
    const pick = await t.c.ambient(); expect(['look_around', 'stretch', 'antenna_wiggle', 'head_tilt']).toContain(pick); expect(t.started).toContain(pick);
    // daily greeting: already shown today by init → not again; a new day → once
    const n = t.c.getSnapshot().messages.filter((m) => m.role === 'system').length;
    expect(await t.c.dailyGreeting()).toBe(false);
    const tomorrow = new Date(Date.now() + 86_400_000); tomorrow.setHours(8);
    expect(await t.c.dailyGreeting(tomorrow)).toBe(true);
    expect(t.c.getSnapshot().messages.filter((m) => m.role === 'system').length).toBe(n + 1);
    expect(t.c.getSnapshot().messages.at(-1)!.text).toMatch(/^Good morning! NEXUS is here\./);
    t.stop();
  });
  it('[A109] [A107] review fixes: a reminder mid-reply keeps the reply; editing a reminder replaces it; New chat mid-reply saves the turn; deleted chats stay deleted', async () => {
    const t = rig(streamed({ reply: 'Once upon a time there was a robot who liked tea.' }, 25), { stores: true }); await t.ready();
    const p = t.c.send('tell me a story');
    await until(() => t.c.sm.state === 'responding');
    await t.c.send('remind me in 10 minutes to stretch');
    await p; await idle(t.c);
    const story = t.c.getSnapshot().messages.find((m) => m.role === 'assistant' && m.text.startsWith('Once'));
    expect(story?.status).toBe('complete'); expect(t.c.sm.state).toBe('idle');
    expect(t.reminders!.pending()).toHaveLength(1);
    await t.c.editLast('remind me in 20 minutes to stretch'); await idle(t.c);
    expect(t.reminders!.pending().map((r) => Math.round((r.dueAt - Date.now()) / 60_000))).toEqual([20]);
    // New chat while a reply streams: the turn is saved (as cancelled), not lost
    const p2 = t.c.send('second question'); await until(() => t.c.sm.state === 'responding');
    await t.c.newChat(); await p2.catch(() => {});
    const saved = t.chats!.chats[0];
    expect(saved.messages.filter((m) => m.role === 'user').map((m) => m.text)).toContain('second question');
    // delete the open chat right after a change: the pending save must not bring it back
    await t.c.send('remind me in 5 minutes to drink water'); await idle(t.c); await t.c.persistNow();
    const id = t.chats!.currentId; await t.c.send('remind me in 6 minutes to walk'); await t.c.deleteChat(id);
    await new Promise((r) => setTimeout(r, 700));
    expect(t.chats!.chats.some((c) => c.id === id)).toBe(false);
    expect(await t.kv.get('chats', id)).toBeUndefined();
    t.stop();
  });
  it('[A47] [A49] no silent demo substitution: an unreachable server is an error; the offline demo runs only when chosen; connection state is truthful', async () => {
    const down: Script = async () => { throw new ApiError('Can’t reach the NEXUS server', 'offline', true); };
    const t = rig(down); await t.ready();
    expect(t.c.getSnapshot().connection.state).toBe('untested');
    await t.c.send('hello'); await idle(t.c);
    const failed = t.c.getSnapshot().messages.at(-1)!;
    expect(failed.status).toBe('failed'); expect(failed.error?.code).toBe('offline'); expect(failed.text).toBe('');
    expect(t.c.getSnapshot().connection.state).toBe('failed');
    (t.c as unknown as { d: { api: { offlineDemo: Script } } }).d.api.offlineDemo = async (req, _s, h) => { const r = demoBrain(req); h.onDelta?.(r.reply); return { response: r, meta: { ...META, provider: 'local-demo', isLLM: false }, offline: true }; };
    await t.c.answerWithOfflineDemo(failed.id); await idle(t.c);
    const demoReply = t.c.getSnapshot().messages.at(-1)!;
    expect(demoReply.status).toBe('complete'); expect(demoReply.notes?.join(' ')).toMatch(/You chose the offline demo/);
    t.stop();
    const dm = rig(); await dm.ready(); await dm.c.send('hello'); await idle(dm.c);
    expect(dm.c.getSnapshot().connection).toMatchObject({ state: 'demo' }); // demo brain answered — not "connected to an AI"
    dm.stop();
    const ok = rig(streamed({ reply: 'Hi there.' }, 5)); await ok.ready(); await ok.c.send('hello'); await idle(ok.c);
    expect(ok.c.getSnapshot().connection).toMatchObject({ state: 'ok' }); // a real (fake-LLM) answer
    ok.stop();
  }, 15000);
  it('[A33] [A49] the core light shows real states: "responding" while text streams, never "speaking" without audio; success only after a verified save', async () => {
    const t = rig(streamed({ reply: 'One two three four five six.' }, 40)); await t.ready();
    const seen: string[] = []; const rt = (t.c as unknown as { d: { runtime: { setIndicator(i: string): void } } }).d.runtime; const orig = rt.setIndicator.bind(rt); rt.setIndicator = (i: string) => { seen.push(i); orig(i); };
    await t.c.send('tell me something'); await idle(t.c);
    expect(seen).toContain('processing'); expect(seen).toContain('responding'); expect(seen).not.toContain('speaking'); expect(seen).not.toContain('success');
    t.stop();
    const m = rig(); await m.ready();
    const seen2: string[] = []; const rt2 = (m.c as unknown as { d: { runtime: { setIndicator(i: string): void } } }).d.runtime; const o2 = rt2.setIndicator.bind(rt2); rt2.setIndicator = (i: string) => { seen2.push(i); o2(i); };
    await m.c.send('remember that my favourite colour is teal'); await idle(m.c);
    await until(() => seen2.includes('success'));
    expect(m.expressions.current()).toBe('success');
    m.stop();
  }, 15000);
});

describe('[A126] website redesign: motion-engine states', () => {
  it('[A126] typing a question makes the face curious; a plain sentence keeps the listening face', async () => {
    const t = rig(); await t.ready();
    t.c.noteTyping(true, 'what is a black hole?'); t.expressions.update(1); expect(t.expressions.current()).toBe('curious');
    t.c.noteTyping(true, 'tell me a story'); t.expressions.update(1); expect(t.expressions.current()).toBe('listening');
    t.c.noteTyping(false); t.stop();
  });
  it('[A126] an empty/unreadable reply shows a confused face (still reported as a failure); other errors show the error face', async () => {
    let code: 'malformed' | 'provider' = 'malformed';
    const t = rig(async () => { throw new ApiError(code === 'malformed' ? 'Gemini returned an empty reply.' : 'Gemini is temporarily unavailable.', code, true); }); await t.ready();
    await t.c.send('hi'); await until(() => t.c.sm.state === 'error'); t.expressions.update(1);
    expect(t.expressions.current()).toBe('confused');
    expect(t.c.getSnapshot().messages.at(-1)?.status).toBe('failed');
    await until(() => t.c.sm.state === 'idle', 8000);
    code = 'provider'; await t.c.send('hi again'); await until(() => t.c.sm.state === 'error'); t.expressions.update(1);
    expect(t.expressions.current()).toBe('error');
    t.stop();
  }, 15000);
  it('[A246] a hello that comes late does not talk over a question that was already asked', async () => {
    const t = rig(); await t.memory.ready; await t.memory.updateSettings({ greeted: true, introduceOnOpen: true }); const c = t.c as unknown as { push(m: object): { at: number }; snap: { messages: { at: number; role: string }[] } };
    c.push({ role: 'user', text: 'deep dive in Python lists', status: 'complete' }); c.push({ role: 'assistant', text: '# Python lists', status: 'complete' }); const before = t.c.getSnapshot().messages.length; const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    try { expect(t.c.introduce()).toBe(true); expect(t.c.getSnapshot().messages).toHaveLength(before); } finally { later.mockRestore(); t.stop(); }
  });
  it('[A126] the self-introduction is not spoken on a cold page load (no user interaction yet) — text only', async () => {
    const nav = globalThis.navigator as unknown as { userActivation?: unknown };
    const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { ...nav, userActivation: { hasBeenActive: false } } });
    try {
      const t = rig(); await t.memory.ready; await t.memory.updateSettings({ greeted: true, introduceOnOpen: true, voiceOutput: true });
      const spoken: string[] = []; (t.c as unknown as { tts: { supported: boolean; speaking: boolean; enqueue: (x: string) => void } }).tts = { supported: true, speaking: false, enqueue: (x: string) => spoken.push(x) } as never;
      expect(t.c.introduce()).toBe(true);
      expect(spoken).toEqual([]);
      expect(t.c.getSnapshot().messages.at(-1)?.text).toMatch(/Muhammad Farhan Khan|Farhan/);
      t.stop();
    } finally { if (had) Object.defineProperty(globalThis, 'navigator', had); }
  });
  it('[A137] unified states: real activities drive the robot (thinking → happy only on success, confused on failure); long replies explain; a reply ending in a question waits; any input clears it', async () => {
    const motions: string[] = [];
    const t = rig(streamed({ reply: `${'This is a long explanation of how a four-stroke engine works, step by step. '.repeat(5)}Does that make sense?`, expression: 'thinking' }, 2)); await t.ready();
    const rt = (t.c as unknown as { d: { runtime: { setMotion(m: string): void; motion: string } } }).d.runtime; const orig = rt.setMotion.bind(rt);
    rt.setMotion = (m: string) => { motions.push(m); orig(m); };
    const end = t.c.beginActivity('building', 'Combustion engine');
    expect(t.c.getSnapshot().activity).toMatchObject({ kind: 'building', label: 'Combustion engine' }); expect(rt.motion).toBe('thinking'); expect(t.expressions.current()).toBe('thinking');
    end('done'); expect(t.c.getSnapshot().activity).toBeNull(); expect(rt.motion).toBe('excited');
    const end2 = t.c.beginActivity('researching', 'quasars'); end2('failed'); expect(rt.motion).toBe('confused'); end2('done'); expect(rt.motion).toBe('confused');   // end() counts once
    motions.length = 0;
    await t.c.send('how does an engine work'); await idle(t.c);
    expect(motions).toContain('explaining');                                        // the long reply switched to the explaining body language
    expect(rt.motion).toBe('waiting');                                              // it asked a question → waits for the answer
    t.c.noteTyping(true, 'yes'); expect(rt.motion).not.toBe('waiting');
    t.stop();
  });
  it('[A139] personality settings and learned knowledge reach the request; exchanges are reported to the learning engine', async () => {
    const t = rig(streamed({ reply: "I'm not sure about that.", uncertainty: 'high' }, 1)); await t.ready();
    const seen: unknown[] = [];
    Object.assign((t.c as unknown as { d: Record<string, unknown> }).d, { knowledgeFor: () => [{ claim: 'Mars has two moons.', status: 'verified', sources: ['NASA (nasa.gov)'] }], onExchange: (x: unknown) => seen.push(x) });
    await t.memory.updateSettings({ personality: { humour: 'none', energy: 'calm', curiosity: 'inquisitive', formality: 'formal' } });
    await t.c.send('How many moons does Mars have?'); await idle(t.c);
    const req = t.requests.at(-1)!;
    expect(req.profile.personality).toEqual({ humour: 'none', energy: 'calm', curiosity: 'inquisitive', formality: 'formal' });
    expect(req.context?.knowledge).toEqual([{ claim: 'Mars has two moons.', status: 'verified', sources: ['NASA (nasa.gov)'] }]);
    expect(seen[0]).toMatchObject({ user: 'How many moons does Mars have?', uncertainty: 'high' });
    expect(t.c.getSnapshot().messages.at(-1)!.notes?.some((n) => /1 note\(s\) from NEXUS's knowledge base with this message \(1 verified\)/.test(n))).toBe(true);
    t.stop();
  });

  it('[A148] setExpression: one API, aliases, unknown names refused, and never above an urgent state face', async () => {
    const t = rig(demo); await t.ready();
    expect(t.c.setExpression('curious')).toBe(true); expect(t.expressions.current()).toBe('curious');
    expect(t.c.setExpression('sleeping')).toBe(true); expect(t.expressions.current()).toBe('resting');
    expect(t.c.setExpression('focused')).toBe(true); expect(t.expressions.current()).toBe('focused');
    expect(t.c.setExpression('calm')).toBe(true); expect(t.expressions.current()).toBe('calm');
    expect(t.c.setExpression('no-such-face')).toBe(false);
    t.expressions.set('system', 'error', 1, null, 5); t.c.setExpression('focused'); expect(t.expressions.current()).toBe('error');
    t.expressions.release('system'); expect(t.expressions.current()).toBe('focused');
    t.c.setExpression(null); expect(t.expressions.current()).not.toBe('focused');
    t.stop();
  });
  it('[A148] while a request is processed the eyes drift in "thinking" gaze, and give it up when the reply starts', async () => {
    let release!: () => void; const gate = new Promise<void>((r) => { release = r; });
    const slow: Script = async (req, s, h) => { await gate; return demo(req, s, h); };
    const t = rig(slow); await t.ready();
    const p = t.c.send('tell me something'); await until(() => t.c.sm.state === 'processing');
    expect(t.engine.getGaze().mode).toBe('think');
    release(); await p; await idle(t.c);
    expect(t.engine.getGaze().mode).not.toBe('think');
    t.stop();
  });
  it('[A148] muting spoken replies is acknowledged (a notice, a small nod) without touching an ongoing reply', async () => {
    const t = rig(demo); await t.ready();
    t.c.acknowledgeVoice(false);
    expect(t.c.notifications.notices.some((n) => /muted/.test(n.text))).toBe(true);
    await until(() => t.started.includes('nod'), 1500);
    t.c.acknowledgeVoice(true); expect(t.c.notifications.notices.some((n) => /on\./.test(n.text))).toBe(true);
    t.stop();
  });

  it('[A148] a server that was unreachable at startup is checked again: the app does not stay "offline" until a reload', async () => {
    const t = rig(demo); await t.ready();
    const { OFFLINE_CAPS } = await import('../../ai/apiClient');
    let up = false; const online = await (t.api as unknown as { status: () => Promise<unknown> }).status();
    (t.api as unknown as { status: () => Promise<unknown> }).status = async () => (up ? online : OFFLINE_CAPS);
    vi.useFakeTimers();
    await t.c.refreshStatus(); expect(t.c.getSnapshot().caps?.provider).toBe('local-demo');
    up = true; await vi.advanceTimersByTimeAsync(5100);
    expect(t.c.getSnapshot().caps?.provider).toBe('fake');
    vi.useRealTimers(); t.stop();
  });

  it('[A149] with Live Vision on, a question (typed or spoken) carries the fresh frame and the observations; off, nothing about the camera is sent', async () => {
    const t = rig(demo); await t.ready();
    await t.c.send('hello there'); await idle(t.c);
    expect(t.requests.at(-1)!.context?.vision).toBeUndefined();
    let calls = 0; t.c.visionFor = () => { calls++; return { frame: 'data:image/jpeg;base64,AAAA', notes: 'Newest observation (1 s ago): a desk.', ageS: 0 }; };
    await t.c.send('what am I looking at?'); await idle(t.c);
    expect(calls).toBe(1); expect(t.requests.at(-1)!.context?.vision).toMatchObject({ notes: expect.stringContaining('a desk'), ageS: 0 });
    expect(t.c.getSnapshot().messages.some((m) => /AAAA/.test(m.text))).toBe(false);          // the frame is never kept in the conversation
    t.c.visionFor = () => null; await t.c.send('and now?'); await idle(t.c); expect(t.requests.at(-1)!.context?.vision).toBeUndefined();
    t.stop();
  });

  it('[A150] context-aware vision: camera turns are marked in later history, so after Live Vision is off the model knows they were past views', async () => {
    const t = rig(demo); await t.ready();
    t.c.visionFor = () => ({ frame: 'data:image/jpeg;base64,AAAA', notes: 'Newest observation (0 s ago): a desk fan.', ageS: 0 });
    await t.c.send('what is this?'); await idle(t.c);
    const asked = t.c.getSnapshot().messages.find((m) => m.role === 'user' && m.text === 'what is this?')!;
    expect(asked.vision).toBe(true);
    expect(t.requests.at(-1)!.messages.at(-1)!.content).toBe('[camera on] what is this?');
    await t.c.send("why isn't it working?"); await idle(t.c);           // follow-up while still on: history carries the earlier turn
    const follow = t.requests.at(-1)!.messages;
    expect(follow.some((m) => m.role === 'user' && m.content === '[camera on] what is this?')).toBe(true);
    t.c.visionFor = () => null;                                          // Live Vision turned off
    await t.c.send('is it still there?'); await idle(t.c);
    const off = t.requests.at(-1)!;
    expect(off.context?.vision).toBeUndefined();
    expect(off.messages.at(-1)!.content).toBe('is it still there?');      // the new turn is not marked
    expect(off.messages.filter((m) => m.content.startsWith('[camera on]')).length).toBe(2);
    t.stop();
  });

  it('[A151] an attached image or screenshot is sent once with the next message, marked in history, and never kept', async () => {
    const t = rig(demo); await t.ready();
    const png = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)]).toString('base64')}`;
    expect(t.c.attachImage('data:image/png;base64,AAAA', 'bad.png')).toBe(false);          // not a real image: refused
    expect(t.c.attachImage(png, 'error.png')).toBe(true);
    expect(t.c.getSnapshot().attachment?.name).toBe('error.png');
    await t.c.send('what does this error mean?'); await idle(t.c);
    const sent = t.requests.at(-1)!;
    expect(sent.context?.vision).toMatchObject({ frame: png, source: 'upload' });
    expect(sent.messages.at(-1)!.content).toBe('[image attached] what does this error mean?');
    expect(t.c.getSnapshot().attachment).toBeNull();
    expect(t.c.getSnapshot().messages.some((m) => m.text.includes('base64'))).toBe(false);
    await t.c.send('and how do I fix it?'); await idle(t.c);                                  // the image is not re-sent
    expect(t.requests.at(-1)!.context?.vision).toBeUndefined();
    t.c.attachImage(png, 'photo.png'); await t.c.send(''); await idle(t.c);                  // an image alone gets a default question
    expect(t.requests.at(-1)!.messages.at(-1)!.content).toBe('[image attached] What does this image show?');
    t.c.attachImage(png, 'x.png'); t.c.clearAttachment(); expect(t.c.getSnapshot().attachment).toBeNull();
    t.stop();
  });
});


describe('[A150] NEXUS modes in the companion (Mode Manager)', () => {
  it('[A150] switching mode needs no reload, keeps the conversation, tags messages and sends the validated mode with each request', async () => {
    const t = rig(demo, { stores: true }); await t.ready();
    await t.c.send('hello there'); await idle(t.c);
    const before = t.c.getSnapshot().messages.length;
    expect(await t.c.setMode('legal')).toBe(true);
    expect(t.memory.settings.mode).toBe('legal'); expect(t.c.mode.id).toBe('legal');
    const msgs = t.c.getSnapshot().messages; expect(msgs.length).toBe(before + 1);                // history kept, one switch note added
    expect(msgs.at(-1)!.role).toBe('system'); expect(msgs.at(-1)!.text).toMatch(/Legal mode/);
    await t.memory.updateSettings({ modeOptions: { ...t.memory.settings.modeOptions, jurisdiction: 'India', language: 'Go' } });
    await t.c.send('what is a tort'); await idle(t.c);
    const req = t.requests.at(-1)!;
    expect(req.mode).toBe('legal'); expect(req.modeOptions).toEqual({ jurisdiction: 'India' });   // only the active mode's option
    expect(req.conversationId).toBe(t.chats!.currentId);
    // the earlier default-mode answer is labelled as such for the model; the new turn's messages carry the mode
    expect(req.messages.find((m) => m.role === 'assistant')!.content).toMatch(/^\[answered in Default mode\] /);
    const last = t.c.getSnapshot().messages.filter((m) => m.role !== 'system').slice(-2); expect(last.map((m) => m.mode)).toEqual(['legal', 'legal']);
    // an unknown mode is refused and the current mode stays
    expect(await t.c.setMode('hacker')).toBe(false); expect(t.c.mode.id).toBe('legal');
    expect(await t.c.setMode('default')).toBe(true); await t.c.send('and now normally'); await idle(t.c);
    expect(t.requests.at(-1)!.mode).toBe('default'); expect(t.requests.at(-1)!.modeOptions).toBeUndefined();
    t.stop();
  });
  it('[A150] an emergency is flagged at once; medical mode never saves memory, even when the model suggests it', async () => {
    const t = rig(streamed({ reply: 'Please call emergency services now.', memoryCandidates: [{ text: 'User has chest pain', category: 'fact', explicit: true, reason: 'asked' }] }), { stores: true }); await t.ready();
    await t.c.setMode('medical');
    const p = t.c.send('remember this: I have chest pain and can\'t breathe');
    await until(() => !!t.c.getSnapshot().messages.find((m) => m.role === 'assistant' && m.safety));
    expect(t.c.getSnapshot().messages.find((m) => m.role === 'assistant' && m.safety)!.safety!.kind).toBe('medical_emergency');
    await p; await idle(t.c);
    expect(t.memory.active().length).toBe(0); expect(t.memory.suggestions.length).toBe(0);
    expect(t.c.getSnapshot().messages.at(-1)!.notes?.join(' ')).toMatch(/Nothing from Medical mode is saved to memory/);
    t.stop();
  });
  it('[A150] the outfit follows the mode, a fixed outfit or a preview; the original look can be kept in every mode', async () => {
    const t = rig(); await t.ready();
    expect(t.c.outfit()).toBe('default');
    await t.c.setMode('it'); expect(t.c.outfit()).toBe('it');
    t.c.previewOutfit('medical'); expect(t.c.outfit()).toBe('medical'); t.c.previewOutfit(null);
    await t.memory.updateSettings({ appearance: { ...t.memory.settings.appearance, autoOutfit: false, fixed: 'default' } });
    expect(t.c.outfit()).toBe('default');
    t.stop();
  });
});
