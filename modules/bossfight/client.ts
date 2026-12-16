import { defineClient } from '@flagstone-engine/client';
import type {} from '@flagstone-engine/skills/client';
import { bossfightModule, Warned, WarningOver } from './shared.ts';

const COMING = '#ffb040';
const NOW = '#ff3b1f';
/** The tiles turn red this long before the move lands. */
const LAST_MS = 600;

/** Marks the tiles a boss is about to hit. */
export const bossfight = defineClient(bossfightModule, (ctx) => {
  interface Shown {
    readonly tiles: readonly { x: number; y: number }[];
    readonly endsAt: number;
    red: boolean;
  }
  const shown = new Map<number, Shown>();
  const key = (caster: number): string => `bossfight:${caster}`;
  const clear = (caster: number): void => {
    if (shown.delete(caster)) ctx.markTiles(key(caster), []);
  };

  ctx.on(Warned, ({ caster, skill, floor, tiles, ms }) => {
    if (ctx.self() === null || ctx.entity(ctx.self() ?? 0)?.position?.floor !== floor) return;
    shown.set(caster, { tiles, endsAt: performance.now() + ms, red: false });
    ctx.markTiles(key(caster), tiles, COMING);
    ctx.floatText(caster, ctx.use('skills').skill(skill)?.name ?? '', COMING, Math.min(ms, 2000));
  });
  ctx.on(WarningOver, ({ caster }) => clear(caster));
  ctx.onMapEnter(() => {
    for (const caster of [...shown.keys()]) clear(caster);
  });
  ctx.onFrame((now) => {
    for (const [caster, warning] of shown) {
      if (!warning.red && now >= warning.endsAt - LAST_MS) {
        warning.red = true;
        ctx.markTiles(key(caster), warning.tiles, NOW);
      }
      // The server says when it is over; this is for a message that got lost.
      if (now >= warning.endsAt + 1000) clear(caster);
    }
  });
  return {};
});
