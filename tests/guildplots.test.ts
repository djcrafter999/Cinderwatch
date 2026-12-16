import type {} from '@flagstone-engine/building/shared';
import type {} from '@flagstone-engine/guilds/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/weather/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { type Bot, game, idOf, type TestContext, type World } from './balance.ts';

const FRONTIER = 'cinderwatch:frontier';
const at = (x: number, y: number) => ({ x, y, floor: 0 });
const build = (bot: Bot, x: number, y: number) => bot.intent('building:place', { buildable: 'cinderwatch:walkway', ...at(x, y) });

const goTo = async (world: World, name: string, bot: Bot, x: number, y: number): Promise<void> => {
  await world.command(`teleport ${name} ${x} ${y} 0 ${FRONTIER}`);
  await bot.waitFor(() => bot.mapId() === FRONTIER && bot.self().x === x && bot.self().y === y, { what: 'the frontier' });
  await world.advance({ ms: 300 });
};

/** Ann leads the Ashwardens with Ben in it; Cal is not in the guild. All three stand on the first plot, with timber. */
async function guild(t: TestContext) {
  const world = await t.startGame(game, { seed: 4 });
  world.server.modules.use('weather').set(null, 'cinderwatch:outpost');
  const [ann, ben, cal] = await world.bots('ann', 'ben', 'cal');
  if (ann === undefined || ben === undefined || cal === undefined) throw new Error('no bots');
  for (const bot of [ann, ben, cal]) world.server.modules.use('inventory').give(idOf(bot), 'cinderwatch:timber', 20);
  expect(await ann.intent('guilds:create', { name: 'Ashwardens' })).toMatchObject({ ok: true });
  expect(await ann.intent('guilds:invite', { name: 'ben' })).toMatchObject({ ok: true });
  const id = world.server.modules.use('guilds').guildOf(idOf(ann))?.guild ?? '';
  expect(await ben.intent('guilds:answer', { guild: id, accept: true })).toMatchObject({ ok: true });
  for (const [name, bot, x] of [['ann', ann, 7], ['ben', ben, 8], ['cal', cal, 9]] as const) await goTo(world, name, bot, x, 6);
  const owner = () => world.server.modules.use('building').plotOwner(`${FRONTIER}#shared`, 'plot_1');
  return { world, ann, ben, cal, id, owner };
}

scenario('a guild leader claims a plot for the guild, and every member builds there', async (t) => {
  const { ann, ben, cal, id, owner } = await guild(t);
  expect(await ben.intent('building:claim', { for: 'guild' })).toMatchObject({ ok: false }); // a plain member may not
  expect(await ann.intent('building:claim', { for: 'guild' })).toEqual({ ok: true });
  expect(owner()).toBe(`guild:${id}`);
  expect(await build(ann, 7, 8)).toEqual({ ok: true });
  expect(await build(ben, 8, 8)).toEqual({ ok: true });
  expect(await build(cal, 9, 8)).toMatchObject({ ok: false, code: 'not_your_plot' });
});

scenario('a guild plot is on top of each member\'s own plot, and one per guild', async (t) => {
  const { world, ann, ben } = await guild(t);
  expect(await ann.intent('building:claim', { for: 'guild' })).toEqual({ ok: true });
  await goTo(world, 'ann', ann, 19, 6);
  expect(await ann.intent('building:claim', {})).toEqual({ ok: true }); // her own, as well
  await goTo(world, 'ann', ann, 38, 6);
  expect(await ann.intent('building:claim', { for: 'guild' })).toMatchObject({ ok: false }); // a second for the guild
  await goTo(world, 'ben', ben, 39, 6);
  expect(await ben.intent('building:claim', {})).toEqual({ ok: true });
});

scenario('who leaves the guild stops building on its plot, and the plot is free when the guild ends', async (t) => {
  const { world, ann, ben, owner } = await guild(t);
  expect(await ann.intent('building:claim', { for: 'guild' })).toEqual({ ok: true });
  expect(await build(ben, 8, 8)).toEqual({ ok: true });
  expect(await ben.intent('guilds:leave', {})).toMatchObject({ ok: true });
  expect(await build(ben, 8, 9)).toMatchObject({ ok: false, code: 'not_your_plot' });
  expect(await ann.intent('guilds:disband', {})).toMatchObject({ ok: true });
  await world.advance({ ms: 300 });
  expect(owner()).toBeNull();
  // What was built stays, and the next to claim the plot finds it there.
  const walkway = world.instance(FRONTIER)?.tileAt(8, 8, 0, 'ground');
  expect(walkway).not.toBe(world.instance(FRONTIER)?.tileAt(10, 9, 0, 'ground'));
});

scenario('a guild plot stays the guild\'s over a restart', async (t) => {
  const { world, ann, ben, id, owner } = await guild(t);
  expect(await ann.intent('building:claim', { for: 'guild' })).toEqual({ ok: true });
  expect(await build(ben, 8, 8)).toEqual({ ok: true });
  await world.advance({ ms: 1000 });
  world.restart();
  expect(owner()).toBe(`guild:${id}`);
});
