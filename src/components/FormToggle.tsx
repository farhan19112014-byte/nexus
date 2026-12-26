/** One-click switch between the two forms of NEXUS: himself, or Snowman NEXUS. The snowman lives in light mode only, so there is no button in dark mode. */
import { Icon } from './Icon';
import { useStore } from './hooks';
import { memory } from '../core/runtime';
import { useResolvedTheme } from '../themeHook';
import { snowmanAllowed } from '../winter/season';

export function FormToggle() {
  useStore(memory); const s = memory.settings; const theme = useResolvedTheme();
  if (!snowmanAllowed(theme, s.highContrast)) return null;
  const next = s.form === 'snowman' ? 'nexus' : 'snowman'; const label = next === 'snowman' ? 'Switch to Snowman NEXUS' : 'Switch to normal NEXUS';
  return <button type="button" className={`icon-btn theme-toggle form-toggle${next === 'nexus' ? ' on' : ''}`} onClick={() => void memory.updateSettings({ form: next })} aria-label={label} title={label} data-testid="form-toggle"><Icon name="snowman" size={18} /></button>;
}
