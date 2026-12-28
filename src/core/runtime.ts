/** App singletons: one engine, one expression controller, one loop, one companion. */
import { AnimationEngine } from '../animation/engine';
import { ExpressionController } from '../expressions/expressionController';
import { BUILTIN_EXPRESSIONS } from '../expressions/presets';
import { CharacterRuntime } from './characterRuntime';
import { openStore } from '../storage/db';
import { SkillRegistry } from '../skills/registry';
import { LearningSystem } from '../skills/learning';
import { MemoryStore } from '../memory/store';
import { ApiClient } from '../ai/apiClient';
import { Companion } from './companion';
import { ChatStore } from './chats';
import { ReminderStore } from './reminders';
import { LearningEngine } from '../learning/engine';
import { visionHost } from '../vision/host';
import { Notebooks } from '../modes/notebooks';

export const kv = openStore();
export const engine = new AnimationEngine();
export const expressions = new ExpressionController(BUILTIN_EXPRESSIONS);
export const runtime = new CharacterRuntime(engine, expressions);
export const registry = new SkillRegistry(kv);
export const memory = new MemoryStore(kv);
export const learning = new LearningSystem(registry, kv);
export const api = new ApiClient();
export const chats = new ChatStore(kv);
export const reminders = new ReminderStore(kv);
/** the learning engine (knowledge, research, reflection, workflow skills) — not the motion-skill LearningSystem above */
export const learner: LearningEngine = new LearningEngine({
  kv, task: (p, b, sig) => api.task(p, b, sig),
  aiAvailable: () => { const c = companion.getSnapshot().caps; return c ? c.isLLM : null; },
  activity: (kind, label) => companion.beginActivity(kind, label),
  idle: () => companion.sm.state === 'idle' && !companion.getSnapshot().busy,
});
/** what the user keeps in each specialist mode's notebook */
export const notebooks = new Notebooks(kv);
export const companion = new Companion({ notebooks, runtime, registry, memory, learning, api, persistent: kv.persistent, chats, reminders,
  knowledgeFor: (t) => learner.contextFor(t), onExchange: (x) => { void learner.observeExchange(x); } });
/** Live Vision: its code loads only when the user opens it; off until they activate it; observations in memory only */
companion.visionFor = () => visionHost.instance?.forQuestion() ?? null;
companion.visionReset = () => visionHost.instance?.forget();
export const loadVision = () => visionHost.load(api, companion);
api.onWaking = () => companion.notifications.push('info', 'Waking up the NEXUS server — free hosting sleeps when nobody uses it, so this first connection can take up to a minute.', { react: false });
learning.refinementPolicy = () => memory.settings.refinementPolicy;
runtime.onFrameError = (e) => companion.diagnostics.log({ type: 'error', code: 'frame', detail: String(e) });

// debug/test handle (no secrets live in the browser)
(globalThis as unknown as Record<string, unknown>).nexus = {
  engine, expressions, runtime, registry, memory, learning, learner, companion, chats, reminders, loadVision,
  step(seconds: number, dt = 1 / 30) { for (let t = 0; t < seconds; t += dt) runtime.step(dt); },
};
