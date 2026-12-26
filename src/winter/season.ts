/** The winter look: on by itself from December to February, or always / never (Settings → Appearance). */
export type WinterSetting = 'auto' | 'on' | 'off';
export const isWinter = (setting: WinterSetting = 'auto', now = new Date()): boolean => setting === 'on' || (setting === 'auto' && [11, 0, 1].includes(now.getMonth()));
