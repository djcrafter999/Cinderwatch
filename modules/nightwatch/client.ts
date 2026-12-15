import { defineClient } from '@flagstone-engine/client';
import { nightwatchModule } from './shared.ts';

/** Nothing to draw: the lighting module shows everything this module does. */
export const nightwatch = defineClient(nightwatchModule, () => ({}));
