import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { EntityId } from '@flagstone-engine/schema';
import { SqliteStorage } from '@flagstone-engine/server';
import { startGame } from '@flagstone-engine/testkit';
import type {} from '#nightwatch';
import { Agent, ID, Sim } from './agent.ts';
import { Ledger } from './ledger.ts';
import { builder, follow, gatherer, newDelvers, Party, raider, Roster, trader, veterans } from './roles.ts';
import { report, summary } from './report.ts';

/**
 * The full sim: 20 to 30 bots play Cinderwatch through a game day and night
 * (40 real minutes, run as fast as the machine allows) with a fixed seed,
 * and the economy log is written to data/sim/.
 *
 *   node sim/run.ts [--seed 1] [--bots 26] [--minutes 40] [--out data/sim] [--only builder,...] [--db data/sim/world.db] [--check]
 */

const game = fileURLToPath(new URL('..', import.meta.url));

/** Who plays, in the order bots are taken for a smaller run. */
type Kind = 'gatherer' | 'risky_gatherer' | 'new_delver' | 'veteran' | 'trader' | 'builder' | 'raider';
export const ROSTER: readonly Kind[] = [
  'gatherer', 'new_delver', 'new_delver', 'new_delver', 'trader', 'builder', 'veteran', 'veteran', 'veteran', 'veteran',
  'raider', 'risky_gatherer', 'gatherer', 'trader', 'builder', 'new_delver', 'new_delver', 'new_delver',
  'gatherer', 'raider', 'trader', 'risky_gatherer', 'builder', 'gatherer', 'trader', 'raider',
];

/**
 * Where each kind starts. New players start new; the others have played
 * before: a level, gear, gold and the quests behind them, given before the
 * day starts, as if they logged in with a saved character.
 */
const PROFILES: Record<Kind, { level: number; gear: string[]; gold: number; potions: number; skills?: string[]; quests?: string[] }> = {
  gatherer: { level: 1, gear: [], gold: 0, potions: 0 },
  risky_gatherer: { level: 2, gear: ['short_sword'], gold: 0, potions: 1 },
  new_delver: { level: 1, gear: [], gold: 0, potions: 1 },
  trader: { level: 3, gear: ['short_sword', 'scrap_coat'], gold: 40, potions: 2 },
  builder: { level: 2, gear: ['short_sword'], gold: 150, potions: 1 },
  raider: { level: 4, gear: ['short_sword', 'scrap_coat'], gold: 30, potions: 3, skills: ['frost_nova', 'venom_strike'] },
  veteran: { level: 5, gear: ['emberbrand', 'scrap_coat'], gold: 60, potions: 8, quests: ['warren_tails', 'feed_the_beacon'] },
};

/** Plots the builders take, by their place on the frontier. */
const PLOTS = [{ x: 17, y: 14 }, { x: 36, y: 14 }, { x: 17, y: 24 }, { x: 5, y: 14 }];

export interface RunOptions {
  seed: number;
  bots: number;
  minutes: number;
  /** Keeps the world in this database (what was built, the characters), to look at it afterwards with `flagstone dev --db`. */
  db?: string;
  /** Only these kinds play (for looking at one role). */
  only?: readonly string[];
  /** Prints a progress line every game hour. */
  verbose?: boolean;
}

