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
  inventory.give(id, 'cinderwatch:ember_shard', 6);
  expect(await alice.moveTo(24, 16)).toEqual({ ok: true });
  expect(await talk(world, alice, 'Quartermaster Tobin')).toContain('Stores are thin');
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true }); // "Let me see."
  // Tobin pays 30% of value, rounded down: 2 gold a shard. A potion is 12.
  expect(await alice.intent('shops:sell', { slot: 0, count: 6 })).toEqual({ ok: true });
  expect(inventory.currency(id)).toBe(12);
  expect(await alice.intent('shops:buy', { index: 0, count: 1 })).toEqual({ ok: true });
  expect(inventory.currency(id)).toBe(0);
  expect(inventory.count(id, 'cinderwatch:potion')).toBe(1);
  // The stores buy salvage, not gear.
  expect(shops.offer('cinderwatch:quartermaster', 'cinderwatch:short_sword')).toBeUndefined();
});

scenario('a player standing in the east gate does not block the way out', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  // The gate is three tiles wide (29,12 to 29,14); Bob stands in the middle.
  expect(await bob.moveTo(29, 13)).toEqual({ ok: true });
  expect(await alice.moveTo(33, 13)).toEqual({ ok: true });
  expect([bob.self().x, bob.self().y]).toEqual([29, 13]);
  expect([alice.self().x, alice.self().y]).toEqual([33, 13]);
}, 30_000);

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
    expect(await fight(world, [alice], rat.id, [])).toBe(true);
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
    const npc = world.server.modules.use('npc');
    const combat = world.server.modules.use('combat');
    const alice = await world.bot('alice');
    // Tough enough to walk past everything that lives there.
    stats.addModifier(idOf(alice), { source: 'test', target: 'health', add: 100_000 });
    stats.restore(idOf(alice));
    await world.command('teleport alice 34 9 0 cinderwatch:ash_warren');
    await alice.waitFor(() => alice.mapId() === 'cinderwatch:ash_warren', { what: 'the Ash-Warren' });
    const take = async (x: number, y: number, map: string): Promise<void> => {
      for (let i = 0; i < 200 && alice.mapId() !== `cinderwatch:${map}`; i++) {
        // Enemies block a narrow passage, so whatever stands next to her dies.
        for (const e of alice.entities())
          if (near(alice.self(), e) && npc.state(e.id as EntityId) !== undefined) combat.damage(idOf(alice), e.id as EntityId, 99_999);
        await alice.intent('core:moveTo', { x, y, floor: 0 });
        await world.advance({ ms: 500 });
      }
      expect(alice.mapId()).toBe(`cinderwatch:${map}`);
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

scenario(
  'the First Ember: down through both floors, one Hulk for the whole group, and the beacon burns full',
  async (t) => {
    const QUEST = 'cinderwatch:first_ember';
    const world = await t.startGame(game, { seed: 2 });
    const quests = world.server.modules.use('quests');
    const inventory = world.server.modules.use('inventory');
    const combat = world.server.modules.use('combat');
    const watch = world.server.modules.use('nightwatch');
    const bots = [await world.bot('alice'), await world.bot('bob'), await world.bot('carol')];
    const [alice, bob, carol] = bots as [Bot, Bot, Bot];
    // Closed until the beacon has been fed.
    expect(quests.canStart(idOf(alice), QUEST)).not.toMatchObject({ ok: true });
    for (const bot of [alice, bob]) {
      for (const before of [TAILS, BEACON]) {
        quests.start(idOf(bot), before);
        inventory.give(idOf(bot), 'cinderwatch:rat_tail', 3);
        inventory.give(idOf(bot), 'cinderwatch:ember_shard', 3);
        inventory.give(idOf(bot), 'cinderwatch:cinder_heart', 1);
        quests.complete(idOf(bot), before);
      }
      expect(quests.state(idOf(bot), BEACON)).toBe('done');
    }
    expect(await alice.moveTo(15, 7)).toEqual({ ok: true });
    expect(await talk(world, alice, 'Warden Maren')).toContain('Look at it burn');
    await alice.intent('dialogue:choose', { choice: 0 }); // "What else is down there?"
    await world.advance({ ticks: 1 });
    expect(alice.self().get(OpenDialogue)?.text).toContain('the First Ember');
    await alice.intent('dialogue:choose', { choice: 0 }); // "I will bring it up."
    expect(quests.state(idOf(alice), QUEST)).toBe('active');
    await alice.intent('dialogue:close', {});
    quests.start(idOf(bob), QUEST);

    // Carol helps, but is not on the quest.
    for (const [x, y, map] of [[4, 6, 'sunken_works'], [4, 18, 'ember_deep'], [39, 16, 'ember_deep']] as const) {
      for (const name of ['alice', 'bob', 'carol']) await world.command(`teleport ${name} ${x} ${y} 0 cinderwatch:${map}`);
      for (const bot of bots) await bot.waitFor(() => bot.mapId() === `cinderwatch:${map}`, { what: map });
      await world.advance({ ms: 1000 });
    }
    const hulk = alice.find('Slag Hulk')?.id as EntityId;
    for (const bot of bots) combat.damage(idOf(bot), hulk, 5);
    combat.damage(idOf(carol), hulk, 9999);
    await world.advance({ ticks: 2 });
    expect(bots.map((bot) => inventory.count(idOf(bot), 'cinderwatch:first_ember'))).toEqual([1, 1, 0]);
    expect(quests.state(idOf(alice), QUEST)).toBe('ready');

    watch.setFuel(0.2);
    await world.command('teleport alice 15 7 0 cinderwatch:outpost');
    await alice.waitFor(() => alice.mapId() === 'cinderwatch:outpost', { what: 'the outpost' });
    expect(await talk(world, alice, 'Warden Maren')).toContain('That light');
    await alice.intent('dialogue:choose', { choice: 0 }); // "Put it on the beacon."
    expect(quests.state(idOf(alice), QUEST)).toBe('done');
    expect(inventory.count(idOf(alice), 'cinderwatch:first_ember')).toBe(0);
    expect(inventory.count(idOf(alice), 'cinderwatch:emberbrand')).toBe(1);
    expect(watch.fuel()).toBeGreaterThan(0.99);
  },
  60_000,
);

scenario('a full bag does not lose the First Ember: it waits on the ground for its owner', async (t) => {
  const world = await t.startGame(game);
  const inventory = world.server.modules.use('inventory');
  const quests = world.server.modules.use('quests');
  const alice = await world.bot('alice');
  const id = idOf(alice);
  for (const before of [TAILS, BEACON]) {
    quests.start(id, before);
    inventory.give(id, 'cinderwatch:rat_tail', 3);
    inventory.give(id, 'cinderwatch:ember_shard', 3);
    inventory.give(id, 'cinderwatch:cinder_heart', 1);
    quests.complete(id, before);
  }
  quests.start(id, 'cinderwatch:first_ember');
  inventory.give(id, 'cinderwatch:short_sword', 40);
  await world.command('teleport alice 39 16 0 cinderwatch:ember_deep');
  await alice.waitFor(() => alice.find('Slag Hulk') !== undefined, { what: 'the Slag Hulk' });
  world.server.modules.use('combat').damage(id, alice.find('Slag Hulk')?.id as EntityId, 9999);
  await world.advance({ ticks: 2 });
  expect(inventory.count(id, 'cinderwatch:first_ember')).toBe(0);
  expect(alice.entities().some((e) => e.name === 'The First Ember')).toBe(true);
});

scenario('a player who stands in one tunnel to the brood den does not shut everyone else out', async (t) => {
  const world = await t.startGame(game, { seed: 1 });
  const [alice, bob] = await world.bots('alice', 'bob');
  if (alice === undefined || bob === undefined) throw new Error('no bots');
  const warren = 'cinderwatch:ash_warren';
  await world.command(`teleport alice 34 10 0 ${warren}`);
  await world.command(`teleport bob 34 13 0 ${warren}`);
  await bob.waitFor(() => bob.mapId() === warren, { what: 'the Warren' });
  await world.advance({ ms: 300 });
  await bob.intent('core:moveTo', { x: 36, y: 8, floor: 0 });
  await bob.waitFor(() => bob.self().y === 8, { what: 'the den', timeoutTicks: 200 });
  expect(alice.self()).toMatchObject({ x: 34, y: 10 });
});
