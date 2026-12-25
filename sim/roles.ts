import { readFileSync } from 'node:fs';
import type { EntityId } from '@flagstone-engine/schema';
import type {} from '#emberfall';
import type {} from '#nightwatch';
import { Agent, type At, BEACON, ID, KEEP_FOR_QUESTS, LINKS, near, WARDEN } from './agent.ts';

/**
 * The five kinds of player the sim plays. Each role is a loop that runs
 * until the sim is over: pick a goal, walk there, do it, carry the takings
 * home. Death, night and a full bag interrupt it the way they would a
 * player.
 */

const game = new URL('..', import.meta.url);

interface Placed {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly props?: { readonly npc?: string; readonly width?: number; readonly height?: number };
}
const placedOn = (map: string): Placed[] => {
  const file = JSON.parse(readFileSync(new URL(`content/maps/${map}/entities.json`, game), 'utf8')) as Placed[] | { entities: Placed[] };
  return Array.isArray(file) ? file : file.entities;
};
/** Where the spots of one kind stand on a map. */
export const spots = (map: string, npc: string): At[] =>
  placedOn(map).filter((e) => e.props?.npc === ID(npc)).map((e) => ({ x: e.x, y: e.y }));

const MATERIALS = ['timber', 'stone', 'scrap'] as const;
/** What a builder pays another player for a material, above Tobin's 1, 2 and 3. */
export const MATERIAL_PRICE: Record<string, number> = { timber: 3, stone: 3, scrap: 8 };
const BLUEPRINT_PRICE = 90;

/** Hands items from `seller` to `buyer` for gold, through the trade window, both clicking. */
export async function tradeWith(seller: Agent, buyer: Agent, items: Record<string, number>, price: number): Promise<boolean> {
  if (buyer.gold() < price || buyer.held || seller.map !== buyer.map) return false;
  buyer.held = true;
  try {
    if (!(await seller.travel(buyer.map, buyer.at.x, buyer.at.y, 60_000, 2))) return false;
    if (!(await seller.bot.intent('trade:request', { entity: buyer.id })).ok) return false;
    if (!(await buyer.bot.intent('trade:answer', { entity: seller.id, accept: true })).ok) return false;
    const offer: { slot: number; count: number }[] = [];
    const left = new Map(Object.entries(items).map(([k, v]) => [ID(k), v]));
    for (const [slot, stack] of seller.bag().entries()) {
      const want = stack === null ? 0 : Math.min(stack.count, left.get(stack.item) ?? 0);
      if (stack === null || want <= 0) continue;
      offer.push({ slot, count: want });
      left.set(stack.item, (left.get(stack.item) ?? 0) - want);
    }
    if (offer.length === 0) {
      await seller.bot.intent('trade:cancel', {});
      return false;
    }
    await seller.bot.intent('trade:offer', { items: offer, currency: 0 });
    await buyer.bot.intent('trade:offer', { items: [], currency: price });
    for (const step of ['trade:ready', 'trade:confirm'])
      for (const who of [seller, buyer])
        if (!(await who.bot.intent(step, {})).ok) {
          await seller.bot.intent('trade:cancel', {});
          return false;
        }
    return true;
  } finally {
    buyer.held = false;
  }
}

/** Every agent in the run, by role, so roles can find each other (as players would in chat). */
export class Roster {
  readonly all: Agent[] = [];
  readonly builders: Agent[] = [];
}

/** Attacks a standing spot until it gives way, then picks up what fell. */
async function gatherOne(agent: Agent, map: string, at: At, kind: string): Promise<boolean> {
  if (!(await agent.travel(map, at.x, at.y, 120_000, 1))) return false;
  const spot = agent.find([kind], 2);
  if (spot === undefined) return false;
  const end = await agent.fight(spot, 40_000);
  if (end === 'won') await agent.loot(3);
  else if (end === 'lost' || end === 'fled') await agent.flee();
  return end === 'won';
}

/** Goes for the ember that fell on the outer waste, if one lies there; false if there is none. */
async function chaseEmber(agent: Agent): Promise<boolean> {
  const ember = agent.sim.server.modules.use('emberfall').current();
  if (ember === undefined) return false;
  agent.doing = 'going for the fallen ember';
  return gatherOne(agent, 'outer_waste', ember, 'fallen_ember');
}

/** The next spot of `kind` to try, round-robin from where this player is. */
function* round<T>(list: readonly T[], start: number): Generator<T> {
  for (let i = 0; ; i++) yield list[(start + i) % list.length] as T;
}

