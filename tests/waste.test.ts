import type {} from '@flagstone-engine/combat/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/pvp/shared';
import type {} from '@flagstone-engine/stats/shared';
import type {} from '@flagstone-engine/weather/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { type Bot, game, idOf, type World } from './balance.ts';

const OUTPOST = 'cinderwatch:outpost';
const FRONTIER = 'cinderwatch:frontier';
const WASTE = 'cinderwatch:outer_waste';

const goTo = async (world: World, name: string, bot: Bot, map: string, x: number, y: number): Promise<void> => {
  await world.command(`teleport ${name} ${x} ${y} 0 ${map}`);
  await bot.waitFor(() => bot.mapId() === map && bot.self().x === x && bot.self().y === y, { what: map });
  await world.advance({ ms: 300 });
};

async function twoPlayers(t: Parameters<Parameters<typeof scenario>[1]>[0]) {
  const world = await t.startGame(game, { seed: 3 });
  world.server.modules.use('weather').set(null, OUTPOST);
  const [alice, bob] = await world.bots('alice', 'bob');
  if (alice === undefined || bob === undefined) throw new Error('no bots');
  await world.advance({ ms: 1100 });
  return { world, alice, bob };
}

scenario('the frontier trail leads on into the outer waste, with a warning, and back', async (t) => {
  const { world, alice } = await twoPlayers(t);
  await goTo(world, 'alice', alice, FRONTIER, 30, 37);
  await alice.intent('core:moveTo', { x: 30, y: 41, floor: 0 });
  await alice.waitFor(() => alice.mapId() === WASTE, { what: 'the outer waste' });
  expect(alice.heard().some((line) => line.text.includes('other players can attack you'))).toBe(true);
  await world.advance({ ms: 500 });
  await alice.intent('core:moveTo', { x: 28, y: 0, floor: 0 });
  await alice.waitFor(() => alice.mapId() === FRONTIER, { what: 'the frontier' });
});

scenario('players can fight each other in the outer waste only, and not at its trail head', async (t) => {
  const { world, alice, bob } = await twoPlayers(t);
  const pvp = world.server.modules.use('pvp');
  const where = [
    [OUTPOST, 20, 13, 21, 13, false],
    [FRONTIER, 30, 20, 31, 20, false],
    [WASTE, 28, 2, 29, 2, false], // the trail head
    [WASTE, 28, 12, 29, 12, true],
  ] as const;
  for (const [map, ax, ay, bx, by, open] of where) {
    await goTo(world, 'alice', alice, map, ax, ay);
    await goTo(world, 'bob', bob, map, bx, by);
    expect(pvp.allowed(idOf(alice), idOf(bob)), `${map} ${ax},${ay}`).toBe(open);
  }

  // And a real fight: Alice hits Bob until he is hurt.
  const stats = world.server.modules.use('stats');
  const full = (stats.resource(idOf(bob), 'health')?.current ?? 0);
  expect(await alice.intent('combat:target', { entity: idOf(bob) })).toEqual({ ok: true });
  await world.advance({ ms: 4000 });
  expect((stats.resource(idOf(bob), 'health')?.current ?? 0)).toBeLessThan(full);
});

scenario('in the outpost a player cannot even pick another as a target', async (t) => {
  const { world, alice, bob } = await twoPlayers(t);
  await goTo(world, 'alice', alice, OUTPOST, 20, 13);
  await goTo(world, 'bob', bob, OUTPOST, 21, 13);
  expect(await alice.intent('combat:target', { entity: idOf(bob) })).toMatchObject({ ok: false });
});

scenario('the outer waste has more to gather than the frontier, scrap above all', async (t) => {
  const { world, alice } = await twoPlayers(t);
  await goTo(world, 'alice', alice, WASTE, 28, 2);
  await goTo(world, 'alice', alice, FRONTIER, 30, 2);
  await world.advance({ ms: 1000 });
  const npc = world.server.modules.use('npc');
  const count = (map: string, id: string): number => {
    const instance = world.instance(map);
    return instance === undefined ? 0 : npc.list(instance).filter((e) => npc.npcOf(e) === `cinderwatch:${id}`).length;
  };
  expect(count(WASTE, 'scrap_heap')).toBe(8);
  expect(count(WASTE, 'scrap_heap')).toBeGreaterThan(count(FRONTIER, 'scrap_heap') * 3);
});

scenario('a storm over the outpost is over the outer waste too', async (t) => {
  const { world, alice } = await twoPlayers(t);
  await goTo(world, 'alice', alice, WASTE, 28, 2);
  const weather = world.server.modules.use('weather');
  weather.set('cinderwatch:ash_rain', OUTPOST);
  await world.advance({ ms: 2000 });
  expect(weather.current(WASTE)).toBe('cinderwatch:ash_rain');
});
