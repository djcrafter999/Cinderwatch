import { LightSchema, TimeText } from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';

/** The module's config, given next to it in flagstone.config.ts: [nightwatch, { ... }]. */
export const NightwatchConfigSchema = z.strictObject({
  nightStart: TimeText.default('21:30').describe('When night falls (HH:MM).'),
  nightEnd: TimeText.default('04:42').describe('When night ends (HH:MM).'),
  surface: z.string().default('cinderwatch:outpost').describe('The map whose weather counts.'),
  lantern: LightSchema.prefault({ radius: 5, color: '#ffcf8a', intensity: 0.75, flicker: 0.08 }).describe(
    'The light every player carries.',
  ),
});
export type NightwatchConfig = z.output<typeof NightwatchConfigSchema>;

/** A placed `night_spawner`: where creatures come out of the dark. */
export const NightSpawnerSchema = z.strictObject({
  npc: z.string().describe('The npcs content ID to spawn.'),
  when: z
    .enum(['either', 'both'])
    .default('either')
    .describe('`either`: at night or in a storm. `both`: only in a storm at night.'),
  count: z.number().int().min(1).max(20).default(1).describe('How many it keeps alive.'),
  respawnMs: z.number().int().min(1000).default(60_000).describe('Time from a death until the next one comes.'),
});

export const nightwatchModule = defineModule({
  id: 'nightwatch',
  version: '0.1.0',
  dependsOn: ['lighting', 'weather', 'npc'],
  optionalDependsOn: ['chat'],
  configSchema: NightwatchConfigSchema,
  entityTypes: { night_spawner: NightSpawnerSchema },
});

/** What other modules and scripts get from ctx.use('nightwatch'). */
export interface NightwatchApi {
  readonly config: NightwatchConfig;
  /** Whether it is night on the surface. */
  isNight(): boolean;
  /** Whether ash rain or fog is over the surface. */
  isStorm(): boolean;
  /** The living creatures the night spawners brought. */
  shadows(): readonly EntityId[];
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    nightwatch: NightwatchApi;
  }
}
