import { BuildPlaced } from '@flagstone-engine/building/shared';
import { Died, Hit } from '@flagstone-engine/combat/shared';
import { CurrencyChanged, ItemUsed, PickedUp } from '@flagstone-engine/inventory/shared';
import { NpcKilled } from '@flagstone-engine/npc/shared';
import { PlayerKilled } from '@flagstone-engine/pvp/shared';
import { QuestCompleted } from '@flagstone-engine/quests/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { ItemBought, ItemSold } from '@flagstone-engine/shops/shared';
import { PlayerControlled } from '@flagstone-engine/sim';
import { TradeCompleted } from '@flagstone-engine/trade/shared';
import type {} from '#nightwatch';
import type { Agent, World } from './agent.ts';

/**
 * The economy log: what the players made, spent, sold and killed, per game
 * hour (100 real seconds), from the server's own events.
 */

const short = (id: string): string => id.replace('cinderwatch:', '');
const add = (map: Record<string, number>, key: string, n = 1): void => {
  map[key] = (map[key] ?? 0) + n;
};

export interface Hour {
  /** The game clock at the start of the hour, 0..23. */
  clock: number;
  night: boolean;
  storm: boolean;
  /**
   * `gained` is every gold piece any player got, and loot what is left of it after sales, quests and trades.
   * `spent` is every piece any player gave, and meals what is left of it after the shop and trades.
   */
  gold: { gained: number; loot: number; sold: number; quests: number; spent: number; bought: number; meals: number; traded: number };
  picked: Record<string, number>;
  sold: Record<string, number>;
  bought: Record<string, number>;
  used: Record<string, number>;
  built: Record<string, number>;
  kills: Record<string, number>;
  deaths: { byNpc: number; byPlayer: number };
  /** Player-seconds spent on each map. */
  time: Record<string, number>;
  beacon: number;
}

export interface BossAttempt {
  boss: string;
  players: number;
  won: boolean;
}

/** Bosses whose fights are counted by the number of players in them. */
const BOSSES = new Set(['cinderwatch:broodmother', 'cinderwatch:slag_hulk', 'cinderwatch:old_stoker']);
const QUEST_GOLD: Record<string, number> = { 'cinderwatch:warren_tails': 25, 'cinderwatch:feed_the_beacon': 60, 'cinderwatch:first_ember': 150 };

export class Ledger {
  readonly hours: Hour[] = [];
  readonly bosses: BossAttempt[] = [];
  private readonly ticksPerHour: number;
  /** Gold each player gained during the day (sales, loot, quests, trades), by entity. */
  readonly income = new Map<number, number>();
  private readonly fights = new Map<number, { boss: string; players: Set<number> }>();

