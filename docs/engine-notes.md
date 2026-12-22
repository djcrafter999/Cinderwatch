# Engine notes

Known problems and gaps in the Flagstone engine that touch this game, and
what stands in for each one here. Read this before an engine upgrade, and
check each entry against the new version. Last checked on engine 1.2.1 (what
`main` uses) and 1.2.2, on 2026-12-22.

## Open

### Bots get stuck when others are in their way

- **Problem:** with 26 bots in the full sim, a walk to a tile often stops
  because another walker is in the way, and asking again does not get past.
  Most of it is in the first tunnel of the Ash-Warren. Nobody has traced yet
  how much of this is the engine's and how much is plain crowding, so there
  is no engine issue for it.
- **Stand-in:** the step-aside code in `travel()` in `sim/agent.ts`: a bot
  that has not moved for a while steps to a free tile next to it, waits a
  moment and tries again. Only the sim uses it; players are not affected.
- **Still needed on 1.2.2,** which fixed two walkers meeting head-on in a
  one-tile door. Times a bot was stuck for 15 seconds or more (`is stuck on` lines with
  `SIM_TRACE=all`), over one sim day each on seeds 1 and 2:

  | Engine | With step-aside | Without |
  |--------|-----------------|---------|
  | 1.2.1 | 18 + 24 = 42 | 144 + 257 = 401 |
  | 1.2.2 | 8 + 78 = 86 | 269 + 215 = 484 |

- **Remove it when** the count without it is about as low as with it.
- **Issue here:** none yet.

### Capture scripts can't press a button in a panel

- **Problem:** a `flagstone capture` script can read a panel's text but not
  press its buttons, so no capture can buy, sell, pick a dialogue choice or
  use a quest button. The same in 1.2.2. Reported as
  [flagstone-engine issue 10](https://github.com/djcrafter999/flagstone-engine/issues/10).
- **Stand-in:** none. Those clips and checks are left out.
- **Issue here:** #57.

### Buildings can't hold items

- **Problem:** the engine's `building` module has no containers. This is a
  missing feature, not a bug. The same in 1.2.2.
- **Stand-in:** the Storage Shed (`content/buildables/storage_shed.json`) can
  be built and blocks the way, but stores nothing.
- **Issue here:** #43, which first has to decide between a small module here
  and a proposal to the engine.

## Fixed, with nothing left to remove

- **Creatures walked through portals** (flagstone-engine issues 4 and 7):
  fixed in 1.1.3 and 1.2.1. `tests/frontier.test.ts` guards it.
- **`onThink` did not run during a fight** (flagstone-engine issue 2): fixed
  in 1.1.3. `bossfight` stays a module, because it also draws the marked
  tiles on the clients.

The outpost's three-tile east gate is a design choice, not a stand-in: it
lets people past a player who stands still in it.
