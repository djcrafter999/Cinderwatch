import type {} from '@flagstone-engine/chat/shared';
import { Died } from '@flagstone-engine/combat/shared';
import { Bag } from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/pvp/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { Name, PlayerControlled } from '@flagstone-engine/sim';
import { type SalvageApi, salvageModule } from './shared.ts';

export const salvage = defineServer(salvageModule, (ctx): SalvageApi => {
  const { config } = ctx;
  const inventory = ctx.use('inventory');

  ctx.on(Died, (instance, death) => {
    const entity = death.entity as EntityId;
    const name = instance.entities.get(entity, Name)?.name;
    const bag = instance.entities.get(entity, Bag);
    if (!instance.entities.has(entity, PlayerControlled) || name === undefined || bag === undefined) return;
    // Whoever kills a player in open PvP has earned the drop; otherwise it is the dead player's own at first.
    const killer = death.killer === null || death.killer === entity ? undefined : (death.killer as EntityId);
    const robbed = killer !== undefined && instance.entities.has(killer, PlayerControlled) && ctx.has('pvp') && ctx.use('pvp').modeAt(entity) === 'on';
    const owner = (robbed ? instance.entities.get(killer, Name)?.name : undefined) ?? name;
    // Counted by kind and not by slot, so splitting a stack saves nothing.
    const kinds = new Set(bag.slots.flatMap((s) => (s === null ? [] : [s.item])));
    const lost: string[] = [];
    for (const id of kinds) {
      const item = inventory.item(id);
      if (item === undefined || !item.tags.includes(config.tag)) continue;
      const count = Math.floor(inventory.count(entity, id) * config.share);
      if (count === 0 || !inventory.take(entity, id, count)) continue;
      // The owner's for the ownership time, then anyone's.
      inventory.spawnGround(instance, { x: death.x, y: death.y, floor: death.floor }, id, count, [owner]);
      lost.push(`${count} ${item.name}`);
    }
    if (lost.length > 0 && ctx.has('chat'))
      ctx.use('chat').system(`You dropped ${lost.join(', ')} where you fell.`, [entity]);
  });

  return { config };
});
