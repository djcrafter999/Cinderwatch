import type { Report } from './report.ts';

/**
 * The economy targets agreed for M6 (issue 21): what a full sim day should
 * show. `node sim/run.ts --check` fails when one is missed, and so does the
 * nightly sim.
 */

export interface TargetResult {
  readonly name: string;
  readonly wanted: string;
  readonly now: string;
  readonly ok: boolean;
}

type Day = Omit<Report, 'targets'>;

const pct = (n: number): string => `${Math.round(n * 100)}%`;

/** Average gold earned in the day by players of these roles. */
function income(r: Day, roles: readonly string[]): number {
  let gold = 0;
  let players = 0;
  for (const role of roles) {
    const row = r.roles[role];
    if (row === undefined) continue;
    gold += row.income * row.players;
    players += row.players;
  }
  return players === 0 ? 0 : gold / players;
}

export function checkTargets(r: Day): TargetResult[] {
  const t = r.totals;
  const sink = t.goldCreated === 0 ? 0 : t.goldDestroyed / t.goldCreated;
  const hulk = Object.values(r.bosses.slag_hulk ?? {}).reduce((n, c) => n + c.won, 0);
  const share = income(r, ['gatherer', 'risky_gatherer']) / Math.max(1, income(r, ['new_delver']));
  const pvp = t.deaths.byPlayer;
  return [
    { name: 'Gold the shop and the cook take back', wanted: 'at least 60% of gold made', now: pct(sink), ok: sink >= 0.6 },
    { name: 'Slag Hulk kills by the veterans', wanted: 'at least 1 a day', now: String(hulk), ok: hulk >= 1 },
    { name: 'Gatherer income', wanted: '50% to 80% of a new delver\'s', now: pct(share), ok: share >= 0.5 && share <= 0.8 },
    { name: 'Players killed by players', wanted: '3 to 10 a day', now: String(pvp), ok: pvp >= 3 && pvp <= 10 },
  ];
}

/**
 * One day's luck moves every target, so a night plays several days and judges
 * them together: each target must be met on at least this share of the days.
 * The nightly sim plays 32 days, so 19 must meet it. Measured (seeds 1 to 64):
 * healthy, the weakest target is met on 3 days of 4; before PR 71, on fewer
 * than half (seeds 1 to 32). With one day, that day must meet all four.
 */
export const DAYS_MET = 19 / 32;

export interface NightResult {
  readonly name: string;
  readonly wanted: string;
  /** Days that met the target, and how many must. */
  readonly met: number;
  readonly needed: number;
  readonly ok: boolean;
}

/** Judges several days together. */
export function judgeNight(days: readonly Pick<Report, 'targets'>[]): NightResult[] {
  const needed = Math.ceil(days.length * DAYS_MET);
  return (days[0]?.targets ?? []).map(({ name, wanted }, i) => {
    const met = days.filter((d) => d.targets[i]?.ok === true).length;
    return { name, wanted, met, needed, ok: met >= needed };
  });
}
