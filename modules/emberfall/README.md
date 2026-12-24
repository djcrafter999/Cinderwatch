# emberfall

A reason to meet in the outer waste. Every few minutes an ember falls on one of
the placed `ember_site`s, everyone reads where, and it lies there glowing until
somebody breaks it open or it goes cold. What is in it is the NPC's loot table
(`content/loot_tables/fallen_ember.json`). Needs the lighting and npc modules;
the news goes out over chat.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `npc` | `cinderwatch:fallen_ember` | What lies where the ember fell. |
| `everyMs` | 4 minutes | Time between falls. It only counts while somebody is online, and is not saved. |
| `lastsMs` | 4 minutes | How long an ember stays. |
| `light` | 9 tiles, orange | Its light. |

## Placed entity `ember_site`

`name`: where it is, as chat says it ("in the western works").

## API (`ctx.use('emberfall')`)

`config`, `current()` (the ember lying there, or undefined), `fall()`.
Admins: `emberfall:fall`.