const carried = (agent: Agent): number => MATERIALS.reduce((n, m) => n + agent.count(m), 0);

/** Sells materials to a builder who asked for them; false if none needs any. */
async function sellToBuilder(agent: Agent, roster: Roster): Promise<boolean> {
  for (const builder of roster.builders) {
    const wants = agent.sim.wanted.get(builder.name);
    if (wants === undefined || builder.dead) continue;
    const items: Record<string, number> = {};
    let price = 0;
    for (const m of MATERIALS) {
      const n = Math.min(agent.count(m), wants.get(m) ?? 0);
      if (n > 0) {
        items[m] = n;
        price += n * (MATERIAL_PRICE[m] ?? 1);
      }
    }
    if (price === 0 || builder.gold() < price) continue;
    agent.doing = 'selling to a builder';
    if (!(await agent.travel(builder.map, builder.at.x, builder.at.y, 120_000, 2))) continue;
    if (await tradeWith(agent, builder, items, price)) {
      for (const [m, n] of Object.entries(items)) wants.set(m, Math.max(0, (wants.get(m) ?? 0) - n));
      return true;
    }
  }
  return false;
}

/**
 * Gatherer: a new player who cuts timber and breaks stone, mostly by day.
 * Sells to builders who asked for materials, the rest to Tobin. A
 * `risky` one goes to the outer waste, where it pays better.
 */
export async function gatherer(agent: Agent, roster: Roster, risky: boolean, n: number): Promise<void> {
  const watch = agent.sim.server.modules.use('nightwatch');
  const day = [
    ...spots('outpost', 'dead_tree').map((at) => ({ map: 'outpost', at, kind: 'dead_tree' })),
    ...spots('frontier', 'dead_tree').map((at) => ({ map: 'frontier', at, kind: 'dead_tree' })),
    ...spots('frontier', 'rubble').map((at) => ({ map: 'frontier', at, kind: 'rubble' })),
  ];
  const below = spots('ash_warren', 'rubble').map((at) => ({ map: 'ash_warren', at, kind: 'rubble' }));
  const waste = [
    ...spots('outer_waste', 'dead_tree').map((at) => ({ map: 'outer_waste', at, kind: 'dead_tree' })),
    ...spots('outer_waste', 'rubble').map((at) => ({ map: 'outer_waste', at, kind: 'rubble' })),
    ...spots('outer_waste', 'scrap_heap').map((at) => ({ map: 'outer_waste', at, kind: 'scrap_heap' })),
  ];
  /** Rats fought since the last spot that still stood. */
  let rats = 0;
  const next = { day: round(day, n * 5), below: round(below, n * 2), waste: round(waste, n * 3) };
  while (!agent.sim.over) {
    await agent.wait(100);
    if (agent.dead) await agent.recover();
    if (carried(agent) >= 14 || (agent.health() < 0.5 && carried(agent) > 0)) {
      if (!(await sellToBuilder(agent, roster)))
        await agent.shop({}, [{ item: 'potion', upTo: 2, spendAtMost: 16 }]);
      if (agent.map === 'outpost') await agent.outfit();
      continue;
    }
    if (agent.health() < 0.5) await agent.flee();
    // The dark brings Shades out above ground: a careful gatherer goes below.
    const dark = watch.isNight() || watch.isStorm();
    const bold = risky && !dark && !agent.wary;
    if (bold && (await chaseEmber(agent))) continue;
    const pick = (bold ? next.waste : dark ? next.below : next.day).next().value as { map: string; at: At; kind: string };
    agent.doing = `gathering ${pick.kind} (${pick.map})`;
    if (await gatherOne(agent, pick.map, pick.at, pick.kind)) rats = 0;
    else if (rats < 2 && agent.map === 'ash_warren' && agent.health() >= 0.6) {
      // Six heaps are not enough for everyone the dark sends below: an ash rat or two, while they come back.
      rats++;
      const rat = agent.find(['ash_rat'], 8);
      if (rat !== undefined && (await agent.fight(rat, 30_000)) === 'won') await agent.loot(3);
    }
    await agent.wait(300);
  }
}

