# bossfight

Special moves for bosses that players can see coming: the tiles a move will
hit light up, the boss stands still, and then the move lands on whoever is
still there. The tiles are yellow, and for the last 0.6 seconds red with a white
cross on each, so the change does not depend on colour. Needs the stats, combat, npc and skills modules. With the chat
module, a move can shout a line to everyone in the fight.

```ts
import { bossfight } from '#bossfight';

modules: [...kitRpg(), [bossfight, {}]]
```

It is a module, not an NPC's `onThink` script, because it also tells every
client in the fight which tiles are marked, and draws them. (Before engine
1.1.3, `onThink` did not run during a fight at all.)

## Content: `content/bosses/<name>.json`

`npc` names the NPC, and `moves` lists its moves in order of importance:
whenever the boss is free, the first one that is ready is used.

| Field | Default | Meaning |
|-------|---------|---------|
| `skill` | required | The skill that lands: its shape, effects and who it affects. Its range, cost and cast time do not matter; set `needsSight` to false for a `tile` skill. |
| `at` | required | `self`, `target` (whoever it is fighting) or `farthest` (the player in sight farthest away). Aimed when the warning starts. |
| `warnMs` | required | How long the tiles are marked. |
| `everyMs` | required | Time from one warning until the move is ready again. |
| `firstMs` | 0 | Time from the start of the fight until it is first ready. |
| `below` | 1 | Only at or below this share of the boss's health. |
| `status` | none | A status the boss gives itself when the move lands. |
| `shout` | none | A chat line when the warning starts. |

A circle only reaches tiles in sight of its middle, so a big circle at `self`
is a move to hide from behind a pillar.

When a boss has nobody left to fight it drops its statuses, forgets who hurt it
and is at full health again.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `restMs` | 2500 | Least time between the end of one move and the next warning. |

## API (`ctx.use('bossfight')`)

`warning(boss)`: the move about to land (`skill`, `tiles`, `startTick`,
`endTick`) or undefined. `fighting(boss)`: whether it is in a fight.

Events, sent to everyone in the instance: `bossfight:warned` and `bossfight:over`.
