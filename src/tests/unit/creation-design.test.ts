/** Creation Studio — designs: validation, SVG layout (escaped, well-formed, inside the canvas), commands. */
import { describe, expect, it } from 'vitest';
import { DesignSchema, designToSvg, fit, flowLayout, isDesignRequest, kindFromRequest, parseDesignCommand, wrap, type Design, type DesignOf } from '../../../shared/design';
import { isPresentationRequest } from '../../../shared/deck';

const SAMPLES: unknown[] = [
  { kind: 'poster', headline: 'Science Fair <2027> & more', subhead: 'Build it', body: 'Models and robots.', details: ['15 January', 'School ground'], cta: 'Register', footer: 'GMS Imamganj' },
  { kind: 'poster', size: 'square', headline: 'Square poster', image: { data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAE0lEQVR4nGP4z8DwnwGM/zMwAAAf7gP9NRsAMwAAAABJRU5ErkJggg==', alt: 'x' } },
  { kind: 'banner', size: 'header', headline: 'Learn AI', subhead: 'Weekend classes', cta: 'Join' },
  { kind: 'infographic', headline: 'Save water', stats: [{ value: '5', label: 'habits' }], points: [{ heading: 'Close taps', text: 'Always.' }, { heading: 'Report leaks', text: '' }], source: 'School survey' },
  { kind: 'flowchart', title: 'Leave', nodes: [{ id: 'a', label: 'Apply', shape: 'start' }, { id: 'b', label: 'Over 2 days?', shape: 'decision' }, { id: 'c', label: 'Principal' }, { id: 'd', label: 'Teacher' }, { id: 'e', label: 'Done', shape: 'end' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c', label: 'Yes' }, { from: 'b', to: 'd', label: 'No' }, { from: 'c', to: 'e' }, { from: 'd', to: 'e' }, { from: 'c', to: 'a', label: 'Fix' }] },
  { kind: 'mindmap', center: 'AI', branches: [{ label: 'ML', children: ['Supervised', 'RL'] }, { label: 'Uses', children: ['Health'] }, { label: 'Risks' }] },
  { kind: 'process', title: 'Seed', steps: [{ title: 'Soak' }, { title: 'Sprout', text: 'Root first' }, { title: 'Grow' }, { title: 'Leaf' }, { title: 'Flower' }] },
];

describe('design model', () => {
  it('accepts every kind and rejects broken ones', () => {
    for (const s of SAMPLES) expect(DesignSchema.safeParse(s).success).toBe(true);
    expect(DesignSchema.safeParse({ kind: 'flowchart', nodes: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }], edges: [] }).success).toBe(false);
    expect(DesignSchema.safeParse({ kind: 'flowchart', nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'z' }] }).success).toBe(false);
    expect(DesignSchema.safeParse({ kind: 'poster', headline: 'x', image: { data: 'data:image/svg+xml;base64,PHN2Zz4=', alt: '' } }).success).toBe(false);
    expect(DesignSchema.safeParse({ kind: 'poster', headline: 'x', image: { data: 'javascript:alert(1)', alt: '' } }).success).toBe(false);
  });
  it('wraps and fits text', () => {
    expect(wrap('one two three four', 100, 20).length).toBeGreaterThan(1);
    expect(wrap('Supercalifragilisticexpialidocious', 100, 20).every((l) => l.length <= 10)).toBe(true);
    const f = fit('a long headline that will not fit at full size', 300, 60, 80, 20, true);
    expect(f.size).toBeLessThan(80); expect(f.lines.length * f.size * 1.18).toBeLessThanOrEqual(60 + 1);
  });
});

describe('SVG layout', () => {
  it('every kind becomes a well-formed SVG with escaped text and shapes inside the canvas', () => {
    for (const s of SAMPLES) {
      const d = DesignSchema.parse(s); const { svg, width, height } = designToSvg(d);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
      expect(svg).not.toMatch(/<script|on\w+=|javascript:/i);
      // well-formed: every tag closes in order
      const stack: string[] = [];
      for (const m of svg.matchAll(/<(\/?)([a-zA-Z][\w:-]*)[^>]*?(\/?)>/g)) { if (m[3]) continue; if (m[1]) expect(stack.pop()).toBe(m[2]); else stack.push(m[2]); }
      expect(stack).toEqual([]);
      for (const m of svg.matchAll(/<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
        const [x, y, w, h] = m.slice(1).map(Number);
        expect(x + w).toBeLessThanOrEqual(width + 0.5); expect(y + h).toBeLessThanOrEqual(height + 0.5);
      }
    }
    const poster = designToSvg(DesignSchema.parse(SAMPLES[0])).svg;
    expect(poster).toContain('Science Fair &lt;2027&gt; &amp; more'); expect(poster).not.toContain('<2027>');
  });
  it('flowcharts are layered top-down; a loop back does not break the layers', () => {
    const d = DesignSchema.parse(SAMPLES[4]) as DesignOf<'flowchart'>;
    const { layers, pos } = flowLayout(d);
    expect(layers.map((l) => l.slice().sort())).toEqual([['a'], ['b'], ['c', 'd'], ['e']]);
    expect(pos.get('e')!.y).toBeGreaterThan(pos.get('c')!.y);
    expect(designToSvg(d).svg).toContain('stroke-dasharray'); // the loop is drawn dashed around the side
  });
  it('pictures are embedded as the validated data URL with their description', () => {
    const { svg } = designToSvg(DesignSchema.parse(SAMPLES[1]));
    expect(svg).toContain('href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAE0lEQVR4nGP4z8DwnwGM/zMwAAAf7gP9NRsAMwAAAABJRU5ErkJggg=="'); expect(svg).toContain('<title>x</title>');
  });
});

describe('requests and commands', () => {
  it('recognises design requests and their kind', () => {
    expect(kindFromRequest('draw a flow chart of the admission process')).toBe('flowchart');
    expect(kindFromRequest('a mindmap on photosynthesis')).toBe('mindmap');
    expect(kindFromRequest('make a poster for the science fair')).toBe('poster');
    expect(kindFromRequest('an instagram social post about our sale')).toBe('banner');
    expect(isDesignRequest('NEXUS, make a poster for our science fair')).toBe(true);
    expect(isDesignRequest('create an infographic about water saving')).toBe(true);
    expect(isDesignRequest('how do I make a poster?')).toBe(false);
    expect(isDesignRequest('make a presentation with a poster slide')).toBe(false);
    expect(isPresentationRequest('make a presentation with a poster slide')).toBe(true);
  });
  it('parses edits', () => {
    const d: Pick<Design, 'kind'> = { kind: 'poster' };
    expect(parseDesignCommand('export it as png', d)).toEqual({ kind: 'export', format: 'png' });
    expect(parseDesignCommand('download the svg', d)).toEqual({ kind: 'export', format: 'svg' });
    expect(parseDesignCommand('make it green', d)).toEqual({ kind: 'theme', theme: 'forest' });
    expect(parseDesignCommand('change the colours to purple', d)).toEqual({ kind: 'theme', theme: 'royal' });
    expect(parseDesignCommand('make it square', d)).toEqual({ kind: 'size', size: 'square' });
    expect(parseDesignCommand('remove the picture', d)).toEqual({ kind: 'removeImage' });
    expect(parseDesignCommand('add an image of a robot', d)).toEqual({ kind: 'image' });
    expect(parseDesignCommand('make the headline shorter', d)).toMatchObject({ kind: 'rewrite' });
  });
});
