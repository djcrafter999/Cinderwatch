import type { Agent } from './agent.ts';
import type { Hour, Ledger } from './ledger.ts';
import { checkTargets, type TargetResult } from './targets.ts';

/** The sim's result: per game hour, totals, the bosses, and where each role ended. */

export interface Report {
  options: { seed: number; bots: number; minutes: number };
  hours: Hour[];
  totals: {
    goldCreated: number;
    goldDestroyed: number;
    goldTraded: number;
    /** Where it went: Tobin's shop and the cook's meals. */
    goldBySink: { shop: number; meals: number };
    goldBySource: { loot: number; sold: number; quests: number };
    picked: Record<string, number>;
    sold: Record<string, number>;
    bought: Record<string, number>;
    used: Record<string, number>;
    built: Record<string, number>;
    kills: Record<string, number>;
    deaths: { byNpc: number; byPlayer: number };
    time: Record<string, number>;
  };
  bosses: Record<string, Record<number, { won: number; fought: number }>>;
  roles: Record<string, { players: number; gold: number; income: number; level: number; potions: number }>;
  targets: TargetResult[];
  players: { name: string; role: string; level: number; gold: number; doing: string }[];
  errors: string[];
}

const sum = (target: Record<string, number>, from: Record<string, number>): void => {
  for (const [k, v] of Object.entries(from)) target[k] = (target[k] ?? 0) + v;
};

export function report(ledger: Ledger, agents: readonly Agent[], options: Report['options'], errors: string[]): Report {
  const totals: Report['totals'] = {
    goldCreated: 0,
    goldDestroyed: 0,
    goldTraded: 0,
    goldBySink: { shop: 0, meals: 0 },
    goldBySource: { loot: 0, sold: 0, quests: 0 },
    picked: {},
    sold: {},
    bought: {},
    used: {},
    built: {},
    kills: {},
    deaths: { byNpc: 0, byPlayer: 0 },
    time: {},
  };
  ledger.settle();
  for (const h of ledger.hours) {
    totals.goldBySource.loot += h.gold.loot;
    totals.goldBySource.sold += h.gold.sold;
    totals.goldBySource.quests += h.gold.quests;
    totals.goldBySink.shop += h.gold.bought;
    totals.goldBySink.meals += h.gold.meals;
    totals.goldDestroyed += h.gold.bought + h.gold.meals;
    totals.goldTraded += h.gold.traded;
    for (const k of ['picked', 'sold', 'bought', 'used', 'built', 'kills', 'time'] as const) sum(totals[k], h[k]);
    totals.deaths.byNpc += h.deaths.byNpc;
    totals.deaths.byPlayer += h.deaths.byPlayer;
  }
  totals.goldCreated = totals.goldBySource.loot + totals.goldBySource.sold + totals.goldBySource.quests;
  const roles: Report['roles'] = {};
  for (const a of agents) {
    const r = (roles[a.role] ??= { players: 0, gold: 0, income: 0, level: 0, potions: 0 });
    r.income += ledger.income.get(a.id) ?? 0;
    r.players++;
    r.gold += a.gold();
    r.level += a.level();
    r.potions += a.count('potion');
  }
  for (const r of Object.values(roles)) {
    r.gold = Math.round(r.gold / r.players);
    r.income = Math.round(r.income / r.players);
    r.level = Math.round((r.level / r.players) * 10) / 10;
    r.potions = Math.round((r.potions / r.players) * 10) / 10;
  }
  const result = {
    options: { seed: options.seed, bots: options.bots, minutes: options.minutes },
    hours: ledger.hours,
    totals,
    bosses: ledger.bossRates(),
    roles,
    players: agents.map((a) => ({ name: a.name, role: a.role, level: a.level(), gold: a.gold(), doing: a.doing })),
    errors,
    targets: [] as TargetResult[],
  };
  result.targets = checkTargets(result);
  return result;
}

const list = (map: Record<string, number>): string =>
  Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
    .join(', ') || 'none';

/** The report as Markdown: the totals first, then hour by hour. */
export function summary(r: Report): string {
  const t = r.totals;
  const time = Object.values(t.time).reduce((a, b) => a + b, 0) || 1;
  const lines = [
    `# Sim: ${r.options.bots} bots, ${r.options.minutes} minutes, seed ${r.options.seed}`,
    '',
    `Gold created ${t.goldCreated} (loot ${t.goldBySource.loot}, sales ${t.goldBySource.sold}, quests ${t.goldBySource.quests}); destroyed ${t.goldDestroyed} (shop ${t.goldBySink.shop}, meals ${t.goldBySink.meals}); ${t.goldTraded} moved between players.`,
    `Deaths: ${t.deaths.byNpc} to enemies, ${t.deaths.byPlayer} to players.`,
    '',
    `- Kills: ${list(t.kills)}`,
    `- Picked up: ${list(t.picked)}`,
    `- Sold: ${list(t.sold)}`,
    `- Bought: ${list(t.bought)}`,
    `- Used: ${list(t.used)}`,
    `- Built: ${list(t.built)}`,
    `- Time per map: ${Object.entries(t.time)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k} ${Math.round((v / time) * 100)}%`)
      .join(', ')}`,
    '',
    '## Targets',
    '',
    '| Target | Wanted | Now | |',
    '|--------|--------|-----|---|',
    ...r.targets.map((t) => `| ${t.name} | ${t.wanted} | ${t.now} | ${t.ok ? 'met' : 'missed'} |`),
    '',
    '## Bosses',
    '',
    '| Boss | Players | Won | Fought |',
    '|------|---------|-----|--------|',
    ...Object.entries(r.bosses).flatMap(([boss, row]) =>
      Object.entries(row).map(([n, c]) => `| ${boss} | ${n} | ${c.won} | ${c.fought} |`),
    ),
    '',
    '## Roles at the end',
    '',
    '| Role | Players | Gold earned (avg) | Gold at the end (avg) | Level (avg) | Potions (avg) |',
    '|------|---------|-------------------|-----------------------|-------------|---------------|',
    ...Object.entries(r.roles).map(([k, v]) => `| ${k} | ${v.players} | ${v.income} | ${v.gold} | ${v.level} | ${v.potions} |`),
    '',
    '## By game hour',
    '',
    '| Hour | Sky | Gold in | Gold out | Kills | Deaths | Built | Beacon |',
    '|------|-----|---------|----------|-------|--------|-------|--------|',
    ...r.hours.map((h) => {
      const sky = `${h.night ? 'night' : 'day'}${h.storm ? ', storm' : ''}`;
      const kills = Object.values(h.kills).reduce((a, b) => a + b, 0);
      const built = Object.values(h.built).reduce((a, b) => a + b, 0);
      return `| ${String(h.clock).padStart(2, '0')}:00 | ${sky} | ${h.gold.loot + h.gold.sold + h.gold.quests} | ${h.gold.bought + h.gold.meals} | ${kills} | ${h.deaths.byNpc + h.deaths.byPlayer} | ${built} | ${Math.round(h.beacon * 100)}% |`;
    }),
    '',
  ];
  if (r.errors.length > 0) lines.push('## Errors', '', ...r.errors.map((e) => `- ${e}`), '');
  return lines.join('\n');
}