  readonly world: World;
  private readonly agents: () => readonly Agent[];
  constructor(world: World, agents: () => readonly Agent[]) {
    this.world = world;
    this.agents = agents;
    const server = world.server;
    this.ticksPerHour = server.world.ticksFor(40 * 60_000) / 24;
    const sim = server.world;
    const isPlayer = (instance: { entities: { has: (e: EntityId, c: typeof PlayerControlled) => boolean } }, e: number) =>
      instance.entities.has(e as EntityId, PlayerControlled);
    const npc = server.modules.use('npc');

    sim.onEvent(ItemSold, (_i, e) => {
      add(this.hour.sold, short(e.item), e.count);
      this.hour.gold.sold += e.total;
    });
    sim.onEvent(ItemBought, (_i, e) => {
      add(this.hour.bought, short(e.item), e.count);
      this.hour.gold.bought += e.total;
    });
    sim.onEvent(TradeCompleted, (_i, e) => {
      const gold = e.gave.reduce((n, g) => n + g.currency, 0);
      this.hour.gold.traded += gold;
    });
    sim.onEvent(QuestCompleted, (_i, e) => {
      const gold = QUEST_GOLD[e.quest] ?? 0;
      this.hour.gold.quests += gold;
    });
    // Gold that appears and is not a sale, a trade or a quest came from loot:
    // all gold gained is counted here, and the others are taken off in `gold()`.
    sim.onEvent(CurrencyChanged, (_i, e) => {
      if (e.delta < 0) this.hour.gold.spent -= e.delta;
      if (e.delta <= 0) return;
      this.hour.gold.gained += e.delta;
      this.income.set(e.entity, (this.income.get(e.entity) ?? 0) + e.delta);
    });
    sim.onEvent(PickedUp, (_i, e) => {
      if (e.item !== null) add(this.hour.picked, short(e.item), e.count);
    });
    sim.onEvent(ItemUsed, (_i, e) => add(this.hour.used, short(e.item)));
    sim.onEvent(BuildPlaced, (_i, e) => add(this.hour.built, short(e.buildable)));
    sim.onEvent(NpcKilled, (instance, e) => {
      if (!e.attackers.some((a) => isPlayer(instance, a))) return;
      add(this.hour.kills, short(e.npc));
      const fight = this.fights.get(e.entity);
      if (fight !== undefined) {
        this.bosses.push({ boss: short(fight.boss), players: fight.players.size, won: true });
        this.fights.delete(e.entity);
      }
    });
    sim.onEvent(Hit, (instance, e) => {
      const kind = npc.npcOf(e.target as EntityId);
      if (kind === undefined || !BOSSES.has(kind) || !isPlayer(instance, e.attacker)) return;
      const fight = this.fights.get(e.target) ?? { boss: kind, players: new Set<number>() };
      fight.players.add(e.attacker);
      this.fights.set(e.target, fight);
    });
    sim.onEvent(PlayerKilled, () => {
      this.hour.deaths.byPlayer++;
      this.hour.deaths.byNpc--; // Died counts it as well
    });
    sim.onEvent(Died, (instance, e) => {
      if (!isPlayer(instance, e.entity)) return;
      this.hour.deaths.byNpc++;
      // A boss fight is lost when everyone who fought it is dead.
      for (const [boss, fight] of this.fights)
        if (fight.players.has(e.entity) && [...fight.players].every((p) => server.modules.use('combat').isDead(p as EntityId))) {
          this.bosses.push({ boss: short(fight.boss), players: fight.players.size, won: false });
          this.fights.delete(boss);
        }
    });
  }

  private get hour(): Hour {
    const index = Math.floor(this.world.tick / this.ticksPerHour);
    while (this.hours.length <= index) {
      const watch = this.world.server.modules.use('nightwatch');
      this.hours.push({
        clock: (8 + this.hours.length) % 24,
        night: watch.isNight(),
        storm: watch.isStorm(),
        gold: { gained: 0, loot: 0, sold: 0, quests: 0, spent: 0, bought: 0, meals: 0, traded: 0 },
        picked: {},
        sold: {},
        bought: {},
        used: {},
        built: {},
        kills: {},
        deaths: { byNpc: 0, byPlayer: 0 },
        time: {},
        beacon: watch.fuel(),
      });
    }
    return this.hours[index] as Hour;
  }

  /** Settles each hour's loot (gained, and not a sale, a quest or a trade) and meals (spent, and not at the shop or in a trade). */
  settle(): void {
    for (const h of this.hours) {
      h.gold.loot = Math.max(0, h.gold.gained - h.gold.sold - h.gold.quests - h.gold.traded);
      h.gold.meals = Math.max(0, h.gold.spent - h.gold.bought - h.gold.traded);
    }
  }

  /** Called once a second: who is where. */
  sample(): void {
    const hour = this.hour;
    const watch = this.world.server.modules.use('nightwatch');
    hour.night ||= watch.isNight();
    hour.storm ||= watch.isStorm();
    hour.beacon = watch.fuel();
    for (const agent of this.agents()) add(hour.time, agent.dead ? 'dead' : agent.map);
  }

  /** Boss fights still going when the run ended are left out. */
  bossRates(): Record<string, Record<number, { won: number; fought: number }>> {
    const out: Record<string, Record<number, { won: number; fought: number }>> = {};
    for (const a of this.bosses) {
      const row = (out[a.boss] ??= {});
      const cell = (row[a.players] ??= { won: 0, fought: 0 });
      cell.fought++;
      if (a.won) cell.won++;
    }
    return out;
  }
}

