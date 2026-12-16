import type {} from '@flagstone-engine/combat/shared';
import type {} from '@flagstone-engine/instances/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type {} from '@flagstone-engine/stats/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type {} from '#bossfight';
import { type Bot, game, idOf, joinParty, near, type TestContext, type World } from './balance.ts';

const VAULT = 'cinderwatch:kiln_vault';
const STOKER = 'The Old Stoker';

const copyOf = (world: World, bot: Bot) => world.server.world.instanceOf(idOf(bot));

/** Through the real portal, behind where the Slag Hulk stands. */
async function enter(world: World, name: string, bot: Bot): Promise<void> {
  world.command(`teleport ${name} 43 18 0 cinderwatch:ember_deep`);
  await bot.waitFor(() => bot.mapId() === 'cinderwatch:ember_deep', { what: 'the Ember Deep' });
  await world.advance({ ticks: 2 });
  expect(await bot.intent('core:moveTo', { x: 44, y: 18, floor: 0 })).toEqual({ ok: true });
  await bot.waitFor(() => bot.mapId() === VAULT, { what: 'the Kiln Vault' });
}

/** Players strong enough not to die, in one party, in the kiln hall with the Stoker. */
async function inTheHall(t: TestContext, spots: Record<string, readonly [x: number, y: number]>) {
  const world = await t.startGame(game, { seed: 4 });
  const stats = world.server.modules.use('stats');
  const bots: Bot[] = [];
  for (const name of Object.keys(spots)) {
    const bot = await world.bot(name);
    stats.addModifier(idOf(bot), { source: 'test', target: 'health', add: 100_000 });
    stats.restore(idOf(bot));
    bots.push(bot);
  }
  joinParty(world, bots);
  for (const [i, [name, [x, y]]] of Object.entries(spots).entries()) {
    world.command(`teleport ${name} ${x} ${y} 0 ${VAULT}`);
    await bots[i]?.waitFor(() => bots[i]?.mapId() === VAULT, { what: 'the vault' });
  }
  const boss = bots[0]?.find(STOKER)?.id as EntityId;
  return { world, bots, boss };
}

scenario(
  'each party gets its own Kiln Vault, and an empty one closes after five minutes',
  async (t) => {
    const world = await t.startGame(game);
    const instances = world.server.modules.use('instances');
    const npc = world.server.modules.use('npc');
    const combat = world.server.modules.use('combat');
    const [alice, bob, carol, dave, eve] = (await world.bots('alice', 'bob', 'carol', 'dave', 'eve')) as [Bot, Bot, Bot, Bot, Bot];
    joinParty(world, [alice, bob]);
    joinParty(world, [carol, dave]);
    // The Hulk would attack whoever walks past.
    world.command('teleport alice 41 17 0 cinderwatch:ember_deep');
    await alice.waitFor(() => alice.find('Slag Hulk') !== undefined, { what: 'the Slag Hulk' });
    combat.damage(null, alice.find('Slag Hulk')?.id as EntityId, 99_999);

    for (const [name, bot] of Object.entries({ alice, bob, carol, dave, eve })) await enter(world, name, bot);
    expect(copyOf(world, alice)).toBe(copyOf(world, bob));
    expect(copyOf(world, carol)).toBe(copyOf(world, dave));
    const copies = new Set([alice, carol, eve].map((bot) => copyOf(world, bot)));
    expect(copies.size).toBe(3); // two parties, and one player alone
    for (const copy of copies) expect(npc.list(copy as NonNullable<typeof copy>)).toHaveLength(1);

    // One party's kill is not the other's.
    const ours = npc.list(copyOf(world, alice) as NonNullable<ReturnType<typeof copyOf>>)[0] as EntityId;
    combat.damage(idOf(alice), ours, 99_999);
    await world.advance({ ms: 5000 });
    expect(npc.list(copyOf(world, alice) as NonNullable<ReturnType<typeof copyOf>>)).toHaveLength(0);
    expect(npc.list(copyOf(world, carol) as NonNullable<ReturnType<typeof copyOf>>)).toHaveLength(1);

    // Back up through the portal: the copy waits while a member is inside, and then for five minutes.
    const key = copyOf(world, alice)?.instanceKey;
    const open = (): boolean => instances.list().some((i) => i.instance === key);
    for (const bot of [alice, bob]) {
      await bot.intent('core:moveTo', { x: 2, y: 12, floor: 0 });
      await bot.waitFor(() => bot.mapId() === 'cinderwatch:ember_deep', { what: 'the Ember Deep' });
      expect(open()).toBe(true);
    }
    await world.advance({ seconds: 280 });
    expect(open()).toBe(true);
    await world.advance({ seconds: 30 });
    expect(open()).toBe(false);
    // The next visit is a new copy, with the Stoker at his kilns again.
    world.command(`teleport alice 4 12 0 ${VAULT}`);
    await alice.waitFor(() => alice.mapId() === VAULT, { what: 'a new vault' });
    expect(copyOf(world, alice)?.instanceKey).not.toBe(key);
    expect(npc.list(copyOf(world, alice) as NonNullable<ReturnType<typeof copyOf>>)).toHaveLength(1);
  },
  120_000,
);

