import { LightSchema, TimeText } from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';

/** The module's config, given next to it in flagstone.config.ts: [nightwatch, { ... }]. */
export const NightwatchConfigSchema = z.strictObject({
  nightStart: TimeText.default('21:30').describe('When night falls (HH:MM).'),
  nightEnd: TimeText.default('04:42').describe('When night ends (HH:MM).'),
  surface: z.string().default('cinderwatch:outpost').describe('The map whose weather counts.'),
  sameSky: z
    .array(z.string())
    .default(['cinderwatch:frontier'])
    .describe('Other maps under the same sky: their weather follows the surface.'),
  camp: z
    .strictObject({
      tileset: z.string().default('cinderwatch:ash'),
      wards: z
        .array(z.strictObject({ index: z.number().int().min(0), radius: z.number().int().min(1).max(16) }))
        .default([{ index: 29, radius: 8 }, { index: 31, radius: 14 }])
        .describe('Fires players build (tile index), and how close to each night spawners stay empty.'),
    })
    .prefault({})
    .describe('Fires players build: nothing comes out of the dark near one.'),
  lantern: LightSchema.prefault({ radius: 5, color: '#ffcf8a', intensity: 0.75, flicker: 0.08 }).describe(
    'The light every player carries.',
  ),
  beacon: z
    .strictObject({
      npc: z.string().default('cinderwatch:beacon').describe('The NPC that is the beacon.'),
      burnMs: z.number().int().min(1000).default(80 * 60_000).describe('How long a full beacon burns.'),
      start: z.number().min(0).max(1).default(0.6).describe('Fuel in a new world, 0..1.'),
      low: z.number().min(0).max(1).default(0.34).describe('Below this, everyone is warned.'),
      radius: z
        .tuple([z.number().positive(), z.number().positive().max(32)])
        .default([5, 14])
        .describe('Light radius when empty and when full.'),
      color: z.string().default('#ffb060').describe('Colour of its light.'),
      fuel: z
        .record(z.string(), z.number().positive())
        .default({ 'cinderwatch:ember_shard': 0.05, 'cinderwatch:cinder_heart': 0.4 })
        .describe('Items it burns, and how much of a full beacon each gives.'),
    })
    .prefault({})
    .describe('The beacon: its fuel sets how far its light reaches.'),
  sounds: z
    .strictObject({
      nightfall: z.string().default('cinderwatch:nightfall').describe('Everyone hears it when the Shades come out.'),
      stalkers: z.string().default('cinderwatch:stalkers').describe('Everyone hears it when a storm at night brings the stalkers.'),
      lightBack: z.string().default('cinderwatch:light_back').describe('Everyone hears it when the dark is over.'),
      beaconLow: z.string().default('cinderwatch:beacon_low').describe('Everyone hears it when the beacon gets low.'),
      beaconFed: z.string().default('cinderwatch:beacon_fed').describe('Heard round the beacon when fuel goes on it.'),
      beaconFire: z.string().default('cinderwatch:beacon_fire').describe('The fire itself, heard near the beacon.'),
      beaconFireMs: z.number().int().min(500).default(4400).describe('Time from one clip of the fire to the next.'),
    })
    .prefault({})
    .describe('Sounds (content/sounds) that go with all this, when the audio module is enabled.'),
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
  dependsOn: ['lighting', 'weather', 'npc', 'inventory', 'dialogue'],
  optionalDependsOn: ['chat', 'audio'],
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
  /** How full the beacon is, 0..1. */
  fuel(): number;
  /** Sets the fuel, 0..1. */
  setFuel(amount: number): void;
  /** Adds fuel, up to full. */
  addFuel(amount: number): void;
  /** How much fuel one of an item gives; 0 for what does not burn. */
  fuelOf(item: string): number;
  /** Tiles the beacon's light reaches now. Night spawners inside it stay empty. */
  beaconRadius(): number;
  /** The living creatures the night spawners brought. */
  shadows(): readonly EntityId[];
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    nightwatch: NightwatchApi;
  }
}
