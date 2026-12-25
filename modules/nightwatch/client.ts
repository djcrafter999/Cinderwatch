import { defineClient } from '@flagstone-engine/client';
import type {} from '@flagstone-engine/audio/client';
import { NpcTag } from '@flagstone-engine/npc/shared';
import { nightwatchModule } from './shared.ts';

/** Nothing to draw: the lighting module shows everything this module does. It only keeps the beacon's fire crackling. */
export const nightwatch = defineClient(nightwatchModule, (ctx) => {
  const { beacon, sounds } = ctx.config;
  let next = 0;
  ctx.onFrame((now) => {
    if (now < next || !ctx.has('audio')) return;
    const audio = ctx.use('audio');
    if (!audio.unlocked()) return;
    const fire = ctx.entities().find((e) => e.get(NpcTag)?.id === beacon.npc);
    // Each clip is a little longer than the wait and fades at both ends, so they run into each other.
    next = now + (fire === undefined ? 500 : sounds.beaconFireMs);
    if (fire !== undefined) audio.play(sounds.beaconFire, fire.id);
  });
  return {};
});
