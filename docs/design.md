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
5. Parties of three to five go below the last hearth, for the Old Stoker.
6. What they gather on the way builds up the frontier, plot by plot.
7. The richest gathering is in the outer waste, where players can fight
   each other, above all over the embers that fall there.
8. Between trips everyone eats at the bunkhouse, which is where much of the
   gold goes.

## Maps

| Map | What it is |
|-----|------------|
| `outpost` | Cinderwatch Outpost: the start, the beacon square, a gate three tiles wide in the east wall, the warden's hall (north), the stores (south-east), the bunkhouse with its cook (south-west), and a strip of waste past the east gate |
| `frontier` | The frontier, down the trail south from the waste strip: twelve plots to claim along the trails, wild ash south of them |
| `outer_waste` | The outer waste, at the south end of the frontier trail: a safe trail head, then open ash, slag pools and two sunken works full of scrap. Players fight players here |
| `ash_warren` | The Ash-Warren, through the tunnel mouth east of the gate. Going in: the crossways, ash-rat nests north and south, the ember gallery east, and the brood den north of that. The passages from the mouth to the gallery are four tiles wide, so parties going both ways get past each other |
| `sunken_works` | Floor 2, the Sunken Works: halls somebody built long before the outpost, behind the brood den. The pillar hall, then two ways round to the shaft hall: east through the furnace room or south over the cistern walk. The bunks to the west are a dead end |
| `ember_deep` | Floor 3, the Ember Deep: caverns over the fire. A river of slag with a narrow crossing (north) and a wide one (south); each leads over a ledge to the last hearth. The way down is behind the Slag Hulk |
| `kiln_vault` | The Kiln Vault, under the last hearth: an anteroom to gather in, then the kiln hall, with four pillars round the Old Stoker. Every party has a copy of its own |

Each floor is a map of its own, joined by portals that go both ways. The
vault belongs to one party at a time (see below); the other maps are shared by
everyone. The only way down is past the
Broodmother. Going up again is always on foot.

Two tunnels lead from the ember gallery to the brood den, each one tile wide:
one player can hold either, and nobody can shut the way down to everyone by
standing in it.

## Day and night

A day lasts 40 real minutes: 28 of day, then 12 of night, from 21:30 to
04:42 on the game's clock. A new world starts at 08:00.

At night the outpost is lit by the beacon and the lanterns on its walls and
doors. Below ground it is always dark, and darker the deeper you
go: ember veins light the Ash-Warren, a few old lamps the Sunken Works, and
only the slag the Ember Deep. Old lamps and the kilns light the vault. Ways up and down glow faintly. Every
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
Five more Shades come out on the frontier and four in the outer waste, with
two Ash Stalkers there in a storm at night. Both lie under the same sky: the
outpost's weather and night are theirs too. No creature ever steps on a way
up or down, so each stays on its own map.

Shades keep away from the road on their own, so a new player can still reach
the Warren on a clear night. The trail south to the frontier runs right past
one, so that trip is for the daylight or for two. Stalkers roam across it. They come inside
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
  Chat tells whoever feeds it how full it is.
- Chat warns everyone when it falls below 34%.

## Dying

A dead player wakes at the outpost after 3 seconds with full health. Half of
each kind of salvage they carried, rounded down, stays where they fell. Gear,
potions, gold and quest relics are never lost, and neither is a single piece
of anything. The drop is theirs alone for 30 seconds, then anyone's, and is
gone after 2 minutes: long enough for a companion to bring it home. A player
killed by another in the outer waste is the exception: there the killer may
take the drop at once.

## The Kiln Vault

The members of a party meet in the same copy of the vault, and a player
without a party gets a copy alone. A copy closes when it has been empty for 5
minutes; the next visit is a new one. In one copy the Old Stoker dies once. A
party shares his 1500 XP and owns what he drops together, also the members who
never hit him.

He fights like any enemy, but his three moves decide it. Each marks its tiles
before it lands, yellow and then red with a white cross on each, and he stands still meanwhile:

| Move | Warning | Where | What to do |
|------|---------|-------|------------|
| Rake the Coals | 1.5 s | A cone three tiles deep, at whoever he is fighting | Step aside; everyone else fights him from behind |
| Slag Throw | 1.6 s | 3 by 3 tiles round the player farthest away | Spread out, and move |
| Backdraft | 3.5 s | Everything he can see within 10 tiles; only below 75% health, every 22 s | Hide behind a pillar |

