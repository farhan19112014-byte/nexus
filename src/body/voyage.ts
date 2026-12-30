/** Where NEXUS the doctor is: in his clinic, or in his capsule inside the body, at the organ a question is about. */
import { lengthOf, type Film } from './film/script';

export const ORGANS = ['blood', 'heart', 'lungs', 'brain', 'gut', 'bone', 'kidney', 'eye', 'skin', 'cells'] as const;
export type Organ = (typeof ORGANS)[number];
export const ORGAN_NAME: Record<Organ, string> = { blood: 'a blood vessel', heart: 'the heart', lungs: 'the lungs', brain: 'the brain', gut: 'the digestive system', bone: 'the bones', kidney: 'the kidneys', eye: 'the eye', skin: 'the skin', cells: 'the body’s defences' };
/** first match wins: the name of an illness before the name of what it touches */
const ABOUT: [RegExp, Organ][] = [
  [/\b(vaccin\w*|immun\w*|virus\w*|viral|bacteri\w*|infection\w*|germs?|antibod\w*|antibiotics?|fever|dengue|malaria|typhoid|covid\w*|coronavirus|flu|influenza|measles|hiv|aids|sepsis|allerg\w*|cancer\w*|tumou?rs?|chemotherapy|dna|genes?|genetic\w*|cells?|white blood cells?|autoimmune|bukhar)\b/i, 'cells'],
  [/\b(brains?|strokes?|migraines?|headaches?|epilep\w*|seizures?|alzheimer\w*|dementia|parkinson\w*|nerves?|nervous|neuro\w*|spinal cord|concussions?|memory|sleep\w*|insomnia|anxiety|depress\w*|stress|mental\w*|adhd|autism|coma|reflex\w*)\b/i, 'brain'],
  [/\b(eyes?|vision|sight|retina|cataracts?|glaucoma|myopia|cornea|conjunctivitis|blind\w*|spectacles)\b/i, 'eye'],
  [/\b(lungs?|breath\w*|respirat\w*|asthma|pneumonia|bronch\w*|copd|tb|tuberculosis|oxygen|cough\w*|smoking|alveol\w*|trachea)\b/i, 'lungs'],
  [/\b(kidneys?|renal|urin\w*|dialysis|nephr\w*|bladder|uti|dehydration)\b/i, 'kidney'],
  [/\b(skin|acne|pimples?|eczema|psoriasis|rash\w*|burns?|sunburn|hair|nails?|sweat\w*|dandruff|wounds?|ringworm|vitiligo)\b/i, 'skin'],
  [/\b(bones?|skelet\w*|fractures?|arthritis|osteopor\w*|joints?|knees?|spine|marrow|muscles?|ligaments?|tendons?|cartilage|rickets|vitamin d|calcium|teeth|tooth|dental)\b/i, 'bone'],
  [/\b(stomach|intestin\w*|digest\w*|gut|bowel|colon|liver|hepatitis|jaundice|pancrea\w*|insulin|diabet\w*|gall ?bladder|gallstones?|acidity|acid reflux|ulcers?|diarrh\w*|constipation|gastr\w*|food poisoning|appendi\w*|nutrition|vitamins?|protein|esophagus|oesophagus|thyroid|hormones?|cholera)\b/i, 'gut'],
  [/\b(hearts?|cardi\w*|heartbeat|pulse|palpitations?|valves?|angina|ecg|ekg|pacemaker|aorta)\b/i, 'heart'],
  [/\b(blood|an(?:a)?emia|ha?emoglobin|circulat\w*|arter(?:y|ies)|veins?|cholesterol|clots?|clotting|platelets?|pressure|hypertension|ha?emophilia|sickle cell|thalass\w*|iron|leuk\w*|sugar)\b/i, 'blood'],
];
/** a question that names no part of the body goes with the blood, which reaches all of them */
export const organFor = (topic: string): Organ => ABOUT.find(([r]) => r.test(topic))?.[1] ?? 'blood';

export interface Voyage { at: 'clinic' | 'body'; phase: 'here' | 'film'; organ: Organ; topic: string; film: Film }
const subs = new Set<() => void>(); let now: Voyage = { at: 'clinic', phase: 'here', organ: 'blood', topic: '', film: 'full' }; let timer: ReturnType<typeof setTimeout> | undefined;
const set = (p: Partial<Voyage>) => { now = { ...now, ...p }; subs.forEach((f) => f()); };
export const voyage = {
  get: () => now, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  /** into the body, to the organ of the topic; from organ to organ only the ride. The film itself says when it is over (skip) */
  enter(topic: string, calm = false) {
    clearTimeout(timer); const organ = organFor(topic); const film: Film = now.at === 'body' ? 'short' : 'full';
    if (calm || (now.at === 'body' && organ === now.organ)) { set({ at: 'body', phase: 'here', organ, topic, film }); return; }
    set({ at: 'body', phase: 'film', organ, topic, film }); timer = setTimeout(() => set({ phase: 'here' }), lengthOf(film) * 1000 + 18_000);   // never stuck in it, whatever happens to the picture
  },
  skip() { clearTimeout(timer); if (now.phase !== 'here') set({ phase: 'here' }); },
  leave() { clearTimeout(timer); if (now.at === 'body') set({ at: 'clinic', phase: 'here' }); },
};
