import { kitRpg } from '@flagstone-engine/kit-rpg';
import { defineGame } from '@flagstone-engine/schema';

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
    }),
  ],
});
