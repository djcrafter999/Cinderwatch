import type {} from '@flagstone-engine/combat/shared';
import { OpenDialogue } from '@flagstone-engine/dialogue/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/quests/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type {} from '@flagstone-engine/shops/shared';
import type {} from '@flagstone-engine/stats/shared';
import { scenario } from '@flagstone-engine/testkit';
import type {} from '@flagstone-engine/weather/shared';
import { expect } from 'vitest';
import type {} from '#nightwatch';
import { BROODMOTHER, type Bot, fight, game, idOf, near, playFight, type World } from './balance.ts';

const TAILS = 'cinderwatch:warren_tails';
const BEACON = 'cinderwatch:feed_the_beacon';

async function talk(world: World, bot: Bot, name: string): Promise<string | undefined> {
  const npc = bot.find(name);
  if (npc === undefined) throw new Error(`${name} is not in sight`);
  expect(await bot.intent('dialogue:talk', { entity: npc.id })).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  return bot.self().get(OpenDialogue)?.text;
}

async function pickUpAll(world: World, bot: Bot): Promise<void> {
  await world.advance({ ticks: 2 });
  for (const item of bot.entities().filter((e) => e.components['inventory:ground'] !== undefined)) {
    if (!near(bot.self(), item)) await bot.moveTo(item.x, item.y);
    await bot.intent('inventory:pickUp', { entity: item.id });
  }
}

scenario('the warden pays for three tails, and then asks for beacon fuel', async (t) => {
  const world = await t.startGame(game);
  const inventory = world.server.modules.use('inventory');
  const quests = world.server.modules.use('quests');
  const alice = await world.bot('alice');
  const id = idOf(alice);
  // The beacon quest is closed until the first one is done.
  expect(quests.state(id, BEACON)).toBe('none');
  expect(await alice.moveTo(15, 7)).toEqual({ ok: true });
  expect(await talk(world, alice, 'Warden Maren')).toContain('Bring me three tails');
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true }); // "I will."
  expect(quests.state(id, TAILS)).toBe('active');
  await alice.intent('dialogue:close', {});

  inventory.give(id, 'cinderwatch:rat_tail', 3);
  expect(quests.state(id, TAILS)).toBe('ready');
  expect(await talk(world, alice, 'Warden Maren')).toContain('Good work');
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true }); // "Here you are."
  await world.advance({ ticks: 1 });
  expect(quests.state(id, TAILS)).toBe('done');
  expect(inventory.count(id, 'cinderwatch:rat_tail')).toBe(0);
  expect(inventory.currency(id)).toBe(25);
  expect(inventory.count(id, 'cinderwatch:potion')).toBe(1);

  expect(alice.self().get(OpenDialogue)?.text).toContain('The beacon is burning low');
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true }); // "The beacon will burn."
  expect(quests.state(id, BEACON)).toBe('active');
  await alice.intent('dialogue:close', {});
  inventory.give(id, 'cinderwatch:ember_shard', 3);
  expect(quests.state(id, BEACON)).toBe('active'); // the shards alone are not enough
  inventory.give(id, 'cinderwatch:cinder_heart', 1);
  expect(quests.state(id, BEACON)).toBe('ready');
  expect(await talk(world, alice, 'Warden Maren')).toContain('before it cools');
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true }); // "Feed the beacon."
  expect(quests.state(id, BEACON)).toBe('done');
  expect(inventory.count(id, 'cinderwatch:ember_shard')).toBe(0);
  expect(inventory.count(id, 'cinderwatch:cinder_heart')).toBe(0);
  expect(inventory.currency(id)).toBe(85);
  expect(inventory.count(id, 'cinderwatch:scrap_coat')).toBe(1);
});

scenario('the quartermaster buys salvage and sells supplies', async (t) => {
  const world = await t.startGame(game);
  const inventory = world.server.modules.use('inventory');
  const shops = world.server.modules.use('shops');
  const alice = await world.bot('alice');
  const id = idOf(alice);
  inventory.give(id, 'cinderwatch:ember_shard', 2);
  expect(await alice.moveTo(24, 16)).toEqual({ ok: true });
  expect(await talk(world, alice, 'Quartermaster Tobin')).toContain('Stores are thin');
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true }); // "Let me see."
  expect(await alice.intent('shops:sell', { slot: 0, count: 2 })).toEqual({ ok: true });
  expect(inventory.currency(id)).toBe(8);
  expect(await alice.intent('shops:buy', { index: 0, count: 1 })).toEqual({ ok: true });
  expect(inventory.currency(id)).toBe(0);
  expect(inventory.count(id, 'cinderwatch:potion')).toBe(1);
  // The stores buy salvage, not gear.
  expect(shops.offer('cinderwatch:quartermaster', 'cinderwatch:short_sword')).toBeUndefined();
});

