import { audio } from '@flagstone-engine/audio';
import { kitRpg } from '@flagstone-engine/kit-rpg';
import { lighting } from '@flagstone-engine/lighting';
import { defineGame } from '@flagstone-engine/schema';
import { weather } from '@flagstone-engine/weather';
import { bossfight } from '#bossfight';
import { emberfall } from '#emberfall';
import { nightwatch } from '#nightwatch';
import { salvage } from '#salvage';

export default defineGame({
  id: 'cinderwatch',
  name: 'Cinderwatch',
  version: '0.1.0',
  tileSize: 32,
  startMap: 'cinderwatch:outpost',
  startPosition: { x: 9, y: 13 },
  player: { sprite: 'cinderwatch:delver', speedMs: 200 },
  modules: [
    // Every RPG module (`npx flagstone docs modules`); override a module's config by its ID, `false` drops one.
    ...kitRpg({
      inventory: { currency: { name: 'gold', sprite: 'cinderwatch:salvage' }, groundSprite: 'cinderwatch:salvage' },
      skills: { startingSkills: ['cinderwatch:firebolt'] },
      // One plot of their own per player, and one more per guild (claimed by its leader or an officer).
      building: { requirePlot: true, maxPlots: 1, maxGuildPlots: 1 },
      // Players fight players only in the outer waste (past its trail head); never in the outpost or on the frontier.
      pvp: { maps: { 'cinderwatch:outpost': 'off', 'cinderwatch:frontier': 'off', 'cinderwatch:outer_waste': 'on' } },
    }),
    [
      lighting,
      {
        // 40 real minutes: 28 of day and 12 of night (nightwatch: 21:30 to 04:42).
        dayLengthMs: 40 * 60_000,
        startTime: '08:00',
        palette: [
          { at: '00:00', ambient: '#1c2140' },
          { at: '04:42', ambient: '#2a2f52' },
          { at: '05:45', ambient: '#b8a3a0' },
          { at: '07:00', ambient: '#ffffff' },
          { at: '19:00', ambient: '#ffffff' },
          { at: '20:30', ambient: '#c0a49a' },
          { at: '21:30', ambient: '#242949' },
        ],
      },
    ],
    [weather, { fadeMs: 6000 }],
    [audio, {}],
    [bossfight, {}],
    [nightwatch, { sameSky: ['cinderwatch:frontier', 'cinderwatch:outer_waste'] }],
    [salvage, {}],
    [emberfall, {}],
  ],
});
