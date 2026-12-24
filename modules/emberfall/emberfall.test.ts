import { fileURLToPath } from 'node:url';
import type {} from '@flagstone-engine/combat/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/pvp/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type {} from './shared.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));
const WASTE = 'cinderwatch:outer_waste';
const MINUTE = 60_000;

scenario('an ember falls on the outer waste every few minutes, everyone hears where, and it goes cold', async (t) => {
  const world = await t.startGame(game, { seed: 5 });
  const alice = await world.bot('alice', { history: 50 });
  const embers = world.server.modules.use('emberfall');
  const { everyMs, lastsMs } = embers.config;
  await world.advance({ ms: everyMs - 5000 });
  expect(embers.current()).toBeUndefined();
  await world.advance({ ms: 10_000 });
  const ember = embers.current();
  expect(ember?.mapId).toBe(WASTE);
  expect(alice.heard().some((l) => l.text.includes('An ember falls') && l.text.includes(ember?.name ?? '?'))).toBe(true);
  expect(embers.fall()).toBe(false); // one at a time
  await world.advance({ ms: lastsMs });
  expect(embers.current()).toBeUndefined();
  expect(alice.heard().some((l) => l.text.includes('gone cold'))).toBe(true);
});

scenario('no ember falls while nobody is online', async (t) => {
  const world = await t.startGame(game, { seed: 5 });
  await world.advance({ ms: 5 * MINUTE });
  expect(world.server.modules.use('emberfall').current()).toBeUndefined();
});

scenario('whoever breaks an ember open gets star iron, and every place it can fall is open to PvP', async (t) => {
  const world = await t.startGame(game, { seed: 5 });
  const alice = await world.bot('alice');
  const id = alice.self().id as EntityId;
  const { modules } = world.server;
  const embers = modules.use('emberfall');
  const places = new Set<string>();
  for (let i = 0; i < 40; i++) {
    expect(embers.fall()).toBe(true);
    const at = embers.current();
    if (at === undefined) throw new Error('no ember');
    if (!places.has(at.name)) {
      places.add(at.name);
      await world.command(`teleport alice ${at.x} ${at.y + 1} 0 ${WASTE}`);
      await world.advance({ ms: 300 });
      expect(modules.use('pvp').modeAt(id), at.name).toBe('on');
    }
    modules.use('combat').damage(id, at.entity, 9999);
    await world.advance({ ms: 2000 });
    expect(embers.current()).toBeUndefined();
    if (i > 0) continue;
    const iron = alice.entities().find((e) => e.components['inventory:ground'] !== undefined);
    if (iron === undefined) throw new Error('nothing fell out');
    await alice.moveTo(iron.x, iron.y);
    expect(await alice.intent('inventory:pickUp', { entity: iron.id })).toEqual({ ok: true });
    expect(modules.use('inventory').count(id, 'cinderwatch:star_iron')).toBeGreaterThanOrEqual(2);
  }
  expect(places.size).toBe(5);
});