scenario(
  'a new player walks into the Ash-Warren, kills an ash rat and loots its tail',
  async (t) => {
    const world = await t.startGame(game, { seed: 3 });
    const inventory = world.server.modules.use('inventory');
    const alice = await world.bot('alice');
    // Out of the east gate and down the tunnel mouth at the end of the road.
    await alice.intent('core:moveTo', { x: 35, y: 13, floor: 0 });
    await alice.waitFor(() => alice.mapId() === 'cinderwatch:ash_warren', { what: 'the Ash-Warren', timeoutTicks: 1000 });
    expect(await alice.moveTo(14, 15)).toEqual({ ok: true });
    const rat = alice.find('Ash Rat');
    if (rat === undefined) throw new Error('no rat in sight');
    expect(await fight(world, [alice], rat.id, false)).toBe(true);
    await pickUpAll(world, alice);
    expect(inventory.count(idOf(alice), 'cinderwatch:rat_tail')).toBe(1);
    // And back up again.
    await alice.intent('core:moveTo', { x: 2, y: 16, floor: 0 });
    await alice.waitFor(() => alice.mapId() === 'cinderwatch:outpost', { what: 'the outpost', timeoutTicks: 1000 });
  },
  60_000,
);

scenario(
  'a cinder rat attacks first, and always drops an ember shard',
  async (t) => {
    const world = await t.startGame(game, { seed: 3 });
    const inventory = world.server.modules.use('inventory');
    const combat = world.server.modules.use('combat');
    const alice = await world.bot('alice');
    await world.command('teleport alice 33 16 0 cinderwatch:ash_warren');
    await alice.waitFor(() => alice.mapId() === 'cinderwatch:ash_warren', { what: 'the ember gallery' });
    await alice.waitFor(() => combat.inCombat(idOf(alice)), { what: 'a cinder rat to attack', timeoutTicks: 400 });
    const attacker = alice
      .entities()
      .find((e) => e.name === 'Cinder Rat' && combat.target(e.id as EntityId) === idOf(alice));
    if (attacker === undefined) throw new Error('no cinder rat is attacking');
    expect(await fight(world, [alice], attacker.id)).toBe(true);
    await pickUpAll(world, alice);
    expect(inventory.count(idOf(alice), 'cinderwatch:ember_shard')).toBeGreaterThanOrEqual(1);
  },
  60_000,
);

scenario(
  'one of a group that kills the Broodmother takes her heart',
  async (t) => {
    const { won, world, bots } = await playFight(t, BROODMOTHER, 3, 5);
    const inventory = world.server.modules.use('inventory');
    expect(won).toBe(true);
    for (const bot of bots) await pickUpAll(world, bot);
    const hearts = bots.reduce((sum, bot) => sum + inventory.count(idOf(bot), 'cinderwatch:cinder_heart'), 0);
    expect(hearts).toBe(1);
  },
  60_000,
);

scenario(
  'the way down goes past the brood den, through the Sunken Works, to the Ember Deep, and back up',
  async (t) => {
    const world = await t.startGame(game);
    const stats = world.server.modules.use('stats');
    const alice = await world.bot('alice');
    // Tough enough to walk past everything that lives there.
    stats.addModifier(idOf(alice), { source: 'test', target: 'health', add: 100_000 });
    stats.restore(idOf(alice));
    await world.command('teleport alice 34 9 0 cinderwatch:ash_warren');
    await alice.waitFor(() => alice.mapId() === 'cinderwatch:ash_warren', { what: 'the Ash-Warren' });
    const take = async (x: number, y: number, map: string): Promise<void> => {
      await alice.intent('core:moveTo', { x, y, floor: 0 });
      await alice.waitFor(() => alice.mapId() === `cinderwatch:${map}`, { what: map, timeoutTicks: 2000 });
    };
    await take(40, 10, 'sunken_works');
    await take(39, 28, 'ember_deep');
    expect(world.server.modules.use('weather').current('cinderwatch:ember_deep')).toBe('cinderwatch:ember_haze');
    // The haze below is not a storm above: no Shades come out for it.
    world.server.modules.use('weather').set(null, 'cinderwatch:outpost');
    expect(world.server.modules.use('nightwatch').isStorm()).toBe(false);
    await take(2, 18, 'sunken_works');
    await take(2, 6, 'ash_warren');
  },
  60_000,
);
