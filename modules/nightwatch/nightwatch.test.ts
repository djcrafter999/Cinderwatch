import { fileURLToPath } from 'node:url';
import { LightSource } from '@flagstone-engine/lighting/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type {} from '@flagstone-engine/combat/shared';
import type {} from '@flagstone-engine/npc/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type {} from '@flagstone-engine/weather/shared';
import type {} from './shared.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));
const MINUTE = 60_000;
const OUTPOST = 'cinderwatch:outpost';
const RAIN = 'cinderwatch:ash_rain';

type World = Awaited<ReturnType<Parameters<Parameters<typeof scenario>[1]>[0]['startGame']>>;

/** Sets the time and the weather, and gives the spawners two seconds to act on them. */
async function setSky(world: World, time: string, weather: string | null): Promise<void> {
  world.server.modules.use('lighting').setTime(time);
  world.server.modules.use('weather').set(weather, OUTPOST);
  await world.advance({ ms: 2000 });
}

/** How many of each shadow creature are out round the outpost. */
function shadows(world: World): Record<string, number> {
  const npc = world.server.modules.use('npc');
  const counts: Record<string, number> = {};
  for (const id of world.server.modules.use('nightwatch').shadows()) {
    if (world.server.world.instanceOf(id)?.mapId !== OUTPOST) continue; // the frontier has its own
    const name = npc.npcOf(id) ?? 'gone';
    counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
}

scenario(
  'a 40 minute day has 12 minutes of night',
  async (t) => {
    const world = await t.startGame(game);
    const watch = world.server.modules.use('nightwatch');
    const lighting = world.server.modules.use('lighting');
    expect(lighting.config.dayLengthMs).toBe(40 * MINUTE);
    expect(watch.isNight()).toBe(false); // a new world starts in the morning
    lighting.setTime('21:29');
    expect(watch.isNight()).toBe(false);
    lighting.setTime('21:30');
    expect(watch.isNight()).toBe(true);
    await world.advance({ ms: 11.9 * MINUTE });
    expect(watch.isNight()).toBe(true);
    await world.advance({ ms: 0.2 * MINUTE });
    expect(watch.isNight()).toBe(false);
  },
  60_000,
);

scenario('everyone carries a lantern that others can see, above and below ground', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  await world.advance({ ticks: 2 });
  expect(bob.find('alice')?.get(LightSource)?.radius).toBe(5);
  await alice.intent('core:moveTo', { x: 35, y: 13, floor: 0 });
  await alice.waitFor(() => alice.mapId() === 'cinderwatch:ash_warren', { what: 'the Ash-Warren', timeoutTicks: 1000 });
  await world.advance({ ticks: 2 });
  expect(alice.self().get(LightSource)?.radius).toBe(5);
});

scenario('ash rain and fog are storms, and the weather changes by itself', async (t) => {
  const world = await t.startGame(game);
  const watch = world.server.modules.use('nightwatch');
  const weather = world.server.modules.use('weather');
  for (const [id, storm] of [['cinderwatch:ash_rain', true], ['cinderwatch:ash_fog', true], [null, false]] as const) {
    expect(weather.set(id, OUTPOST)).toBe(true);
    expect(watch.isStorm()).toBe(storm);
  }
  // Two game days see every kind, and it never reaches underground.
  const seen = new Set<string | null>();
  for (let i = 0; i < 16; i++) {
    await world.advance({ ms: 5 * MINUTE });
    seen.add(weather.current(OUTPOST));
    expect(weather.current('cinderwatch:ash_warren')).toBeNull();
  }
  expect([...seen].sort()).toEqual(['cinderwatch:ash_fog', 'cinderwatch:ash_rain', null].sort());
}, 120_000);

scenario('shades come at night or in a storm, stalkers only in a storm at night', async (t) => {
  const world = await t.startGame(game);
  const SHADES = { 'cinderwatch:shade': 4 };
  await setSky(world, '12:00', null);
  expect(shadows(world)).toEqual({});
  await setSky(world, '12:00', RAIN);
  expect(shadows(world)).toEqual(SHADES);
  await setSky(world, '23:00', null);
  expect(shadows(world)).toEqual(SHADES);
  await setSky(world, '23:00', RAIN);
  expect(shadows(world)).toEqual({ ...SHADES, 'cinderwatch:ash_stalker': 2 });
  // The storm passes and the stalkers go; at dawn the shades do too.
  await setSky(world, '23:00', null);
  expect(shadows(world)).toEqual(SHADES);
  await setSky(world, '04:42', null);
  expect(shadows(world)).toEqual({});
});

scenario('everyone hears when the dark comes and goes', async (t) => {
  const world = await t.startGame(game);
  await setSky(world, '12:00', null);
  const alice = await world.bot('alice');
  await setSky(world, '23:00', null);
  await setSky(world, '23:00', RAIN);
  await setSky(world, '12:00', null);
  const heard = JSON.stringify(alice.heard());
  expect(heard).toContain('Night falls');
  expect(heard).toContain('Ash Stalkers are coming');
  expect(heard).toContain('The light is back');
});

scenario('a killed shade is replaced after 45 seconds, while it is dark', async (t) => {
  const world = await t.startGame(game);
  const combat = world.server.modules.use('combat');
  await setSky(world, '22:00', null);
  const first = world.server.modules.use('nightwatch').shadows().find((id) => world.server.world.instanceOf(id)?.mapId === OUTPOST);
  combat.damage(null, first as EntityId, 10_000);
  await world.advance({ ms: 40_000 });
  expect(shadows(world)).toEqual({ 'cinderwatch:shade': 3 });
  await world.advance({ ms: 8_000 });
  expect(shadows(world)).toEqual({ 'cinderwatch:shade': 4 });
});

scenario('on a clear night the shades leave a player on the road alone', async (t) => {
  const world = await t.startGame(game);
  const combat = world.server.modules.use('combat');
  const alice = await world.bot('alice');
  await setSky(world, '22:00', null);
  expect(await alice.moveTo(32, 13)).toEqual({ ok: true });
  expect(alice.find('Shade')).toBeDefined(); // they are in sight, and stay away
  for (let i = 0; i < 120; i++) {
    await world.advance({ ms: 1000 });
    expect(combat.inCombat(alice.self().id as EntityId)).toBe(false);
  }
}, 60_000);
