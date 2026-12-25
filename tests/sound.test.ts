import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cueTarget, PlaySound, SoundDefSchema } from '@flagstone-engine/audio/shared';
import type {} from '@flagstone-engine/combat/shared';
import type {} from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario } from '@flagstone-engine/testkit';
import type {} from '@flagstone-engine/skills/shared';
import type {} from '@flagstone-engine/stats/shared';
import type {} from '@flagstone-engine/weather/shared';
import { expect, test } from 'vitest';
import type {} from '#nightwatch';

const game = fileURLToPath(new URL('..', import.meta.url));
const folder = fileURLToPath(new URL('../content/sounds/', import.meta.url));

const defs = new Map(
  readdirSync(folder)
    .filter((f) => f.endsWith('.json'))
    .map((f) => [f.replace('.json', ''), SoundDefSchema.parse(JSON.parse(readFileSync(folder + f, 'utf8')))]),
);

test('every sound has its files, and every file is used', () => {
  const used = [...defs.values()].flatMap((d) => d.files ?? [d.file ?? '']);
  for (const file of used) expect(existsSync(folder + file), file).toBe(true);
  expect(used.toSorted()).toEqual(readdirSync(folder).filter((f) => f.endsWith('.ogg')).toSorted());
});

test('every map has music of its own, on the music slider', () => {
  const maps = fileURLToPath(new URL('../content/maps/', import.meta.url));
  for (const map of readdirSync(maps)) {
    const { properties } = JSON.parse(readFileSync(`${maps}${map}/map.json`, 'utf8')) as { properties?: { music?: string } };
    expect(properties?.music, map).toBe(`cinderwatch:music_${map}`);
    expect(defs.get(`music_${map}`), map).toMatchObject({ channel: 'music', positional: false });
  }
});

type World = Awaited<ReturnType<Parameters<Parameters<typeof scenario>[1]>[0]['startGame']>>;
type Bot = Awaited<ReturnType<World['bot']>>;

/** The sounds the server asked this player to play since the last call, in order. */
function listener(bot: Bot): () => string[] {
  let from = 0;
  return () => {
    const all = bot
      .events()
      .filter((e) => e.name === PlaySound.name)
      .map((e) => PlaySound.schema.parse(e.data).id.replace('cinderwatch:', ''));
    const fresh = all.slice(from);
    from = all.length;
    return fresh;
  };
}

scenario('everyone hears the calls of the night, also underground', async (t) => {
  const world = await t.startGame(game);
  const sky = async (time: string, weather: string | null): Promise<void> => {
    world.server.modules.use('lighting').setTime(time);
    world.server.modules.use('weather').set(weather, 'cinderwatch:outpost');
    await world.advance({ ms: 2000 });
  };
  await sky('12:00', null);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  world.command('teleport bob 5 15 0 cinderwatch:ash_warren');
  await world.advance({ ticks: 2 });
  expect(bob.mapId()).toBe('cinderwatch:ash_warren');
  const heard = [listener(alice), listener(bob)];
  for (const [time, weather, sound] of [
    ['22:00', null, 'nightfall'],
    ['23:00', 'cinderwatch:ash_rain', 'stalkers'],
    ['12:00', null, 'light_back'],
    ['12:00', 'cinderwatch:ash_fog', 'nightfall'],
  ] as const) {
    await sky(time, weather);
    for (const since of heard) expect(since()).toEqual([sound]);
  }
});

scenario('the beacon calls once when it gets low, and answers when it is fed', async (t) => {
  const world = await t.startGame(game);
  const watch = world.server.modules.use('nightwatch');
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  world.command('teleport bob 5 15 0 cinderwatch:ash_warren');
  await world.advance({ ms: 2000 });
  const near = listener(alice);
  const far = listener(bob);
  watch.setFuel(0.3);
  await world.advance({ ms: 5000 });
  expect(near()).toEqual(['beacon_low']);
  expect(far()).toEqual(['beacon_low']);
  watch.addFuel(0.05);
  await world.advance({ ticks: 1 });
  expect(near()).toEqual(['beacon_fed']);
  expect(far()).toEqual([]); // only those on the beacon's map
});

scenario('every sound that waits for an event of a fight gets it, with a place to play at', async (t) => {
  const world = await t.startGame(game);
  const { modules } = world.server;
  const [skills, stats, combat, npc] = [modules.use('skills'), modules.use('stats'), modules.use('combat'), modules.use('npc')];
  const alice = await world.bot('alice');
  const id = alice.self().id as EntityId;
  stats.addModifier(id, { source: 'test', target: 'health', add: 100_000 });
  stats.restore(id);
  world.command('teleport alice 22 10 0 cinderwatch:kiln_vault');
  await alice.waitFor(() => alice.find('The Old Stoker') !== undefined, { what: 'the Old Stoker' });
  const boss = alice.find('The Old Stoker')?.id as EntityId;
  expect(npc.npcOf(boss)).toBe('cinderwatch:old_stoker');

  const waiting = new Set([...defs].flatMap(([name, d]) => d.on.map((_, i) => `${name} ${i}`)));
  let from = 0;
  const listen = (): void => {
    const all = alice.events();
    for (const { name, data } of all.slice(from))
      for (const [sound, def] of defs)
        for (const [i, cue] of def.on.entries())
          if (cue.event === name && cueTarget(cue, data) !== undefined) waiting.delete(`${sound} ${i}`);
    from = all.length;
  };
  combat.damage(null, boss, 400); // low enough for the Backdraft
  await alice.intent('combat:target', { entity: boss });
  for (let i = 0; i < 90 && waiting.size > 0; i++) {
    if (i === 60) combat.damage(null, boss, 10_000);
    stats.restore(id); // mana too
    for (const skill of ['firebolt', 'frost_nova', 'venom_strike']) skills.use(id, `cinderwatch:${skill}`, { entity: boss }, { learned: false });
    await world.advance({ ms: 500 });
    listen();
  }
  expect([...waiting]).toEqual([]);
}, 60_000);
