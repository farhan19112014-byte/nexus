import { describe, it, expect } from 'vitest';
import { buildSystemPrompt, creatorBlock } from '../../../server/prompts/system';
import { ChatRequestSchema } from '../../../shared/schema';
import { CREATOR_PROFILE, CREATOR_TOPIC } from '../../../shared/identity';
import { curatedFor, curatedImage } from '../../../shared/curatedImages';

const req = (...turns: string[]) => ChatRequestSchema.parse({
  messages: turns.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content })), profile: { robotName: 'NEXUS' } });

describe('creator knowledge', () => {
  const asks = ['Who created you?', 'Tell me about your creator.', 'Who is Farhan?', 'Tell me about Mohammad Farhan Khan.',
    'What has your creator achieved?', 'Why did he build NEXUS? Who made you anyway', 'Tell me about the person behind NEXUS.', 'who is fenix'];
  it('every creator question brings in the creator profile and the answering rules', () => {
    for (const q of asks) {
      const p = buildSystemPrompt(req(q), { streaming: false, sources: [] });
      expect(p, q).toContain('<creator>'); expect(p, q).toContain('Bihar AI Summit'); expect(p, q).toContain('Never invent awards');
    }
  });
  it('follow-ups about "him" keep the context; unrelated conversations never carry it', () => {
    expect(creatorBlock(req('Tell me about your creator', 'He is Mohammad Farhan Khan…', "What's his story?", 'He…', 'What projects has he built?'))).toContain('<creator>');
    for (const q of ['What is photosynthesis?', 'Tell me a joke', 'Who is the Education Minister of Bihar?', 'Who created Python?'])
      expect(buildSystemPrompt(req(q), { streaming: false, sources: [] }), q).not.toContain('<creator>');
  });
  it('separates achievements from proposals and holds no private details', () => {
    const f = CREATOR_PROFILE.facts;
    expect(f).toMatch(/Achievements \(already happened\)/); expect(f).toMatch(/NOT finished products/);
    expect(f).not.toMatch(/years? old|\bage\b|born|school|class \d|father|mother|address|phone|@/i);
    expect(CREATOR_TOPIC.test('Who created Python?')).toBe(false);
  });
  it('shows his photo when the question or the reply is about him', () => {
    expect(curatedFor('I was made by Mohammad Farhan Khan, also known as Fenix.')?.query).toBe(CREATOR_PROFILE.fullName);
    expect(curatedFor('Sure!', 'Who created you?')?.query).toBe(CREATOR_PROFILE.fullName);
    expect(curatedFor('Photosynthesis turns light into sugar.', 'what is photosynthesis')).toBeNull();
    expect(curatedFor('Mithlesh Tiwari is the minister.')?.query).toBe('Mithlesh Tiwari');
    const img = curatedImage(CREATOR_PROFILE.fullName, 'https://nexus.example/');
    expect(img).toMatchObject({ url: 'https://nexus.example/images/creator-farhan.jpg', source: 'NEXUS', width: 585, height: 856 });
  });
});
