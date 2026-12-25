import type {} from '@flagstone-engine/combat/shared';
import { OpenDialogue } from '@flagstone-engine/dialogue/shared';
import { Bag } from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/parties/shared';
import { PlayerKilled } from '@flagstone-engine/pvp/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type {} from '@flagstone-engine/shops/shared';
import type {} from '@flagstone-engine/skills/shared';
import type {} from '@flagstone-engine/stats/shared';
import type { Bot as EngineBot } from '@flagstone-engine/bots';
import type { TestWorld } from '@flagstone-engine/testkit';
import type {} from '#bossfight';

/**
 * One simulated player: a bot that speaks the real protocol, and the small
 * skills every role shares (walking between maps, fighting, looting, the
 * shop). Bots act only through intents; the harness reads the server's
 * state to decide, as a player reads the screen.
 */

export type World = TestWorld;
export type Bot = EngineBot;
export type At = { readonly x: number; readonly y: number };

export const ID = (name: string): string => `cinderwatch:${name}`;

/** Where each map's ways out are: the portal tile to step on for each neighbour. */
export const LINKS: Record<string, Record<string, At>> = {
  outpost: { ash_warren: { x: 35, y: 13 }, frontier: { x: 33, y: 25 } },
  ash_warren: { outpost: { x: 2, y: 16 }, sunken_works: { x: 40, y: 10 } },
  sunken_works: { ash_warren: { x: 2, y: 6 }, ember_deep: { x: 39, y: 28 } },
  ember_deep: { sunken_works: { x: 2, y: 18 }, kiln_vault: { x: 44, y: 18 } },
  kiln_vault: { ember_deep: { x: 2, y: 12 } },
  frontier: { outpost: { x: 30, y: 0 }, outer_waste: { x: 30, y: 41 } },
  outer_waste: { frontier: { x: 28, y: 0 } },
};

/** The maps to walk through, after `from`, to reach `to`. */
export function route(from: string, to: string): string[] {
  const back = new Map<string, string>([[from, from]]);
  const queue = [from];
  for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
    if (at === to) break;
    for (const next of Object.keys(LINKS[at] ?? {}))
      if (!back.has(next)) {
        back.set(next, at);
        queue.push(next);
      }
  }
  const path: string[] = [];
  for (let at = to; at !== from; at = back.get(at) ?? from) {
    if (!back.has(at)) return [];
    path.unshift(at);
  }
  return path;
}

export const near = (a: At, b: At, range = 1): boolean => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= range;
const dist = (a: At, b: At): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** The run's shared state: the deadline, and what players tell each other. */
export class Sim {
  /** Builders who want materials, with what they still need (the trade channel, as players would shout it). */
  readonly wanted = new Map<string, Map<string, number>>();
  /** Players killed by another: when it last happened and how often, by entity. */
  private readonly robbed = new Map<number, { at: number; times: number }>();
  readonly world: World;
  readonly endTick: number;
  constructor(world: World, endTick: number) {
    this.world = world;
    this.endTick = endTick;
    world.server.world.onEvent(PlayerKilled, (_i, e) => this.robbed.set(e.victim, { at: world.tick, times: (this.robbed.get(e.victim)?.times ?? 0) + 1 }));
  }
  /** True for a while after another player killed this one, longer each time. */
  wary(id: EntityId): boolean {
    const last = this.robbed.get(id);
    return last !== undefined && this.world.tick - last.at < last.times * this.ticks(WARY_MS);
  }
  get over(): boolean {
    return this.world.tick >= this.endTick;
  }
  get server() {
    return this.world.server;
  }
  ticks(ms: number): number {
    return this.world.server.world.ticksFor(ms);
  }
}

/** How long a player who was killed by another stays out of the outer waste; twice as long the second time, and so on. */
const WARY_MS = 4 * 60_000;

export type FightEnd = 'won' | 'lost' | 'fled' | 'gone';

export class Agent {
  /** What this player is doing now, for the log. */
  doing = 'starting';
  readonly sim: Sim;
  readonly bot: Bot;
  readonly role: string;
  /** Skills to use, best first (content names). */
  skills: string[];
  /** Leaves a fight below this share of health. */
  fleeAt = 0.3;
  constructor(sim: Sim, bot: Bot, role: string, skills: string[] = ['firebolt']) {
    this.sim = sim;
    this.bot = bot;
    this.role = role;
    this.skills = skills;
  }

