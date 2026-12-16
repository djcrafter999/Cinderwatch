import type {} from '@flagstone-engine/chat/shared';
import type {} from '@flagstone-engine/combat/shared';
import type {} from '@flagstone-engine/npc/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, Movement, Position } from '@flagstone-engine/sim';
import { shapeTiles } from '@flagstone-engine/skills/shared';
import type {} from '@flagstone-engine/stats/shared';
import { type BossfightApi, bossfightModule, type Move, type Warning, Warned, WarningOver } from './shared.ts';

interface Point {
  readonly x: number;
  readonly y: number;
}
interface Fight {
  readonly instance: MapInstance;
  readonly moves: readonly Move[];
  /** Tick each move is ready at, by its place in `moves`. */
  readonly ready: number[];
  /** No new warning before this tick. */
  rest: number;
  coming: (Warning & { readonly move: Move; readonly at: Point }) | null;
}

const distance = (a: Point, b: Point): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export const bossfight = defineServer(bossfightModule, (ctx): BossfightApi => {
  const { config, world } = ctx;
  const bosses = ctx.content('bosses');
  const npc = ctx.use('npc');
  const combat = ctx.use('combat');
  const skills = ctx.use('skills');
  const stats = ctx.use('stats');
  const fights = new Map<EntityId, Fight>();

  const playersIn = (instance: MapInstance): EntityId[] =>
    ctx
      .players()
      .map((p) => p.entity)
      .filter((e) => instance.entities.exists(e));
  const movesOf = (boss: EntityId): readonly Move[] | undefined => {
    const id = npc.npcOf(boss);
    return id === undefined ? undefined : [...bosses.values()].find((b) => b.npc === id)?.moves;
  };

  const endWarning = (boss: EntityId, fight: Fight, landed: boolean): void => {
    if (fight.coming === null) return;
    fight.coming = null;
    fight.rest = world.tick + world.ticksFor(config.restMs);
    ctx.notify(WarningOver, { caster: boss, landed }, playersIn(fight.instance));
  };
  /** Nobody left to fight: whole again, calm, and it starts over with the next group. */
  const giveUp = (boss: EntityId, fight: Fight): void => {
    endWarning(boss, fight, false);
    fights.delete(boss);
    if (!fight.instance.entities.exists(boss) || combat.isDead(boss)) return;
    for (const { status } of fight.moves) if (status !== undefined) skills.removeStatus(boss, status);
    combat.clearThreat(boss);
    stats.restore(boss);
  };

  const aimAt = (boss: EntityId, instance: MapInstance, me: Point, move: Move): Point | undefined => {
    if (move.at === 'self') return me;
    if (move.at === 'target') {
      const target = combat.target(boss);
      return target === null ? undefined : instance.entities.get(target, Position);
    }
    let best: Point | undefined;
    for (const player of playersIn(instance)) {
      const at = instance.entities.get(player, Position);
      if (at === undefined || !combat.canAttack(boss, player) || !instance.canSee({ ...me, floor: at.floor }, at)) continue;
      if (best === undefined || distance(me, at) > distance(me, best)) best = at;
    }
    return best;
  };
  /** The tiles the skill will reach, by the same rules as the skills module: no walls, and in sight of where it starts. */
  const tilesOf = (instance: MapInstance, move: Move, me: Point & { floor: number }, at: Point): Point[] => {
    const shape = skills.skill(move.skill)?.shape;
    if (shape === undefined) return [];
    const from = shape.type === 'line' || shape.type === 'cone' ? me : at;
    return shapeTiles(shape, me, at).filter(
      (t) =>
        instance.grid.inBounds(t.x, t.y) &&
        !instance.grid.blocksMove(t.x, t.y, me.floor) &&
        (distance(from, t) <= 1 || instance.canSee({ x: from.x, y: from.y, floor: me.floor }, t)),
    );
  };

  const warn = (boss: EntityId, fight: Fight): void => {
    const { instance } = fight;
    const me = instance.entities.get(boss, Position);
    const health = stats.resource(boss, 'health');
    if (me === undefined || health === undefined) return;
    for (const [i, move] of fight.moves.entries()) {
      if (world.tick < (fight.ready[i] ?? 0) || health.current > health.max * move.below) continue;
      const aim = aimAt(boss, instance, me, move);
      if (aim === undefined) continue;
      const at = { x: aim.x, y: aim.y };
      const tiles = tilesOf(instance, move, me, at);
      fight.ready[i] = world.tick + world.ticksFor(move.everyMs);
      fight.coming = {
        move,
        at,
        skill: move.skill,
        tiles,
        startTick: world.tick,
        endTick: world.tick + world.ticksFor(move.warnMs),
      };
      const players = playersIn(instance);
      ctx.notify(Warned, { caster: boss, skill: move.skill, floor: me.floor, tiles, ms: move.warnMs }, players);
      if (move.shout !== undefined && ctx.has('chat')) ctx.use('chat').system(move.shout, players);
      return;
    }
  };

  /** Stands still while a warning is up, so it lands where the tiles were marked. True once it does. */
  const hold = (boss: EntityId, instance: MapInstance): boolean => {
    const moving = instance.entities.get(boss, Movement);
    if (moving === undefined) return true;
    if (moving.path.length > 0) instance.entities.set(boss, Movement, { ...moving, path: [] });
    return moving.step === null;
  };

  const tend = (boss: EntityId, fight: Fight): void => {
    const state = npc.state(boss);
    if (state === undefined || state === 'dead' || !fight.instance.entities.exists(boss)) {
      endWarning(boss, fight, false);
      fights.delete(boss);
      return;
    }
    if (state !== 'chase') {
      giveUp(boss, fight);
      return;
    }
    if (fight.coming !== null) {
      hold(boss, fight.instance);
      if (world.tick < fight.coming.endTick) return;
      const { move, at } = fight.coming;
      endWarning(boss, fight, true);
      skills.use(boss, move.skill, at, { learned: false });
      if (move.status !== undefined) skills.applyStatus(boss, move.status, boss);
      return;
    }
    if (world.tick < fight.rest) return;
    const step = fight.instance.entities.get(boss, Movement)?.step ?? null;
    if (step === null) warn(boss, fight);
    if (fight.coming !== null) hold(boss, fight.instance);
  };

  const look = world.ticksFor(250);
  ctx.system({
    id: 'bossfight:moves',
    after: ['npc:think'],
    before: ['core:movement'],
    run: (instance) => {
      if (world.tick % look === 0 && bosses.size > 0)
        for (const boss of npc.list(instance)) {
          if (fights.has(boss) || npc.state(boss) !== 'chase') continue;
          const moves = movesOf(boss);
          if (moves === undefined) continue;
          fights.set(boss, {
            instance,
            moves,
            ready: moves.map((m) => world.tick + (m.firstMs === 0 ? 0 : world.ticksFor(m.firstMs))),
            rest: world.tick + world.ticksFor(config.restMs),
            coming: null,
          });
        }
      for (const [boss, fight] of [...fights]) if (fight.instance === instance) tend(boss, fight);
    },
  });
  ctx.onInstanceReleased((instance) => {
    for (const [boss, fight] of [...fights]) if (fight.instance === instance) fights.delete(boss);
  });

  return {
    config,
    warning: (boss) => fights.get(boss)?.coming ?? undefined,
    fighting: (boss) => fights.has(boss),
  };
});
