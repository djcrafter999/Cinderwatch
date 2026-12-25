# Engine notes

Known problems and gaps in the Flagstone engine that touch this game, and
what stands in for each one here. Read this before an engine upgrade, and
check each entry against the new version. Last checked on engine 1.3.0, on
2026-12-24.

## Open

### Bots get stuck when others are in their way

- **Problem:** with 26 bots in the full sim, a walk to a tile often stops
  because somebody stands in a tunnel or doorway one tile wide, and asking
  again does not get past.
- **Cause: crowding, not an engine bug.** Traced on 2026-12-25: in 356 of the
  366 stuck walks without the stand-in, no free way to the goal existed at
  that moment. The other 10 are too few to matter; some had only a long
  detour, which the engine does not search for on purpose. So an engine
  update alone is not likely to end the need for the stand-in.
- **Stand-in:** the step-aside code in `travel()` in `sim/agent.ts`: a bot
  that has not moved for a while steps to a free tile next to it, waits a
  moment and tries again. Only the sim uses it; players are not affected.
- **Still needed on 1.3.0.** Times a bot was stuck for 15 seconds or more
  (`is stuck on` lines with `SIM_TRACE=all`), over one sim day each on seeds
  1 to 4:

  | Counted | Engine | With step-aside | Without |
  |---------|--------|-----------------|---------|
  | 2026-12-24 | 1.2.1 | 0 + 1 + 7 + 0 = 8 | 127 + 105 + 47 + 88 = 367 |
  | 2026-12-24 | 1.3.0 | 0 + 1 + 11 + 1 = 13 | 98 + 115 + 43 + 26 = 282 |
  | 2026-12-25, new bots of #71 | 1.3.0 | 3 + 10 + 58 + 2 = 73 | 21 + 82 + 201 + 62 = 366 |
  | 2026-12-25, stores' doorway kept clear (#72) | 1.3.0 | 2 + 2 + 5 + 0 = 9 | 189 + 62 + 76 + 107 = 434 |

  In the count of 366, most were in the Ash-Warren (255), above all in the
  tunnel to the brood den (x 36 to 40, y 6 to 12). Of the 73, 63 were at the
  stores' doorway in the outpost: a mistake in the bots, fixed in #72. None
  of the 9 left are there.
- **Remove it when** the count without it is about as low as with it.
- **Issue here:** #62.

### Mana that reaches 0 never comes back

- **Problem:** a player who spends their mana to exactly 0 gets none back
  until they die or level up: the `stats` module skips a resource at 0, and
  its default mana does not opt out (`regenWhenEmpty`). Found on 1.3.0. In
  the full sim, raiders spent about 96% of the day at 0 mana (seeds 2 and 8,
  2026-12-25).
- **Stand-in:** none, because it is a bug. The sim's targets are met with it;
  measure them again over 32 seeds when it is fixed.
- **Issue here:** #68.

### A double click in a conversation also answers the next question

- **Problem:** a double click on an answer or on "Continue" also picks the
  answer with the same number in the next step. Confirmed by flagstone-engine,
  and seen here on 1.3.0 in a scenario test and in the browser. At worst, a
  player who feeds the beacon their last ember shard also feeds it a cinder
  heart they were keeping for the warden. Handing in the rat tails can also
  accept the next quest. No conversation charges gold twice. #69 has the full
  list.
- **Stand-in:** none. The engine's changelog lists the fix under 1.4.0, which
  was not on npm yet on 2026-12-25. It comes with the upgrade round that
  brings it.
- **Issue here:** #69.

### Capture scripts can't press a button in a panel

- **Problem:** a `flagstone capture` script can read a panel's text but not
  press its buttons, so no capture can buy, sell, pick a dialogue choice or
  use a quest button. The same in 1.3.0. Reported as
  [flagstone-engine issue 10](https://github.com/djcrafter999/flagstone-engine/issues/10).
- **Stand-in:** none. Those clips and checks are left out.
- **Issue here:** #57.

### Buildings can't hold items

- **Problem:** the engine's `building` module has no containers. This is a
  missing feature, not a bug. The same in 1.3.0. Asked for in
  [flagstone-engine issue 6](https://github.com/djcrafter999/flagstone-engine/issues/6).
  The engine's changelog lists containers under 1.4.0, not on npm yet on
  2026-12-25.
- **Stand-in:** the Storage Shed (`content/buildables/storage_shed.json`) can
  be built and blocks the way, but stores nothing.
- **Issue here:** #43, which waits on flagstone-engine issue 6.

### The interface is hard to read or use for some players

- **Problem:** found in the comfort and readability check of 2026-12-25, in
  the engine's own client:
  - On a phone the page is shrunk until the text is tiny, in a narrow window
    the chat covers the skill bar, and windows open only with a key (#81).
  - Names, damage and boss move names are drawn under fog and darkness (#82).
  - Players can't make text larger, and the "Safe zone" line is faint (#83).
  - Hostile names, the health and mana bars and the build marker are told by
    colour alone (#84).
  - The build window shows item IDs instead of names (#85).
- **Stand-in:** none.
- **Issues here:** #81, #82, #83, #84 and #85.

## Fixed, with nothing left to remove

- **Creatures walked through portals** (flagstone-engine issues 4 and 7):
  fixed in 1.1.3 and 1.2.1. `tests/frontier.test.ts` guards it.
- **Long walks stopped at the first tree or person in the way** (since
  1.2.2): fixed in 1.3.0. The game went from 1.2.1 to 1.3.0, so it never
  shipped with it.
- **`onThink` did not run during a fight** (flagstone-engine issue 2): fixed
  in 1.1.3. `bossfight` stays a module, because it also draws the marked
  tiles on the clients.

The outpost's three-tile east gate is a design choice, not a stand-in: it
lets people past a player who stands still in it.
