import { fileURLToPath } from 'node:url';
import { OpenDialogue } from '@flagstone-engine/dialogue/shared';
import type {} from '@flagstone-engine/inventory/shared';
import { LightSource } from '@flagstone-engine/lighting/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/quests/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario } from '@flagstone-engine/testkit';
import type {} from '@flagstone-engine/weather/shared';
import { expect } from 'vitest';
import type {} from './shared.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));
const MINUTE = 60_000;
const SHARD = 'cinderwatch:ember_shard';
const HEART = 'cinderwatch:cinder_heart';

scenario(
  'a full beacon burns for 80 minutes, but only while somebody is online',
  async (t) => {
    const world = await t.startGame(game);
    const watch = world.server.modules.use('nightwatch');
    expect(watch.fuel()).toBeCloseTo(0.6);
    watch.setFuel(1);
    await world.advance({ ms: 10 * MINUTE });
    expect(watch.fuel()).toBe(1); // nobody is there
    const alice = await world.bot('alice');
    await world.advance({ ms: 40 * MINUTE });
    expect(watch.fuel()).toBeCloseTo(0.5, 2);
    expect(JSON.stringify(alice.heard())).not.toContain('burning low');
    await world.advance({ ms: 15 * MINUTE });
    expect(JSON.stringify(alice.heard())).toContain('burning low');
    await world.advance({ ms: 30 * MINUTE });
    expect(watch.fuel()).toBe(0);
  },
  240_000,
);

scenario('the fuel sets how far the beacon lights, and players see it', async (t) => {
  const world = await t.startGame(game);
  const watch = world.server.modules.use('nightwatch');
  const alice = await world.bot('alice');
  for (const [fuel, radius] of [[1, 14], [0.5, 9.5], [0, 5]] as const) {
    watch.setFuel(fuel);
    await world.advance({ ms: 1100 });
    expect(watch.beaconRadius()).toBe(radius);
    expect(alice.find('The Beacon')?.get(LightSource)?.radius).toBe(radius);
  }
});

scenario('players feed the beacon by talking to it, and it takes no more than it needs', async (t) => {
  const world = await t.startGame(game);
  const watch = world.server.modules.use('nightwatch');
  const inventory = world.server.modules.use('inventory');
  const alice = await world.bot('alice');
  const id = alice.self().id as EntityId;
  const beacon = alice.find('The Beacon');
  if (beacon === undefined) throw new Error('the beacon is not in sight');
  expect(await alice.moveTo(13, 13)).toEqual({ ok: true });
  const talk = async (): Promise<string | undefined> => {
    expect(await alice.intent('dialogue:talk', { entity: beacon.id })).toEqual({ ok: true });
    await world.advance({ ticks: 1 });
    return alice.self().get(OpenDialogue)?.text;
  };

  watch.setFuel(0);
  inventory.give(id, SHARD, 6);
  inventory.give(id, HEART, 1);
  expect(await talk()).toContain('Only a red glow');
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true }); // one shard
  expect(inventory.count(id, SHARD)).toBe(5);
  expect(watch.fuel()).toBeCloseTo(0.05, 2);
  await world.advance({ ticks: 1 });
  expect(JSON.stringify(alice.heard())).toContain('The beacon flares up. It is 5% full.');
  await world.advance({ ticks: 1 });
  expect(alice.self().get(OpenDialogue)?.text).toContain('The beacon is low');
  expect(await alice.intent('dialogue:choose', { choice: 2 })).toEqual({ ok: true }); // the heart
  expect(inventory.count(id, HEART)).toBe(0);
  expect(watch.fuel()).toBeCloseTo(0.45, 2);

  watch.setFuel(0.92);
  await alice.intent('dialogue:close', {});
  expect(await talk()).toContain('burns steadily');
  expect(await alice.intent('dialogue:choose', { choice: 1 })).toEqual({ ok: true }); // five, but two fill it
  expect(inventory.count(id, SHARD)).toBe(3);
  expect(watch.fuel()).toBeCloseTo(1, 2);
});

scenario('shades come inside the walls only when the beacon is low, and feeding it drives them out', async (t) => {
  const world = await t.startGame(game);
  const modules = world.server.modules;
  const watch = modules.use('nightwatch');
  // Only the outpost's: the frontier has its own, and the beacon does not reach it.
  const outside = () => watch.shadows().filter((id) => world.server.world.instanceOf(id)?.mapId === 'cinderwatch:outpost');
  modules.use('lighting').setTime('22:00');
  modules.use('weather').set(null, 'cinderwatch:outpost');
  for (const [fuel, shades] of [[0.5, 4], [0.32, 5], [0.2, 6], [1, 4]] as const) {
    watch.setFuel(fuel);
    await world.advance({ ms: 2000 });
    expect(outside().length).toBe(shades);
  }
  // By day a low beacon is only dark.
  watch.setFuel(0);
  modules.use('lighting').setTime('12:00');
  await world.advance({ ms: 2000 });
  expect(outside().length).toBe(0);
});

scenario('finishing Feed the Beacon puts its fuel on the fire', async (t) => {
  const world = await t.startGame(game);
  const watch = world.server.modules.use('nightwatch');
  const inventory = world.server.modules.use('inventory');
  const quests = world.server.modules.use('quests');
  const alice = await world.bot('alice');
  const id = alice.self().id as EntityId;
  for (const [quest, items] of [
    ['cinderwatch:warren_tails', [['cinderwatch:rat_tail', 3]]],
    ['cinderwatch:feed_the_beacon', [[SHARD, 3], [HEART, 1]]],
  ] as const) {
    quests.start(id, quest);
    for (const [item, count] of items) inventory.give(id, item, count);
    watch.setFuel(0.2);
    quests.complete(id, quest);
  }
  expect(watch.fuel()).toBeCloseTo(0.75, 2);
});

scenario('a restart keeps the fuel', async (t) => {
  const world = await t.startGame(game);
  world.server.modules.use('nightwatch').setFuel(0.42);
  world.restart();
  expect(world.server.modules.use('nightwatch').fuel()).toBeCloseTo(0.42, 2);
});
