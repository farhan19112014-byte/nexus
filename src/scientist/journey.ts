import { lengthOf, type Film } from './cutscene/script';
/** Where NEXUS the scientist is: in his lab, or in the spaceship at the place a deep dive is about. */
export const PLACES = ['moon', 'planet', 'ocean', 'cell', 'neurons', 'atoms', 'dna', 'volcano', 'forest', 'temple', 'circuit', 'blackhole', 'sun', 'galaxy', 'earth'] as const;
export type Place = (typeof PLACES)[number];
export const PLACE_NAME: Record<Place, string> = { moon: 'the surface of the Moon', planet: 'a distant planet', ocean: 'the deep ocean', cell: 'the inside of a living cell', neurons: 'a network of neurons', atoms: 'the world of atoms', dna: 'a strand of DNA', volcano: 'an erupting volcano', forest: 'a living forest', temple: 'the ancient world', circuit: 'the inside of a computer', blackhole: 'the edge of a black hole', sun: 'the surface of a star', galaxy: 'deep space', earth: 'orbit around the Earth' };
/** first match wins */
const ABOUT: [RegExp, Place][] = [
  [/\b(machine learning|deep learning|neural net\w*|artificial intelligence|computer memory)\b/i, 'circuit'],
  [/\b(black ?holes?|event horizon|singularit(?:y|ies)|wormholes?|relativity|gravit\w*|space-?time|time travel|hawking)\b/i, 'blackhole'],
  [/\b(moon|lunar|apollo|chandrayaan|tides?)\b/i, 'moon'], [/\b(sun|solar|stars?|supernova\w*|fusion|sunlight|plasma|neutron stars?)\b/i, 'sun'],
  [/\b(mars|jupiter|saturn|venus|mercury|uranus|neptune|pluto|planets?|exoplanets?|asteroids?|comets?|solar system)\b/i, 'planet'],
  [/\b(neurons?|brains?|nervous|memory|consciousness|psycholog\w*|dreams?|sleep\w*|thinking|neural|emotions?|learning)\b/i, 'neurons'],
  [/\b(dna|rna|genes?|genetic\w*|genom\w*|chromosomes?|heredity|crispr|mutations?|cloning)\b/i, 'dna'],
  [/\b(cells?|mitochondri\w*|bacteri\w*|virus\w*|vaccines?|immune|blood|hearts?|lungs?|body|bodies|organs?|digest\w*|disease\w*|cancer|enzymes?|proteins?|medicine|kidneys?|muscles?|antibod\w*)\b/i, 'cell'],
  [/\b(photosynthesis|plants?|trees?|forests?|animals?|evolution|ecosystems?|insects?|bees?|birds?|dinosaurs?|biolog\w*|nature|flowers?|soil|jungles?)\b/i, 'forest'],
  [/\b(oceans?|seas?|fish\w*|whales?|sharks?|corals?|marine|underwater|water|waves?|tsunamis?|rivers?)\b/i, 'ocean'],
  [/\b(volcano\w*|lava|magma|earthquakes?|tectonic\w*|rocks?|geolog\w*|minerals?|mountains?|earth'?s core)\b/i, 'volcano'],
  [/\b(computers?|cpus?|gpus?|chips?|processors?|transistors?|internet|software|programming|code|coding|algorithms?|ai|artificial intelligence|machine learning|robots?|blockchain|encryption|cyber\w*|circuits?|electronics?|phones?|data|networks?)\b/i, 'circuit'],
  [/\b(atoms?|atomic|quantum|electrons?|protons?|neutrons?|quarks?|particles?|molecul\w*|chemi\w*|nuclear|elements?|bonds?|crystals?|acids?|reactions?|electricity|magnet\w*|light|photons?|heat|energy|physics|semiconductors?|water molecule)\b/i, 'atoms'],
  [/\b(histor\w*|ancient|egypt\w*|roman?s?|rome|greek|greece|empires?|mughal|dynast\w*|civili[sz]ations?|pyramids?|kings?|queens?|wars?|temples?|indus|maurya|medieval|revolutions?|culture|religions?|philosoph\w*)\b/i, 'temple'],
  [/\b(earth|sky|skies|rainbows?|winds?|seasons?|climate|weather|atmosphere|global|satellites?|countr(?:y|ies)|india|continents?|clouds?|rain|hurricanes?|monsoons?|ozone|geography|gps|orbits?)\b/i, 'earth'],
];
/** null when the topic names none of the places */
export const placeOf = (topic: string): Place | null => ABOUT.find(([r]) => r.test(topic))?.[1] ?? null;
export const placeFor = (topic: string): Place => placeOf(topic) ?? 'galaxy';

/** `film` = the film of the flight is running; `warp` and `landing` = the short way home */
export type Phase = 'here' | 'film' | 'warp' | 'landing';
export interface Journey { at: 'lab' | 'ship'; phase: Phase; place: Place; topic: string; film: Film }
const subs = new Set<() => void>(); let now: Journey = { at: 'lab', phase: 'here', place: 'galaxy', topic: '', film: 'full' }; let timers: ReturnType<typeof setTimeout>[] = [];
const set = (p: Partial<Journey>) => { now = { ...now, ...p }; subs.forEach((f) => f()); };
const later = (ms: number, p: Partial<Journey>) => timers.push(setTimeout(() => set(p), ms));
const stop = () => { timers.forEach(clearTimeout); timers = []; };
export const journey = {
  get: () => now, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** into the ship, through space and a storm, to the place the topic belongs to; from place to place only the flight. The film itself says when it is over (skip) */
  dive(topic: string, calm = false) {
    stop(); const place = placeFor(topic);
    if (calm) { set({ at: 'ship', phase: 'here', place, topic }); return; }
    if (now.at === 'ship' && place === now.place) { set({ topic, phase: 'here' }); return; }
    const film: Film = now.at === 'ship' ? 'short' : 'full'; set({ at: 'ship', phase: 'film', topic, place, film }); later(lengthOf(film) * 1000 + 18_000, { phase: 'here' });   // never stuck in it, whatever happens to the picture
  },
  /** straight to the end of the film */
  skip() { if (now.at === 'ship' && now.phase !== 'here') { stop(); set({ phase: 'here' }); } },
  home(calm = false) { stop(); if (now.at === 'lab') return; if (calm) { set({ at: 'lab', phase: 'here' }); return; } set({ phase: 'warp' }); later(1300, { at: 'lab', phase: 'landing' }); later(2000, { phase: 'here' }); },
};