Every Backdraft stokes him: attack +3, up to ten times, so a slow fight gets
harder. When nobody is left to fight he is whole and calm again.

He always drops 2 or 3 kiln glass (160 each), a slag core and potions, and one
of three pieces that each push a player towards a role: the Stoker's Apron (chest, defense +6,
health +25), the Coal Rake (main hand, attack +9) or the Kiln Lens (off hand,
mana +30, attack +2).

## Skills

There are no classes. Every player starts with Firebolt, anyone can learn
every other skill, and what they wear decides how well they do a job. A
skill comes from a primer, a book that is used up by the first reader who
does not know the skill yet. Tobin sells both for 120 gold each.

| Skill | Mana | Cooldown | What it does |
|-------|------|----------|--------------|
| Firebolt | 8 | 2 s | A bolt at one enemy up to 6 tiles away; may set it burning |
| Frost Nova | 14 | 12 s | Chills every enemy within 2 tiles of you: they cannot walk for 3 s, but still hit what is next to them. Little damage |
| Venom Strike | 6 | 4 s | A cut at an enemy next to you, and Poisoned: 1 damage a second for 6 s, up to three times over. Armor takes some of it off |

Frost Nova is for packs and narrow tunnels: freeze them and step back, or let
somebody get away. A second one does not make the first last longer, so a
party cannot keep an enemy frozen without gaps by casting over each other.
Poison is shared by the whole party and stops at three, so one poisoner does
most of the good, and more of them mostly spend their mana.

## Gathering

Building needs timber, stone and scrap. They come from things that stand in
the world: a player attacks one until it gives way, about 10 to 20 seconds for
a new player and less with a good weapon, and picks up what falls. Nothing
gathered fights back, gives XP or needs a tool, but whatever lives nearby
still bites.

| Stands | Where | Gives | Back after |
|--------|-------|-------|------------|
| Dead Tree | The waste, 6 of them, and the frontier, 8: quiet by day, among the Shades at night | 2 or 3 timber | 90 s |
| Rubble | The Ash-Warren, 6, and the frontier, 5 | 2 or 3 stone | 90 s |
| Scrap Heap | The Sunken Works, 6, two of them in the bunks, and the frontier, 2 | 1 or 2 scrap | 150 s |

The outer waste has more of all three, and they come back sooner: 7 Dead
Trees and 6 Rubble (75 s), and 8 Scrap Heaps (100 s), most of them in its
two sunken works.

Everyone shares the same spots. Materials count as salvage, so half of them
stay behind when their carrier dies. Tobin takes them, but pays only 1 gold for
timber, 2 for stone and 3 for scrap: they are for building, not for selling,
and builders pay more. Stone brings 2 because it is all a gatherer can safely
fetch at night or in a storm, about half the day.

They are ordinary NPCs with loot tables. If that feels wrong in play, the next
step is to propose a gathering module for the engine.

## The frontier

Twelve plots of 8 by 6 tiles are staked out along the trails. A player stands
in a free one and claims it in the build window (`U`); everyone may own one.
Only the owner and the players they let in build there, and nobody builds
anywhere else.

A guild may own one plot as well, on top of its members' own. Its leader or
an officer stands in a free plot and presses "Claim for guild". Every member
builds there, from the moment they join until they leave or are kicked; the
leader and officers may also let outsiders in, take down anything built there,
or give the plot up. When the guild ends, its plot is free again and what was
built on it stays. What is built stays, over restarts too, and whoever takes a
piece down gets all its materials back.

| Build | Cost | What it is for |
|-------|------|----------------|
| Wall | 3 stone | Blocks the way and the view |
| Wooden Walkway | 1 timber | Full speed: the deep ash off the trails takes half as long again to cross |
| Storage Shed | 8 timber, 2 scrap | Blocks the way. It does not store anything yet |
| Forward Camp | 6 timber, 4 stone, 2 scrap | A fire that lights 7 tiles. No Shade comes out of the dark within 8 tiles of it |

### Blueprints

The best things to build need a blueprint as well as materials. Blueprints
only drop: no shop sells or buys them, so whoever has a spare trades it
(`T`). One blueprint builds one piece. It goes into the piece and comes back,
like the materials, when the piece is taken down. Dying never costs one.

| Blueprint | Drops from | Also costs | What it builds |
|-----------|------------|------------|----------------|
| Great Brazier | The Old Stoker, 25% | 12 stone, 6 scrap | A fire that lights 12 tiles and keeps Shades from coming out within 14: a plot and its neighbours |
| Glass Lamp | The Slag Hulk and Ash Stalkers, 10% | 2 stone, 3 scrap | A steady blue-green light over 6 tiles |

