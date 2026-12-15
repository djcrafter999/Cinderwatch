import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { BROODMOTHER, type FightPlan, winRate } from './balance.ts';

/**
 * Win rates of new (level 1) players, who attack and cast Firebolt but use
 * no potions. The targets are in docs/design.md; the bounds here are a
 * little wider, so only a real balance change fails them.
 */
const RUNS = 60;

const between = (rate: number, low: number, high: number): void => {
  expect(rate).toBeGreaterThanOrEqual(low);
  expect(rate).toBeLessThanOrEqual(high);
};

scenario(
  'the Broodmother is a fight for two: hopeless alone, close for a pair, safe for three',
  async (t) => {
    between(await winRate(t, BROODMOTHER, 1, RUNS), 0, 0.05);
    between(await winRate(t, BROODMOTHER, 2, RUNS), 0.45, 0.75);
    between(await winRate(t, BROODMOTHER, 3, RUNS), 0.85, 1);
  },
  120_000,
);

scenario(
  'one new player beats one cinder rat',
  async (t) => {
    const gallery: FightPlan = { enemy: 'Cinder Rat', map: BROODMOTHER.map, at: [[33, 15]] };
    const rate = await winRate(t, gallery, 1, RUNS);
    between(rate, 0.85, 1);
  },
  120_000,
);
