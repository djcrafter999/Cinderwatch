import type { MapBuilder } from '@flagstone-engine/schema';

/**
 * Builds the maps from nothing: Cinderwatch Outpost (`outpost`), the
 * frontier south of it (`frontier`), the outer waste past that (`outer_waste`) and, under
 * the waste east of it, the Ash-Warren (`ash_warren`), the Sunken Works
 * (`sunken_works`), the Ember Deep (`ember_deep`) and the Kiln Vault
 * (`kiln_vault`), joined by portals.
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
const WORKS_FLOOR = 18;
const WORKS_WALL = 19;
const WORKS_LAMP = 20;
const SLAG = 21;
const DEEP_FLOOR = 23;
const DEEP_ROCK = 24;
const WORKS_BONES = 25;
const DEEP_BONES = 26;
const DEEP_ASH = 27;
const STAKE = 28;
const WARNING_SIGN = 35;

const layers = [{ id: 'ground', pass: 'ground' as const }];

/** A faint glow on a way up or down, so it can be found in the dark. */
const glow = (map: ReturnType<MapBuilder['newMap']>, id: string, x: number, y: number): void => {
  map.place({ id, type: 'light', x, y, props: { radius: 3, color: '#ffcf8a', intensity: 0.6, flicker: 0.1 } });
};

/** `count` enemies within `radius` tiles of a spot; each comes back `respawnS` seconds after it dies. */
const enemies = (map: ReturnType<MapBuilder['newMap']>, id: string, npc: string, x: number, y: number, count: number, radius: number, respawnS: number): void => {
  map.place({ id, type: 'npc_spawner', x, y, props: { npc: `cinderwatch:${npc}`, count, radius, respawnMs: respawnS * 1000 } });
};

/** Things to gather, one on each spot; each grows or falls in again `respawnS` seconds after it was taken. They block the way. */
const gathering = (map: ReturnType<MapBuilder['newMap']>, npc: string, respawnS: number, spots: readonly (readonly [number, number])[]): void => {
  for (const [i, [x, y]] of spots.entries()) enemies(map, `${npc}_${i + 1}`, npc, x, y, 1, 0, respawnS);
};