Plots are saved by their place on the map, so a plot never moves once players
have built on it. New ones go next to them.

## The outer waste

The frontier trail goes on south, past two warning signs, into the outer
waste. Walking up to the signs gives a chat line: past them, other players
can attack you. This is the only map where they can, and it is where
gathering pays best (see Gathering), so a good haul carries a risk.

- The trail head, 7 by 5 tiles round the way back, is safe. Signs mark
  where it ends.
- Everywhere else on the map, any player may attack any other, except their
  own party and guild. The HUD (top right) says which kind of ground you
  stand on.
- A player killed by another drops half their salvage, as for any death
  (see Dying), and keeps their gold. The drop is the killer's at once.
- A few Soot Crawlers roam the open ash and one Ember Spitter the slag pools;
  Shades and Ash Stalkers come in the dark, as on the frontier. They are few on
  purpose: here the danger is other players.

### Ember falls

Every few minutes an ember falls on one of five places in the waste, all of
them past the signs. Everyone in the game reads where in chat. It glows over 9
tiles and stays for 4 minutes, then goes cold. One player needs about half a
minute to break it open, a group less, and whoever helped may pick up what is
in it: 2 or 3 star iron, worth 80 each (24 gold at Tobin's). Chat says when it
is broken, so everyone knows that somebody is carrying star iron home. It is
salvage: whoever kills the carrier gets half.

One ember lies there at a time, the next falls 4 minutes after it is gone, and
the wait only counts while somebody is online.

In the outpost and on the frontier players can never hurt each other, not even
in a duel. Below ground duels are possible (`B`) and nothing else.

## People

- Warden Maren gives every quest.
- Cook Hesta serves meals in the bunkhouse, for gold: stew (6) brings health
  back to full, and a delver's supper (18) does that and leaves the eater Well
  Fed for 10 minutes: health +15, attack +1. A death ends it.
- Quartermaster Tobin runs the shop. He buys items tagged `salvage` at 30% of
  their value (rounded down), and sells potions (12 gold; each restores 40
  health), short swords, a few scrap coats and the two primers.

Most gold comes from what players sell, so the low price is the main brake
on the economy. Gold leaves it for his potions and for the cook's meals: health
comes back for free, one point a second, so a meal buys time.
Common enemies drop little gold (an ash rat 1, a crawler 2 to 5, a husk 4
to 8); bosses and Ash Stalkers drop more.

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
| The Old Stoker | 8 | The Kiln Vault; attacks within 5 tiles; once per copy | See the Kiln Vault |
| Slag Hulk | 6 | Keeps the last hearth; attacks within 4 tiles; back after 3 minutes | A slag core (110), 3 to 5 ember shards |

The Broodmother is the first fight for two players, and the gate to the
deeper Warren. The challenge for three to five is the Old Stoker.

### Win rates

How often level 1 players with no gear and no potions win, as bots play it.
`tests/balance.ts` measures it for any enemy, party size and gear; run it
for every new enemy and boss and add a row here. With 60 fights a rate is only
good to about 10 points either way, and any change to a map moves it a little.

| Fight | Target | Now |
|-------|--------|-----|
| Cinder Rat, one player | Safe | 98% |
| Shade, one player | A gamble | 67% |
| Shade, two players | Safe | 100% |
| Ash Stalker, two players | Hopeless | 0% |
| Ash Stalker, three players | About 60% | 55% |
| Ash Stalker, four players | Safe | 100% |
| Broodmother, one player | About 0% | 0% |
| Broodmother, two players | About 60% | 52% |
| Broodmother, three players | About 90% | 100% |

The deep Warren is measured at the level players reach it, with a short sword
and a scrap coat: level 3 for floor 2, level 4 for floor 3.

| Fight | Target | Now |
|-------|--------|-----|
| Soot Crawler, one player | Safe, one at a time | 100% |
| Works Husk, one player | A gamble | 50% |
| Works Husk, two players | Safe | 100% |
| Ember Spitter, one player | A gamble | 53% |
| Ember Spitter, two players | Safe | 100% |
| Slag Hulk, two players | Hopeless | 0% |
| Slag Hulk, three players | About 60% | 55% |
| Slag Hulk, four players | Safe | 100% |

The Old Stoker is measured at level 5 with the Emberbrand and a scrap coat.
The bots need 0.6 seconds to notice marked tiles, then walk off them.

| Fight | Target | Now |
|-------|--------|-----|
| Old Stoker, one or two players | Hopeless | 0% |
| Old Stoker, three players | About half | 40% |
| Old Stoker, four players | About 90% | 100% |
| Old Stoker, five players | Safe | 100% |
| Old Stoker, four players who ignore the marked tiles | Hopeless | 0% |

With one player who knows Venom Strike, at the same level and gear:

| Fight | Without | With |
|-------|---------|------|
| Works Husk, one player | 50% | 100% |
| Broodmother, two players | 52% | 92% |
| Slag Hulk, two players | 0% | 0% |
| Slag Hulk, three players | 55% | 92% |
| Old Stoker, two players | 0% | 0% |
| Old Stoker, three players | 40% | 55% |

With everyone Well Fed from a delver's supper, at the same level and gear:

| Fight | Without | With |
|-------|---------|------|
| Slag Hulk, two players | 0% | 0% |
| Slag Hulk, three players | 55% | 100% |
| Old Stoker, two players | 0% | 0% |
| Old Stoker, three players | 40% | 92% |

When all three know Venom Strike and use it whenever they can, they beat the Old Stoker
only 15% of the time.

Engine 1.1.3 changed how enemies walk: they plan their own paths, around
portals, and the Stoker now truly stands still while a move is marked. That
made the Stoker easier (96% for three) and the Hulk harder (16% for three),
so the Stoker's health went from 850 to 1100 and the Hulk's bonus health from
264 to 215. Venom now helps three players against the Hulk far more than
before, but two players still never win.

Engine 1.2.2 made walkers wait for one that is moving on, instead of going
round it. The Hulk then lost a swing or two while players surrounded it, and
three of them always won, so its bonus health went from 215 to 250.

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

## The full sim

`node sim/run.ts` (or `npm run sim`) plays a whole game day and night, 40
real minutes, with 26 bots and a fixed seed, as fast as the machine allows
(about a minute). Bots speak the real protocol and act only through
intents, as players do; the same seed plays the same day. It writes the
economy log to `data/sim/economy.json` and `economy.md`. `--seed`,
`--bots`, `--minutes` and `--only <role,...>` change the run, and
`SIM_TRACE=<bot name>` prints what happens to one bot. With `--db data/sim/world.db` it keeps the world, so `npx flagstone dev --db data/sim/world.db` shows what the day left behind.

| Role | Bots | Starts as | Plays |
|------|------|-----------|-------|
| Gatherer | 4 | New | Timber and stone by day, stone in the Warren by night, and an ash rat or two while the rubble comes back; sells to builders who asked, the rest to Tobin; buys a short sword and a scrap coat |
| Risky gatherer | 2 | Level 2, short sword | The same in the outer waste, by day; goes for embers; gathers with the others for a while after another player killed it |
| New delvers | 2 parties of 3 | New | The warden's quests: tails, then shards and the Broodmother, a heart each, then the Sunken Works, five minutes at a time; buy a short sword, a scrap coat and the Venom Primer |
| Veterans | 1 party of 4 | Level 5, Emberbrand, scrap coat, 8 potions, first two quests done | The First Ember, then the Old Stoker again and again; one of them learns Venom Strike |
| Trader | 4 | Level 3, short sword, scrap coat | Salvage in the Warren and the Sunken Works for Tobin; potions, a primer; feeds the beacon below a third; sells blueprints to builders; from level 4 goes for embers |
| Builder | 3 | Level 2, short sword, 150 gold | A plot on the frontier built from a plan; buys materials from other players (3 gold for timber or stone, 8 for scrap), gathers the rest |
| Raider | 3 | Level 4, short sword, scrap coat, Venom Strike, Frost Nova | Scrap and embers in the outer waste; attacks weaker players it meets on the way; freezes whoever turns to run |

Players who have played before start with what they would have saved; the
log counts only what happens during the day. Parties keep together: the
leader waits for the others, they fight what the leader fights, and nobody
leaves until nearly dead. Players who meet in a narrow place step aside, and a leader who has waited 20 seconds
for somebody walks on a little, so two parties cannot shut each other in.
Whoever is killed by another player stays out of the outer waste for 4 minutes,
8 after the second time, and so on; a raider breaks scrap in the Sunken Works
meanwhile.
Veterans also play as a group that knows the way: they drink at a third of
their health and not at the last moment, wait for each other's breath, hand
the leader potions (who leads takes most of the blows), gather on the ledge
before the Slag Hulk, and turn back together when they lose somebody.
Whoever is badly hurt in the outpost buys stew if a potion's worth of gold is
left; traders, raiders and parties buy a supper before they go out again.

The `Sim` workflow plays a day every night (seed: the day of the year) and
on demand from the Actions tab, with any seed and length. It fails when the
economy misses a target, and keeps the log as an artifact and in the run's
summary. Pull requests do not wait for it.

### Targets

A sim day should meet these (`sim/targets.ts`; `--check` fails a run that misses one):

| Target | Wanted |
|--------|--------|
| Gold the shop and the cook take back | At least 60% of the gold players make |
| Slag Hulk | The veteran party beats it at least once a day |
| Gatherer income | 50% to 80% of what a new delver earns |
| PvP | 3 to 10 players killed by players a day, in the outer waste |

The log, per game hour (100 real seconds): gold created (loot, sales,
quests) and destroyed (the shop, meals), gold moved between players, items picked
up, sold, bought, used and built, kills per enemy, deaths to enemies and to
players, player-time per map, and the beacon. For the day: boss fights won
and fought by the number of players in them, and where each role ended.

## Modules

The RPG kit (`kitRpg()` in `flagstone.config.ts`), `lighting`,
`weather`, `audio`, the kit's `pvp` set per map (off in the outpost and on the
frontier, on in the outer waste, duels elsewhere), and the game's own `nightwatch` (`modules/nightwatch`): night,
storms, lanterns, the beacon and the shadow creatures; `salvage`
(`modules/salvage`): what dying costs; `bossfight` (`modules/bossfight`):
boss moves that mark their tiles first; and `emberfall`
(`modules/emberfall`): the embers that fall on the outer waste. Every player starts with
Firebolt (see Skills).

