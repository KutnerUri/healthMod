/** One continuous play: the meal runs faster through quiet hours and slower when something happens. */
import { MINUTES } from './sim';

/** As [meal minute, meal minutes per second on screen], with a straight change in between. */
const PACE = [[0, 4], [30, 10], [90, 18], [140, 11], [260, 11], [320, 20], [400, 34], [480, 40]] as const;

function paceAt(minute: number) {
  const i = Math.max(1, PACE.findIndex(([m]) => m >= minute));
  const [[a, from], [b, to]] = [PACE[i - 1], PACE[i]];
  return from + ((to - from) * (minute - a)) / (b - a);
}

/** When on screen each whole meal minute comes, in seconds. */
const WHEN = Array.from({ length: MINUTES }).reduce<number[]>((all, _, m) => [...all, all[m] + 1 / paceAt(m + 0.5)], [0]);
export const SECONDS = WHEN[MINUTES];
/** Then this long on screen for the day or two until it leaves, which the simulation does not follow. */
export const AFTER = 10;

export function secondAt(minute: number) {
  const t = Math.min(MINUTES, Math.max(0, minute)), m = Math.min(MINUTES - 1, Math.floor(t));
  return WHEN[m] + (WHEN[m + 1] - WHEN[m]) * (t - m);
}

export function minuteAt(second: number) {
  if (second >= SECONDS) return MINUTES;
  if (second <= 0) return 0;
  const m = WHEN.findIndex((w) => w > second) - 1;
  return m + (second - WHEN[m]) / (WHEN[m + 1] - WHEN[m]);
}

/** The time in words, to the nearest half hour. */
export function about(minute: number) {
  if (minute < 1) return 'Just eaten';
  if (minute < 45) return 'Minutes later';
  const half = Math.round(minute / 30) / 2;
  return `About ${String(half).replace('.5', '½')} ${half === 1 ? 'hour' : 'hours'} later`;
}
