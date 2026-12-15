import { minutesOf } from '@flagstone-engine/lighting/shared';
import { defineServer } from '@flagstone-engine/server';
import type {} from '@flagstone-engine/weather/shared';
import { type NightwatchApi, nightwatchModule } from './shared.ts';

export const nightwatch = defineServer(nightwatchModule, (ctx): NightwatchApi => {
  const { config } = ctx;
  const lighting = ctx.use('lighting');

  const start = minutesOf(config.nightStart) / (24 * 60);
  const end = minutesOf(config.nightEnd) / (24 * 60);
  const isNight = (): boolean => {
    const now = lighting.fraction();
    return start <= end ? now >= start && now < end : now >= start || now < end;
  };

  const weather = ctx.use('weather');
  const isStorm = (): boolean => weather.current(config.surface) !== null;

  // Everyone carries a lantern. The light goes with them through portals;
  // setting it on every arrival also covers a reconnect.
  ctx.onPlayerArrive((_instance, entity) => {
    lighting.setLight(entity, config.lantern);
  });

  return { config, isNight, isStorm };
});
