import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';

/** The module's config, given next to it in flagstone.config.ts: [salvage, { ... }]. */
export const SalvageConfigSchema = z.strictObject({
  tag: z.string().min(1).default('salvage').describe('Items with this tag can be lost.'),
  share: z.number().min(0).max(1).default(0.5).describe('Share of each kind a dead player drops, rounded down.'),
});
export type SalvageConfig = z.output<typeof SalvageConfigSchema>;

export const salvageModule = defineModule({
  id: 'salvage',
  version: '0.1.0',
  dependsOn: ['combat', 'inventory'],
  optionalDependsOn: ['chat', 'pvp'],
  configSchema: SalvageConfigSchema,
});

/** What other modules and scripts get from ctx.use('salvage'). */
export interface SalvageApi {
  readonly config: SalvageConfig;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    salvage: SalvageApi;
  }
}
