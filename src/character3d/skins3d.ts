/**
 * Colours of the 3D NEXUS per theme, by material name (NX_* in public/models/nexus.glb).
 * dark  = the night NEXUS (deep sapphire shell on black limbs, cyan face, electric-blue lights, warm cheeks)
 * light = the light-theme NEXUS (white shell, bright blue limbs, deep blue glass with glowing cyan eyes and pink cheeks).
 */
import { COLORS, DARK_SKIN, LIGHT_SKIN } from '../character/tokens';
import { robotColour, themeSkin } from '../theme/robotSkin';
import type { Palette } from '../theme/palette';

interface Skin3D { materials: Record<string, { color: string; emissive?: string }>; /** emissive multipliers per material (light screens need stronger LEDs) */ glow: Record<string, number>; core: string; indicator: string; brow: string; floor: string; exposure: number }

export const SKIN_3D: Record<'dark' | 'light', Skin3D> = {
  dark: {
    materials: {
      NX_Shell: { color: '#10306c' }, NX_Limb: { color: '#111a30' }, NX_Joint: { color: DARK_SKIN.cylDarkShade }, NX_Bezel: { color: '#0b1226' },
      NX_Screen: { color: '#050b1a' }, NX_ChestPanel: { color: COLORS.deepBlack }, NX_Boot: { color: '#10306c' }, NX_Lid: { color: '#081120' },
      // face LEDs: a near-black base + cyan emission, drawn without tone mapping, so the screen glows clean cyan (never washed to white)
      NX_Eye: { color: '#03161d', emissive: '#38D9FF' }, NX_Mouth: { color: '#03161d', emissive: '#38D9FF' }, NX_Brow: { color: '#06141c', emissive: COLORS.paleBlue },
      NX_Pupil: { color: COLORS.primaryBlue, emissive: '#0a2a80' }, NX_Cheek: { color: '#ff2f86', emissive: '#ff2f86' },
      NX_LED_Blue: { color: COLORS.electricBlue, emissive: COLORS.electricBlue }, NX_Trim: { color: COLORS.electricBlue, emissive: COLORS.electricBlue }, NX_Accent: { color: COLORS.primaryBlue, emissive: COLORS.primaryBlue },
      NX_Antenna: { color: COLORS.cyan, emissive: COLORS.cyan },
    },
    glow: { NX_Eye: 1.6, NX_Mouth: 1.2, NX_Brow: 0.9 },
    core: COLORS.cyan, indicator: COLORS.electricBlue, brow: COLORS.paleBlue, floor: COLORS.primaryBlue, exposure: 1,
  },
  light: {
    materials: {
      NX_Shell: { color: '#eef5ff' }, NX_Limb: { color: '#4f9dff' }, NX_Joint: { color: '#2b6fe6' }, NX_Bezel: { color: '#3f86f5' },
      NX_Screen: { color: '#0a2a96' }, NX_ChestPanel: { color: '#d6e8ff' }, NX_Boot: { color: '#ffffff' }, NX_Lid: { color: '#0a2a96' },
      // bright LEDs on a deep blue glass, drawn without tone mapping like in the dark theme
      NX_Eye: { color: '#02222e', emissive: '#35e4ff' }, NX_Mouth: { color: '#02222e', emissive: '#35e4ff' }, NX_Brow: { color: '#0a2440', emissive: '#a6ecff' },
      NX_Pupil: { color: '#0c3fd6', emissive: '#0a2a9a' }, NX_Cheek: { color: '#ff6fb0', emissive: '#ff5fa6' },
      NX_LED_Blue: { color: '#1e90ff', emissive: '#1e90ff' }, NX_Trim: { color: '#19c3ff', emissive: '#19c3ff' }, NX_Accent: { color: LIGHT_SKIN.primaryBlue, emissive: LIGHT_SKIN.primaryBlue },
      NX_Antenna: { color: '#19c3ff', emissive: '#19c3ff' },
    },
    glow: { NX_Eye: 1.6, NX_Mouth: 1.2, NX_Brow: 0.9, NX_Spark: 0.6 },
    core: '#19c3ff', indicator: LIGHT_SKIN.electricBlue, brow: '#a6ecff', floor: LIGHT_SKIN.floor, exposure: 0.88,
  },
};

/** Obsidian NEXUS: volcanic black, every light violet (the armour itself is src/character3d/outfits/obsidian.ts) */
const V = '#7440ff';
export const OBSIDIAN_3D: Skin3D = {
  materials: {
    ...SKIN_3D.dark.materials, NX_Shell: { color: '#0f1119' }, NX_Limb: { color: '#0b0d14' }, NX_Joint: { color: '#05060a' }, NX_Bezel: { color: '#181a28' }, NX_Screen: { color: '#07050e' }, NX_ChestPanel: { color: '#07050e' }, NX_Boot: { color: '#0c0e16' }, NX_Lid: { color: '#07050e' },
    NX_Eye: { color: '#0c0418', emissive: '#b98cff' }, NX_Mouth: { color: '#0c0418', emissive: '#b98cff' }, NX_Brow: { color: '#0c0418', emissive: '#dccbff' }, NX_Pupil: { color: '#4a17c8', emissive: '#3a0fa8' }, NX_Cheek: { color: '#d08bff', emissive: '#d08bff' },
    NX_LED_Blue: { color: V, emissive: V }, NX_Trim: { color: V, emissive: V }, NX_Accent: { color: V, emissive: V }, NX_Antenna: { color: '#5a22e0', emissive: '#8a4dff' },
  },
  glow: SKIN_3D.dark.glow, core: '#b08bff', indicator: V, brow: '#dccbff', floor: V, exposure: 1,
};

/** the 3D skin in the applied Colour Studio theme (unchanged without one) */
const cache = new Map<string, Skin3D>();
export function skin3d(skin: 'dark' | 'light', p: Palette | null, obsidian = false): Skin3D {
  if (obsidian) return OBSIDIAN_3D;   // his armour keeps its own colours
  if (!p) return SKIN_3D[skin];
  const key = `${skin}|${p.a}|${p.b}`;
  let v = cache.get(key); if (!v) { v = { ...themeSkin(SKIN_3D[skin], p), glow: SKIN_3D[skin].glow, exposure: SKIN_3D[skin].exposure }; cache.set(key, v); }
  return v;
}

export interface Light3D { color: string; power: number; ground?: string }
/** The light he stands in. Light mode is a sunny day: a warm sun from the upper left, blue sky around him, light coming back from the snow.
 *  Dark mode is night: a cool moon and the green of the northern lights along one edge. Indoors, and on the armour, that edge stays blue. */
export function timeOfDay(skin: 'dark' | 'light', obsidian: boolean, indoors: boolean, p: Parameters<typeof skin3d>[1]): Record<string, Light3D> {
  if (skin === 'light') return { Light_Key: { color: '#fff1d8', power: 3.3 }, Light_Rim: { color: '#8fcbff', power: 2 }, Light_Rim2: { color: '#ffe2ad', power: 2.4 }, Light_Sky: { color: '#cfe6ff', power: .6, ground: '#dfeaf8' } };
  const aurora = !obsidian && !indoors;
  return { Light_Key: { color: indoors ? '#ffe9cf' : aurora ? '#d5e4ff' : '#ffffff', power: 2.1 }, Light_Rim: { color: robotColour('#2a9dff', p), power: 3.2 }, Light_Rim2: { color: robotColour(aurora ? '#2ff0b0' : '#00c8ff', p), power: aurora ? 3 : 2.2 }, Light_Sky: { color: '#bfd8ff', power: .45, ground: '#0a1f44' } };
}
