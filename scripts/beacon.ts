import type { EntityId } from '@flagstone-engine/schema';
import { defineScript } from '@flagstone-engine/sim';
import type {} from '#nightwatch';

/** Feed the Beacon (`content/quests/feed_the_beacon.json` onComplete): what the warden was given goes on the fire. */
export const beaconFed = defineScript<{ entity: EntityId; quest: string }>('cinderwatch:beacon_fed', (ctx) => {
  const watch = ctx.use('nightwatch');
  watch.addFuel(3 * watch.fuelOf('cinderwatch:ember_shard') + watch.fuelOf('cinderwatch:cinder_heart'));
});
