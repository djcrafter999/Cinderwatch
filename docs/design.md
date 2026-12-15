# Cinderwatch: design

What the game is. Read this before changing the game, and keep it
current: when a rule, map or system changes, change it here in the same
commit. Plans and bugs are issues in this repository, not notes here.

## Pitch

A co-op frontier town and delve RPG for 10 to 50 players. The players are
an expedition company holding Cinderwatch, a fortified outpost on the edge
of an ash waste. They go down into the ruins and tunnels under it, haul
back salvage, and keep the town's beacon fed.

## The loop

1. Warden Maren sends new players into the Ash-Warren for three tails.
2. Quartermaster Tobin buys what they bring back and sells supplies.
3. Maren then asks for beacon fuel, which means killing the Broodmother.
   That fight is meant for a group.
4. With the beacon fed, she sends them deeper, for the First Ember.

## Maps

| Map | What it is |
|-----|------------|
| `outpost` | Cinderwatch Outpost: the start, the beacon square, the warden's hall (north), the stores (south-east), an empty bunkhouse (south-west), and a strip of waste past the east gate |
| `ash_warren` | The Ash-Warren, through the tunnel mouth east of the gate. Going in: the crossways, ash-rat nests north and south, the ember gallery east, and the brood den north of that |

| `sunken_works` | Floor 2, the Sunken Works: halls somebody built long before the outpost, behind the brood den. The pillar hall, then two ways round to the shaft hall: east through the furnace room or south over the cistern walk. The bunks to the west are a dead end |
| `ember_deep` | Floor 3, the Ember Deep: caverns over the fire. A river of slag with a narrow crossing (north) and a wide one (south); each leads over a ledge to the last hearth |

Each floor is a map of its own, joined by portals that go both ways, so a
later one can belong to one party. The only way down is past the
Broodmother. Going up again is always on foot.

The tunnel from the ember gallery to the brood den is one tile wide, so one
player can hold it.

## Day and night

A day lasts 40 real minutes: 28 of day, then 12 of night, from 21:30 to
04:42 on the game's clock. A new world starts at 08:00.

At night the outpost is lit by the beacon and the lanterns on its walls and
doors. Below ground it is always dark, and darker the deeper you
go: ember veins light the Ash-Warren, a few old lamps the Sunken Works, and
only the slag the Ember Deep. Ways up and down glow faintly. Every
player carries a lantern that lights 5 tiles and that others can see.

## Weather

The outpost and the waste strip have weather; the Ash-Warren and the Sunken Works have
none. The Ember Deep is always in ember haze, which is only for looks. Every
5 real minutes it is picked again: clear (7 in 10), ash rain (2 in 10) or
dense ash fog (1 in 10). Ash rain and fog both count as a storm.

## Shadow creatures

At night, or in a storm by day, four Shades come out on the waste strip. In
a storm at night two Ash Stalkers join them: the moment the whole company is
needed at the gate. Everyone gets a chat line when the dark comes, when the
stalkers come and when it is over. All of them vanish when the light is back.

Shades keep away from the road on their own, so a new player can still reach
the Warren on a clear night. Stalkers roam across it. They come inside
the walls only when the beacon is low.

## The beacon

The beacon's fuel sets how far its light reaches: 14 tiles when full, 5 when
empty. Nothing comes out of the dark inside that light. Full, it covers the
whole yard up to the gate. Below about a third the light no longer covers
the yard, and at night or in a storm one Shade, then two, come out inside
the walls. Feeding it drives them out again.

- A full beacon burns for 80 real minutes, two game days. It only burns
  while somebody is online. A new world starts at 60%.
- Players feed it by talking to it: an ember shard gives 5%, a cinder heart
  40%. Finishing Feed the Beacon burns what the warden was given (55%).
- Chat warns everyone when it falls below 34%.

## Dying

A dead player wakes at the outpost after 3 seconds with full health. Half of
each kind of salvage they carried, rounded down, stays where they fell. Gear,
potions, gold and quest relics are never lost, and neither is a single piece
of anything. The drop is theirs alone for 30 seconds, then anyone's, and is
gone after 2 minutes: long enough for a companion to bring it home.

## People

