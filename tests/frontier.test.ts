import type {} from '@flagstone-engine/building/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/lighting/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/weather/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type {} from '#nightwatch';
import { type Bot, game, idOf, type TestContext, type World } from './balance.ts';

const FRONTIER = 'cinderwatch:frontier';
const OUTPOST = 'cinderwatch:outpost';
const MATERIALS = { timber: 40, stone: 40, scrap: 10 };
const at = (x: number, y: number) => ({ x, y, floor: 0 });

const goTo = async (world: World, name: string, bot: Bot, x: number, y: number): Promise<void> => {
  await world.command(`teleport ${name} ${x} ${y} 0 ${FRONTIER}`);
  await bot.waitFor(() => bot.mapId() === FRONTIER && bot.self().x === x && bot.self().y === y, { what: 'the frontier' });
  await world.advance({ ms: 300 });
};
const stock = (world: World, bot: Bot): void => {
  for (const [item, count] of Object.entries(MATERIALS)) world.server.modules.use('inventory').give(idOf(bot), `cinderwatch:${item}`, count);
};
const build = (bot: Bot, what: string, x: number, y: number) => bot.intent('building:place', { buildable: `cinderwatch:${what}`, ...at(x, y) });

/** Alice in the middle of the first plot (tiles 5..12 by 5..10), with materials. */
async function onThePlot(t: TestContext) {
  const world = await t.startGame(game, { seed: 2 });
  world.server.modules.use('weather').set(null, OUTPOST);
  const alice = await world.bot('alice');
  stock(world, alice);
  await goTo(world, 'alice', alice, 8, 8);
  return { world, alice, inventory: world.server.modules.use('inventory') };
}

scenario('a trail leads from the waste to the frontier and back', async (t) => {
  const world = await t.startGame(game, { seed: 2 });
  world.server.modules.use('weather').set(null, OUTPOST);
  const alice = await world.bot('alice');
  await world.advance({ ms: 1100 });
  await alice.intent('core:moveTo', { x: 33, y: 25, floor: 0 });
  await alice.waitFor(() => alice.mapId() === FRONTIER, { what: 'the frontier', timeoutTicks: 1200 });
  await alice.intent('core:moveTo', { x: 30, y: 0, floor: 0 });
  await alice.waitFor(() => alice.mapId() === OUTPOST, { what: 'the outpost' });
});

scenario('players build only on a plot that is theirs', async (t) => {
  const { world, alice, inventory } = await onThePlot(t);
  expect(await build(alice, 'wall', 9, 8)).toMatchObject({ ok: false, code: 'needs_plot' }); // nobody has claimed it
  expect(await alice.intent('building:claim', {})).toEqual({ ok: true });
  expect(await build(alice, 'wall', 9, 8)).toEqual({ ok: true });
  expect(inventory.count(idOf(alice), 'cinderwatch:stone')).toBe(MATERIALS.stone - 3);
  expect(await build(alice, 'wall', 8, 12)).toMatchObject({ ok: false, code: 'needs_plot' }); // the trail

  // One plot each, and nobody builds on somebody else's until they are let in.
  const bob = await world.bot('bob');
  stock(world, bob);
  await goTo(world, 'bob', bob, 7, 7);
  expect(await bob.intent('building:claim', {})).toMatchObject({ ok: false, code: 'claimed' });
  expect(await build(bob, 'walkway', 7, 8)).toMatchObject({ ok: false, code: 'not_your_plot' });
  expect(await alice.intent('building:allow', { name: 'bob', allow: true })).toEqual({ ok: true });
  expect(await build(bob, 'walkway', 7, 8)).toEqual({ ok: true });
  await goTo(world, 'alice', alice, 19, 8);
  expect(await alice.intent('building:claim', {})).toMatchObject({ ok: false, code: 'too_many_plots' });
});

scenario('each thing costs its materials, and taking it down gives them back', async (t) => {
  const { alice, inventory } = await onThePlot(t);
  const bag = () => Object.keys(MATERIALS).map((item) => inventory.count(idOf(alice), `cinderwatch:${item}`));
  await alice.intent('building:claim', {});
  const full = bag();
  const costs = { wall: [0, 3, 0], walkway: [1, 0, 0], storage_shed: [8, 0, 2], forward_camp: [6, 4, 2] };
  for (const [what, cost] of Object.entries(costs)) {
    expect(await build(alice, what, 10, 7), what).toEqual({ ok: true });
    expect(bag(), what).toEqual(full.map((n, i) => n - (cost[i] ?? 0)));
    expect(await alice.intent('building:remove', at(10, 7)), what).toEqual({ ok: true });
    expect(bag(), what).toEqual(full);
  }
  inventory.take(idOf(alice), 'cinderwatch:scrap', MATERIALS.scrap);
  expect(await build(alice, 'forward_camp', 10, 7)).toMatchObject({ ok: false, code: 'missing_items' });
});

