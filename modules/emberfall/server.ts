import type {} from '@flagstone-engine/chat/shared';
import type {} from '@flagstone-engine/lighting/shared';
import type {} from '@flagstone-engine/npc/shared';
import { defineServer } from '@flagstone-engine/server';
import { type EmberfallApi, emberfallModule, type FallenEmber } from './shared.ts';

export const emberfall = defineServer(emberfallModule, (ctx): EmberfallApi => {
  const { config, world } = ctx;
  const npc = ctx.use('npc');
  const lighting = ctx.use('lighting');
  const sites = ctx.placed('ember_site');
  const everySecond = world.ticksFor(1000);
  const say = (text: string): void => {
    if (ctx.has('chat')) ctx.use('chat').system(text, 'all');
  };

  let ember: (FallenEmber & { coldAt: number }) | undefined;
  /** Time with somebody online since the last fall. Not saved: a restart starts the wait again. */
  let waited = 0;

  const fall = (): boolean => {
    if (ember !== undefined || sites.length === 0) return false;
    const site = sites[world.rng.int(0, sites.length - 1)];
    const instance = site === undefined ? undefined : world.instances.get(site.mapId);
    if (site === undefined || instance === undefined) return false;
    const { x, y, floor } = site.entity;
    const entity = npc.spawn(instance, config.npc, { x, y, floor });
    if (entity === null) return false;
    lighting.setLight(entity, config.light);
    ember = { entity, mapId: site.mapId, x, y, name: site.props.name, coldAt: world.tick + world.ticksFor(config.lastsMs) };
    waited = 0;
    say(`An ember falls over the outer waste, ${site.props.name}. Whoever breaks it open gets the star iron in it.`);
    return true;
  };

  let last = -1;
  ctx.system({
    id: 'emberfall:tend',
    run: () => {
      // Once a second for the whole world, whichever map comes first.
      if (world.tick % everySecond !== 0 || world.tick === last) return;
      last = world.tick;
      if (ember !== undefined) {
        const state = npc.state(ember.entity);
        if (state === undefined || state === 'dead') {
          say('The fallen ember is broken open. Somebody is carrying star iron out of the waste.');
          ember = undefined;
        } else if (world.tick >= ember.coldAt) {
          npc.despawn(ember.entity);
          say('The fallen ember has gone cold.');
          ember = undefined;
        }
        return;
      }
      if (!ctx.players().some((p) => p.online)) return;
      waited += 1000;
      if (waited >= config.everyMs) fall();
    },
  });

  ctx.command({
    name: 'emberfall:fall',
    role: 'admin',
    usage: '',
    description: 'Lets an ember fall over the outer waste now.',
    run: () => (fall() ? { ok: true, output: `An ember fell ${ember?.name} (${ember?.x},${ember?.y}).` } : { ok: false, output: 'One lies there already.' }),
  });

  return { config, current: () => ember, fall };
});
