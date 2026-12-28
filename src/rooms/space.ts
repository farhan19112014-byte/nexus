/** Where NEXUS is: out in the open (default mode), in the scientist's lab, or in the room of a specialist mode. */
import type { ModeId } from '../../shared/modes';
export type RoomId = Exclude<ModeId, 'default' | 'scientist'>;
export type Space = RoomId | 'lab' | null;
/** high contrast shows no pictures around him, so it has no rooms either */
export const spaceOf = (mode: ModeId, highContrast: boolean): Space => (highContrast || mode === 'default' ? null : mode === 'scientist' ? 'lab' : mode);