scenario('what was built, and whose plot it is, outlives a restart', async (t) => {
  const { world, alice } = await onThePlot(t);
  await alice.intent('building:claim', {});
  for (const [what, x] of [['wall', 9], ['walkway', 10], ['forward_camp', 11]] as const) expect(await build(alice, what, x, 7)).toEqual({ ok: true });
  expect(await build(alice, 'storage_shed', 9, 9)).toEqual({ ok: true });
  const frontier = () => world.instance(FRONTIER);
  const tiles = () => [9, 10, 11].map((x) => frontier()?.tileAt(x, 7, 0, 'ground'));
  const owner = () => world.server.modules.use('building').plotOwner(`${FRONTIER}#shared`, 'plot_1');
  const before = { tiles: tiles(), owner: owner() };
  expect(before.owner).not.toBeNull();
  await world.advance({ ms: 1000 });

  world.restart();
  expect({ tiles: tiles(), owner: owner() }).toEqual(before);
  expect(frontier()?.isFree(9, 7, 0)).toBe(false); // the wall
  expect(frontier()?.isFree(10, 7, 0)).toBe(true); // the walkway
  expect(frontier()?.isFree(9, 9, 0)).toBe(false); // the shed
});

scenario('Shades come to the frontier in the dark, but not near a forward camp', async (t) => {
  const { world, alice } = await onThePlot(t);
  // The second plot has a Shade's place right beside it, at 25,8.
  await goTo(world, 'alice', alice, 21, 7);
  expect(await alice.intent('building:claim', {})).toEqual({ ok: true });
  world.server.modules.use('lighting').setTime('12:00');
  await world.advance({ ms: 2000 });
  const npc = world.server.modules.use('npc');
  const shades = (): number => {
    const instance = world.instance(FRONTIER);
    return instance === undefined ? 0 : npc.list(instance).filter((e) => npc.npcOf(e) === 'cinderwatch:shade').length;
  };
  expect(shades()).toBe(0);
  expect(await build(alice, 'forward_camp', 20, 7)).toEqual({ ok: true });
  world.server.modules.use('lighting').setTime('22:00');
  await world.advance({ ms: 2000 });
  expect(shades()).toBe(4);
  await alice.intent('building:remove', at(20, 7));
  await world.advance({ ms: 2000 });
  expect(shades()).toBe(5);
});

scenario('a storm over the outpost is over the frontier too', async (t) => {
  const { world } = await onThePlot(t);
  const weather = world.server.modules.use('weather');
  weather.set('cinderwatch:ash_rain', OUTPOST);
  await world.advance({ ms: 2000 });
  expect(weather.current(FRONTIER)).toBe('cinderwatch:ash_rain');
  weather.set(null, OUTPOST);
  await world.advance({ ms: 2000 });
  expect(weather.current(FRONTIER)).toBeNull();
});

// Fixed in engine 1.1.3 (flagstone-engine issue 4) and 1.2.1 (issue 7): creatures never step on a
// portal, not even when they re-plan around a walker in the outpost's wide east gate.
scenario('in a storm at night every creature stays on its own map, stalkers too', async (t) => {
  const { world } = await onThePlot(t);
  const nightwatch = world.server.modules.use('nightwatch');
  world.server.modules.use('lighting').setTime('21:30');
  for (let s = 0; s < 600; s += 2) {
    nightwatch.setFuel(1);
    world.server.modules.use('weather').set('cinderwatch:ash_rain', OUTPOST);
    await world.advance({ ms: 2000 });
    if (s < 10) continue; // the stalkers take a moment to come
    const maps = nightwatch.shadows().map((id) => world.server.world.instanceOf(id)?.mapId);
    expect([OUTPOST, FRONTIER].map((map) => maps.filter((m) => m === map).length)).toEqual([6, 5]);
  }
}, 90_000);

scenario('daylight clears every map under the sky', async (t) => {
  const { world } = await onThePlot(t);
  const npc = world.server.modules.use('npc');
  const left = (): number =>
    [OUTPOST, FRONTIER, 'cinderwatch:outer_waste'].flatMap((map) => {
      const instance = world.instance(map);
      return instance === undefined ? [] : npc.list(instance);
    }).filter((id) => ['cinderwatch:shade', 'cinderwatch:ash_stalker'].includes(npc.npcOf(id) ?? '')).length;
  world.server.modules.use('lighting').setTime('22:00');
  for (let s = 0; s < 120; s += 2) {
    world.server.modules.use('weather').set('cinderwatch:ash_rain', OUTPOST);
    await world.advance({ ms: 2000 });
  }
  expect(left()).toBeGreaterThanOrEqual(11);
  world.server.modules.use('lighting').setTime('12:00');
  world.server.modules.use('weather').set(null, OUTPOST);
  await world.advance({ ms: 3000 });
  expect(left()).toBe(0);
}, 60_000);
