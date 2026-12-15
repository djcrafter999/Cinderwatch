import { defineClient } from '@flagstone-engine/client';
import { salvageModule } from './shared.ts';

/** Nothing to draw: the inventory module shows what lies on the ground. */
export const salvage = defineClient(salvageModule, () => ({}));
