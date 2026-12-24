import { defineClient } from '@flagstone-engine/client';
import { emberfallModule } from './shared.ts';

/** Nothing to draw: the npc and lighting modules show the ember. */
export const emberfall = defineClient(emberfallModule, () => ({}));
