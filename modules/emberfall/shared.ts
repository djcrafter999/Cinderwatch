import { LightSchema } from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';

/** The module's config, given next to it in flagstone.config.ts: [emberfall, { ... }]. */
export const EmberfallConfigSchema = z.strictObject({
  npc: z.string().default('cinderwatch:fallen_ember').describe('The NPC that lies where an ember fell.'),
  everyMs: z.number().int().min(1000).default(4 * 60_000).describe('Time between two falls, while somebody is online.'),
  lastsMs: z.number().int().min(1000).default(4 * 60_000).describe('How long an ember stays before it goes cold.'),
  light: LightSchema.prefault({ radius: 9, color: '#ff8a3c', intensity: 1.1, flicker: 0.2 }).describe('The light it gives.'),
});
export type EmberfallConfig = z.output<typeof EmberfallConfigSchema>;

/** A placed `ember_site`: one of the places an ember can fall. */
export const EmberSiteSchema = z.strictObject({
  name: z.string().min(1).describe('Where this is, as everyone reads it in chat ("in the west").'),
});

export const emberfallModule = defineModule({
  id: 'emberfall',
  version: '0.1.0',
  dependsOn: ['lighting', 'npc'],
  optionalDependsOn: ['chat'],
  configSchema: EmberfallConfigSchema,
  entityTypes: { ember_site: EmberSiteSchema },
});

export interface FallenEmber {
  readonly entity: EntityId;
  readonly mapId: string;
  readonly x: number;
  readonly y: number;
  readonly name: string;
}

/** What other modules and scripts get from ctx.use('emberfall'). */
export interface EmberfallApi {
  readonly config: EmberfallConfig;
  /** The ember lying in the waste now, if there is one. */
  current(): FallenEmber | undefined;
  /** Lets one fall now (admins and tests); false if one lies there already or there is no site. */
  fall(): boolean;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    emberfall: EmberfallApi;
  }
}