/** Builder: has a plot on the frontier and builds on it from a plan, buying materials. */
export const PLAN: readonly { what: string; dx: number; dy: number; cost: Record<string, number>; blueprint?: string }[] = [
  { what: 'forward_camp', dx: 4, dy: 3, cost: { timber: 6, stone: 4, scrap: 2 } },
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((dx) => ({ what: 'wall', dx, dy: 0, cost: { stone: 3 } })),
  { what: 'storage_shed', dx: 1, dy: 2, cost: { timber: 8, scrap: 2 } },
  ...[1, 2, 3, 4, 5, 6].map((dx) => ({ what: 'walkway', dx, dy: 5, cost: { timber: 1 } })),
  { what: 'glass_lamp', dx: 6, dy: 2, cost: { stone: 2, scrap: 3 }, blueprint: 'glass_lamp_blueprint' },
  { what: 'great_brazier', dx: 2, dy: 4, cost: { stone: 12, scrap: 6 }, blueprint: 'great_brazier_blueprint' },
];

const byDistance = (list: At[], from: At): At[] =>
  [...list].sort((a, b) => Math.abs(a.x - from.x) + Math.abs(a.y - from.y) - (Math.abs(b.x - from.x) + Math.abs(b.y - from.y)));

export async function builder(agent: Agent, plot: At, n: number): Promise<void> {
  const sources: Record<string, Generator<At>> = {};
  const centre = { x: plot.x + 4, y: plot.y + 3 };
  agent.doing = 'claiming a plot';
  await agent.travel('frontier', centre.x, centre.y, 240_000, 1);
  await agent.bot.intent('building:claim', {});
  const wants = new Map<string, number>();
  agent.sim.wanted.set(agent.name, wants);
  let step = 0;
  let pass = 0;
  while (!agent.sim.over) {
    await agent.wait(100);
    if (agent.dead) await agent.recover();
    const todo = PLAN.filter((p) => p.blueprint === undefined || agent.count(p.blueprint) > 0);
    const piece = todo[step % todo.length];
    if (piece === undefined) break;
    const short = Object.entries(piece.cost).filter(([m, n]) => agent.count(m) < n);
    for (const m of MATERIALS) wants.set(m, 0);
    for (const [m, n] of short) wants.set(m, n - agent.count(m) + 4);
    if (short.length === 0) {
      agent.doing = `building a ${piece.what}`;
      const at = { x: plot.x + piece.dx, y: plot.y + piece.dy };
      await agent.travel('frontier', at.x, at.y + (piece.dy === 5 ? -1 : 1), 120_000, 1);
      const done = await agent.bot.intent('building:place', { buildable: ID(piece.what), x: at.x, y: at.y, floor: 0 });
      if (done.ok || done.code === 'occupied') step++;
      else if (++pass > 3) {
        step++;
        pass = 0;
      }
      await agent.wait(500);
      continue;
    }
    // Gathers what is short itself, nearest spots first, taking turns round them;
    // sellers who heard what it wants come by meanwhile.
    agent.doing = 'gathering for the plot';
    const [m] = short[0] as [string, number];
    const kind = m === 'timber' ? 'dead_tree' : m === 'stone' ? 'rubble' : 'scrap_heap';
    const next = (sources[kind] ??= round(byDistance(spots('frontier', kind), centre), n));
    await gatherOne(agent, 'frontier', next.next().value as At, kind);
    await agent.wait(1000);
  }
}


/** Sells blueprints this player holds to a builder who can use them. */
async function offerBlueprints(agent: Agent, roster: Roster): Promise<void> {
  for (const blueprint of ['great_brazier_blueprint', 'glass_lamp_blueprint']) {
    if (agent.count(blueprint) === 0) continue;
    const buyer = roster.builders.find((b) => !b.dead && b.gold() >= BLUEPRINT_PRICE && b.count(blueprint) === 0);
    if (buyer === undefined) continue;
    agent.doing = 'selling a blueprint';
    await agent.travel(buyer.map, buyer.at.x, buyer.at.y, 180_000, 2);
    await tradeWith(agent, buyer, { [blueprint]: 1 }, BLUEPRINT_PRICE);
  }
}

/** Kills NPCs of these kinds near the given places, looting, until the bag or health says go home. */
async function hunt(agent: Agent, map: string, around: readonly At[], kinds: readonly string[], n: number, minutes = 3): Promise<void> {
  const end = agent.sim.world.tick + agent.sim.ticks(minutes * 60_000);
  let i = n;
  while (!agent.sim.over && agent.sim.world.tick < end) {
    if (agent.dead) return;
    if (agent.health() < agent.fleeAt + 0.1 && !(await agent.drink())) return;
    let target = agent.find(kinds, 8);
    if (target === undefined) {
      const at = around[i++ % around.length] as At;
      agent.doing = `hunting ${kinds.join(', ')} (${map})`;
      if (!(await agent.travel(map, at.x, at.y, 90_000, 2))) return;
      target = agent.find(kinds, 8);
      if (target === undefined) {
        await agent.wait(3000);
        continue;
      }
    }
    const end = await agent.fight(target, 45_000);
    if (end === 'won') await agent.loot();
    else if (end !== 'gone') return;
  }
}

