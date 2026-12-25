/** A thing NEXUS is making inside the conversation, as it is kept on the message that shows it. */
import { z } from 'zod';
export const CHAT_CREATION_KINDS = ['deck', 'document', 'sheet', 'design', 'media'] as const;
export type ChatCreationKind = (typeof CHAT_CREATION_KINDS)[number];
export const ChatCreationSchema = z.object({
  /** the same creation across the messages that change it */
  ref: z.string().max(40),
  kind: z.enum(CHAT_CREATION_KINDS),
  state: z.enum(['working', 'outline', 'ready', 'failed', 'cancelled']),
  /** what the user asked for (so it can be tried again) */
  request: z.string().max(2000),
  /** the saved creation in "My files", once there is one */
  id: z.string().max(60).optional(),
  /** an outline waiting for a yes, with the brief it came from (validated by its maker before use) */
  plan: z.unknown().optional(), brief: z.unknown().optional(),
  /** the look asked for before the slides exist (validated before use) */
  look: z.unknown().optional(),
  /** what is in it, in words — given to the AI so questions about it can be answered */
  summary: z.string().max(3000).optional(),
}).strip();
export type ChatCreation = z.infer<typeof ChatCreationSchema>;
export const stillWorking = (kind: ChatCreationKind) => `I'm still working on the ${CREATION_NOUN[kind]} — I'll show it here as soon as it's ready. Say “stop” to cancel.`;
/** what a creation's message says while the first step is under way */
export const workingLabel = (kind: ChatCreationKind) => (kind === 'deck' || kind === 'document' ? 'Planning the outline…' : `Making your ${CREATION_NOUN[kind]}…`);
export const CREATION_NOUN: Record<ChatCreationKind, string> = { deck: 'presentation', document: 'document', sheet: 'spreadsheet', design: 'design', media: 'video plan' };
