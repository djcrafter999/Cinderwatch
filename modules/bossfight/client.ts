import { defineClient, type EffectItem } from '@flagstone-engine/client';
import type {} from '@flagstone-engine/skills/client';
import { bossfightModule, Warned, WarningOver } from './shared.ts';

const COMING = '#ffb040';
const NOW = '#ff3b1f';
/** The tiles turn red this long before the move lands. */
const LAST_MS = 600;
/** Drawn across the red tiles, so that nobody has to tell red from yellow. */
const CROSS = 0xffffff;

/** A cross over each tile, for the last moment before a move lands. */
export function crosses(tiles: readonly { readonly x: number; readonly y: number }[], floor: number): EffectItem[] {
  const [near, far] = [0.25, 0.75];
  const look = { kind: 'line', floor, color: CROSS, alpha: 0.8, width: 0.07 } as const;
  return tiles.flatMap(({ x, y }) => [
    { ...look, x1: x + near, y1: y + near, x2: x + far, y2: y + far },
    { ...look, x1: x + far, y1: y + near, x2: x + near, y2: y + far },
  ]);
}

/** Marks the tiles a boss is about to hit. */
export const bossfight = defineClient(bossfightModule, (ctx) => {
  interface Shown {
    readonly tiles: readonly { x: number; y: number }[];
    readonly floor: number;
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
    shown.set(caster, { tiles, floor, endsAt: performance.now() + ms, red: false });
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
  ctx.effect({
    id: 'bossfight:crosses',
    slot: 'world',
    draw: () => [...shown.values()].flatMap((w) => (w.red ? crosses(w.tiles, w.floor) : [])),
  });
  return {};
});