/**
 * Trader: farms salvage below ground and sells it to Tobin, buys potions,
 * and saves up for a primer. Feeds the beacon when it runs low, and sells
 * blueprints it finds to builders.
 */
export async function trader(agent: Agent, roster: Roster, n: number): Promise<void> {
  const watch = agent.sim.server.modules.use('nightwatch');
  const grounds = [
    { map: 'ash_warren', around: [{ x: 33, y: 17 }, { x: 36, y: 14 }], kinds: ['cinder_rat', 'ash_rat'] },
    { map: 'sunken_works', around: [{ x: 21, y: 9 }, { x: 15, y: 27 }, { x: 8, y: 23 }], kinds: ['soot_crawler', 'scrap_heap'] },
    { map: 'sunken_works', around: [{ x: 26, y: 23 }, { x: 37, y: 8 }], kinds: ['works_husk', 'soot_crawler'] },
  ];
  let trip = n;
  while (!agent.sim.over) {
    await agent.wait(100);
    if (agent.dead) await agent.recover();
    // Below level 4 the husks are a gamble alone.
    const ground = grounds[agent.level() >= 4 ? trip % 3 : trip % 2] ?? grounds[0];
    trip++;
    if (ground === undefined) break;
    await hunt(agent, ground.map, ground.around, ground.kinds, n);
    if (agent.dead) continue;
    if (agent.health() < 0.5) await agent.flee();
    // The beacon is everyone's: a shard when it is low.
    if (watch.fuel() < 0.34 && agent.count('ember_shard') > 0) {
      agent.doing = 'feeding the beacon';
      if (await agent.approach('outpost', BEACON)) await agent.talk('Beacon', 1);
    }
    const primer = agent.count('venom_primer') + agent.count('frost_primer') === 0 && !agent.skills.includes('venom_strike') ? 'venom_primer' : undefined;
    await agent.shop({}, [{ item: 'potion', upTo: 4 }, ...(primer !== undefined && agent.gold() >= 160 ? [{ item: primer, upTo: 1 }] : [])]);
    if (agent.count('venom_primer') > 0 && (await agent.read('venom_primer'))) agent.skills.unshift('venom_strike');
    await offerBlueprints(agent, roster);
    if (!agent.wellFed) await agent.eat('supper', 24);
    // Sword, coat and level 4: strong enough to try for an ember.
    if (agent.level() >= 4 && !agent.wary) await chaseEmber(agent);
  }
}

/** How long a party's leader waits for a straggler before walking on a little. */
const PATIENCE_MS = 20_000;

/** A party: the leader picks what to fight; the others follow and fight it too. */
export class Party {
  target: number | undefined;
  /** Where the leader is headed, so stragglers know. */
  goal: { map: string; at: At } | undefined;
  /** Set while the leader has each member do something alone (talk to the warden): the others stay put. */
  hold = false;
  readonly members: Agent[];
  /** A careful party rests where it stands until everyone is above this share of health; 0 never waits. */
  readonly restTo: number;
  constructor(members: Agent[], restTo = 0) {
    this.members = members;
    this.restTo = restTo;
    // The leader walks no faster than the slowest member: nobody arrives alone.
    this.leader.engage = (target) => {
      this.target = target;
    };
    // It never waits next to a way in, where it would stand on the tile the others arrive on.
    this.leader.pace = () =>
      Object.values(LINKS[this.leader.map] ?? {}).some((p) => near(p, this.leader.at, 3)) || (this.together() && this.rested);
  }
  /** Since when the leader has been waiting for a straggler. */
  private waiting: number | undefined;
  /**
   * The others are close, or the leader has waited long enough and walks on for a
   * while. Two parties that meet in a tunnel one tile wide, each waiting for
   * somebody behind the other, would otherwise stand there for good.
   */
  private together(): boolean {
    const { sim } = this.leader;
    if (this.followers.every((f) => f.dead || (f.map === this.leader.map && near(f.at, this.leader.at, 3)))) this.waiting = undefined;
    else this.waiting ??= sim.world.tick;
    if (this.waiting === undefined) return true;
    const waited = sim.world.tick - this.waiting;
    if (waited > sim.ticks(PATIENCE_MS + 10_000)) this.waiting = undefined;
    return waited > sim.ticks(PATIENCE_MS);
  }
  /** Everyone alive has their breath back (see `restTo`). */
  get rested(): boolean {
    return this.members.every((m) => m.dead || m.health() >= this.restTo);
  }
  /** Somebody died, went home or cannot heal any more: a careful party goes home together and comes back whole. */
  get broken(): boolean {
    return this.members.some((m) => m.dead || (m.map === 'outpost' && !['outpost', 'ash_warren'].includes(this.leader.map)) || (m.health() < m.fleeAt && m.count('potion') === 0));
  }
  get leader(): Agent {
    return this.members[0] as Agent;
  }
  get followers(): Agent[] {
    return this.members.slice(1);
  }
  /** Waits until the others are within a few tiles (or dead and on their way back). */
  async gather(timeoutMs = 60_000): Promise<void> {
    const end = this.leader.sim.world.tick + this.leader.sim.ticks(timeoutMs);
    while (!this.leader.sim.over && this.leader.sim.world.tick < end) {
      if (this.followers.every((f) => f.map === this.leader.map && near(f.at, this.leader.at, 4))) return;
      await this.leader.wait(500);
    }
  }
}

