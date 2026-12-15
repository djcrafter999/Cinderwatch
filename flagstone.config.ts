import { kitRpg } from '@flagstone-engine/kit-rpg';
import { defineGame } from '@flagstone-engine/schema';

export default defineGame({
  id: 'cinderwatch',
  name: 'Cinderwatch',
  version: '0.1.0',
  tileSize: 32,
  startMap: 'cinderwatch:town',
  startPosition: { x: 6, y: 9 },
  player: { sprite: 'cinderwatch:character', speedMs: 200 },
  modules: [
    // Every RPG module (`npx flagstone docs modules`); override a module's config by its ID, `false` drops one.
    ...kitRpg({
      inventory: { currency: { name: 'gold', sprite: 'cinderwatch:items' }, groundSprite: 'cinderwatch:items' },
      skills: { startingSkills: ['cinderwatch:firebolt'] },
    }),
  ],
});
