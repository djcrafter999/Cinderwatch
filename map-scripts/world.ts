import type { MapBuilder } from '@flagstone-engine/schema';

/**
 * Builds the maps from nothing: Cinderwatch Outpost (`outpost`) and the
 * Ash-Warren (`ash_warren`) under the waste east of it, joined by portals.
 *
 * The files in content/maps/ are this script's output. To change the maps,
 * edit this script, delete content/maps/ and run:
 *   npx flagstone map script map-scripts/world.ts
 */

/** Global tile IDs of the ash tileset (its tile index + 1). */
const ASH = 1;
const CINDERS = 2;
const ROAD = 3;
const PLANKS = 4;
const WALL = 5;
const CISTERN = 6;
const BURNT_TREE = 7;
const DOOR = 8;
const PAVING = 9;
const TUNNEL_MOUTH = 12;
const CAVE = 13;
const ROCK = 14;
const EMBER_VEIN = 15;
const BONES = 16;
const LANTERN = 17;

const layers = [{ id: 'ground', pass: 'ground' as const }];

function buildOutpost(b: MapBuilder): void {
  const map = b.newMap('outpost', { width: 38, height: 26, tilesets: ['cinderwatch:ash'], layers });
  map.props({
    properties: {
      weather: {
        kinds: [
          { id: 'clear', weight: 7 },
          { id: 'cinderwatch:ash_rain', weight: 2 },
          { id: 'cinderwatch:ash_fog', weight: 1 },
        ],
        changeEveryMs: 300_000,
      },
    },
  });
  map.fill(ASH).scatter(CINDERS, { count: 18, seed: 7, onTile: ASH });

  // The outer wall, and the gate where the road leaves for the waste.
  map.rect(0, 0, 30, 26, WALL, { outline: true });
  map.rect(1, 13, 35, 1, ROAD).set(29, 13, DOOR);

  // The beacon stands in the middle of the square; the road goes round it.
  // It is an NPC, so players can talk to it to feed it; nightwatch lights it.
  map.rect(12, 10, 7, 7, PAVING);

  // The warden's hall (north), the quartermaster's store and the bunkhouse (south).
  map.rect(15, 7, 1, 3, ROAD);
  map.room(12, 2, 7, 5, { floor: PLANKS, wall: WALL, doors: [{ x: 15, y: 6, tile: DOOR }] });
  map.rect(24, 14, 1, 3, ROAD);
  map.room(21, 17, 7, 5, { floor: PLANKS, wall: WALL, doors: [{ x: 24, y: 17, tile: DOOR }] });
  map.rect(6, 14, 1, 3, ROAD);
  map.room(3, 17, 7, 5, { floor: PLANKS, wall: WALL, doors: [{ x: 6, y: 17, tile: DOOR }] });
  map.rect(4, 6, 3, 2, CISTERN);
  for (const [x, y] of [[24, 4], [9, 3], [26, 8], [15, 21], [33, 4], [31, 9], [35, 8], [32, 18], [35, 21], [31, 23]] as const)
    map.set(x, y, BURNT_TREE);

  // Lanterns by the gate and the doors, and along the outer wall.
  for (const [x, y] of [[29, 12], [29, 14], [14, 6], [16, 6], [23, 17], [25, 17], [5, 17], [7, 17], [0, 6], [0, 20], [9, 0], [21, 0], [10, 25], [20, 25], [29, 5], [29, 21]] as const)
    map.set(x, y, LANTERN);
  map.place({ id: 'beacon', type: 'npc_spawner', x: 15, y: 13, props: { npc: 'cinderwatch:beacon' } });

  map.place({ id: 'start', type: 'spawn_point', x: 9, y: 13 });
  map.place({ id: 'warden', type: 'npc_spawner', x: 15, y: 5, props: { npc: 'cinderwatch:warden' } });
  map.place({ id: 'quartermaster', type: 'npc_spawner', x: 24, y: 18, props: { npc: 'cinderwatch:quartermaster' } });
  // Shadow creatures come out of the waste north and south of the road. Shades
  // stay just out of reach of it; the stalkers of a storm at night do not.
  const night = (id: string, npc: string, x: number, y: number, when: 'either' | 'both', respawnMs: number): void => {
    map.place({ id, type: 'night_spawner', x, y, props: { npc: `cinderwatch:${npc}`, when, respawnMs } });
  };
  night('shade_north', 'shade', 34, 3, 'either', 45_000);
  night('shade_north_wall', 'shade', 31, 5, 'either', 45_000);
  night('shade_south', 'shade', 34, 23, 'either', 45_000);
  night('shade_south_wall', 'shade', 31, 21, 'either', 45_000);
  // Inside the walls: only once the beacon's light no longer reaches them.
  night('shade_inside_north', 'shade', 22, 9, 'either', 60_000);
  night('shade_inside_south', 'shade', 18, 20, 'either', 60_000);
  night('stalker_north', 'ash_stalker', 33, 1, 'both', 180_000);
  night('stalker_south', 'ash_stalker', 33, 24, 'both', 180_000);
  map.set(35, 13, TUNNEL_MOUTH);
  map.place({ id: 'to_warren', type: 'portal', x: 35, y: 13, props: { to: { map: 'cinderwatch:ash_warren', x: 3, y: 16 } } });
}

