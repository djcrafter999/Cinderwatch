import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { run } from '../sim/run.ts';

/**
 * The full sim (`node sim/run.ts`) in short: every role does its job, the
 * log fills, and the same seed gives the same day.
 */

scenario(
  'a few minutes of the sim: every role plays, and the economy log fills',
  async () => {
    const r = await run({ seed: 1, bots: 26, minutes: 4 });
    expect(r.errors).toEqual([]);
    expect(r.hours.length).toBeGreaterThanOrEqual(2);
    const t = r.totals;
    // Gatherers and builders.
    expect(t.picked.timber ?? 0).toBeGreaterThan(10);
    expect(t.picked.stone ?? 0).toBeGreaterThan(5);
    // New delvers kill rats for the warden; traders and everyone sell.
    expect(t.kills.ash_rat ?? 0).toBeGreaterThan(5);
    expect(t.kills.broodmother ?? 0).toBeGreaterThan(0);
    expect(t.goldBySource.sold).toBeGreaterThan(0);
    expect(t.goldDestroyed).toBeGreaterThan(0);
    // Somebody went into the outer waste, and somebody into the Sunken Works.
    expect(t.time.outer_waste ?? 0).toBeGreaterThan(0);
    expect(t.time.sunken_works ?? 0).toBeGreaterThan(0);
    expect(Object.keys(r.roles).sort()).toEqual(['builder', 'gatherer', 'new_delver', 'raider', 'risky_gatherer', 'trader', 'veteran']);
  },
  180_000,
);

scenario(
  'the same seed plays the same day',
  async () => {
    const a = await run({ seed: 4, bots: 10, minutes: 2 });
    const b = await run({ seed: 4, bots: 10, minutes: 2 });
    expect(b.totals).toEqual(a.totals);
    expect(b.players).toEqual(a.players);
  },
  180_000,
);