scenario('the party shares the XP and the loot, also with a member who never hit him', async (t) => {
  const { world, bots, boss } = await inTheHall(t, { alice: [21, 12], bob: [20, 12], carol: [16, 12] });
  const [alice, , carol] = bots as [Bot, Bot, Bot];
  const stats = world.server.modules.use('stats');
  const inventory = world.server.modules.use('inventory');
  const before = bots.map((bot) => stats.level(idOf(bot)));
  expect(before).toEqual([1, 1, 1]);
  world.server.modules.use('combat').damage(idOf(alice), boss, 99_999);
  await world.advance({ ticks: 2 });
  // 1500 XP between three: 500 each, which is 100 and 283 for two levels and 117 over.
  for (const bot of bots) expect([stats.level(idOf(bot)), stats.xp(idOf(bot))]).toEqual([3, 117]);
  const glass = carol.entities().find((e) => e.name?.startsWith('Kiln Glass'));
  if (glass === undefined) throw new Error('no kiln glass dropped');
  if (!near(carol.self(), glass)) await carol.moveTo(glass.x, glass.y);
  expect(await carol.intent('inventory:pickUp', { entity: glass.id })).toEqual({ ok: true });
  expect(inventory.count(idOf(carol), 'cinderwatch:kiln_glass')).toBeGreaterThanOrEqual(2);
});

scenario(
  "the Stoker's Backdraft hits everyone in his sight and nobody behind a pillar",
  async (t) => {
    // Bob stands behind the north-west pillar, seen from the middle of the hall.
    const { world, bots, boss } = await inTheHall(t, { alice: [21, 12], bob: [16, 7] });
    const [alice, bob] = bots as [Bot, Bot];
    const stats = world.server.modules.use('stats');
    const bossfight = world.server.modules.use('bossfight');
    const combat = world.server.modules.use('combat');
    combat.damage(idOf(alice), boss, 1);
    await world.advance({ seconds: 3 });
    expect(bossfight.fighting(boss)).toBe(true);
    const full = stats.resource(boss, 'health')?.max ?? 0;
    stats.set(boss, 'health', full * 0.7); // it starts below three quarters
    await alice.waitFor(() => bossfight.warning(boss)?.skill === 'cinderwatch:backdraft', { what: 'the Backdraft', timeoutTicks: 400 });
    expect(alice.heard().some((line) => JSON.stringify(line).includes('Get behind a pillar'))).toBe(true);
    const tiles = bossfight.warning(boss)?.tiles ?? [];
    const marked = (bot: Bot): boolean => tiles.some((tile) => tile.x === bot.self().x && tile.y === bot.self().y);
    expect([marked(alice), marked(bob)]).toEqual([true, false]);
    const hp = (bot: Bot): number => stats.resource(idOf(bot), 'health')?.current ?? 0;
    const [a, b] = [hp(alice), hp(bob)];
    await world.advance({ ms: 3700 });
    expect(bossfight.warning(boss)).toBeUndefined();
    expect(a - hp(alice)).toBeGreaterThan(60);
    expect(hp(bob)).toBeGreaterThanOrEqual(b);
    expect(world.server.modules.use('skills').statuses(boss).map((s) => s.id)).toContain('cinderwatch:stoked');

    // Everyone gone: he is whole and calm again for the next try.
    for (const name of ['alice', 'bob']) world.command(`teleport ${name} 9 13 0 cinderwatch:outpost`);
    await world.advance({ seconds: 5 });
    expect(bossfight.fighting(boss)).toBe(false);
    expect(stats.resource(boss, 'health')?.current).toBe(full);
    expect(world.server.modules.use('skills').statuses(boss)).toHaveLength(0);
  },
  60_000,
);

scenario(
  'walking off the marked tiles is enough to avoid a move',
  async (t) => {
    const { world, bots, boss } = await inTheHall(t, { alice: [21, 12] });
    const [alice] = bots as [Bot];
    const bossfight = world.server.modules.use('bossfight');
    world.server.modules.use('combat').damage(idOf(alice), boss, 1);
    await alice.waitFor(() => bossfight.warning(boss)?.skill === 'cinderwatch:rake_the_coals', { what: 'the rake', timeoutTicks: 400 });
    const tiles = bossfight.warning(boss)?.tiles ?? [];
    expect(tiles.length).toBeGreaterThan(3);
    await alice.moveTo(21, 16);
    expect(tiles.some((tile) => tile.x === 21 && tile.y === 16)).toBe(false);
    await alice.waitFor(() => bossfight.warning(boss) === undefined, { what: 'the rake to land' });
    await world.advance({ ticks: 2 });
    const burning = world.server.modules.use('skills').statuses(idOf(alice));
    expect(burning.map((s) => s.id)).not.toContain('cinderwatch:burning');
  },
  60_000,
);