/** A follower: keeps up with the leader and fights what the leader fights. */
export async function follow(agent: Agent, party: Party, dodge: boolean): Promise<void> {
  while (!agent.sim.over) {
    await agent.wait(100);
    if (agent.dead) await agent.recover();
    if (party.hold) {
      await agent.wait(500);
      continue;
    }
    const target = party.target;
    const leader = party.leader;
    if (target !== undefined && agent.bot.see(target) !== undefined) {
      agent.trace(`helps ${leader.name} with ${agent.bot.see(target)?.name}`);
      const end = await agent.fight(target, 5000, dodge);
      if (end === 'won') await agent.loot();
      // A careful party goes home together; the leader sees that somebody is hurt.
      if (end === 'fled' && party.restTo === 0) await agent.flee();
      continue;
    }
    // Whatever attacks this player or anyone in the party.
    let attacker = agent.attacker();
    for (const m of party.members) if (attacker === undefined && m !== agent && m.map === agent.map) attacker = agent.attacker(m.id);
    if (attacker !== undefined) {
      const end = await agent.fight(attacker, 15_000, dodge);
      if (end === 'won') await agent.loot();
      continue;
    }
    if (agent.map !== leader.map || !near(agent.at, leader.at, 3)) {
      agent.doing = `following ${leader.name}`;
      await agent.travel(leader.map, leader.at.x, leader.at.y, 10_000, 2);
    } else {
      agent.doing = `with ${leader.name}`;
      if (leader.doing === 'shopping' && agent.salvage(KEEP_FOR_QUESTS) > 0) await agent.shop(KEEP_FOR_QUESTS, [{ item: 'potion', upTo: 3 }]);
      await agent.wait(1000);
    }
  }
}

/** The leader of a party fights one enemy with the others. */
async function lead(party: Party, target: number, dodge = false): Promise<'won' | 'lost' | 'fled' | 'gone'> {
  party.target = target;
  const end = await party.leader.fight(target, 180_000, dodge);
  party.target = undefined;
  if (end === 'won') await party.leader.loot();
  return end;
}

/** Leads the party from one place to the next, fighting what gets in the way, then waits for it. */
async function go(party: Party, map: string, at: At): Promise<boolean> {
  party.goal = { map, at };
  const ok = await party.leader.travel(map, at.x, at.y, 240_000, 2);
  if (!party.leader.turnBack()) await party.gather();
  return ok;
}

/** Leads hunts of these kinds near the places; done when `enough` says so. */
async function partyHunt(party: Party, map: string, around: readonly At[], kinds: readonly string[], enough: () => boolean, minutes: number): Promise<void> {
  const leader = party.leader;
  const end = leader.sim.world.tick + leader.sim.ticks(minutes * 60_000);
  let i = 0;
  while (!leader.sim.over && leader.sim.world.tick < end && !enough()) {
    if (leader.dead) return;
    const target = leader.find(kinds, 10);
    if (target === undefined) {
      leader.doing = `leading a hunt for ${kinds.join(', ')}`;
      await go(party, map, around[i++ % around.length] as At);
      if (leader.find(kinds, 10) === undefined) await leader.wait(3000);
      continue;
    }
    const end = await lead(party, target);
    if (end === 'fled' || end === 'lost') return;
  }
}

