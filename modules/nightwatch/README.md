# nightwatch

What the dark means in Cinderwatch: when it is night, when a storm is over the
surface, and the lantern every player carries. Needs the lighting module
(the clock and the light) and the weather module.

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

## API (`ctx.use('nightwatch')`)

`config`, `isNight()`, `isStorm()`.
