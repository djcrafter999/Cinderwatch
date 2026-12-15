import { fileURLToPath } from 'node:url';
import { LightSource } from '@flagstone-engine/lighting/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type {} from '@flagstone-engine/weather/shared';
import type {} from './shared.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));
const MINUTE = 60_000;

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
  const OUTPOST = 'cinderwatch:outpost';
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