/**
 * New delvers: a party of new players working through the warden's quests:
 * tails, then ember shards and the Broodmother's heart, then the deep
 * Warren for salvage.
 */
export async function newDelvers(party: Party): Promise<void> {
  const leader = party.leader;
  const quests = leader.sim.server.modules.use('quests');
  const state = (a: Agent, q: string) => quests.state(a.id, ID(q));
  const all = (test: (a: Agent) => boolean) => party.members.every(test);
  const atWarden = async () => {
    leader.doing = 'at the warden';
    await go(party, 'outpost', { x: 15, y: 7 });
    party.hold = true;
    for (const m of party.members) {
      await m.approach('outpost', WARDEN);
      await m.talk('Warden Maren', 2);
      await m.travel('outpost', 15, 10, 20_000, 2); // out of the way of the next
    }
    party.hold = false;
  };
  while (!leader.sim.over) {
    await leader.wait(100);
    if (leader.dead) await leader.recover();
    if (all((m) => state(m, 'warren_tails') === 'none')) await atWarden();
    else if (party.members.some((m) => state(m, 'warren_tails') === 'active')) {
      await partyHunt(party, 'ash_warren', [{ x: 18, y: 6 }, { x: 18, y: 25 }, { x: 19, y: 14 }], ['ash_rat'], () => all((m) => m.count('rat_tail') >= 3), 6);
      if (all((m) => m.count('rat_tail') >= 3)) await atWarden();
      else await sharePotions(party);
    } else if (party.members.some((m) => ['none', 'ready'].includes(state(m, 'feed_the_beacon')))) await atWarden();
    else if (party.members.some((m) => state(m, 'feed_the_beacon') === 'active')) {
      const shards = () => all((m) => state(m, 'feed_the_beacon') !== 'active' || m.count('ember_shard') >= 3);
      if (!shards()) await partyHunt(party, 'ash_warren', [{ x: 33, y: 17 }, { x: 36, y: 14 }], ['cinder_rat'], shards, 5);
      else if (await shareHeart(party, (m) => state(m, 'feed_the_beacon') === 'active')) continue;
      else {
        // The Broodmother, once per heart that is still missing.
        leader.doing = 'leading the party to the Broodmother';
        await go(party, 'ash_warren', { x: 34, y: 8 });
        const brood = leader.find(['broodmother'], 10);
        if (brood === undefined) await leader.wait(10_000);
        else if ((await lead(party, brood)) !== 'won') await regroup(party);
      }
    } else {
      // Done with the warden's errands: salvage from the deeper Warren.
      await partyHunt(party, 'sunken_works', [{ x: 21, y: 9 }, { x: 15, y: 27 }, { x: 26, y: 23 }], ['soot_crawler', 'works_husk'], () => false, 5);
      await regroup(party);
    }
    if (leader.health() < 0.4 || leader.count('potion') === 0) await regroup(party);
  }
}

/** Whoever holds a cinder heart too many hands it to a companion whose quest (`needs`) still wants one. */
async function shareHeart(party: Party, needs: (m: Agent) => boolean): Promise<boolean> {
  const to = party.members.find((m) => !m.dead && needs(m) && m.count('cinder_heart') === 0);
  const from = party.members.find((m) => !m.dead && m !== to && m.map === to?.map && m.count('cinder_heart') > (needs(m) ? 1 : 0));
  if (to === undefined || from === undefined) return false;
  party.hold = true;
  const done = await tradeWith(from, to, { cinder_heart: 1 }, 0);
  party.hold = false;
  return done;
}

/** Everyone home to sell, buy potions and heal. */
async function regroup(party: Party): Promise<void> {
  const leader = party.leader;
  leader.doing = 'shopping';
  await leader.shop(KEEP_FOR_QUESTS, [{ item: 'potion', upTo: 3 }]);
  // Better gear for whoever has saved up for it, before supper takes the gold.
  party.hold = true;
  await Promise.all(party.members.map((m) => (m.map === 'outpost' && !m.dead ? m.outfit() : undefined)));
  party.hold = false;
  await Promise.all(party.members.map((m) => (m.map !== 'outpost' || m.wellFed ? false : m.eat('supper', 24))));
  await leader.rest();
  await party.gather(30_000);
}

/** Members with potions to spare pass them... by buying their own: a new player cannot hand over in a fight. */
async function sharePotions(party: Party): Promise<void> {
  if (party.members.some((m) => m.count('potion') === 0)) await regroup(party);
}

