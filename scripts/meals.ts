import type {} from '@flagstone-engine/chat/shared';
import type {} from '@flagstone-engine/inventory/shared';
import { type EntityId, z } from '@flagstone-engine/schema';
import { defineScript } from '@flagstone-engine/sim';
import type {} from '@flagstone-engine/skills/shared';
import type {} from '@flagstone-engine/stats/shared';

const Meal = z.strictObject({ price: z.number().int().min(1), status: z.string().optional() });

/**
 * A meal at the bunkhouse (`content/dialogues/cook.json`): costs `price`
 * gold, brings health back to full and, with `status`, leaves the eater well
 * fed. The gold is gone: meals are what keeps gold from piling up.
 */
export const serveMeal = defineScript<{ player: EntityId; args: Record<string, unknown> }>('cinderwatch:serve_meal', (ctx, { player, args }) => {
  const { price, status } = Meal.parse(args);
  if (!ctx.has('stats') || !ctx.has('inventory') || !ctx.use('inventory').addCurrency(player, -price)) return;
  // The status first: it raises the most health there can be.
  if (status !== undefined && ctx.has('skills')) ctx.use('skills').applyStatus(player, status);
  const stats = ctx.use('stats');
  stats.heal(player, stats.resource(player, 'health')?.max ?? 0);
});
