import { readFileSync } from 'node:fs';
import type {} from '@flagstone-engine/combat/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/shops/shared';
import type {} from '@flagstone-engine/stats/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type {} from '@flagstone-engine/weather/shared';
import { type Bot, game, idOf, near, type World } from './balance.ts';

/** What gives what, and where it stands. */
const SPOTS = [
  { npc: 'dead_tree', name: 'Dead Tree', item: 'timber', map: 'outpost', from: [32, 15], least: 2, most: 3, respawnS: 90 },
  { npc: 'rubble', name: 'Rubble', item: 'stone', map: 'ash_warren', from: [5, 16], least: 2, most: 3, respawnS: 90 },
  { npc: 'scrap_heap', name: 'Scrap Heap', item: 'scrap', map: 'sunken_works', from: [5, 7], least: 1, most: 2, respawnS: 150 },
] as const;

interface Placed {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly props?: { readonly npc?: string };
}
/** Every spot of one kind on its map, as placed. */
const placed = (map: string, npc: string): Placed[] => {
  const file = JSON.parse(readFileSync(`${game}content/maps/${map}/entities.json`, 'utf8')) as Placed[] | { entities: Placed[] };
  return (Array.isArray(file) ? file : file.entities).filter((e) => e.props?.npc === `cinderwatch:${npc}`);
};

/** A clear day, and a player strong enough to survive whatever else lives there. */
async function sturdy(world: World, bot: Bot): Promise<void> {
  world.server.modules.use('weather').set(null, 'cinderwatch:outpost');
  const stats = world.server.modules.use('stats');
  stats.addModifier(idOf(bot), { source: 'test', target: 'health', add: 100_000 });
  stats.restore(idOf(bot));
  await world.advance({ ms: 1100 });
}

/** Attacks the spot until it gives way; returns how many seconds that took. */
async function gather(world: World, bot: Bot, id: number): Promise<number> {
  const npc = world.server.modules.use('npc');
  expect(await bot.intent('combat:target', { entity: id })).toEqual({ ok: true });
  const start = world.tick;
  await bot.waitFor(() => npc.state(id as never) === 'dead', { what: 'it to give way', timeoutTicks: world.server.world.ticksFor(60_000) });
  return (world.tick - start) / world.server.world.ticksFor(1000);
}

for (const spot of SPOTS)
  scenario(`a new player gathers ${spot.item} from a ${spot.name.toLowerCase()}, and it comes back`, async (t) => {
    const world = await t.startGame(game, { seed: 5 });
    const npc = world.server.modules.use('npc');
    const inventory = world.server.modules.use('inventory');
    const alice = await world.bot('alice');
    const id = idOf(alice);
    await sturdy(world, alice);
    const [first] = placed(spot.map, spot.npc);
    if (first === undefined) throw new Error(`no ${spot.npc}`);
    const map = `cinderwatch:${spot.map}`;
    await world.command(`teleport alice ${first.x} ${first.y + 1} 0 ${map}`);
    await alice.waitFor(() => alice.mapId() === map, { what: map });
    await world.advance({ ticks: 2 });
    const node = alice.entities().find((e) => e.name === spot.name && e.x === first.x && e.y === first.y);
    if (node === undefined) throw new Error(`${spot.name} is not in sight`);

    const seconds = await gather(world, alice, node.id);
    expect(seconds).toBeGreaterThan(5);
    expect(seconds).toBeLessThan(25);
    expect(world.server.modules.use('combat').threat(id).map((h) => h.attacker)).not.toContain(node.id); // it does not hit back

    await world.advance({ ticks: 2 });
    const drop = alice.entities().find((e) => e.components['inventory:ground'] !== undefined);
    expect(drop).toBeDefined();
    if (drop !== undefined && !near(alice.self(), drop)) await alice.moveTo(drop.x, drop.y);
    expect(await alice.intent('inventory:pickUp', { entity: drop?.id })).toEqual({ ok: true });
    const got = inventory.count(id, `cinderwatch:${spot.item}`);
    expect(got).toBeGreaterThanOrEqual(spot.least);
    expect(got).toBeLessThanOrEqual(spot.most);

    const instance = world.instance(map);
    if (instance === undefined) throw new Error(`no ${map}`);
    const standing = (): number => npc.list(instance).filter((e) => npc.npcOf(e) === `cinderwatch:${spot.npc}`).length;
    const all = placed(spot.map, spot.npc).length;
    await world.advance({ ms: (spot.respawnS - 20) * 1000 });
    expect(standing()).toBe(all - 1);
    await world.advance({ ms: 25_000 });
    expect(standing()).toBe(all);
  });

scenario('every gathering spot stands where it was placed, and can be walked up to', async (t) => {
  const world = await t.startGame(game, { seed: 5 });
  const alice = await world.bot('alice');
  await sturdy(world, alice);
  const npc = world.server.modules.use('npc');
  for (const spot of SPOTS) {
    const map = `cinderwatch:${spot.map}`;
    for (const at of placed(spot.map, spot.npc)) {
      await world.command(`teleport alice ${spot.from[0]} ${spot.from[1]} 0 ${map}`);
      await alice.waitFor(() => alice.mapId() === map, { what: map });
      await world.advance({ ticks: 2 });
      const instance = world.instance(map);
      // Whatever lives there would stand in the way.
      const nodes = new Set<string | undefined>(SPOTS.map((s) => `cinderwatch:${s.npc}`));
      if (instance !== undefined) for (const e of npc.list(instance)) if (!nodes.has(npc.npcOf(e))) npc.despawn(e);
      const beside = [[0, 1], [1, 0], [-1, 0], [0, -1]]
        .map(([dx = 0, dy = 0]) => ({ x: at.x + dx, y: at.y + dy }))
        .find((p) => instance?.isFree(p.x, p.y, 0));
      if (beside === undefined) throw new Error(`${at.id} is walled in`);
      expect(await alice.moveTo(beside.x, beside.y), `${at.id} at ${at.x},${at.y}`).toEqual({ ok: true });
      expect(alice.entities().some((e) => e.name === spot.name && e.x === at.x && e.y === at.y), at.id).toBe(true);
    }
  }
});

scenario('Tobin takes materials too, for next to nothing', async (t) => {
  const world = await t.startGame(game);
  const inventory = world.server.modules.use('inventory');
  const alice = await world.bot('alice');
  const id = idOf(alice);
  for (const item of ['timber', 'stone', 'scrap']) inventory.give(id, `cinderwatch:${item}`, 2);
  expect(await alice.moveTo(24, 16)).toEqual({ ok: true });
  expect(await alice.intent('dialogue:talk', { entity: alice.find('Quartermaster Tobin')?.id })).toEqual({ ok: true });
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true }); // "Let me see."
  for (const slot of [0, 1, 2]) expect(await alice.intent('shops:sell', { slot, count: 2 })).toEqual({ ok: true });
  expect(inventory.currency(id)).toBe(10); // 1 each for timber and stone, 3 for scrap
});