/**
 * Veterans: a party with the Emberbrand who go for the First Ember and then
 * the Old Stoker, again and again, selling the kiln glass in between.
 */
export async function veterans(party: Party, roster: Roster): Promise<void> {
  const leader = party.leader;
  const quests = leader.sim.server.modules.use('quests');
  const npc = leader.sim.server.modules.use('npc');
  while (!leader.sim.over) {
    await leader.wait(100);
    if (leader.dead) await leader.recover();
    if (party.members.some((m) => quests.state(m.id, ID('first_ember')) === 'none')) {
      leader.doing = 'at the warden';
      await go(party, 'outpost', { x: 15, y: 7 });
      party.hold = true;
      for (const m of party.members) {
        await m.approach('outpost', WARDEN);
        await m.talk('Warden Maren', 3);
        await m.travel('outpost', 15, 10, 20_000, 2);
      }
      party.hold = false;
      continue;
    }
    if (party.members.some((m) => quests.state(m.id, ID('first_ember')) === 'ready')) {
      leader.doing = 'at the warden';
      await go(party, 'outpost', { x: 15, y: 7 });
      party.hold = true;
      for (const m of party.members) {
        await m.approach('outpost', WARDEN);
        await m.talk('Warden Maren', 2);
        await m.travel('outpost', 15, 10, 20_000, 2);
      }
      party.hold = false;
      continue;
    }
    // Nobody goes down hurt or short of potions they could buy.
    if (party.members.some((m) => m.health() < 0.8 || (m.count('potion') < 3 && m.gold() >= 30))) {
      await restock(party, roster);
      continue;
    }
    if (party.members.some((m) => quests.state(m.id, ID('first_ember')) === 'active')) {
      leader.doing = 'going down for the First Ember';
      if (!(await descend(party, 'ember_deep', HEARTH_LEDGE))) {
        await restock(party, roster);
        continue;
      }
      // Out of its reach until everyone has their breath back, then in together.
      await settle(party);
      const hulk = leader.find(['slag_hulk'], 12);
      if (hulk !== undefined && (await lead(party, hulk)) === 'won') for (const m of party.members) await m.loot();
      else if (hulk === undefined) await leader.wait(15_000);
      await restock(party, roster);
      continue;
    }
    // The vault.
    leader.doing = 'going down to the Old Stoker';
    if (!(await descend(party, 'kiln_vault', { x: 12, y: 12 }))) {
      await restock(party, roster);
      continue;
    }
    const stoker = leader.find(['old_stoker'], 20);
    if (stoker !== undefined && npc.state(stoker as EntityId) !== 'dead') {
      const end = await lead(party, stoker, true);
      if (end === 'won') for (const m of party.members) await m.loot(8);
    } else await leader.wait(5000);
    await restock(party, roster);
  }
}

/** The ledge north of the last hearth: in sight of the Slag Hulk, and out of its reach. */
const HEARTH_LEDGE: At = { x: 38, y: 10 };

/** Waits up to a minute for everyone's breath, drinking what it takes and fighting off whatever comes by meanwhile. */
async function settle(party: Party): Promise<void> {
  const { leader } = party;
  const end = leader.sim.world.tick + leader.sim.ticks(60_000);
  while (!leader.sim.over && leader.sim.world.tick < end && !party.broken && !leader.dead) {
    for (const m of party.members) if (!m.dead && m.health() < 0.6) await m.drink();
    const attacker = party.members.map((m) => leader.attacker(m.id)).find((a) => a !== undefined);
    if (attacker !== undefined) await lead(party, attacker);
    else if (party.members.every((m) => m.health() >= 0.9)) return;
    else await leader.wait(500);
  }
}

/**
 * The way down, for a party that turns back together when it has lost
 * somebody. Whoever leads takes most of the blows, so on the way the others
 * hand the leader potions. False if the party turned back.
 */
