import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/skills/shared';
import type {} from '@flagstone-engine/stats/shared';
import { OpenDialogue } from '@flagstone-engine/dialogue/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { game, idOf } from './balance.ts';

/** The cook in the bunkhouse: gold for health, and for a supper that lasts. */
async function hungry(t: Parameters<Parameters<typeof scenario>[1]>[0], gold: number) {
  const world = await t.startGame(game, { seed: 2 });
  const alice = await world.bot('alice');
  const id = idOf(alice);
  const { modules } = world.server;
  const inventory = modules.use('inventory');
  const stats = modules.use('stats');
  inventory.addCurrency(id, gold - inventory.currency(id));
  await world.command('teleport alice 6 19 0 cinderwatch:outpost');
  await world.advance({ ms: 300 });
  stats.set(id, 'health', 5);
  const cook = alice.find('Cook Hesta');
  if (cook === undefined) throw new Error('no cook');
  expect(await alice.intent('dialogue:talk', { entity: cook.id })).toEqual({ ok: true });
  await world.advance({ ms: 100 });
  const health = () => stats.resource(id, 'health') ?? { current: 0, max: 0 };
  const choices = () => alice.self().get(OpenDialogue)?.choices ?? [];
  return { world, alice, id, inventory, stats, health, choices, skills: modules.use('skills') };
}

scenario('stew costs 6 gold and brings health back to full, and nothing more', async (t) => {
  const { alice, world, id, inventory, health, skills } = await hungry(t, 20);
  const { max } = health();
  expect(await alice.intent('dialogue:choose', { choice: 0 })).toEqual({ ok: true });
  await world.advance({ ms: 100 });
  expect(inventory.currency(id)).toBe(14);
  expect(health()).toEqual({ current: max, max });
  expect(skills.statuses(id)).toEqual([]);
});

scenario("a delver's supper costs 18 gold and leaves the eater stronger for 10 minutes", async (t) => {
  const { alice, world, id, inventory, stats, health, skills } = await hungry(t, 20);
  const { max } = health();
  const attack = stats.value(id, 'attack');
  expect(await alice.intent('dialogue:choose', { choice: 1 })).toEqual({ ok: true });
  await world.advance({ ms: 100 });
  expect(inventory.currency(id)).toBe(2);
  expect(health()).toEqual({ current: max + 15, max: max + 15 });
  expect(stats.value(id, 'attack')).toBe(attack + 1);
  await world.advance({ ms: 10 * 60_000 });
  expect(skills.statuses(id)).toEqual([]);
  expect(health()).toEqual({ current: max, max });
});

scenario('the cook only offers what the player can pay for', async (t) => {
  const { choices } = await hungry(t, 10);
  expect(choices()).toHaveLength(2); // stew, and "Not now."
});
