# salvage

What dying costs: a dead player drops a share of the salvage they carry where
they fell. Gear, potions, quest relics and gold are never lost. Coming back to
life is the combat module's `respawn`. Needs the combat and inventory modules;
with chat, the player is told what they dropped.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `tag` | `salvage` | Items with this tag can be lost. |
| `share` | 0.5 | Share of each kind that drops, rounded down, so a single piece is safe. |

What drops belongs to the dead player (or, where the pvp module's mode is `on`,
to the player who killed them) for the inventory module's `ownershipMs` (30
seconds), then to anyone, and is gone after `decayMs` (2 minutes).

## API (`ctx.use('salvage')`)

`config`.