  get name(): string {
    return this.bot.name;
  }
  get id(): EntityId {
    return this.bot.self().id as EntityId;
  }
  get map(): string {
    return (this.bot.mapId() ?? '').replace('cinderwatch:', '');
  }
  get at(): At {
    return this.bot.self();
  }
  private get mods() {
    return this.sim.server.modules;
  }
  /** Killed by another player not long ago: stays out of the outer waste until it has cooled off. */
  get wary(): boolean {
    return this.sim.wary(this.id);
  }
  get dead(): boolean {
    return this.mods.use('combat').isDead(this.id);
  }
  health(): number {
    const h = this.mods.use('stats').resource(this.id, 'health');
    return h === undefined || h.max === 0 ? 0 : h.current / h.max;
  }
  level(): number {
    return this.mods.use('stats').level(this.id);
  }
  gold(): number {
    return this.mods.use('inventory').currency(this.id);
  }
  count(item: string): number {
    return this.mods.use('inventory').count(this.id, ID(item));
  }
  /** How much Tobin would buy of what this player carries, apart from what `keep` names, up to its count. */
  salvage(keep: Record<string, number> = {}): number {
    const inventory = this.mods.use('inventory');
    const all = this.bag().reduce((n, s) => n + (s !== null && (inventory.item(s.item)?.tags.includes('salvage') ?? false) ? s.count : 0), 0);
    return all - Object.entries(keep).reduce((n, [item, max]) => n + Math.min(max, this.count(item)), 0);
  }
  bag(): ({ item: string; count: number } | null)[] {
    return this.bot.self().get(Bag)?.slots ?? [];
  }

  /** Lets time pass: every bot waiting shares the same ticks. */
  async wait(ms: number): Promise<void> {
    const end = this.sim.world.tick + Math.max(1, this.sim.ticks(ms));
    while ((this.sim.world.tick < end || this.held) && !this.sim.over) await this.sim.world.nextTick();
  }

  /** Called when this player stops to fight something on the way (a party leader tells the others). */
  engage: (target: number | undefined) => void = () => {};

  /** Running home: walks past whatever attacks. */
  fleeing = false;

  /** For a party's leader: false while the others lag behind, and the leader waits for them. */
  pace: () => boolean = () => true;

  /** True when this player's party has given up on the trip: a walk stops there. */
  turnBack: () => boolean = () => false;

  /** Set while another player trades with this one: it stands still. */
  held = false;

  /** Waits out death: a dead player wakes at the outpost after a few seconds. */
  /** With SIM_TRACE set to a player's name (or `all`), prints what happens to them. */
  trace(text: string): void {
    const who = process.env.SIM_TRACE;
    if (who !== undefined && (who === 'all' || who.split(',').includes(this.name)))
      console.log(`  ${(this.sim.world.tick / this.sim.ticks(1000)).toFixed(0).padStart(5)}s ${this.name} ${text}`);
  }

  async recover(): Promise<void> {
    this.trace(`died on ${this.map} ${this.at.x},${this.at.y} while ${this.doing}`);
    for (let i = 0; i < 40 && this.dead; i++) await this.wait(250);
    await this.wait(250);
  }