function buildWarren(b: MapBuilder): void {
  const map = b.newMap('ash_warren', { width: 42, height: 32, tilesets: ['cinderwatch:ash'], layers });
  map.props({ properties: { lighting: { ambient: '#1d1720' } } }); // always dark
  map.fill(ROCK).scatter(EMBER_VEIN, { count: 60, seed: 11, onTile: ROCK });

  /** A chamber with its corners left as rock, so it looks dug and not built. */
  const chamber = (x: number, y: number, w: number, h: number): void => {
    map.rect(x + 1, y, w - 2, h, CAVE).rect(x, y + 1, w, h - 2, CAVE);
  };
  chamber(2, 13, 7, 7); // the mouth
  map.rect(9, 15, 5, 2, CAVE);
  chamber(14, 11, 10, 10); // the crossways
  map.rect(18, 8, 2, 3, CAVE);
  chamber(12, 2, 13, 6); // the north nest
  map.rect(18, 21, 2, 3, CAVE);
  chamber(12, 24, 13, 6); // the south nest
  map.rect(24, 15, 6, 2, CAVE);
  chamber(30, 12, 10, 9); // the ember gallery
  map.rect(34, 9, 1, 3, CAVE); // one tile wide: a place to hold
  chamber(29, 2, 11, 7); // the brood den
  // Two pillars to fight around in the crossways.
  map.rect(17, 14, 1, 1, ROCK).rect(20, 17, 1, 1, ROCK);
  map.scatter(BONES, { count: 26, seed: 5, onTile: CAVE });

  map.set(2, 16, TUNNEL_MOUTH);
  map.place({ id: 'to_outpost', type: 'portal', x: 2, y: 16, props: { to: { map: 'cinderwatch:outpost', x: 34, y: 13 } } });
  const spawner = (id: string, npc: string, x: number, y: number, count: number, radius: number, respawnMs: number): void => {
    map.place({ id, type: 'npc_spawner', x, y, props: { npc: `cinderwatch:${npc}`, count, radius, respawnMs } });
  };
  spawner('rats_crossways', 'ash_rat', 19, 14, 2, 3, 20000);
  spawner('rats_north', 'ash_rat', 18, 4, 4, 3, 20000);
  spawner('rats_south', 'ash_rat', 18, 27, 4, 3, 20000);
  spawner('cinder_rats_low', 'cinder_rat', 33, 18, 1, 1, 30000);
  spawner('cinder_rats_high', 'cinder_rat', 37, 14, 1, 1, 30000);
  spawner('broodmother', 'broodmother', 34, 4, 1, 0, 120000);
}

export default (b: MapBuilder): string => {
  buildOutpost(b);
  buildWarren(b);
  return 'Built Cinderwatch Outpost and the Ash-Warren.';
};