- Warden Maren gives every quest.
- Quartermaster Tobin runs the shop. He buys items tagged `salvage` at half
  their value, and sells potions, short swords and a few scrap coats.

## Enemies

| NPC | Level | Behaviour | Always drops |
|-----|-------|-----------|--------------|
| Ash Rat | 1 | Fights back only | A tail |
| Cinder Rat | 2 | Attacks within 3 tiles | An ember shard |
| Shade | 3 | Night or storm; attacks within 4 tiles; back after 45 s | Shade ash, sometimes an ember shard |
| Ash Stalker | 5 | Storm at night; attacks within 6 tiles; back after 3 minutes | 2 to 3 shade ash, 2 to 3 ember shards |
| Broodmother | 4 | Attacks within 4 tiles, back after 2 minutes | A cinder heart, 2 to 4 ember shards |
| Soot Crawler | 3 | Floor 2, in packs; attacks within 4 tiles; back after 40 s | Soot silk (worth 18) |
| Works Husk | 4 | Floors 2 and 3, slow; attacks within 4 tiles; back after 50 s | 1 or 2 old brass (22 each) |
| Ember Spitter | 5 | Floor 3; attacks within 5 tiles and hits from 4 tiles away; back after 60 s | A fire gland (36), 1 or 2 ember shards |
| Slag Hulk | 6 | Keeps the last hearth; attacks within 4 tiles; back after 3 minutes | A slag core (110), 3 to 5 ember shards |

The Broodmother is the first fight for two players, and the gate to the
deeper Warren. The challenge for three to five comes later, in a vault boss.

### Win rates

How often level 1 players with no gear and no potions win, as bots play it.
`tests/balance.ts` measures it for any enemy, party size and gear; run it
for every new enemy and boss and add a row here.

| Fight | Target | Now |
|-------|--------|-----|
| Cinder Rat, one player | Safe | 96% |
| Shade, one player | A gamble | 70% |
| Shade, two players | Safe | 100% |
| Ash Stalker, two players | Hopeless | 0% |
| Ash Stalker, three players | About 60% | 58% |
| Ash Stalker, four players | Safe | 100% |
| Broodmother, one player | About 0% | 0% |
| Broodmother, two players | About 60% | 62% |
| Broodmother, three players | About 90% | 100% |

The deep Warren is measured at the level players reach it, with a short sword
and a scrap coat: level 3 for floor 2, level 4 for floor 3.

| Fight | Target | Now |
|-------|--------|-----|
| Soot Crawler, one player | Safe, one at a time | 100% |
| Works Husk, one player | A gamble | 57% |
| Works Husk, two players | Safe | 100% |
| Ember Spitter, one player | A gamble | 52% |
| Ember Spitter, two players | Safe | 100% |
| Slag Hulk, two players | Hopeless | 0% |
| Slag Hulk, three players | About 60% | 65% |
| Slag Hulk, four players | Safe | 100% |

Ash rats may also drop a potion or a short sword.

## Quests

| Quest | Needs | Pays |
|-------|-------|------|
| Thin the Warren (`warren_tails`) | 3 ash-rat tails | 60 XP, 25 gold, a potion |
| Feed the Beacon (`feed_the_beacon`), after the first | 3 ember shards, 1 cinder heart | 150 XP, 60 gold, a scrap coat |
| The First Ember (`first_ember`), after the second | Reach the Sunken Works, then the Ember Deep, then bring up the First Ember | 500 XP, 150 gold, the Emberbrand (attack +6) |

Everyone on the quest who fought the Slag Hulk gets a First Ember when it
dies, so a group needs one kill. Bringing one home fills the beacon.

The Broodmother drops one heart per kill, so a group takes turns finishing the quest.

## Modules

The RPG kit (`kitRpg()` in `flagstone.config.ts`), `lighting`,
`weather`, and the game's own `nightwatch` (`modules/nightwatch`): night,
storms, lanterns, the beacon and the shadow creatures; and `salvage`
(`modules/salvage`): what dying costs. Every player starts with
Firebolt. All maps are shared by everyone.

## Art

Original pixel art, drawn by `art-scripts/ash.mjs`: edit the script and run
`node art-scripts/ash.mjs` again.

## Open questions

- None yet.