  /**
   * Walks to a tile on any map, through the portals, or (with `slack`) to
   * within that many tiles of it: a free tile next to a busy shopkeeper.
   * False if it did not get there.
   */
  async travel(map: string, x: number, y: number, timeoutMs = 240_000, slack = 0): Promise<boolean> {
    const end = this.sim.world.tick + this.sim.ticks(timeoutMs);
    let lastAt = '';
    let stuck = 0;
    while (!this.sim.over && this.sim.world.tick < end) {
      if (this.dead) await this.recover();
      if (this.turnBack()) return false;
      if (this.health() < this.fleeAt + 0.1) await this.drink();
      const here = this.map;
      const hop = here === map ? undefined : route(here, map)[0];
      const self = this.at;
      if (hop === undefined && dist(self, { x, y }) <= slack) return true;
      const goal = hop === undefined ? this.freeNear({ x, y }, slack) : LINKS[here]?.[hop];
      if (goal === undefined) return false;
      // Whatever bites on the way gets an answer: a narrow tunnel may hold an enemy.
      const attacker = this.fleeing ? undefined : this.attacker();
      if (attacker !== undefined) {
        this.engage(attacker);
        this.trace(`stops to fight ${this.bot.see(attacker)?.name ?? attacker} on ${this.map}`);
        const end = await this.fight(attacker, 20_000);
        this.engage(undefined);
        if (end === 'fled' || end === 'lost') await this.flee();
        else await this.catchBreath();
        continue;
      }
      if (!this.pace()) {
        await this.wait(500);
        continue;
      }
      const key = `${here}:${self.x},${self.y}`;
      stuck = key === lastAt ? stuck + 1 : 0;
      lastAt = key;
      if (stuck === 0 || stuck % 4 === 0) await this.bot.intent('core:moveTo', { x: goal.x, y: goal.y, floor: 0 });
      // Standing still a long time next to the goal: somebody is on it.
      if (hop === undefined && stuck > 8 && near(self, goal, slack + 1)) return true;
      if (stuck > 0 && stuck % 6 === 0) {
        // Somebody stands in the way (a gate is one tile wide): step aside a moment, as a person would.
        const instance = this.sim.server.world.instanceOf(this.id);
        const sides = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const;
        for (let k = 0; k < sides.length; k++) {
          const [dx, dy] = sides[(k + stuck / 6 + this.name.length) % sides.length] as readonly [number, number];
          if (instance?.isFree(self.x + dx, self.y + dy, 0, this.id) === true) {
            await this.bot.intent('core:moveTo', { x: self.x + dx, y: self.y + dy, floor: 0 });
            await this.wait(400 + 200 * ((stuck / 6) % 4));
            break;
          }
        }
      }
      if (stuck > 30) {
        this.trace(`is stuck on ${this.map} ${self.x},${self.y} going to ${map} ${x},${y}`);
        // Hemmed in by something in the way: clear it, or give up on this trip.
        const blocker = this.nearest((e) => this.isEnemy(e.id) && near(self, e));
        if (blocker === undefined) return false;
        await this.fight(blocker.id, 15_000);
        stuck = 0;
      }
      await this.wait(500);
    }
    return false;
  }

  /** The free tile within `slack` of `at` nearest to this player (`at` itself without slack). */
  private freeNear(at: At, slack: number): At {
    if (slack === 0) return at;
    const instance = this.sim.server.world.instanceOf(this.id);
    let best: At | undefined;
    for (let dy = -slack; dy <= slack; dy++)
      for (let dx = -slack; dx <= slack; dx++) {
        const t = { x: at.x + dx, y: at.y + dy };
        if (!(instance?.isFree(t.x, t.y, 0, this.id) ?? false)) continue;
        if (best === undefined || dist(this.at, t) < dist(this.at, best)) best = t;
      }
    return best ?? at;
  }

  /**
   * Walks to one of several tiles (the free one nearest), for a crowd round
   * a shopkeeper: each player takes a free spot in range.
   */
  async approach(map: string, choices: readonly At[], timeoutMs = 120_000): Promise<boolean> {
    const end = this.sim.world.tick + this.sim.ticks(timeoutMs);
    while (!this.sim.over && this.sim.world.tick < end) {
      if (this.map === map && choices.some((c) => c.x === this.at.x && c.y === this.at.y)) return true;
      const instance = this.map === map ? this.sim.server.world.instanceOf(this.id) : undefined;
      const free = choices.filter((c) => instance === undefined || instance.isFree(c.x, c.y, 0, this.id));
      const pick = [...(free.length > 0 ? free : choices)].sort((a, b) => dist(this.at, a) - dist(this.at, b))[0];
      if (pick === undefined) return false;
      await this.travel(map, pick.x, pick.y, 20_000);
      await this.wait(200);
    }
    return false;
  }

  /** Back to the safety of the outpost, to heal. */
  async flee(): Promise<void> {
    this.trace(`flees from ${this.map} ${this.at.x},${this.at.y} at ${Math.round(this.health() * 100)}% with ${this.count('potion')} potions`);
    this.doing = 'fleeing';
    await this.bot.intent('combat:target', { entity: null });
    this.fleeing = true; // no stopping to fight on the way
    await this.travel('outpost', 12, 13, 120_000, 3);
    this.fleeing = false;
    await this.rest();
  }

