import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/quests/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineScript, Name, Position } from '@flagstone-engine/sim';
import type {} from '#nightwatch';

const QUEST = 'cinderwatch:first_ember';
const RELIC = 'cinderwatch:first_ember';

/**
 * The Slag Hulk (`content/npcs/slag_hulk.json` onDeath): everyone who fought
 * it and is looking for the First Ember gets one, so a group needs one kill.
 */
export const shareFirstEmber = defineScript<{ npc: EntityId; killer: EntityId | null; attackers: EntityId[] }>(
  'cinderwatch:share_first_ember',
  (ctx, { npc, attackers }) => {
    const inventory = ctx.use('inventory');
    for (const player of attackers) {
      if (ctx.use('quests').state(player, QUEST) !== 'active' || inventory.count(player, RELIC) > 0) continue;
      const name = ctx.instance.entities.get(player, Name)?.name;
      const at = ctx.instance.entities.get(npc, Position);
      // A full bag: it lies where the Hulk fell, theirs to pick up.
      if (inventory.give(player, RELIC, 1) > 0 && at !== undefined && name !== undefined)
        inventory.spawnGround(ctx.instance, { x: at.x, y: at.y, floor: at.floor }, RELIC, 1, [name]);
    }
  },
);

/** The First Ember (`content/quests/first_ember.json` onComplete): the beacon burns full again. */
export const firstEmberHome = defineScript<{ entity: EntityId; quest: string }>('cinderwatch:first_ember_home', (ctx) => {
  ctx.use('nightwatch').setFuel(1);
});
