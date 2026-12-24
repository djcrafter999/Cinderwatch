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
