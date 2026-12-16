import type { EntityId } from '@flagstone-engine/schema';
import { ref, z } from '@flagstone-engine/schema';
import { defineEvent, defineModule } from '@flagstone-engine/sim';

/** The module's config, given next to it in flagstone.config.ts: [bossfight, { ... }]. */
export const BossfightConfigSchema = z.strictObject({
  restMs: z.number().int().min(0).default(2500).describe('Least time between the end of one move and the warning of the next.'),
});
export type BossfightConfig = z.output<typeof BossfightConfigSchema>;

/** One special move: a skill whose tiles light up before it lands. */
export const MoveSchema = z.strictObject({
  skill: ref('skills', 'The skill that lands when the warning is over. Its range and cost do not matter.'),
  at: z
    .enum(['self', 'target', 'farthest'])
    .describe('Aimed at: the boss itself, whoever it is fighting, or the player farthest from it.'),
  warnMs: z.number().int().min(100).describe('How long the tiles are marked before it lands. The boss stands still meanwhile.'),
  everyMs: z.number().int().min(100).describe('Time from one warning until this move is ready again.'),
  firstMs: z.number().int().min(0).default(0).describe('Time from the start of the fight until it is first ready.'),
  below: z.number().min(0).max(1).default(1).describe("Only used at or below this share of the boss's health."),
  status: ref('statuses', 'A status the boss gives itself when the move lands.').optional(),
  shout: z.string().optional().describe('A chat line to everyone in the instance when the warning starts.'),
});
export type Move = z.output<typeof MoveSchema>;

/** `content/bosses/<name>.json`: the moves of one NPC. */
export const BossSchema = z.strictObject({
  npc: ref('npcs', 'The NPC that fights like this.'),
  moves: z.array(MoveSchema).min(1).describe('In order of importance: the first that is ready is used.'),
});

/** A move is coming: these tiles are hit in `ms`. Sent to everyone in the instance. */
export const Warned = defineEvent({
  name: 'bossfight:warned',
  schema: z.strictObject({
    caster: z.number(),
    skill: z.string(),
    floor: z.number(),
    tiles: z.array(z.strictObject({ x: z.number(), y: z.number() })),
    ms: z.number(),
  }),
  broadcast: true,
});
/** The warning is over: the move landed, or will not come. */
export const WarningOver = defineEvent({
  name: 'bossfight:over',
  schema: z.strictObject({ caster: z.number(), landed: z.boolean() }),
  broadcast: true,
});

export const bossfightModule = defineModule({
  id: 'bossfight',
  version: '0.1.0',
  dependsOn: ['stats', 'combat', 'npc', 'skills'],
  optionalDependsOn: ['chat'],
  configSchema: BossfightConfigSchema,
  contentTypes: { bosses: BossSchema },
  events: { Warned, WarningOver },
});

export interface Warning {
  readonly skill: string;
  readonly tiles: readonly { readonly x: number; readonly y: number }[];
  /** Ticks at which the warning started and the move lands. */
  readonly startTick: number;
  readonly endTick: number;
}

/** What other modules and scripts get from ctx.use('bossfight'). */
export interface BossfightApi {
  readonly config: BossfightConfig;
  /** The move a boss is about to land, if any. */
  warning(boss: EntityId): Warning | undefined;
  /** Whether a boss is in a fight now. */
  fighting(boss: EntityId): boolean;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    bossfight: BossfightApi;
  }
}