export async function run(options: RunOptions) {
  const storage = options.db === undefined ? undefined : new SqliteStorage({ path: options.db });
  const world = await startGame(game, { seed: options.seed, ...(storage === undefined ? {} : { storage }) });
  const sim = new Sim(world, world.server.world.ticksFor(options.minutes * 60_000));
  const roster = new Roster();
  const mods = world.server.modules;
  const kinds = ROSTER.filter((k) => options.only === undefined || options.only.includes(k)).slice(0, options.bots);
  const agents: Agent[] = [];
  for (const [i, kind] of kinds.entries()) {
    const bot = await world.bot(`${kind.replace('_', '')}${i}`, { history: 50 });
    const profile = PROFILES[kind];
    const id = bot.self().id as EntityId;
    const stats = mods.use('stats');
    while (stats.level(id) < profile.level) stats.addXp(id, stats.xpToNext(stats.level(id)));
    for (const name of profile.skills ?? []) mods.use('skills').learn(id, ID(name));
    for (const q of profile.quests ?? []) {
      mods.use('quests').start(id, ID(q));
      for (const [item, n] of Object.entries({ rat_tail: 3, ember_shard: 3, cinder_heart: 1 })) mods.use('inventory').give(id, ID(item), n);
      mods.use('quests').complete(id, ID(q));
    }
    // Quest rewards given here (a potion, a coat) are not the day's: take them back.
    for (const item of ['potion', 'scrap_coat']) mods.use('inventory').take(id, ID(item), mods.use('inventory').count(id, ID(item)));
    mods.use('inventory').addCurrency(id, profile.gold - mods.use('inventory').currency(id));
    const agent = new Agent(sim, bot, kind, [...(profile.skills ?? []), 'firebolt']);
    for (const item of profile.gear) {
      mods.use('inventory').give(id, ID(item), 1);
      await agent.wear(item);
    }
    if (profile.potions > 0) mods.use('inventory').give(id, ID('potion'), profile.potions);
    stats.restore(id);
    agents.push(agent);
    roster.all.push(agent);
    if (kind === 'builder') roster.builders.push(agent);
  }
  // A new world's beacon, whatever the veterans' old quests did to it.
  mods.use('nightwatch').setFuel(0.6);
  const ledger = new Ledger(world, () => agents);

  const loops: Promise<void>[] = [];
  const of = (kind: Kind) => agents.filter((a) => a.role === kind);
  for (const [n, a] of of('gatherer').entries()) loops.push(gatherer(a, roster, false, n));
  for (const [n, a] of of('risky_gatherer').entries()) loops.push(gatherer(a, roster, true, n));
  for (const [n, a] of of('trader').entries()) loops.push(trader(a, roster, n));
  for (const [n, a] of of('builder').entries()) loops.push(builder(a, PLOTS[n % PLOTS.length] ?? { x: 5, y: 5 }, n));
  for (const [n, a] of of('raider').entries()) loops.push(raider(a, roster, n));
  const parties = (members: Agent[], size: number, restTo: number) => {
    const out: Party[] = [];
    for (let i = 0; i < members.length; i += size) out.push(new Party(members.slice(i, i + size), restTo));
    return out;
  };
  const parties_ = mods.use('parties');
  // In a party nobody runs off alone: they drink late and leave only when nearly dead. Veterans know
  // that one blow of the Hulk is a third of their health: they drink sooner, and rest between fights.
  for (const [kind, size, fleeAt, restTo] of [['new_delver', 3, 0.15, 0], ['veteran', 4, 0.35, 0.6]] as const)
    for (const party of parties(of(kind), size, restTo)) {
      for (const m of party.members) m.fleeAt = fleeAt;
      for (const m of party.followers) {
        parties_.invite(party.leader.id, m.id);
        parties_.answer(m.id, party.leader.id, true);
      }
      loops.push(kind === 'veteran' ? veterans(party, roster) : newDelvers(party));
      for (const m of party.followers) loops.push(follow(m, party, kind === 'veteran'));
    }

  // The clock: samples once a second until the end.
  const clock = (async () => {
    let hour = -1;
    while (!sim.over) {
      ledger.sample();
      if (options.verbose === true && ledger.hours.length - 1 !== hour) {
        hour = ledger.hours.length - 1;
        const doing = agents.map((a) => `${a.name}: ${a.doing} @${a.map} ${a.at.x},${a.at.y} hp${Math.round(a.health() * 100)}`).join("; ");
        console.log(`[${String(ledger.hours[hour]?.clock).padStart(2, '0')}:00] ${doing}`);
      }
      await world.advance({ seconds: 1 });
    }
  })();
  // A loop that throws stops only that bot; the error is in the report.
  const errors: string[] = [];
  await Promise.all([
    clock,
    ...loops.map((p, i) =>
      p.catch((e: unknown) => {
        errors.push(`loop ${i}: ${e instanceof Error ? e.message : String(e)}`);
      }),
    ),
  ]);
  const result = report(ledger, agents, options, errors);
  if (storage !== undefined) world.command('save');
  world.close();
  storage?.close();
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      seed: { type: 'string', default: '1' },
      bots: { type: 'string', default: String(ROSTER.length) },
      minutes: { type: 'string', default: '40' },
      out: { type: 'string', default: 'data/sim' },
      only: { type: 'string' },
      db: { type: 'string' },
      quiet: { type: 'boolean', default: false },
      check: { type: 'boolean', default: false },
    },
  });
  const options = {
    seed: Number(values.seed),
    bots: Number(values.bots),
    minutes: Number(values.minutes),
    verbose: !values.quiet,
    ...(values.only === undefined ? {} : { only: values.only.split(',') }),
    ...(values.db === undefined ? {} : { db: values.db }),
  };
  const started = performance.now();
  const result = await run(options);
  mkdirSync(values.out, { recursive: true });
  writeFileSync(`${values.out}/economy.json`, `${JSON.stringify(result, null, 2)}\n`);
  writeFileSync(`${values.out}/economy.md`, summary(result));
  console.log(summary(result));
  console.log(`Ran in ${((performance.now() - started) / 1000).toFixed(0)} s; wrote ${values.out}/economy.json and economy.md.`);
  // --check: a missed target or a bot that crashed fails the run (the nightly sim uses it).
  if (values.check && (result.errors.length > 0 || result.targets.some((t) => !t.ok))) process.exitCode = 1;
}