async function descend(party: Party, map: string, at: At): Promise<boolean> {
  const { leader } = party;
  const from = leader.sim.world.tick;
  let below = false;
  const lost = (): boolean => {
    below ||= leader.map !== 'outpost';
    return party.broken || (below && leader.map === 'outpost');
  };
  const spare = (): Agent | undefined => {
    if (leader.count('potion') > 3 || leader.attacker() !== undefined) return undefined;
    const most = [...party.followers].sort((a, b) => b.count('potion') - a.count('potion'))[0];
    return most !== undefined && most.count('potion') > 3 && most.map === leader.map && near(most.at, leader.at, 4) ? most : undefined;
  };
  leader.turnBack = () => lost() || spare() !== undefined;
  let there = false;
  for (let tries = 0; tries < 12 && !there && !lost() && !leader.sim.over; tries++) {
    there = await go(party, map, at);
    const giver = there ? undefined : spare();
    if (giver === undefined) continue;
    party.hold = true;
    await tradeWith(giver, leader, { potion: Math.floor(giver.count('potion') / 2) }, 0);
    party.hold = false;
  }
  leader.turnBack = () => false;
  leader.trace(`${there ? 'reached' : 'turned back from'} ${map} after ${Math.round((leader.sim.world.tick - from) / leader.sim.ticks(1000))}s: ${party.members.map((m) => `${m.map} ${Math.round(m.health() * 100)}% ${m.count('potion')}p`).join(', ')}`);
  return there;
}

/** Up to the stores: everyone sells and buys potions, and blueprints go to builders. */
async function restock(party: Party, roster: Roster): Promise<void> {
  await Promise.all(party.members.map((m) => m.shop({}, [{ item: 'potion', upTo: 8 }])));
  for (const m of party.members) await offerBlueprints(m, roster);
  // One of them learns Venom Strike: poison is shared, so a second poisoner adds little.
  if (!party.members.some((m) => m.skills.includes('venom_strike')))
    await [...party.members].filter((m) => !m.dead && m.gold() >= 180).sort((x, y) => y.gold() - x.gold())[0]?.outfit();
  // Supper for whoever has the potions already and the gold left.
  await Promise.all(
    party.members.map(async (m) => {
      if (!m.wellFed) await m.eat('supper', m.count('potion') < 4 ? 48 : 0);
      await m.rest();
    }),
  );
  await party.gather(60_000);
}

/**
 * Raider: a PvP risk-taker in the outer waste. Breaks scrap heaps, and
 * attacks other players there who look weaker; flees when hurt.
 */
export async function raider(agent: Agent, roster: Roster, n: number): Promise<void> {
  const pvp = agent.sim.server.modules.use('pvp');
  const heaps = spots('outer_waste', 'scrap_heap');
  const next = round(heaps, n * 3);
  const quiet = round(spots('sunken_works', 'scrap_heap'), n * 2);
  /** Somebody near who looks beatable. */
  const findPrey = (): Agent | undefined => {
    if (agent.map !== 'outer_waste') return undefined;
    return roster.all.find(
      (o) =>
        o !== agent &&
        o.map === 'outer_waste' &&
        !o.dead &&
        near(o.at, agent.at, 8) &&
        pvp.allowed(agent.id, o.id) &&
        o.health() * (o.level() + 2) < agent.health() * (agent.level() + 2),
    );
  };
  while (!agent.sim.over) {
    await agent.wait(100);
    if (agent.dead) await agent.recover();
    if (agent.count('scrap') >= 10 || (agent.health() < 0.5 && agent.count('potion') === 0)) {
      if (!(await sellToBuilder(agent, roster))) await agent.shop({ scrap: 0 }, [{ item: 'potion', upTo: 4 }]);
      if (agent.map === 'outpost' && !agent.wellFed) await agent.eat('supper', 12);
      await agent.rest();
      continue;
    }
    if (agent.map === 'outer_waste') {
      const prey = findPrey();
      if (prey !== undefined) {
        agent.doing = `attacking ${prey.name}`;
        const end = await agent.fight(prey.id, 30_000);
        agent.trace(`${agent.doing} (${prey.role}): ${end}, prey at ${Math.round(prey.health() * 100)}%`);
        if (end === 'won') await agent.loot(4);
        if (end === 'fled' || end === 'lost') await agent.flee();
        continue;
      }
    }
    // Robbed: scrap from below, until whoever did it has moved on.
    if (agent.wary) {
      agent.doing = 'breaking scrap in the Sunken Works';
      await gatherOne(agent, 'sunken_works', quiet.next().value as At, 'scrap_heap');
      continue;
    }
    // On the way to an ember or a heap a raider keeps looking round, and stops for prey.
    agent.turnBack = () => agent.health() >= 0.5 && findPrey() !== undefined;
    if (!(await chaseEmber(agent)) && !agent.turnBack()) {
      agent.doing = 'breaking scrap in the outer waste';
      await gatherOne(agent, 'outer_waste', next.next().value as At, 'scrap_heap');
    }
    agent.turnBack = () => false;
  }
}

export { MATERIALS };
