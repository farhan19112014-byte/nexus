/** The Class 10 Science papers NEXUS counts down to. Both boards published these date sheets in Nov / Dec 2026; a date that has passed is not shown. */
export const EXAMS = { cbse: { name: 'CBSE', day: '2027-02-22' }, bihar: { name: 'Bihar Board', day: '2027-02-23' } } as const;
export type Board = keyof typeof EXAMS;
export const isBoard = (x: unknown): x is Board => x === 'cbse' || x === 'bihar';
/** whole days from today to the paper, on the student's own calendar; null once it is over */
export function daysLeft(board: Board, now = new Date()): number | null {
  const [y, m, d] = EXAMS[board].day.split('-').map(Number); const n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000); return n < 0 ? null : n;
}