  /**
   * Eats at the bunkhouse: stew for health now, or a delver's supper, which
   * also lasts. Keeps `keep` gold back for other things. True if it was served.
   */
  async eat(meal: 'stew' | 'supper', keep = 0): Promise<boolean> {
    const price = { stew: 6, supper: 18 }[meal];
    if (this.gold() < price + keep || !(await this.approach('outpost', COOK, 60_000))) return false;
    const cook = this.bot.find('Cook Hesta');
    if (cook === undefined || !(await this.bot.intent('dialogue:talk', { entity: cook.id })).ok) return false;
    await this.wait(100);
    const before = this.gold();
    await this.bot.intent('dialogue:choose', { choice: meal === 'stew' ? 0 : 1 });
    await this.wait(100);
    await this.bot.intent('dialogue:close', {});
    return this.gold() < before;
  }
  get wellFed(): boolean {
    return this.mods.use('skills').statuses(this.id).some((s) => s.id === ID('well_fed'));
  }

  /** Buys a bowl of stew if badly hurt and it leaves enough for a potion; else stands about until health is back. */
  async rest(): Promise<void> {
    this.doing = 'resting';
    if (this.map === 'outpost' && !this.dead && this.health() < 0.6) await this.eat('stew', 12);
    for (let i = 0; i < 120 && this.health() < 0.95 && !this.sim.over; i++) {
      if (this.dead) await this.recover();
      await this.wait(1000);
    }
  }

  /** After a fight on the way: waits for health to come back a little, unless something attacks. */
  async catchBreath(): Promise<void> {
    for (let i = 0; i < 40 && this.health() < 0.7 && !this.dead && this.attacker() === undefined && !this.sim.over; i++) await this.wait(500);
  }

  /** Drinks a potion if one is in the bag. */
  async drink(): Promise<boolean> {
    const slot = this.bag().findIndex((s) => s?.item === ID('potion'));
    if (slot < 0) return false;
    return (await this.bot.intent('inventory:use', { bag: slot })).ok;
  }

  isEnemy(entity: number): boolean {
    const npc = this.mods.use('npc');
    const kind = npc.npcOf(entity as EntityId);
    if (kind === undefined || npc.state(entity as EntityId) === 'dead') return false;
    return this.mods.use('combat').canAttack(this.id, entity as EntityId) && !GATHERABLE.has(kind);
  }

  /** The nearest thing attacking this player (or `who`, a companion) now: one further off may stand behind it, out of reach. */
  attacker(who?: number): number | undefined {
    const combat = this.mods.use('combat');
    const me = who ?? this.id;
    return this.nearest((e) => e.id !== me && combat.target(e.id as EntityId) === me && !combat.isDead(e.id as EntityId), 6)?.id;
  }

  nearest(test: (e: ReturnType<Bot['entities']>[number]) => boolean, range = 99): ReturnType<Bot['entities']>[number] | undefined {
    let best: ReturnType<Bot['entities']>[number] | undefined;
    for (const e of this.bot.entities())
      if (e.id !== this.id && test(e) && dist(this.at, e) <= range && (best === undefined || dist(this.at, e) < dist(this.at, best))) best = e;
    return best;
  }

  /** The nearest living NPC of these kinds (content names). */
  find(kinds: readonly string[], range = 99): number | undefined {
    const npc = this.mods.use('npc');
    const ids = new Set(kinds.map(ID));
    return this.nearest((e) => {
      const kind = npc.npcOf(e.id as EntityId);
      return kind !== undefined && ids.has(kind) && npc.state(e.id as EntityId) !== 'dead';
    }, range)?.id;
  }

