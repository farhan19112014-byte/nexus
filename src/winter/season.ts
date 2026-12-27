/** The winter look: on by itself from December to February, or always / never (Settings → Appearance). */
export type WinterSetting = 'auto' | 'on' | 'off';
export const isWinter = (setting: WinterSetting = 'auto', now = new Date()): boolean => setting === 'on' || (setting === 'auto' && [11, 0, 1].includes(now.getMonth()));
/** Obsidian NEXUS, the black knight armour, lives in dark mode only. */
export const obsidianAllowed = (theme: string, highContrast: boolean): boolean => theme === 'dark' && !highContrast;
/** Snowman NEXUS lives in light mode only (and not in high contrast, where white on white would be hard to see). */
export const snowmanAllowed = (theme: string, highContrast: boolean): boolean => theme === 'light' && !highContrast;
