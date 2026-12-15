import { fileURLToPath } from 'node:url';
import type {} from '@flagstone-engine/combat/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/stats/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type {} from '@flagstone-engine/weather/shared';
import type { scenario } from '@flagstone-engine/testkit';

/**
 * The balance harness: plays one fight many times with different seeds and
 * says how often the players win. Use it for every new enemy and boss, and
 * write the target next to the enemy in docs/design.md.
 */

export const game = fileURLToPath(new URL('..', import.meta.url));

export type TestContext = Parameters<Parameters<typeof scenario>[1]>[0];
export type World = Awaited<ReturnType<TestContext['startGame']>>;
export type Bot = Awaited<ReturnType<World['bot']>>;

export const idOf = (bot: Bot): EntityId => bot.self().id as EntityId;

export const near = (a: { x: number; y: number }, b: { x: number; y: number }): boolean =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;

/**
 * Every bot chases and attacks one NPC until it or all of them are dead.
 * A bot that died stays out, so nobody wins by running back from the
 * outpost. True if the NPC died.
 */
export async function fight(world: World, bots: readonly Bot[], target: number, firebolt = true): Promise<boolean> {
  const npc = world.server.modules.use('npc');
  const combat = world.server.modules.use('combat');
  const map = bots[0]?.mapId();
  const out = new Set<Bot>();
  for (let i = 0; i < 480 && npc.state(target as EntityId) !== 'dead'; i++) {
    for (const bot of bots) if (combat.isDead(idOf(bot)) || bot.mapId() !== map) out.add(bot);
    const alive = bots.filter((bot) => !out.has(bot));
    if (alive.length === 0) return false;
    for (const bot of alive) {
      const seen = bot.see(target);
      if (seen === undefined) continue;
      await bot.intent('combat:target', { entity: target });
      if (!near(bot.self(), seen)) await bot.intent('core:moveTo', { x: seen.x, y: seen.y, floor: 0 });
      if (firebolt) await bot.intent('skills:use', { skill: 'cinderwatch:firebolt', entity: target });
    }
    await world.advance({ ms: 250 });
  }
  return npc.state(target as EntityId) === 'dead';
}

export interface FightPlan {
  /** Shown name of the NPC to kill; it must be in sight of the first tile. */
  readonly enemy: string;
  readonly map: string;
  /** Spawns the enemy here first, for one that is not always on the map: content name, x, y. */
  readonly spawn?: readonly [npc: string, x: number, y: number];
  /** Where the players start, one tile each. */
  readonly at: readonly (readonly [x: number, y: number])[];
  /** Level of every player; 1 if not given. */
  readonly level?: number;
  /** Item names (`short_sword`) every player wears. */
  readonly gear?: readonly string[];
}

/** Starts a world and sends `players` new characters at the enemy. */
export async function playFight(
  t: TestContext,
  plan: FightPlan,
  players: number,
  seed: number,
): Promise<{ won: boolean; world: World; bots: Bot[] }> {
  const world = await t.startGame(game, { seed });
  // A clear day, so no shadow creature joins a fight that is not about it.
  world.server.modules.use('weather').set(null, 'cinderwatch:outpost');
  // The odd wait starts every fight at another point of the enemy's rhythm: with
  // one fixed start, a tick's difference can swing the win rate by 20 points.
  await world.advance({ ms: 1100 + ((seed * 137) % 1500) });
  const inventory = world.server.modules.use('inventory');
  const bots: Bot[] = [];
  for (let i = 0; i < players; i++) {
    const bot = await world.bot(`delver${i}`);
    // A new character's bag is empty, so each piece lands in slot 0 and is worn from there.
    for (const name of plan.gear ?? []) {
      const item = `cinderwatch:${name}`;
      const slot = inventory.item(item)?.slot;
      if (slot === undefined) throw new Error(`${item} cannot be worn`);
      inventory.give(idOf(bot), item, 1);
      const worn = await bot.intent('inventory:move', { from: { bag: 0 }, to: { equip: slot } });
      if (!worn.ok) throw new Error(`could not wear ${item}`);
    }
    const stats = world.server.modules.use('stats');
    while (stats.level(idOf(bot)) < (plan.level ?? 1)) stats.addXp(idOf(bot), stats.xpToNext(stats.level(idOf(bot))));
    stats.restore(idOf(bot));
    bots.push(bot);
  }
  for (const [i, bot] of bots.entries()) {
    const [x, y] = plan.at[i % plan.at.length] ?? [0, 0];
    await world.command(`teleport delver${i} ${x} ${y} 0 ${plan.map}`);
    await bot.waitFor(() => bot.mapId() === plan.map, { what: plan.map });
  }
  if (plan.spawn !== undefined) {
    const [npc, x, y] = plan.spawn;
    await world.command(`npc:spawn cinderwatch:${npc} ${x} ${y} 0 ${plan.map}`);
    await world.advance({ ticks: 2 });
  }
  const enemy = bots[0]?.find(plan.enemy);
  if (enemy === undefined) throw new Error(`${plan.enemy} is not in sight`);
  return { won: await fight(world, bots, enemy.id), world, bots };
}

/** The share of `runs` fights (seeds 1, 2, ...) the players win, 0..1. */
export async function winRate(t: TestContext, plan: FightPlan, players: number, runs: number): Promise<number> {
  let wins = 0;
  for (let seed = 1; seed <= runs; seed++) if ((await playFight(t, plan, players, seed)).won) wins++;
  return wins / runs;
}

export const BROODMOTHER: FightPlan = {
  enemy: 'Broodmother',
  map: 'cinderwatch:ash_warren',
  at: [[33, 8], [34, 8], [35, 8], [34, 7], [33, 7]],
};
