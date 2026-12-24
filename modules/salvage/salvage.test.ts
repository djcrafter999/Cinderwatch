import { fileURLToPath } from 'node:url';
import type {} from '@flagstone-engine/combat/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type {} from './shared.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));
const WARREN = 'cinderwatch:ash_warren';

scenario('dying drops half of each kind of salvage, never gear, and wakes you at the outpost', async (t) => {
  const world = await t.startGame(game);
  const inventory = world.server.modules.use('inventory');
  const combat = world.server.modules.use('combat');
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const id = alice.self().id as EntityId;
  inventory.give(id, 'cinderwatch:scrap_coat', 1);
  await alice.intent('inventory:move', { from: { bag: 0 }, to: { equip: 'chest' } });
  inventory.give(id, 'cinderwatch:ember_shard', 5);
  inventory.give(id, 'cinderwatch:cinder_heart', 1);
  inventory.give(id, 'cinderwatch:potion', 4);
  inventory.give(id, 'cinderwatch:short_sword', 2);
  inventory.addCurrency(id, 50);
  await world.command(`teleport alice 4 16 0 ${WARREN}`);
  await world.command(`teleport bob 5 16 0 ${WARREN}`);
  await alice.waitFor(() => alice.mapId() === WARREN, { what: 'the Warren' });
  await bob.waitFor(() => bob.mapId() === WARREN && bob.find('alice') !== undefined, { what: 'alice' });

  combat.damage(null, id, 9999);
  await world.advance({ ticks: 2 });
  expect(inventory.count(id, 'cinderwatch:ember_shard')).toBe(3); // 2 of 5 dropped
  expect(inventory.count(id, 'cinderwatch:cinder_heart')).toBe(1); // a single piece is safe
  expect(inventory.count(id, 'cinderwatch:potion')).toBe(4);
  expect(inventory.count(id, 'cinderwatch:short_sword')).toBe(2);
  expect(inventory.equipped(id).chest).toBe('cinderwatch:scrap_coat');
  expect(inventory.currency(id)).toBe(50);

  // Only its owner may take it at first, then anyone.
  const ground = bob.entities().filter((e) => e.components['inventory:ground'] !== undefined);
  expect(ground).toHaveLength(1);
  const entity = ground[0]?.id;
  expect(await bob.intent('inventory:pickUp', { entity })).toMatchObject({ ok: false, code: 'not_yours' });
  await alice.waitFor(() => alice.mapId() === 'cinderwatch:outpost', { what: 'the outpost', timeoutTicks: 200 });
  expect(alice.self()).toMatchObject({ x: 9, y: 13 });
  await world.advance({ ms: 30_000 });
  expect(await bob.intent('inventory:pickUp', { entity })).toEqual({ ok: true });
  expect(inventory.count(bob.self().id as EntityId, 'cinderwatch:ember_shard')).toBe(2);
});

scenario('in the outer waste the killer may take the drop at once; below ground they may not', async (t) => {
  const world = await t.startGame(game);
  const inventory = world.server.modules.use('inventory');
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const [a, b] = [alice.self().id as EntityId, bob.self().id as EntityId];
  for (const [map, code] of [['cinderwatch:outer_waste', undefined], [WARREN, 'not_yours']] as const) {
    inventory.give(a, 'cinderwatch:star_iron', 4 - inventory.count(a, 'cinderwatch:star_iron'));
    const y = map === WARREN ? 16 : 12;
    await world.command(`teleport alice 6 ${y} 0 ${map}`);
    await world.command(`teleport bob 7 ${y} 0 ${map}`);
    await bob.waitFor(() => bob.mapId() === map && bob.find('alice') !== undefined, { what: 'alice' });
    world.server.modules.use('combat').damage(b, a, 9999);
    await world.advance({ ticks: 2 });
    const drop = bob.entities().find((e) => e.components['inventory:ground'] !== undefined);
    expect(await bob.intent('inventory:pickUp', { entity: drop?.id })).toMatchObject(code === undefined ? { ok: true } : { ok: false, code });
    await world.advance({ ms: 4000 });
  }
  expect(inventory.count(b, 'cinderwatch:star_iron')).toBe(2);
});
