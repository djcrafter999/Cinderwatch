import type {} from '@flagstone-engine/chat/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineScript } from '@flagstone-engine/sim';

/**
 * The trigger at the end of the frontier trail (`waste_warning`): whoever
 * walks up to the way into the outer waste is told that players fight
 * players there, before they step through.
 */
export const wasteWarning = defineScript<{ entity: EntityId; trigger: string }>('cinderwatch:waste_warning', (ctx, { entity }) => {
  if (!ctx.has('chat')) return;
  ctx.use('chat').system('The outer waste lies ahead. Past the signs, other players can attack you.', [entity]);
});
