# nightwatch

What the dark means in Cinderwatch: when it is night, and the lantern every
player carries. Needs the lighting module, which keeps the clock and draws
the light.

```ts
import { nightwatch } from '#nightwatch';

modules: [[lighting, { dayLengthMs: 40 * 60_000 }], [nightwatch, {}]]
```

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `nightStart`, `nightEnd` | `21:30`, `04:42` | Night, as times of day: 7 h 12 min, which is 12 of a 40 minute day. |
| `lantern` | radius 5, warm, a slight flicker | The light every player carries. |

## API (`ctx.use('nightwatch')`)

`config`, `isNight()`.