## Art

Original pixel art, drawn by `art-scripts/ash.mjs`: edit the script and run
`node art-scripts/ash.mjs` again.

## Sound

Original, made in code by `sound-scripts/`: edit a script and run
`sh sound-scripts/build.sh`. The settings are in `content/sounds/`. Every
sound goes with something players can already see or read, so nobody misses
anything with the sound off. The Sound window (`O`) has a slider each for
everything, music, effects and ambient sound, and the browser remembers them.

| Sound | When | Who hears it |
|-------|------|--------------|
| `hit` | A blow lands, also an axe on a tree or rubble (3 variations) | Nearby |
| `sear` | A skill, a spat gland, burning or poison hurts somebody | Nearby |
| `fall` | Somebody or something dies or gives way | Nearby |
| `firebolt`, `frost_nova`, `venom_strike` | The three skills | Nearby |
| `ignite` | Somebody starts to burn | Nearby |
| `stoker_warning` | The Old Stoker marks tiles for Rake the Coals or Slag Throw | His hall |
| `backdraft_warning` | The kilns breathe in, as long as the Backdraft is marked: hide | His hall |
| `rake_coals`, `slag_burst`, `backdraft` | His three moves land | His hall |
| `beacon_fire` | The beacon burns (3 clips that overlap) | Within 9 tiles |
| `beacon_fed` | Fuel goes on the beacon | Within 20 tiles |
| `beacon_low` | The beacon falls below 34%: a small bell, twice | Everyone |
| `nightfall` | The Shades come out, at night or in a storm by day: a horn, two long notes | Everyone |
| `stalkers` | A storm at night: the horn, three short blasts and a long one | Everyone |
| `light_back` | The dark is over: rising bells | Everyone |
| `ash_rain` | While ash rain falls (loop) | On the maps where it falls |

"Everyone" means on every map, like the chat line that comes with it.

### Music

One theme of 16 bars, written in `sound-scripts/music.mjs` and played another
way on each map. It loops, and fades over when a player changes maps. The key
is D, the note of the watchtower's horn.

| Map | Music |
|-----|-------|
| `outpost` | A lute and quiet strings: home, if a worn one |
| `frontier` | The theme in major on a pipe, a little faster |
| `outer_waste` | Wind, a low drone and the theme's notes far apart |
| `ash_warren` | A careful piano over a slow heartbeat |
| `sunken_works` | A broken music box, with machinery ticking |
| `ember_deep` | Slow, low brass over the fire's rumble |
| `kiln_vault` | The fight: drums, driving strings and brass |

## Open questions

- None yet.
