# nightwatch

What the dark means in Cinderwatch: when it is night, when a storm is over the
surface, the lantern every player carries, the beacon and its
fuel, and the creatures that come out. Needs the lighting (the clock and
the light), weather, npc, inventory and dialogue modules. With
the chat module, everyone is told when the dark comes and goes; with the audio
module they hear it too, and the beacon crackles for whoever is near it.

```ts
import { nightwatch } from '#nightwatch';

modules: [[lighting, { dayLengthMs: 40 * 60_000 }], [weather, {}], [nightwatch, {}]]
```

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `nightStart`, `nightEnd` | `21:30`, `04:42` | Night, as times of day: 7 h 12 min, which is 12 of a 40 minute day. |
| `surface` | `cinderwatch:outpost` | The map whose weather counts as a storm: anything but clear. |
| `sameSky` | `[cinderwatch:frontier]` | Other maps under the same sky: their weather follows the surface. |
| `camp.tileset` | `cinderwatch:ash` | The tileset of the fires players build. |
| `camp.wards` | tile 29 within 8, tile 31 within 14 | Night spawners this close to one of these tiles stay empty. Only looked for on maps that keep built tiles. |
| `lantern` | radius 5, warm, a slight flicker | The light every player carries. |
| `beacon.npc` | `cinderwatch:beacon` | The NPC that is the beacon. |
| `beacon.burnMs` | 80 minutes | How long a full beacon burns. It only burns while a player is online. |
| `beacon.start` | 0.6 | Fuel in a new world, 0 to 1. |
| `beacon.low` | 0.34 | Below this, chat warns everyone. |
| `beacon.radius` | `[5, 14]` | Tiles it lights when empty and when full. |
| `beacon.color` | `#ffb060` | Colour of its light. |
| `beacon.fuel` | ember shard 0.05, cinder heart 0.4 | What it burns, and how much of a full beacon each gives. |
| `sounds.nightfall`, `sounds.stalkers`, `sounds.lightBack`, `sounds.beaconLow` | `cinderwatch:nightfall`, ... | Everyone hears these, on every map, with the chat line of the same moment. |
| `sounds.beaconFed`, `sounds.beaconFire` | `cinderwatch:beacon_fed`, `cinderwatch:beacon_fire` | Heard near the beacon: fuel going on, and the fire itself. |
| `sounds.beaconFireMs` | 4400 | Time from one clip of the fire to the next; the clips last 5 s, so they overlap. |

The fuel is saved, so a restart keeps it.

## Dialogue

- `{ "check": "nightwatch:fuel", "args": { "min": 0.34 } }`: the beacon is at
  least this full.
- `{ "run": "nightwatch:feed", "args": { "item": id, "count": n } }`: burns up
  to `n` of an item from the player's bag, and no more than there is room for.

## Placed entity `night_spawner`

| Prop | Default | Meaning |
|------|---------|---------|
| `npc` | required | The NPC to spawn. |
| `when` | `either` | `either`: at night or in a storm. `both`: only in a storm at night. |
| `count` | 1 | How many it keeps alive. |
| `respawnMs` | 60000 | Time from a death until the next one comes. |

A spawner within reach of the beacon's light stays empty. When its time is
over, or the light reaches it again, its living creatures vanish, also in mid-fight.

## API (`ctx.use('nightwatch')`)

`config`, `isNight()`, `isStorm()`, `fuel()`, `setFuel(n)`, `addFuel(n)`,
`fuelOf(item)`, `beaconRadius()`, `shadows()` (the living creatures that
night spawners brought).

## Admin command

`nightwatch:fuel [percent]`: shows or sets the fuel.