function buildOutpost(b: MapBuilder): void {
  const map = b.newMap('outpost', { width: 38, height: 26, tilesets: ['cinderwatch:ash'], layers });
  map.props({
    properties: {
      music: 'cinderwatch:music_outpost',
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

  // The outer wall, and the gate where the road leaves for the waste: three
  // tiles wide, so a crowd gets through and nobody blocks it by standing in it.
  map.rect(0, 0, 30, 26, WALL, { outline: true });
  map.rect(1, 13, 35, 1, ROAD).rect(27, 12, 4, 3, ROAD).rect(29, 12, 1, 3, DOOR);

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
  for (const [x, y] of [[29, 11], [29, 15], [14, 6], [16, 6], [23, 17], [25, 17], [5, 17], [7, 17], [0, 6], [0, 20], [9, 0], [21, 0], [10, 25], [20, 25], [29, 5], [29, 21]] as const)
    map.set(x, y, LANTERN);
  map.place({ id: 'beacon', type: 'npc_spawner', x: 15, y: 13, props: { npc: 'cinderwatch:beacon' } });

  map.place({ id: 'start', type: 'spawn_point', x: 9, y: 13 });
  map.place({ id: 'warden', type: 'npc_spawner', x: 15, y: 5, props: { npc: 'cinderwatch:warden' } });
  map.place({ id: 'quartermaster', type: 'npc_spawner', x: 24, y: 18, props: { npc: 'cinderwatch:quartermaster' } });
  // Beside the door and not behind it, so nobody is shut in or out.
  map.place({ id: 'cook', type: 'npc_spawner', x: 5, y: 18, props: { npc: 'cinderwatch:cook' } });
  // Shadow creatures come out of the waste north and south of the road. Shades
  // stay just out of reach of it; the stalkers of a storm at night do not.
  const night = (id: string, npc: string, x: number, y: number, when: 'either' | 'both', respawnMs: number): void => {
    map.place({ id, type: 'night_spawner', x, y, props: { npc: `cinderwatch:${npc}`, when, respawnMs } });
  };
  night('shade_north', 'shade', 34, 3, 'either', 45_000);
  night('shade_north_wall', 'shade', 31, 5, 'either', 45_000);
  night('shade_south', 'shade', 35, 22, 'either', 45_000);
  night('shade_south_wall', 'shade', 31, 21, 'either', 45_000);
  // Inside the walls: only once the beacon's light no longer reaches them.
  night('shade_inside_north', 'shade', 22, 9, 'either', 60_000);
  night('shade_inside_south', 'shade', 18, 20, 'either', 60_000);
  night('stalker_north', 'ash_stalker', 33, 1, 'both', 180_000);
  night('stalker_south', 'ash_stalker', 33, 24, 'both', 180_000);
  // Timber, on the waste only: by day it is quiet there.
  gathering(map, 'dead_tree', 90, [[32, 7], [36, 5], [36, 10], [36, 18], [31, 19], [36, 23]]);
  // The trail south, past where the Shades gather, to the frontier.
  map.rect(33, 14, 1, 12, ROAD);
  map.place({ id: 'to_frontier', type: 'portal', x: 33, y: 25, props: { to: { map: 'cinderwatch:frontier', x: 30, y: 2 } } });
  map.set(35, 13, TUNNEL_MOUTH);
  map.place({ id: 'to_warren', type: 'portal', x: 35, y: 13, props: { to: { map: 'cinderwatch:ash_warren', x: 3, y: 16 } } });
}

/**
 * The frontier: open waste south of the outpost, where players claim plots
 * and build. What they build is saved, so a plot must never move: add new
 * ones instead. Off the trails the ash is deep and slow to walk through.
 */
function buildFrontier(b: MapBuilder): void {
  const map = b.newMap('frontier', { width: 60, height: 42, tilesets: ['cinderwatch:ash'], layers });
  map.props({ persistence: { tiles: true, entities: true }, properties: { music: 'cinderwatch:music_frontier' } });
  map.fill(DEEP_ASH);
  // Where the wind has scoured the ash thin: easier going, and where the trees stood.
  for (const [x, y, w, h] of [[2, 32, 13, 8], [17, 33, 11, 7], [33, 32, 12, 8], [47, 33, 11, 7], [13, 1, 10, 3], [40, 1, 12, 3], [24, 15, 5, 4], [32, 25, 3, 5]] as const)
    map.rect(x + 1, y, w - 2, h, ASH).rect(x, y + 1, w, h - 2, ASH);
  map.rect(30, 0, 1, 42, ROAD).rect(3, 12, 54, 1, ROAD).rect(3, 22, 54, 1, ROAD);

  // Twelve plots of 8 by 6, each next to a trail, with a stake off every corner.
  const names = ['Northwest', 'North', 'North Trail', 'Northeast', 'West', 'Crossways', 'East Crossways', 'East', 'Southwest', 'South', 'South Trail', 'Southeast'];
  const plots = [5, 14, 24].flatMap((y) => [5, 17, 36, 48].map((x) => [x, y] as const));
  for (const [i, [x, y]] of plots.entries()) {
    map.place({ id: `plot_${i + 1}`, type: 'building_plot', x, y, props: { width: 8, height: 6, name: names[i] } });
    for (const sx of [x - 1, x + 8]) for (const sy of [y - 1, y + 6]) map.set(sx, sy, STAKE);
  }
  map.scatter(BURNT_TREE, { count: 16, seed: 51, onTile: ASH }).scatter(CINDERS, { count: 26, seed: 52, onTile: ASH });
  // What is left of two outlying works, and the scrap in them.
  for (const [x, y] of [[3, 38], [4, 38], [5, 38], [3, 39], [3, 40], [7, 40], [55, 38], [56, 38], [57, 38], [57, 39], [53, 40]] as const) map.set(x, y, WORKS_WALL);

  map.place({ id: 'to_outpost', type: 'portal', x: 30, y: 0, props: { to: { map: 'cinderwatch:outpost', x: 33, y: 23 } } });
  // The trail goes on south into the outer waste, where players fight players: signs on both sides, and a word in chat.
  map.set(29, 41, WARNING_SIGN).set(31, 41, WARNING_SIGN);
  map.place({ id: 'waste_warning', type: 'trigger', x: 30, y: 39, props: { onEnter: 'cinderwatch:waste_warning' } });
  map.place({ id: 'to_waste', type: 'portal', x: 30, y: 41, props: { to: { map: 'cinderwatch:outer_waste', x: 28, y: 2 } } });
  // Materials grow wild south of the plots and between them; scrap is scarce up here.
  gathering(map, 'dead_tree', 90, [[14, 9], [45, 8], [15, 26], [45, 27], [8, 35], [20, 37], [40, 35], [53, 37]]);
  gathering(map, 'rubble', 90, [[27, 16], [34, 25], [13, 34], [26, 36], [47, 34]]);
  gathering(map, 'scrap_heap', 150, [[5, 39], [56, 39]]);
  // Shades at night and in storms, unless a camp burns near where they gather.
  for (const [i, [x, y]] of ([[25, 8], [35, 18], [25, 28], [11, 32], [49, 32]] as const).entries())
    map.place({ id: `shade_${i + 1}`, type: 'night_spawner', x, y, props: { npc: 'cinderwatch:shade', when: 'either', respawnMs: 45_000 } });
}

function buildWarren(b: MapBuilder): void {
  const map = b.newMap('ash_warren', { width: 42, height: 32, tilesets: ['cinderwatch:ash'], layers });
  map.props({ properties: { lighting: { ambient: '#1d1720' }, music: 'cinderwatch:music_ash_warren' } }); // always dark
  map.fill(ROCK).scatter(EMBER_VEIN, { count: 60, seed: 11, onTile: ROCK });

  /** A chamber with its corners left as rock, so it looks dug and not built. */
  const chamber = (x: number, y: number, w: number, h: number): void => {
    map.rect(x + 1, y, w - 2, h, CAVE).rect(x, y + 1, w, h - 2, CAVE);
  };
  chamber(2, 13, 7, 7); // the mouth
  // The two passages everyone uses are four tiles wide, so parties going both ways get past each other.
  map.rect(9, 14, 5, 4, CAVE);
  chamber(14, 11, 10, 10); // the crossways
  map.rect(18, 8, 2, 3, CAVE);
  chamber(12, 2, 13, 6); // the north nest
  map.rect(18, 21, 2, 3, CAVE);
  chamber(12, 24, 13, 6); // the south nest
  map.rect(24, 14, 6, 4, CAVE);
  chamber(30, 12, 10, 9); // the ember gallery
  // Two ways up, each one tile wide: a place to hold, and a way past whoever holds it.
  map.rect(34, 9, 1, 3, CAVE).rect(37, 9, 1, 3, CAVE);
  chamber(29, 2, 11, 7); // the brood den
  map.rect(40, 5, 1, 6, CAVE); // behind her: the way down
  // Two pillars to fight around in the crossways.
  map.rect(17, 14, 1, 1, ROCK).rect(20, 17, 1, 1, ROCK);
  map.scatter(BONES, { count: 26, seed: 5, onTile: CAVE });

  map.set(2, 16, TUNNEL_MOUTH);
  map.place({ id: 'to_outpost', type: 'portal', x: 2, y: 16, props: { to: { map: 'cinderwatch:outpost', x: 34, y: 13 } } });
  map.set(40, 10, TUNNEL_MOUTH);
  glow(map, 'way_down', 40, 10);
  map.place({ id: 'to_works', type: 'portal', x: 40, y: 10, props: { to: { map: 'cinderwatch:sunken_works', x: 3, y: 6 } } });
  enemies(map, 'rats_crossways', 'ash_rat', 19, 14, 2, 3, 20);
  enemies(map, 'rats_north', 'ash_rat', 18, 4, 4, 3, 20);
  enemies(map, 'rats_south', 'ash_rat', 18, 27, 4, 3, 20);
  enemies(map, 'cinder_rats_low', 'cinder_rat', 33, 18, 1, 1, 30);
  enemies(map, 'cinder_rats_high', 'cinder_rat', 37, 14, 1, 1, 30);
  enemies(map, 'broodmother', 'broodmother', 34, 4, 1, 0, 120);
  gathering(map, 'rubble', 90, [[4, 14], [6, 18], [15, 19], [22, 12], [23, 5], [13, 26]]);
}

/** Floor 2: halls somebody built here long before the outpost. Two ways round to the shaft. */
function buildWorks(b: MapBuilder): void {
  const map = b.newMap('sunken_works', { width: 48, height: 34, tilesets: ['cinderwatch:ash'], layers });
  map.props({ properties: { lighting: { ambient: '#12151a' }, music: 'cinderwatch:music_sunken_works' } });
  map.fill(ROCK).scatter(EMBER_VEIN, { count: 14, seed: 21, onTile: ROCK });
  const hall = (x: number, y: number, w: number, h: number): void => {
    map.room(x, y, w, h, { floor: WORKS_FLOOR, wall: WORKS_WALL });
  };
  const each = (tile: number, spots: readonly (readonly [number, number])[]): void => {
    for (const [x, y] of spots) map.set(x, y, tile);
  };
  hall(12, 2, 17, 12); // the pillar hall
  hall(33, 2, 13, 11); // the furnace room
  hall(13, 18, 16, 13); // the cistern walk
  hall(2, 17, 8, 12); // the bunks: a dead end
  hall(33, 17, 13, 14); // the shaft hall

  // The break in from the Warren, and the passages. A passage two wide is open ground, one wide can be held.
  map.rect(3, 4, 5, 5, CAVE).rect(2, 5, 7, 3, CAVE).rect(9, 6, 4, 2, CAVE);
  map.rect(28, 7, 6, 2, WORKS_FLOOR); // pillar hall to furnace room
  map.rect(20, 13, 2, 6, WORKS_FLOOR); // pillar hall to cistern walk
  map.rect(9, 24, 5, 1, WORKS_FLOOR); // cistern walk to bunks
  map.rect(28, 24, 6, 1, WORKS_FLOOR); // cistern walk to shaft hall
  map.rect(39, 12, 1, 6, WORKS_FLOOR); // furnace room to shaft hall

  for (const x of [16, 20, 24]) for (const y of [5, 10]) map.set(x, y, WORKS_WALL);
  map.rect(37, 4, 5, 1, SLAG).rect(37, 10, 2, 1, SLAG).rect(41, 10, 2, 1, SLAG); // the furnaces still burn
  map.rect(16, 21, 4, 3, CISTERN).rect(22, 21, 4, 3, CISTERN).rect(16, 26, 4, 3, CISTERN).rect(22, 26, 4, 3, CISTERN);
  each(WORKS_WALL, [[5, 19], [5, 22], [5, 26], [36, 20], [42, 20], [36, 27], [42, 27]]);
  map.scatter(WORKS_BONES, { count: 22, seed: 23, onTile: WORKS_FLOOR });
  each(WORKS_LAMP, [[12, 5], [12, 8], [18, 2], [23, 2], [28, 6], [28, 9], [19, 13], [22, 13], [33, 6], [33, 9], [13, 23], [13, 25], [28, 23], [28, 25], [38, 17], [40, 17], [45, 24], [2, 23], [21, 30]]);

  map.set(2, 6, TUNNEL_MOUTH);
  glow(map, 'way_up', 2, 6);
  map.place({ id: 'to_warren', type: 'portal', x: 2, y: 6, props: { to: { map: 'cinderwatch:ash_warren', x: 40, y: 9 } } });
  map.set(39, 28, TUNNEL_MOUTH);
  glow(map, 'way_down', 39, 28);
  map.place({ id: 'to_deep', type: 'portal', x: 39, y: 28, props: { to: { map: 'cinderwatch:ember_deep', x: 3, y: 18 } } });

  enemies(map, 'crawlers_pillars', 'soot_crawler', 21, 8, 3, 4, 40);
  enemies(map, 'crawlers_bunks', 'soot_crawler', 6, 24, 3, 2, 40);
  enemies(map, 'crawler_cistern', 'soot_crawler', 15, 28, 1, 1, 40);
  enemies(map, 'husk_cistern', 'works_husk', 26, 24, 1, 1, 50);
  enemies(map, 'husks_furnace', 'works_husk', 39, 7, 2, 3, 50);
  enemies(map, 'husks_shaft', 'works_husk', 39, 21, 2, 3, 50);
  // Two of the heaps are what the bunks, a dead end, are worth going into for.
  gathering(map, 'scrap_heap', 150, [[26, 4], [44, 3], [35, 11], [3, 19], [8, 27], [44, 29]]);
}

/** Floor 3: caverns over the fire. A river of slag splits the first; two crossings, and two roads to the last. */
function buildDeep(b: MapBuilder): void {
  const map = b.newMap('ember_deep', { width: 46, height: 36, tilesets: ['cinderwatch:ash'], layers });
  map.props({ properties: { lighting: { ambient: '#150d10' }, weather: 'cinderwatch:ember_haze', music: 'cinderwatch:music_ember_deep' } });
  map.fill(DEEP_ROCK);
  const cavern = (x: number, y: number, w: number, h: number): void => {
    map.rect(x + 2, y, w - 4, h, DEEP_FLOOR).rect(x + 1, y + 1, w - 2, h - 2, DEEP_FLOOR).rect(x, y + 2, w, h - 4, DEEP_FLOOR);
  };
  cavern(2, 15, 7, 7); // the landing
  map.rect(9, 17, 5, 2, DEEP_FLOOR);
  cavern(13, 5, 16, 26); // the river cavern
  map.rect(28, 8, 6, 2, DEEP_FLOOR);
  cavern(32, 3, 11, 8); // the north ledge
  map.rect(28, 26, 6, 2, DEEP_FLOOR);
  cavern(32, 25, 11, 8); // the south ledge
  cavern(32, 13, 12, 10); // the last hearth
  map.rect(38, 10, 1, 4, DEEP_FLOOR).rect(38, 22, 1, 4, DEEP_FLOOR); // one tile wide: places to hold

  map.rect(20, 4, 2, 28, SLAG); // the river
  map.rect(20, 11, 2, 1, DEEP_FLOOR).rect(20, 24, 2, 2, DEEP_FLOOR); // a narrow crossing and a wide one
  map.rect(35, 5, 2, 2, SLAG).rect(39, 29, 2, 2, SLAG).rect(15, 14, 2, 2, SLAG).rect(25, 18, 2, 3, SLAG);
  for (const [x, y] of [[34, 15], [41, 15], [34, 20], [41, 20]] as const) map.set(x, y, SLAG);
  map.scatter(DEEP_BONES, { count: 16, seed: 31, onTile: DEEP_FLOOR });

  map.set(2, 18, TUNNEL_MOUTH);
  glow(map, 'way_up', 2, 18);
  map.place({ id: 'to_works', type: 'portal', x: 2, y: 18, props: { to: { map: 'cinderwatch:sunken_works', x: 39, y: 26 } } });

  // Behind the Hulk: down to the vault.
  map.set(44, 18, TUNNEL_MOUTH);
  glow(map, 'way_down', 44, 18);
  map.place({ id: 'to_vault', type: 'portal', x: 44, y: 18, props: { to: { map: 'cinderwatch:kiln_vault', x: 4, y: 12 } } });

  enemies(map, 'husk_near_bank', 'works_husk', 16, 10, 1, 2, 50);
  enemies(map, 'spitter_near_bank', 'ember_spitter', 16, 25, 1, 1, 60);
  enemies(map, 'spitter_far_bank', 'ember_spitter', 25, 13, 1, 2, 60);
  enemies(map, 'husk_far_bank', 'works_husk', 24, 24, 1, 1, 50);
  enemies(map, 'spitters_north', 'ember_spitter', 39, 7, 2, 2, 60);
  enemies(map, 'spitters_south', 'ember_spitter', 36, 29, 2, 2, 60);
  enemies(map, 'hulk', 'slag_hulk', 39, 18, 1, 0, 180);
}

/**
 * The Kiln Vault: every party gets a copy of its own. An anteroom to gather
 * in, and the kiln hall. Its four pillars are cover from the Old Stoker's
 * Backdraft, so they must hide a player from the middle of the hall.
 */
/**
 * The outer waste, south of the frontier: the richest gathering anywhere,
 * scrap above all, and the one place where players may fight players. The
 * trail head where the portal comes out is safe; signs mark where that ends.
 */
function buildWaste(b: MapBuilder): void {
  const map = b.newMap('outer_waste', { width: 56, height: 40, tilesets: ['cinderwatch:ash'], layers });
  map.props({ properties: { music: 'cinderwatch:music_outer_waste' } });
  map.fill(DEEP_ASH);
  for (const [x, y, w, h] of [[22, 0, 13, 6], [4, 8, 14, 9], [36, 9, 15, 8], [18, 20, 18, 9], [3, 29, 15, 9], [40, 28, 13, 10]] as const)
    map.rect(x + 1, y, w - 2, h, ASH).rect(x, y + 1, w, h - 2, ASH);
  map.scatter(CINDERS, { count: 40, seed: 61, onTile: ASH }).scatter(BURNT_TREE, { count: 10, seed: 62, onTile: DEEP_ASH });
  map.rect(28, 0, 1, 22, ROAD).rect(10, 12, 34, 1, ROAD);
  // Pools of slag where the ground broke open: they light the dark, and nobody crosses them.
  for (const [x, y, w, h] of [[24, 23, 3, 2], [31, 25, 4, 2], [9, 33, 2, 3], [46, 32, 3, 2]] as const) map.rect(x, y, w, h, SLAG);
  // Two works sunk in the ash, full of scrap.
  map.room(5, 29, 9, 7, { floor: WORKS_FLOOR, wall: WORKS_WALL, doors: [{ x: 9, y: 29, tile: WORKS_FLOOR }] });
  map.room(42, 29, 9, 7, { floor: WORKS_FLOOR, wall: WORKS_WALL, doors: [{ x: 46, y: 29, tile: WORKS_FLOOR }] });

  // The trail head is safe; beyond the signs it is not.
  map.place({ id: 'trail_head', type: 'pvp_zone', x: 25, y: 0, props: { mode: 'off', width: 7, height: 5 } });
  for (const [x, y] of [[24, 4], [32, 4], [27, 5], [29, 5]] as const) map.set(x, y, WARNING_SIGN);
  map.place({ id: 'to_frontier', type: 'portal', x: 28, y: 0, props: { to: { map: 'cinderwatch:frontier', x: 30, y: 38 } } });
  glow(map, 'way_back', 28, 0);

  // More of everything than anywhere else, and it comes back sooner.
  gathering(map, 'dead_tree', 75, [[6, 9], [14, 14], [38, 10], [48, 14], [20, 21], [34, 27], [16, 37]]);
  gathering(map, 'rubble', 75, [[8, 15], [44, 9], [22, 27], [33, 21], [40, 37], [26, 34]]);
  gathering(map, 'scrap_heap', 100, [[7, 31], [11, 33], [8, 34], [44, 31], [48, 33], [45, 34], [19, 24], [36, 22]]);
  // Where an ember may fall (the emberfall module), all past the signs and in the open.
  for (const [id, x, y, name] of [['west', 10, 13, 'in the west'], ['east', 43, 13, 'in the east'], ['middle', 27, 25, 'in the middle, by the slag pools'], ['southwest', 9, 26, 'north of the western works'], ['southeast', 46, 26, 'north of the eastern works']] as const)
    map.place({ id: `ember_${id}`, type: 'ember_site', x, y, props: { name } });
  // Whatever lives out here: a few, so that other players are the danger and not a pack.
  enemies(map, 'crawlers_west', 'soot_crawler', 10, 20, 2, 4, 60);
  enemies(map, 'crawlers_east', 'soot_crawler', 45, 21, 2, 4, 60);
  enemies(map, 'spitters', 'ember_spitter', 28, 33, 1, 2, 90);
  // And at night or in a storm, the shadow creatures; stalkers out in the far south.
  for (const [i, [x, y]] of ([[12, 7], [42, 6], [18, 18], [38, 18]] as const).entries())
    map.place({ id: `shade_${i + 1}`, type: 'night_spawner', x, y, props: { npc: 'cinderwatch:shade', when: 'either', respawnMs: 45_000 } });
  for (const [i, [x, y]] of ([[20, 36], [36, 36]] as const).entries())
    map.place({ id: `stalker_${i + 1}`, type: 'night_spawner', x, y, props: { npc: 'cinderwatch:ash_stalker', when: 'both', respawnMs: 180_000 } });
}

function buildVault(b: MapBuilder): void {
  const map = b.newMap('kiln_vault', { width: 34, height: 25, tilesets: ['cinderwatch:ash'], layers });
  map.props({ instancePolicy: 'perParty', properties: { lighting: { ambient: '#3a2f2a' }, music: 'cinderwatch:music_kiln_vault' } });
  map.fill(ROCK).scatter(EMBER_VEIN, { count: 10, seed: 41, onTile: ROCK });
  map.room(2, 8, 9, 9, { floor: WORKS_FLOOR, wall: WORKS_WALL }); // the anteroom
  map.room(13, 4, 19, 17, { floor: WORKS_FLOOR, wall: WORKS_WALL }); // the kiln hall
  map.rect(10, 12, 4, 1, WORKS_FLOOR); // one tile wide between them

  for (const y of [4, 20]) map.rect(19, y, 7, 1, SLAG); // the kilns, north and south
  for (const x of [14, 29]) for (const y of [5, 18]) map.rect(x, y, 2, 2, SLAG);
  for (const x of [17, 26]) for (const y of [8, 15]) map.rect(x, y, 2, 2, WORKS_WALL);
  map.scatter(WORKS_BONES, { count: 12, seed: 43, onTile: WORKS_FLOOR });
  for (const [x, y] of [[6, 8], [6, 16], [10, 11], [10, 13], [13, 11], [13, 13], [31, 9], [31, 15]] as const)
    map.set(x, y, WORKS_LAMP);
  // A lamp in each pillar, towards the middle: cover has to be easy to find.
  for (const [x, y] of [[18, 9], [26, 9], [18, 15], [26, 15]] as const) map.set(x, y, WORKS_LAMP);

  map.set(2, 12, TUNNEL_MOUTH);
  glow(map, 'way_up', 2, 12);
  map.place({ id: 'to_deep', type: 'portal', x: 2, y: 12, props: { to: { map: 'cinderwatch:ember_deep', x: 43, y: 18 } } });
  // Once dead he stays dead for this copy: a party that wants him again starts over.
  enemies(map, 'stoker', 'old_stoker', 22, 12, 1, 0, 86_400);
}

export default (b: MapBuilder): string => {
  buildOutpost(b);
  buildFrontier(b);
  buildWaste(b);
  buildWarren(b);
  buildWorks(b);
  buildDeep(b);
  buildVault(b);
  return 'Built Cinderwatch Outpost, the frontier, the outer waste, the Ash-Warren, the Sunken Works, the Ember Deep and the Kiln Vault.';
};
