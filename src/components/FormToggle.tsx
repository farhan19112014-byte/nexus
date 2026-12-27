/** One-click switch between the forms of NEXUS: himself, or Snowman NEXUS in light mode and Obsidian NEXUS in dark mode. Each theme remembers its own. */
import { Icon } from './Icon';
import { useStore } from './hooks';
import { memory } from '../core/runtime';
import { useResolvedTheme } from '../themeHook';
import { obsidianAllowed, snowmanAllowed } from '../winter/season';

export function FormToggle() {
  useStore(memory); const s = memory.settings; const theme = useResolvedTheme();
  const snow = snowmanAllowed(theme, s.highContrast); if (!snow && !obsidianAllowed(theme, s.highContrast)) return null;
  const on = snow ? s.form === 'snowman' : s.darkForm === 'obsidian'; const label = on ? 'Switch to normal NEXUS' : snow ? 'Switch to Snowman NEXUS' : 'Switch to Obsidian NEXUS';
  return <button type="button" className={`icon-btn theme-toggle form-toggle${on ? ' on' : ''}`} onClick={() => void memory.updateSettings(snow ? { form: on ? 'nexus' : 'snowman' } : { darkForm: on ? 'nexus' : 'obsidian' })} aria-label={label} title={label} aria-pressed={on} data-testid="form-toggle"><Icon name={snow ? 'snowman' : 'crystal'} size={18} /></button>;
}
