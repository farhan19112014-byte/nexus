/**
 * The one icon set used across NEXUS (site + workspace): simple 24×24 line icons in currentColor, drawn for this
 * project. Icons are decorative (aria-hidden) — every control that uses one also has a visible text or an aria-label.
 */
export const ICON_PATHS = {
  chat: 'M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z',
  face: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M8.5 10h.01 M15.5 10h.01 M8 14.5q4 3.5 8 0',
  pen: 'M4 20l4-1 11-11-3-3L5 16l-1 4z M14 7l3 3',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  memory: 'M6 4h12v16l-6-4-6 4z',
  mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M6 11a6 6 0 0 0 12 0 M12 17v4',
  play: 'M8 5.5v13l10.5-6.5z',
  stop: 'M7 7h10v10H7z',
  close: 'M6 6l12 12 M18 6L6 18',
  copy: 'M9 9h10v10H9z M15 9V5H5v10h4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  more: 'M5.5 12h.01 M12 12h.01 M18.5 12h.01',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  plus: 'M12 5v14 M5 12h14',
  eye: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  retry: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3 M4 4v4.5h4.5',
  reset: 'M4 12a8 8 0 1 0 2.3-5.6L4 8.5 M4 4v4.5h4.5 M12 8v4l2.5 2',
  alarm: 'M12 7v5l3 2 M12 4.5a8 8 0 1 0 0 16 8 8 0 0 0 0-16z M4 4.5l3-2 M20 4.5l-3-2',
  timer: 'M12 8.5v4.5l2.5 1.5 M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16z M10 2h4 M12 2v3',
  download: 'M12 4v11 M7.5 10.5L12 15l4.5-4.5 M5 19.5h14',
  mute: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4z M16 9.5l5 5 M21 9.5l-5 5',
  grid: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  file: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6',
  chart: 'M4 20V4 M4 20h16 M8 16v-4 M12 16V8 M16 16v-6',
  image: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M21 15l-5-5-9 9',
  camera: 'M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z M12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  thumbUp: 'M7 10.5v9H4v-9z M7 10.5l4-7c1.6 0 2.5 1 2.2 2.6L12.6 9.5H18a2 2 0 0 1 2 2.3l-1.1 6.2a2 2 0 0 1-2 1.5H7',
  thumbDown: 'M7 13.5v-9H4v9z M7 13.5l4 7c1.6 0 2.5-1 2.2-2.6l-.6-3.4H18a2 2 0 0 0 2-2.3l-1.1-6.2a2 2 0 0 0-2-1.5H7',
  pause: 'M8 5.5v13 M16 5.5v13',
  keyboard: 'M3 7h18v10H3z M7 10.5h.01 M11 10.5h.01 M15 10.5h.01 M7 14h10',
  speaker: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4z M15.5 9a4 4 0 0 1 0 6 M18 6.5a7.5 7.5 0 0 1 0 11',
  send: 'M4 12l16-8-6 16-2.5-6.5z M11.5 13.5L20 4',
  flask: 'M9.5 3h5 M10 3v6L4.8 17.6A2.2 2.2 0 0 0 6.7 21h10.6a2.2 2.2 0 0 0 1.9-3.4L14 9V3 M7.3 14.5h9.4',
  rocket: 'M12 2.5c3.2 2.2 4.8 5.4 4.8 9.2l-1.6 4.3H8.8l-1.6-4.3c0-3.8 1.6-7 4.8-9.2z M12 8.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z M7.2 11.8L4.5 15v3.2l4.3-2.2 M16.8 11.8l2.7 3.2v3.2l-4.3-2.2 M10.5 18.5L12 21.5l1.5-3',
  crystal: 'M12 2.5l4.5 6-4.5 13-4.5-13z M7.5 8.5h9 M12 2.5v19 M7 11.5l-3.5 1.5 6 6 M17 11.5l3.5 1.5-6 6',
  snowman: 'M12 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z M12 10a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z M10.8 6h.01 M13.2 6h.01 M12 13.5h.01 M12 16.5h.01 M7 13.5l-3.5-2.5 M17 13.5l3.5-2.5',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M5.3 18.7l1.4-1.4 M17.3 6.7l1.4-1.4',
  palette: 'M12 3a9 9 0 0 0 0 18c1.4 0 2-.9 2-2 0-1.4-1.2-1.6-1.2-2.8 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z M7.5 11.5h.01 M10 7.5h.01 M15 7.5h.01',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M9.5 9.5a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.6 M12 17h.01',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9',
  expand: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  upload: 'M12 16V5 M7.5 9.5L12 5l4.5 4.5 M5 19.5h14',
  save: 'M5 4h11l3 3v13H5z M8 4v5h7V4 M8 20v-6h8v6',
  trash: 'M5 7h14 M10 7V4.5h4V7 M7 7l1 13h8l1-13 M10.5 11v5.5 M13.5 11v5.5',
  layers: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5',
  undo: 'M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5 M20 9H10a6 6 0 0 0 0 12h3',
  robot: 'M7 8h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z M12 8V5 M12 4h.01 M9.5 12.5h.01 M14.5 12.5h.01 M3 12v3 M21 12v3',
  medical: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7.5v9 M7.5 12h9',
  scales: 'M12 4v16 M8 20h8 M5 7h14 M5 7l-2.5 6a2.5 2.5 0 0 0 5 0z M19 7l-2.5 6a2.5 2.5 0 0 0 5 0z',
  code: 'M8 7l-5 5 5 5 M16 7l5 5-5 5 M13.5 5l-3 14',
  book: 'M5 4h9a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z M5 16a4 4 0 0 1 4-4h9',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z M15.5 15.5L20 20',
} as const;
export type IconName = keyof typeof ICON_PATHS;

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`icon${className ? ` ${className}` : ''}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
