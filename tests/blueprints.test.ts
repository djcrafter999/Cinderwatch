import { readdirSync, readFileSync } from 'node:fs';
import type {} from '@flagstone-engine/building/shared';
import { Bag, GroundItem } from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/lighting/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/trade/shared';
import type {} from '@flagstone-engine/weather/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { type Bot, game, idOf, type World } from './balance.ts';

const BRAZIER = 'cinderwatch:great_brazier_blueprint';
const LAMP = 'cinderwatch:glass_lamp_blueprint';
const FRONTIER = 'cinderwatch:frontier';
const at = { x: 20, y: 7, floor: 0 };

/** A player on the second plot (tiles 17..24 by 5..10), by day and in clear weather. */
async function settler(world: World, name: string, x: number): Promise<Bot> {
  world.server.modules.use('weather').set(null, 'cinderwatch:outpost');
  const bot = await world.bot(name);
  await world.command(`teleport ${name} ${x} 8 0 ${FRONTIER}`);
  await bot.waitFor(() => bot.mapId() === FRONTIER, { what: 'the frontier' });
  for (const item of ['stone', 'scrap']) world.server.modules.use('inventory').give(idOf(bot), `cinderwatch:${item}`, 20);
  await world.advance({ ms: 300 });
  return bot;
}

scenario('blueprints drop now and then from the hardest enemies, and no shop deals in them', async (t) => {
  const world = await t.startGame(game, { seed: 6 });
  const inventory = world.server.modules.use('inventory');
  const instance = world.instance('cinderwatch:outpost');
  if (instance === undefined) throw new Error('no outpost');
  // 300 drops of each table, away from everybody; the bounds are 4 standard deviations wide.
  for (const [table, item, chance] of [['old_stoker', BRAZIER, 0.25], ['slag_hulk', LAMP, 0.1], ['ash_stalker', LAMP, 0.1]] as const) {
    let found = 0;
    for (let i = 0; i < 300; i++) {
      for (const id of inventory.dropLoot(instance, { x: 33, y: 8, floor: 0 }, `cinderwatch:${table}`)) {
        if (instance.entities.get(id, GroundItem)?.item === item) found++;
        instance.entities.destroy(id);
      }
    }
    const spread = 4 * Math.sqrt((chance * (1 - chance)) / 300);
    expect(Math.abs(found / 300 - chance), `${table}: ${found}`).toBeLessThan(spread);
  }
  for (const file of readdirSync(`${game}/content/shops`)) {
    const shop = readFileSync(`${game}/content/shops/${file}`, 'utf8');
    expect(shop).not.toContain('blueprint');
    expect(JSON.parse(shop).buys).not.toBe('all');
  }
});

scenario('two players trade a blueprint for gold, and the buyer builds with it', async (t) => {
  const world = await t.startGame(game, { seed: 6 });
  const inventory = world.server.modules.use('inventory');
  const alice = await settler(world, 'alice', 20);
  const bob = await settler(world, 'bob', 21);
  inventory.give(idOf(alice), BRAZIER);
  inventory.addCurrency(idOf(bob), 300);
  const before = { alice: inventory.currency(idOf(alice)), bob: inventory.currency(idOf(bob)) };

  expect(await bob.intent('building:claim', {})).toEqual({ ok: true });
  const build = () => bob.intent('building:place', { buildable: 'cinderwatch:great_brazier', ...at });
  expect(await build()).toMatchObject({ ok: false, code: 'missing_items' }); // all the materials, no blueprint

  expect(await alice.intent('trade:request', { entity: idOf(bob) })).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(await bob.intent('trade:answer', { entity: idOf(alice), accept: true })).toEqual({ ok: true });
  const slot = alice.self().get(Bag)?.slots.findIndex((s) => s?.item === BRAZIER) ?? -1;
  expect(await alice.intent('trade:offer', { items: [{ slot, count: 1 }], currency: 0 })).toEqual({ ok: true });
  expect(await bob.intent('trade:offer', { items: [], currency: 250 })).toEqual({ ok: true });
  for (const step of ['trade:ready', 'trade:confirm'])
    for (const bot of [alice, bob]) {
      expect(inventory.count(idOf(bob), BRAZIER)).toBe(0); // nothing moves before both confirm
      expect(await bot.intent(step, {})).toEqual({ ok: true });
    }
  await world.advance({ ticks: 1 });
  expect([inventory.count(idOf(alice), BRAZIER), inventory.count(idOf(bob), BRAZIER)]).toEqual([0, 1]);
  expect(inventory.currency(idOf(alice))).toBe(before.alice + 250);
  expect(inventory.currency(idOf(bob))).toBe(before.bob - 250);

  // It goes into the brazier, and comes back when that is taken down.
  expect(await build()).toEqual({ ok: true });
  expect(inventory.count(idOf(bob), BRAZIER)).toBe(0);
  expect(await bob.intent('building:remove', at)).toEqual({ ok: true });
  expect(inventory.count(idOf(bob), BRAZIER)).toBe(1);
});

scenario('a great brazier keeps Shades away from farther off than a camp does', async (t) => {
  const world = await t.startGame(game, { seed: 6 });
  const npc = world.server.modules.use('npc');
  const alice = await settler(world, 'alice', 23);
  for (const item of [BRAZIER, LAMP]) world.server.modules.use('inventory').give(idOf(alice), item);
  world.server.modules.use('inventory').give(idOf(alice), 'cinderwatch:timber', 6);
  await alice.intent('building:claim', {});
  world.server.modules.use('lighting').setTime('22:00');
  const spot = { x: 24, y: 10, floor: 0 };
  // Shades come out at 25,8 (2 tiles away), 35,18 (11), and 25,28, 11,32 and 49,32 (18 or more).
  const shadesWith = async (buildable: string): Promise<number> => {
    expect(await alice.intent('building:place', { buildable: `cinderwatch:${buildable}`, ...spot })).toEqual({ ok: true });
    await world.advance({ ms: 2000 });
    const instance = world.instance(FRONTIER);
    const count = instance === undefined ? -1 : npc.list(instance).filter((e) => npc.npcOf(e) === 'cinderwatch:shade').length;
    expect(await alice.intent('building:remove', spot)).toEqual({ ok: true });
    return count;
  };
  expect(await shadesWith('great_brazier')).toBe(3);
  expect(await shadesWith('forward_camp')).toBe(4);
  expect(await shadesWith('glass_lamp')).toBe(5); // only a light
});
