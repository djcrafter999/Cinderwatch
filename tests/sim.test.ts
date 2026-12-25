import type {} from '@flagstone-engine/combat/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { near, Sim, TOBIN } from '../sim/agent.ts';
import { type Day, verdict } from '../sim/nightly.ts';
import type { Report } from '../sim/report.ts';
import { run } from '../sim/run.ts';
import { game, idOf } from './balance.ts';

/**
 * The full sim (`node sim/run.ts`) in short: every role does its job, the
 * log fills, and the same seed gives the same day.
 */

scenario(
  'a few minutes of the sim: every role plays, and the economy log fills',
  async () => {
    const r = await run({ seed: 1, bots: 26, minutes: 4 });
    expect(r.errors).toEqual([]);
    expect(r.hours.length).toBeGreaterThanOrEqual(2);
    const t = r.totals;
    // Gatherers and builders.
    expect(t.picked.timber ?? 0).toBeGreaterThan(10);
    expect(t.picked.stone ?? 0).toBeGreaterThan(5);
    // New delvers kill rats for the warden; traders and everyone sell.
    expect(t.kills.ash_rat ?? 0).toBeGreaterThan(5);
    expect(t.kills.broodmother ?? 0).toBeGreaterThan(0);
    expect(t.goldBySource.sold).toBeGreaterThan(0);
    expect(t.goldDestroyed).toBeGreaterThan(0);
    // Somebody went into the outer waste, and somebody into the Sunken Works.
    expect(t.time.outer_waste ?? 0).toBeGreaterThan(0);
    expect(t.time.sunken_works ?? 0).toBeGreaterThan(0);
    expect(Object.keys(r.roles).sort()).toEqual(['builder', 'gatherer', 'new_delver', 'raider', 'risky_gatherer', 'trader', 'veteran']);
  },
  180_000,
);

scenario(
  'the same seed plays the same day',
  async () => {
    const a = await run({ seed: 4, bots: 10, minutes: 2 });
    const b = await run({ seed: 4, bots: 10, minutes: 2 });
    expect(b.totals).toEqual(a.totals);
    expect(b.players).toEqual(a.players);
  },
  180_000,
);

scenario(
  "new delvers finish the warden's first two quests: a companion's spare heart goes to whoever still needs one",
  async () => {
    const r = await run({ seed: 1, bots: 6, minutes: 25, only: ['new_delver'] });
    expect(r.errors).toEqual([]);
    // All six are paid for both: 25 and 60 gold.
    expect(r.totals.goldBySource.quests).toBe(6 * (25 + 60));
  },
  180_000,
);

scenario('a player killed by another stays out of the outer waste for a while, longer each time', async (t) => {
  const world = await t.startGame(game, { seed: 3 });
  const sim = new Sim(world, Number.MAX_SAFE_INTEGER);
  const [alice, bob] = await world.bots('alice', 'bob');
  if (alice === undefined || bob === undefined) throw new Error('no bots');
  const { modules } = world.server;
  const killed = async () => {
    await world.command('teleport alice 28 12 0 cinderwatch:outer_waste');
    await world.command('teleport bob 29 12 0 cinderwatch:outer_waste');
    await world.advance({ ms: 1100 });
    modules.use('combat').damage(idOf(bob), idOf(alice), 1000);
    await world.advance({ ms: 5000 });
  };
  expect(sim.wary(idOf(alice))).toBe(false);
  await killed();
  expect(sim.wary(idOf(alice))).toBe(true);
  expect(sim.wary(idOf(bob))).toBe(false);
  await world.advance({ seconds: 240 });
  expect(sim.wary(idOf(alice))).toBe(false);
  await killed();
  await world.advance({ seconds: 240 });
  expect(sim.wary(idOf(alice))).toBe(true);
  await world.advance({ seconds: 240 });
  expect(sim.wary(idOf(alice))).toBe(false);
});

scenario("a crowd of shoppers never shuts anybody in at the stores' doorway", async (t) => {
  const world = await t.startGame(game, { seed: 3 });
  const bot = await world.bot('alice');
  const instance = world.server.world.instanceOf(idOf(bot));
  const start = { x: bot.self().x, y: bot.self().y };
  const key = (at: { x: number; y: number }) => `${at.x},${at.y}`;
  /** Every tile a player can walk to while others stand on the `taken` ones (which count as reached, not as a way through). */
  const reach = (taken: ReadonlySet<string>): Set<string> => {
    const seen = new Set([key(start)]);
    const queue = [start];
    for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
      if (taken.has(key(at))) continue;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const next = { x: at.x + dx, y: at.y + dy };
        if (seen.has(key(next)) || instance?.isFree(next.x, next.y, 0, idOf(bot)) !== true) continue;
        seen.add(key(next));
        queue.push(next);
      }
    }
    return seen;
  };
  const tobin = bot.find('Quartermaster Tobin');
  if (tobin === undefined) throw new Error('no Tobin');
  const crowded = reach(new Set(TOBIN.map(key)));
  expect(TOBIN.filter((p) => !near(p, tobin, 2)).map(key), 'places too far to talk').toEqual([]);
  expect(TOBIN.map(key).filter((p) => !crowded.has(p)), 'places nobody can walk to').toEqual([]);
  expect([...reach(new Set())].filter((p) => !crowded.has(p)), 'tiles the crowd shuts in').toEqual([]);
});

/** A night of made-up days: how many of them met each of two targets. */
const night = (count: number, metA: number, metB: number): Day[] =>
  Array.from({ length: count }, (_, i) => ({
    seed: 100 + i,
    report: {
      errors: [] as string[],
      targets: [
        { name: 'A', wanted: 'a', now: String(i), ok: i < metA },
        { name: 'B', wanted: 'b', now: String(i), ok: i >= count - metB },
      ],
    } as unknown as Report,
  }));

test('a night passes when every target is met on 19 of 32 days, whichever days they are', () => {
  expect(verdict(night(32, 32, 32)).ok).toBe(true);
  expect(verdict(night(32, 19, 19)).ok).toBe(true);
  expect(verdict(night(32, 18, 32)).ok).toBe(false);
  const failed = verdict(night(32, 32, 18));
  expect(failed.ok).toBe(false);
  expect(failed.text).toContain('| A | a | 32 of 32 | 19 | met |');
  expect(failed.text).toContain('| B | b | 18 of 32 | 19 | **missed** |');
  // One day alone must meet them all.
  expect(verdict(night(1, 1, 1)).ok).toBe(true);
  expect(verdict(night(1, 1, 0)).ok).toBe(false);
});

test('a night fails when a bot crashed, or a day did not finish, however good the other days are', () => {
  const crashed = night(32, 32, 32);
  crashed[3]?.report?.errors.push('loop 2: boom');
  expect(verdict(crashed).ok).toBe(false);
  expect(verdict(crashed).text).toContain('seed 103: loop 2: boom');
  const unfinished = [...night(31, 31, 31), { seed: 131, failure: 'killed' }];
  expect(verdict(unfinished).ok).toBe(false);
  expect(verdict(unfinished).text).toContain('seed 131: killed');
  expect(verdict([]).ok).toBe(false);
});