  /**
   * Fights one target until it dies, this player dies, health runs low with
   * no potion left, or it is out of sight. With `dodge`, walks off the tiles
   * a boss marks.
   */
  async fight(target: number, timeoutMs = 90_000, dodge = false): Promise<FightEnd> {
    const combat = this.mods.use('combat');
    const npc = this.mods.use('npc');
    const boss = this.mods.use('bossfight');
    const known = this.mods.use('skills');
    const end = this.sim.world.tick + this.sim.ticks(timeoutMs);
    let lost = 0;
    while (!this.sim.over && this.sim.world.tick < end) {
      if (this.dead) return 'lost';
      if (npc.state(target as EntityId) === 'dead' || combat.isDead(target as EntityId)) return 'won';
      const seen = this.bot.see(target);
      if (seen === undefined) {
        if (++lost > 8) return 'gone';
        await this.wait(250);
        continue;
      }
      lost = 0;
      if (this.health() < this.fleeAt && !(await this.drink())) return 'fled';
      if (!(await this.bot.intent('combat:target', { entity: target })).ok) return 'gone';
      const warning = dodge ? boss.warning(target as EntityId) : undefined;
      if (warning !== undefined && this.sim.world.tick - warning.startTick >= this.sim.ticks(600)) {
        const out = this.wayOut(warning.tiles);
        if (out !== undefined && (out.x !== this.at.x || out.y !== this.at.y)) {
          await this.bot.intent('core:moveTo', { x: out.x, y: out.y, floor: 0 });
          await this.wait(250);
          continue;
        }
      } else if (!near(this.at, seen)) await this.bot.intent('core:moveTo', { x: seen.x, y: seen.y, floor: 0 });
      // Against another player, Frost Nova and the mana for it are kept for the moment they turn to run.
      const stats = this.mods.use('stats');
      const hurt = stats.resource(target as EntityId, 'health');
      const player = npc.npcOf(target as EntityId) === undefined;
      const turning = player && near(this.at, seen, 2) && hurt !== undefined && hurt.current < hurt.max * 0.4;
      const saving = player && !turning && this.skills.includes('frost_nova') && (stats.resource(this.id, 'mana')?.current ?? 0) < 24;
      for (const name of saving ? [] : this.skills)
        if ((name !== 'frost_nova' || turning) && known.knows(this.id, ID(name)) && (await this.bot.intent('skills:use', { skill: ID(name), entity: target })).ok) break;
      await this.wait(250);
    }
    return 'gone';
  }

