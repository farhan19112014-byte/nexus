import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODE_IDS, MODES } from '../../../shared/modes';
import { parseBlocks } from '../../components/Markdown';
import { spaceOf } from '../../rooms/space';
import { timeOfDay } from '../../character3d/skins3d';

describe('[A206] every specialist mode has its own room', () => {
  const own = MODE_IDS.filter((m) => m !== 'default' && m !== 'scientist');
  it('[A206] the default mode is outdoors, the scientist has his lab, high contrast has no pictures', () => {
    expect(spaceOf('default', false)).toBeNull(); expect(spaceOf('scientist', false)).toBe('lab');
    for (const m of own) expect(spaceOf(m, false)).toBe(m);
    for (const m of MODE_IDS) expect(spaceOf(m, true)).toBeNull();
  });
  it('[A206] each room has its day, its night and its desk (also for phones), its colours and a light download', () => {
    const css = readFileSync('src/rooms/rooms.css', 'utf8');
    for (const m of own) {
      for (const f of [`${m}-day.jpg`, `${m}-night.jpg`, `${m}-desk.webp`, `${m}-desk-m.webp`]) { expect(existsSync(`public/rooms/${f}`), f).toBe(true); expect(readFileSync(`public/rooms/${f}`).length, f).toBeLessThan(260_000); }
      expect(css).toContain(`.rm-${m} {`); expect(MODES[m].outfit).toBe(m);
    }
  });
  it('[A206] indoors the lamps light him, not the aurora', () => {
    expect(timeOfDay('dark', false, true, null).Light_Key!.color).not.toBe(timeOfDay('dark', false, false, null).Light_Key!.color);
  });
  it('[A206] a table in an answer is a table; bars in a sentence and half a table while it streams are text', () => {
    expect(parseBlocks('Compare:\n| A | B |\n|---|:--:|\n| 1 | x \\| y |\n| 2 |\n\nDone')).toEqual([{ t: 'p', text: 'Compare:' }, { t: 'table', head: ['A', 'B'], rows: [['1', 'x | y'], ['2', '']] }, { t: 'p', text: 'Done' }]);
    expect(parseBlocks('| A | B |')[0].t).toBe('p'); expect(parseBlocks('a | b\nc').map((b) => b.t)).toEqual(['p']); expect(parseBlocks('text\n---')[0].t).toBe('p');
  });
});
