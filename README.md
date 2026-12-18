# Cinderwatch

A co-op frontier town and delve RPG for 10 to 50 players, made with
Flagstone. Your expedition company holds an outpost on the edge of an ash
waste, and goes down into the Ash-Warren for the fuel that keeps its
beacon burning. `docs/design.md` says what is in the game now.

- `flagstone.config.ts`: settings and modules (the RPG kit: `kitRpg()`).
- `content/`: tilesets, sprites, items, loot tables, NPCs, dialogues,
  quests, the shop and the maps (`outpost`, `ash_warren`).
- `map-scripts/world.ts`: the script that builds the maps.
- `art-scripts/ash.mjs`: the script that draws the art, with
  `art-scripts/lib/pixelkit.mjs` (the canvas and PNG writer from the
  flagstone-studio pixel-art skill).
- `scripts/`: the potion.
- `tests/`: scenario tests that play the game headless.

It needs the Node version in `.nvmrc`. Commands, run in this folder:

```
npm ci                         install
npx flagstone validate         check everything
npx flagstone test             play the scenario tests
npx flagstone dev              play it: open the printed URL
npx flagstone map ascii outpost   look at a map as text
```
