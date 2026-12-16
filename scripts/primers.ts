import type {} from '@flagstone-engine/chat/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineScript } from '@flagstone-engine/sim';
import type {} from '@flagstone-engine/skills/shared';

/** The skill each primer teaches. */
const TEACHES: Readonly<Record<string, string>> = {
  'cinderwatch:frost_primer': 'cinderwatch:frost_nova',
  'cinderwatch:venom_primer': 'cinderwatch:venom_strike',
};

/**
 * The primers (`content/items/items.json` onUse): the reader learns the
 * skill and the book is used up. Whoever knows it already keeps the book,
 * to give to somebody else; that is why the items have `consume: false`.
 */
export const readPrimer = defineScript<{ user: EntityId; item: string }>('cinderwatch:read_primer', (ctx, { user, item }) => {
  const id = TEACHES[item];
  if (id === undefined || !ctx.has('skills') || !ctx.has('inventory')) return;
  const skills = ctx.use('skills');
  const learned = skills.learn(user, id);
  if (learned) ctx.use('inventory').take(user, item, 1);
  if (!ctx.has('chat')) return;
  const name = skills.skill(id)?.name ?? id;
  ctx.use('chat').system(learned ? `You learned ${name}.` : `You know ${name} already.`, [user]);
});
