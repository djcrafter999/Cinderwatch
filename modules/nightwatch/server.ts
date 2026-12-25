import { minutesOf } from '@flagstone-engine/lighting/shared';
import type {} from '@flagstone-engine/audio/server';
import type {} from '@flagstone-engine/chat/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/dialogue/shared';
import type {} from '@flagstone-engine/inventory/shared';
import { type EntityId, firstGids, z } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import type {} from '@flagstone-engine/weather/shared';
import { type NightwatchApi, nightwatchModule } from './shared.ts';

export const nightwatch = defineServer(nightwatchModule, (ctx): NightwatchApi => {
  const { config, world } = ctx;
  const lighting = ctx.use('lighting');

  const start = minutesOf(config.nightStart) / (24 * 60);
  const end = minutesOf(config.nightEnd) / (24 * 60);
  const isNight = (): boolean => {
    const now = lighting.fraction();
    return start <= end ? now >= start && now < end : now >= start || now < end;
  };

  const weather = ctx.use('weather');
  const isStorm = (): boolean => weather.current(config.surface) !== null;

  // Everyone carries a lantern. The light goes with them through portals;
  // setting it on every arrival also covers a reconnect.
  ctx.onPlayerArrive((_instance, entity) => {
    lighting.setLight(entity, config.lantern);
  });

  // --- The beacon --------------------------------------------------------------

  const npc = ctx.use('npc');
  const inventory = ctx.use('inventory');
  const dialogue = ctx.use('dialogue');
  const everySecond = world.ticksFor(1000);
  const say = (text: string): void => {
    if (ctx.has('chat')) ctx.use('chat').system(text, 'all');
  };
  /** Sounds from `content/sounds/`; without an entity, everyone hears it, on every map. */
  const sound = (id: string, at: EntityId | null = null): void => {
    if (ctx.has('audio')) ctx.use('audio').play(id, at);
  };
  const { sounds } = config;

  const { beacon } = config;
  const saved = ctx.store.get('fuel');
  let fuel = typeof saved === 'number' ? saved : beacon.start;
  const setFuel = (amount: number): void => {
    fuel = Math.min(1, Math.max(0, amount));
    ctx.store.set('fuel', fuel);
  };
  const fuelOf = (item: string): number => beacon.fuel[item] ?? 0;
  /** In half tiles, so the light changes in steps and not every second. */
  const beaconRadius = (): number => {
    const [empty, full] = beacon.radius;
    return Math.round((empty + (full - empty) * fuel) * 2) / 2;
  };

  let lit: { entity: EntityId; radius: number } | null = null;
  const addFuel = (amount: number): void => {
    setFuel(fuel + amount);
    if (amount > 0 && lit !== null) sound(sounds.beaconFed, lit.entity);
  };
  let beaconAt: { x: number; y: number } | null = null;
  let warned = fuel < beacon.low;
  /** Once a second: burns, lights the beacon and warns when it gets low. */
  const tendBeacon = (instance: MapInstance): void => {
    // It only burns while somebody is there to feed it.
    if (fuel > 0 && ctx.players().some((p) => p.online)) addFuel(-1000 / beacon.burnMs);
    const entity = npc.list(instance).find((id) => npc.npcOf(id) === beacon.npc);
    const at = entity === undefined ? undefined : instance.entities.get(entity, Position);
    beaconAt = at === undefined ? null : { x: at.x, y: at.y };
    const radius = beaconRadius();
    if (entity !== undefined && (lit?.entity !== entity || lit.radius !== radius)) {
      lighting.setLight(entity, { radius, color: beacon.color, intensity: 1.2, flicker: 0.15 });
      lit = { entity, radius };
    }
    const low = fuel < beacon.low;
    if (low && !warned) {
      say('The beacon is burning low. Feed it, or the Shades will come inside the walls.');
      sound(sounds.beaconLow);
    }
    warned = low;
  };

  // The beacon's dialogue: `check` how full it is, `run` to feed it.
  const FuelArgs = z.strictObject({ min: z.number() });
  dialogue.condition('nightwatch:fuel', ({ args }) => fuel >= FuelArgs.parse(args).min);
  const FeedArgs = z.strictObject({ item: z.string(), count: z.number().int().min(1) });
  dialogue.action('nightwatch:feed', ({ player, args }) => {
    const { item, count } = FeedArgs.parse(args);
    const each = fuelOf(item);
    // Never burns more than it has room for.
    const n = each === 0 ? 0 : Math.min(count, Math.ceil((1 - fuel) / each));
    if (n === 0 || !inventory.take(player, item, n)) return;
    addFuel(n * each);
    // What the sound says, for whoever has it off.
    if (ctx.has('chat')) ctx.use('chat').system(`The beacon flares up. It is ${Math.round(fuel * 100)}% full.`, [player]);
  });
  ctx.command({
    name: 'nightwatch:fuel',
    role: 'admin',
    usage: '[percent]',
    description: "Shows or sets the beacon's fuel.",
    run: ([text]) => {
      if (text !== undefined) {
        const percent = Number(text);
        if (!(percent >= 0 && percent <= 100)) return { ok: false, output: `'${text}' is not 0 to 100.` };
        setFuel(percent / 100);
      }
      return { ok: true, output: `The beacon is ${Math.round(fuel * 100)}% full and lights ${beaconRadius()} tiles.` };
    },
  });

  // --- Shadow creatures -------------------------------------------------------

  interface Slot {
    entity: EntityId | null;
    /** Tick from which an empty slot may fill again. */
    next: number;
  }
  const spawners = ctx.placed('night_spawner');
  /** Slots by spawner (`map/id`). */
  const slots = new Map<string, Slot[]>();

  const active = (when: 'either' | 'both'): boolean =>
    when === 'both' ? isNight() && isStorm() : isNight() || isStorm();
  /** Whether a camp or a great brazier burns within its radius of a spot. */
  const nearCamp = (instance: MapInstance, at: { x: number; y: number; floor: number }): boolean => {
    const { tileset, wards } = config.camp;
    const i = instance.map.meta.tilesets.findIndex((t) => t === tileset);
    const first = i < 0 ? undefined : firstGids(world.project, instance.map.meta.tilesets)[i];
    // Only players build camps, and only on maps that keep what they build.
    if (first === undefined || !instance.map.meta.persistence.tiles) return false;
    return wards.some(({ index, radius }) => {
      for (let y = at.y - radius; y <= at.y + radius; y++)
        for (let x = at.x - radius; x <= at.x + radius; x++)
          if (instance.grid.inBounds(x, y) && instance.tileAt(x, y, at.floor, 'ground') === first + index) return true;
      return false;
    });
  };
  /** Nothing comes out of the dark where the beacon shines, or near a camp. */
  const inLight = (instance: MapInstance, at: { x: number; y: number; floor: number }): boolean =>
    nearCamp(instance, at) ||
    (instance.mapId === config.surface &&
      beaconAt !== null &&
      Math.hypot(at.x - beaconAt.x, at.y - beaconAt.y) <= beaconRadius());
  const living = (entity: EntityId): boolean => {
    const state = npc.state(entity);
    return state !== undefined && state !== 'dead';
  };

  const tend = (s: (typeof spawners)[number], instance: MapInstance): void => {
    const key = `${s.mapId}/${s.entity.id}`;
    const own = slots.get(key) ?? [];
    slots.set(key, own);
    while (own.length < s.props.count) own.push({ entity: null, next: 0 });
    const out = active(s.props.when) && !inLight(instance, s.entity);
    for (const slot of own) {
      if (slot.entity !== null && !living(slot.entity)) {
        slot.entity = null;
        slot.next = world.tick + world.ticksFor(s.props.respawnMs);
      }
      if (!out) {
        // Dawn, the storm passed, or the beacon's light came back: whatever is left comes apart.
        if (slot.entity !== null) npc.despawn(slot.entity);
        slot.entity = null;
        slot.next = 0;
      } else if (slot.entity === null && world.tick >= slot.next) {
        const { x, y, floor } = s.entity; // only these: the rest would end up in the NPC's position
        slot.entity = npc.spawn(instance, s.props.npc, { x, y, floor });
      }
    }
  };

  let dark = false;
  let worst = false;
  ctx.system({
    id: 'nightwatch:shadows',
    run: (instance) => {
      if (world.tick % everySecond !== 0 || instance.instanceKey !== 'shared') return;
      if (instance.mapId === config.surface) {
        tendBeacon(instance);
        const sky = weather.current(config.surface);
        for (const map of config.sameSky) if (weather.current(map) !== sky) weather.set(sky, map);
        const nowDark = active('either');
        const nowWorst = active('both');
        if (nowWorst && !worst) {
          say('A storm in the dark. Ash Stalkers are coming: everyone to the gate!');
          sound(sounds.stalkers);
        } else if (nowDark && !dark) {
          say(isNight() ? 'Night falls. Shades gather outside the walls.' : 'Ash rolls in, and there are Shades in it.');
          sound(sounds.nightfall);
        } else if (!nowDark && dark) {
          say('The light is back, and the Shades come apart.');
          sound(sounds.lightBack);
        }
        dark = nowDark;
        worst = nowWorst;
      }
      for (const s of spawners) if (s.mapId === instance.mapId) tend(s, instance);
    },
  });
  // Live edits: a spawner that moved or went away takes its creatures with it.
  ctx.onPlacedChanged('night_spawner', ({ removed, updated }) => {
    for (const s of [...removed, ...updated.map((u) => u.before)]) {
      const key = `${s.mapId}/${s.entity.id}`;
      for (const slot of slots.get(key) ?? []) if (slot.entity !== null) npc.despawn(slot.entity);
      slots.delete(key);
    }
  });
  const shadows = (): EntityId[] =>
    [...slots.values()].flatMap((own) => own.flatMap((s) => (s.entity !== null && living(s.entity) ? [s.entity] : [])));

  return { config, isNight, isStorm, fuel: () => fuel, setFuel, addFuel, fuelOf, beaconRadius, shadows };
});
