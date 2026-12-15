import { minutesOf } from '@flagstone-engine/lighting/shared';
import type {} from '@flagstone-engine/chat/shared';
import type {} from '@flagstone-engine/npc/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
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

  // --- Shadow creatures -------------------------------------------------------

  interface Slot {
    entity: EntityId | null;
    /** Tick from which an empty slot may fill again. */
    next: number;
  }
  const npc = ctx.use('npc');
  const spawners = ctx.placed('night_spawner');
  /** Slots by spawner (`map/id`). */
  const slots = new Map<string, Slot[]>();
  const everySecond = world.ticksFor(1000);

  const active = (when: 'either' | 'both'): boolean =>
    when === 'both' ? isNight() && isStorm() : isNight() || isStorm();
  const living = (entity: EntityId): boolean => {
    const state = npc.state(entity);
    return state !== undefined && state !== 'dead';
  };

  const tend = (s: (typeof spawners)[number], instance: MapInstance): void => {
    const key = `${s.mapId}/${s.entity.id}`;
    const own = slots.get(key) ?? [];
    slots.set(key, own);
    while (own.length < s.props.count) own.push({ entity: null, next: 0 });
    const out = active(s.props.when);
    for (const slot of own) {
      if (slot.entity !== null && !living(slot.entity)) {
        slot.entity = null;
        slot.next = world.tick + world.ticksFor(s.props.respawnMs);
      }
      if (!out) {
        // Dawn, or the storm passed: whatever is left comes apart.
        if (slot.entity !== null) npc.despawn(slot.entity);
        slot.entity = null;
        slot.next = 0;
      } else if (slot.entity === null && world.tick >= slot.next) {
        const { x, y, floor } = s.entity; // only these: the rest would end up in the NPC's position
        slot.entity = npc.spawn(instance, s.props.npc, { x, y, floor });
      }
    }
  };

  const say = (text: string): void => {
    if (ctx.has('chat')) ctx.use('chat').system(text, 'all');
  };
  let dark = false;
  let worst = false;
  ctx.system({
    id: 'nightwatch:shadows',
    run: (instance) => {
      if (world.tick % everySecond !== 0 || instance.instanceKey !== 'shared') return;
      if (instance.mapId === config.surface) {
        const nowDark = active('either');
        const nowWorst = active('both');
        if (nowWorst && !worst) say('A storm in the dark. Ash Stalkers are coming: everyone to the gate!');
        else if (nowDark && !dark)
          say(isNight() ? 'Night falls. Shades gather outside the walls.' : 'Ash rolls in, and there are Shades in it.');
        else if (!nowDark && dark) say('The light is back, and the Shades come apart.');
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

  return { config, isNight, isStorm, shadows };
});
