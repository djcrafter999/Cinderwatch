import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type {} from '@flagstone-engine/shops/shared';
import type {} from '@flagstone-engine/skills/shared';
import type {} from '@flagstone-engine/stats/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { type Bot, game, idOf, near, type TestContext, type World } from './balance.ts';

const OUTPOST = 'cinderwatch:outpost';
const NOVA = 'cinderwatch:frost_nova';
const VENOM = 'cinderwatch:venom_strike';
const CHILLED = 'cinderwatch:chilled';
const POISONED = 'cinderwatch:poisoned';

/** One sturdy player on the open square who knows both skills, and NPCs round them. */
async function square(t: TestContext, spots: readonly (readonly [npc: string, x: number, y: number])[]) {
  const world = await t.startGame(game, { seed: 3 });
  const alice = await world.bot('alice');
  const id = idOf(alice);
  const stats = world.server.modules.use('stats');
  stats.addModifier(id, { source: 'test', target: 'health', add: 1000 });
  stats.addModifier(id, { source: 'test', target: 'mana', add: 1000 });
  stats.restore(id);
  for (const skill of [NOVA, VENOM]) world.server.modules.use('skills').learn(id, skill);
  await world.command(`teleport alice 9 12 0 ${OUTPOST}`);
  const instance = world.instance(OUTPOST);
  if (instance === undefined) throw new Error('no outpost');
  const foes = spots.map(([npc, x, y]) => world.server.modules.use('npc').spawn(instance, `cinderwatch:${npc}`, { x, y, floor: 0 }) as EntityId);
  await world.advance({ ticks: 2 });
  return { world, alice, id, foes };
}
const healthOf = (world: World, e: EntityId): number => world.server.modules.use('stats').resource(e, 'health')?.current ?? 0;
const statusOf = (world: World, e: EntityId, status: string) =>
  world.server.modules.use('skills').statuses(e).find((s) => s.id === status);

scenario('Frost Nova freezes every enemy within two tiles to the spot, and the caster walks away unhurt', async (t) => {
  const { world, alice, id, foes } = await square(t, [['soot_crawler', 10, 12], ['soot_crawler', 10, 11], ['soot_crawler', 8, 11], ['soot_crawler', 9, 16]]);
  const far = foes[3] as EntityId;
  const pack = foes.slice(0, 3);
  expect(await alice.intent('skills:use', { skill: NOVA })).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  for (const foe of pack) expect(statusOf(world, foe, CHILLED)).toBeDefined();
  expect(statusOf(world, far, CHILLED)).toBeUndefined();
  world.server.modules.use('npc').despawn(far);

  const where = (): (readonly [number, number])[] => pack.map((foe) => [alice.see(foe)?.x ?? -1, alice.see(foe)?.y ?? -1]);
  await world.advance({ ms: 400 }); // a step begun before the cold ends first
  const held = where();
  await alice.moveTo(9, 15);
  const health = healthOf(world, id);
  await world.advance({ ms: 1000 });
  expect(where()).toEqual(held);
  expect(healthOf(world, id)).toBeGreaterThanOrEqual(health);

  // It wears off, and they come after her again.
  await world.advance({ ms: 5000 });
  for (const foe of pack) expect(statusOf(world, foe, CHILLED)).toBeUndefined();
  expect(where()).not.toEqual(held);
});

scenario('a second Frost Nova does not make the first one last longer', async (t) => {
  const { world, foes } = await square(t, [['soot_crawler', 10, 12]]);
  const skills = world.server.modules.use('skills');
  const foe = foes[0] as EntityId;
  skills.applyStatus(foe, CHILLED);
  await world.advance({ ms: 2000 });
  skills.applyStatus(foe, CHILLED);
  await world.advance({ ms: 1200 });
  expect(statusOf(world, foe, CHILLED)).toBeUndefined();
});

scenario('Venom Strike poisons an enemy next to you, up to three times over, and the poison wears off', async (t) => {
  const { world, alice, foes } = await square(t, [['slag_hulk', 10, 12]]);
  const hulk = foes[0] as EntityId;
  for (const stacks of [1, 2, 3, 3]) {
    const seen = alice.see(hulk);
    if (seen !== undefined && !near(alice.self(), seen)) await alice.moveTo(seen.x - 1, seen.y);
    expect(await alice.intent('skills:use', { skill: VENOM, entity: hulk })).toEqual({ ok: true });
    await world.advance({ ticks: 1 });
    expect(statusOf(world, hulk, POISONED)?.stacks).toBe(stacks);
    await world.advance({ ms: 4100 });
  }
  // Three stacks are 3 damage a second, less what the Hulk's armor takes off; at least 1 gets through.
  const before = healthOf(world, hulk);
  await world.advance({ ms: 1000 });
  expect(before - healthOf(world, hulk)).toBeGreaterThanOrEqual(1);
  await world.advance({ ms: 3000 });
  expect(statusOf(world, hulk, POISONED)).toBeUndefined();
});

scenario('Venom Strike does not reach two tiles', async (t) => {
  const { alice, foes } = await square(t, [['ash_rat', 12, 12]]);
  expect(await alice.intent('skills:use', { skill: VENOM, entity: foes[0] as EntityId })).toMatchObject({ ok: false, code: 'out_of_range' });
});

scenario('Tobin sells both primers; reading one teaches its skill, and a second copy is not wasted', async (t) => {
  const world = await t.startGame(game);
  const inventory = world.server.modules.use('inventory');
  const skills = world.server.modules.use('skills');
  const alice: Bot = await world.bot('alice');
  const id = idOf(alice);
  expect(skills.known(id)).toEqual(['cinderwatch:firebolt']);
  inventory.addCurrency(id, 360);
  expect(await alice.moveTo(24, 16)).toEqual({ ok: true });
  const tobin = alice.find('Quartermaster Tobin');
  expect(await alice.intent('dialogue:talk', { entity: tobin?.id })).toEqual({ ok: true });
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true }); // "Let me see."
  expect(await alice.intent('shops:buy', { index: 3, count: 2 })).toEqual({ ok: true });
  expect(await alice.intent('shops:buy', { index: 4, count: 1 })).toEqual({ ok: true });
  expect(inventory.currency(id)).toBe(0);

  const read = (bag: number) => alice.intent('inventory:use', { bag });
  expect(await read(0)).toEqual({ ok: true });
  expect(skills.knows(id, NOVA)).toBe(true);
  expect(inventory.count(id, 'cinderwatch:frost_primer')).toBe(1);
  expect(await read(0)).toEqual({ ok: true }); // she knows it now, so the book stays for a friend
  expect(inventory.count(id, 'cinderwatch:frost_primer')).toBe(1);
  expect(await read(2)).toEqual({ ok: true });
  expect(skills.knows(id, VENOM)).toBe(true);
  expect(inventory.count(id, 'cinderwatch:venom_primer')).toBe(0);
});
