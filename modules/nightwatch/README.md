# nightwatch

What the dark means in Cinderwatch: when it is night, when a storm is over the
surface, the lantern every player carries, and the creatures that come out.
Needs the lighting (the clock and the light), weather and npc modules. With
the chat module, everyone is told when the dark comes and goes.

```ts
import { nightwatch } from '#nightwatch';

modules: [[lighting, { dayLengthMs: 40 * 60_000 }], [weather, {}], [nightwatch, {}]]
```

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `nightStart`, `nightEnd` | `21:30`, `04:42` | Night, as times of day: 7 h 12 min, which is 12 of a 40 minute day. |
| `surface` | `cinderwatch:outpost` | The map whose weather counts as a storm: anything but clear. |
| `lantern` | radius 5, warm, a slight flicker | The light every player carries. |

## Placed entity `night_spawner`

| Prop | Default | Meaning |
|------|---------|---------|
| `npc` | required | The NPC to spawn. |
| `when` | `either` | `either`: at night or in a storm. `both`: only in a storm at night. |
| `count` | 1 | How many it keeps alive. |
| `respawnMs` | 60000 | Time from a death until the next one comes. |

When its time is over, its living creatures vanish, also in mid-fight.

## API (`ctx.use('nightwatch')`)

`config`, `isNight()`, `isStorm()`, `shadows()` (the living creatures that
night spawners brought).