  private wayOut(marked: readonly At[]): At | undefined {
    const instance = this.sim.server.world.instanceOf(this.id);
    const hot = new Set(marked.map((t) => `${t.x},${t.y}`));
    const start = this.at;
    const seen = new Set([`${start.x},${start.y}`]);
    const queue: At[] = [{ x: start.x, y: start.y }];
    for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
      if (!hot.has(`${at.x},${at.y}`)) return at;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const next = { x: at.x + dx, y: at.y + dy };
        const key = `${next.x},${next.y}`;
        if (seen.has(key) || !instance?.isFree(next.x, next.y, 0, this.id)) continue;
        seen.add(key);
        queue.push(next);
      }
    }
    return undefined;
  }

  /** Picks up what lies within a few tiles and is this player's to take. */
  async loot(range = 5): Promise<void> {
    await this.wait(150);
    for (let i = 0; i < 8; i++) {
      const item = this.nearest((e) => e.components['inventory:ground'] !== undefined, range);
      if (item === undefined) return;
      if (!near(this.at, item)) await this.bot.moveTo(item.x, item.y).catch(() => ({ ok: false }));
      const got = await this.bot.intent('inventory:pickUp', { entity: item.id });
      if (!got.ok) return; // somebody else's for now, or the bag is full
    }
  }

  /** Talks to an NPC in sight and picks the first answer until the talk ends. */
  async talk(name: string, picks = 3): Promise<string | undefined> {
    const npc = this.bot.find(name);
    if (npc === undefined) return undefined;
    if (!(await this.bot.intent('dialogue:talk', { entity: npc.id })).ok) return undefined;
    await this.wait(100);
    const first = this.bot.self().get(OpenDialogue)?.text;
    for (let i = 0; i < picks && this.bot.self().get(OpenDialogue) !== undefined; i++) {
      if (!(await this.bot.intent('dialogue:choose', { choice: 0 })).ok) break;
      await this.wait(100);
    }
    await this.bot.intent('dialogue:close', {});
    return first;
  }

  /** At the stores: sells salvage (but not what `keep` names, up to its count), then buys. */
  async shop(keep: Record<string, number>, buy: readonly { item: string; upTo: number; spendAtMost?: number }[]): Promise<void> {
    this.doing = 'shopping';
    if (!(await this.approach('outpost', TOBIN))) return;
    const keeper = this.bot.find('Quartermaster Tobin');
    if (keeper === undefined) return;
    if (!(await this.bot.intent('dialogue:talk', { entity: keeper.id })).ok) return;
    await this.wait(100);
    await this.bot.intent('dialogue:choose', { choice: 0 }); // "Let me see."
    await this.wait(100);
    const inventory = this.mods.use('inventory');
    const kept = new Map(Object.entries(keep).map(([k, v]) => [ID(k), v]));
    const bag = this.bag();
    for (const [slot, stack] of bag.entries()) {
      if (stack === null || !(inventory.item(stack.item)?.tags.includes('salvage') ?? false)) continue;
      const hold = Math.min(stack.count, kept.get(stack.item) ?? 0);
      kept.set(stack.item, (kept.get(stack.item) ?? 0) - hold);
      if (stack.count - hold > 0) await this.bot.intent('shops:sell', { slot, count: stack.count - hold });
    }
    const shops = this.mods.use('shops');
    const stock = shops.shop(ID('quartermaster'))?.stock ?? [];
    for (const want of buy) {
      const index = stock.findIndex((s) => s.item === ID(want.item));
      const price = stock[index]?.price ?? Infinity;
      const count = Math.min(want.upTo - this.count(want.item), Math.floor(Math.min(this.gold(), want.spendAtMost ?? Infinity) / price));
      if (index >= 0 && count > 0) await this.bot.intent('shops:buy', { index, count });
    }
    await this.bot.intent('shops:close', {});
  }

  /** Wears an item from the bag if it is better than nothing, or replaces `instead`. */
  async wear(item: string): Promise<boolean> {
    const def = this.mods.use('inventory').item(ID(item));
    const slot = this.bag().findIndex((s) => s?.item === ID(item));
    if (def?.slot === undefined || slot < 0) return false;
    return (await this.bot.intent('inventory:move', { from: { bag: slot }, to: { equip: def.slot } })).ok;
  }

  /**
   * Better gear for a player who has the gold for it, with a potion's worth
   * kept back: a short sword, a scrap coat, then the Venom Primer (which a
   * gatherer has no use for).
   */
  async outfit(): Promise<void> {
    const worn = this.mods.use('inventory').equipped(this.id);
    const gear = [
      { item: 'short_sword', price: 20, has: worn.main_hand !== undefined },
      { item: 'scrap_coat', price: 45, has: worn.chest !== undefined },
    ];
    for (const { item, price, has } of gear) {
      if (has) continue;
      if (this.count(item) === 0 && this.gold() >= price + 12) await this.shop(KEEP_FOR_QUESTS, [{ item, upTo: 1 }]);
      await this.wear(item);
    }
    if (this.role.endsWith('gatherer') || this.skills.includes('venom_strike')) return;
    if (this.gold() >= 132) await this.shop(KEEP_FOR_QUESTS, [{ item: 'venom_primer', upTo: 1 }]);
    if (this.count('venom_primer') > 0 && (await this.read('venom_primer'))) this.skills.unshift('venom_strike');
  }

  /** Reads a primer from the bag. */
  async read(primer: string): Promise<boolean> {
    const slot = this.bag().findIndex((s) => s?.item === ID(primer));
    return slot >= 0 && (await this.bot.intent('inventory:use', { bag: slot })).ok;
  }
}

/** Quest items a new delver keeps instead of selling. */
export const KEEP_FOR_QUESTS = { rat_tail: 3, ember_shard: 3, cinder_heart: 1 };

const row = (y: number, from: number, to: number): At[] => Array.from({ length: to - from + 1 }, (_, i) => ({ x: from + i, y }));
/** Where players stand to talk: in range of the NPC, never in a doorway, where companions could shut them in. */
export const WARDEN: readonly At[] = [...row(7, 13, 17), ...row(4, 13, 17), ...row(3, 13, 17), { x: 15, y: 6 }];
/** Tobin fills the way in behind the stores' door (24,17), so everyone stands outside; 24,16 stays clear, it is the only way out of the doorway. */
export const TOBIN: readonly At[] = [...row(16, 22, 23), ...row(16, 25, 26)];
export const COOK: readonly At[] = [...row(16, 3, 5), { x: 7, y: 16 }, ...row(19, 4, 5), { x: 7, y: 19 }, ...row(20, 4, 7)];
export const BEACON: readonly At[] = [...row(11, 13, 17), ...row(15, 13, 17), { x: 13, y: 13 }, { x: 17, y: 13 }];

/** NPCs that stand still and give materials: attacked, but never a threat. */
export const GATHERABLE = new Set(['dead_tree', 'rubble', 'scrap_heap', 'fallen_ember'].map(ID));
