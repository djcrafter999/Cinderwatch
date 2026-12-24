import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { BROODMOTHER, type FightPlan, STOKER, winRate } from './balance.ts';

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

/** A fight on the waste strip with a creature that only comes in the dark. */
const onTheWaste = (npc: string, enemy: string): FightPlan => ({
  enemy,
  map: 'cinderwatch:outpost',
  spawn: [npc, 33, 16],
  at: [[33, 18], [34, 18], [32, 18], [33, 19], [34, 19]],
});

scenario(
  'a shade is a gamble alone and safe for two; an ash stalker takes three or more',
  async (t) => {
    const shade = onTheWaste('shade', 'Shade');
    between(await winRate(t, shade, 1, RUNS), 0.3, 0.8);
    between(await winRate(t, shade, 2, RUNS), 0.95, 1);
    const stalker = onTheWaste('ash_stalker', 'Ash Stalker');
    between(await winRate(t, stalker, 2, RUNS), 0, 0.05);
    between(await winRate(t, stalker, 3, RUNS), 0.45, 0.8);
    between(await winRate(t, stalker, 4, RUNS), 0.95, 1);
  },
  240_000,
);

/** The deep Warren, for players who come with a short sword and a scrap coat. Fought on the open square. */
const inTheDeep = (npc: string, enemy: string, level: number): FightPlan => ({
  enemy,
  map: 'cinderwatch:outpost',
  spawn: [npc, 9, 14],
  at: [[9, 10], [8, 10], [10, 10], [9, 11], [10, 11]],
  level,
  gear: ['short_sword', 'scrap_coat'],
});

scenario(
  'the deep Warren: crawlers are safe one at a time, husks and spitters are a gamble alone and safe for two',
  async (t) => {
    between(await winRate(t, inTheDeep('soot_crawler', 'Soot Crawler', 3), 1, RUNS), 0.9, 1);
    const husk = inTheDeep('works_husk', 'Works Husk', 3);
    between(await winRate(t, husk, 1, RUNS), 0.3, 0.8);
    between(await winRate(t, husk, 2, RUNS), 0.95, 1);
    const spitter = inTheDeep('ember_spitter', 'Ember Spitter', 4);
    between(await winRate(t, spitter, 1, RUNS), 0.3, 0.8);
    between(await winRate(t, spitter, 2, RUNS), 0.95, 1);
  },
  240_000,
);

scenario(
  'the Slag Hulk is a fight for three: hopeless for two, safe for four',
  async (t) => {
    const hulk = inTheDeep('slag_hulk', 'Slag Hulk', 4);
    between(await winRate(t, hulk, 2, RUNS), 0, 0.05);
    between(await winRate(t, hulk, 3, RUNS), 0.3, 0.8);
    between(await winRate(t, hulk, 4, RUNS), 0.95, 1);
    // One player with Venom Strike helps a lot, but does not replace the third player.
    const venom = { ...hulk, skills: ['venom_strike'] };
    between(await winRate(t, venom, 2, RUNS), 0, 0.05);
    between(await winRate(t, venom, 3, RUNS), 0.6, 1);
    // A supper helps three players a lot too, and two still cannot do it.
    const fed = { ...hulk, fed: true };
    between(await winRate(t, fed, 2, RUNS), 0, 0.1);
    between(await winRate(t, fed, 3, RUNS), 0.75, 1);
  },
  240_000,
);

scenario(
  'the Old Stoker is a fight for three to five who keep off the marked tiles, and hopeless for a party that does not',
  async (t) => {
    between(await winRate(t, STOKER, 1, 20), 0, 0);
    between(await winRate(t, STOKER, 2, RUNS), 0, 0.05);
    between(await winRate(t, STOKER, 3, RUNS), 0.2, 0.65);
    between(await winRate(t, STOKER, 4, RUNS), 0.85, 1);
    between(await winRate(t, STOKER, 5, RUNS), 0.95, 1);
    between(await winRate(t, { ...STOKER, dodge: false }, 4, RUNS), 0, 0.1);
  },
  240_000,
);
