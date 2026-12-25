import { capture } from '@flagstone-engine/cli';

const O = 'cinderwatch:outpost';
const NAMES = ['ada', 'bram', 'cole', 'dara', 'enzo', 'fern', 'gus', 'hale', 'iris', 'jory'];

// Ten delvers leave the outpost for the Ash-Warren at once, through the east gate, three tiles wide.
export const gateCrowd = capture(async (c) => {
  await c.admin('lighting:time 10:00');
  await c.admin(`teleport ${c.player.name} 24 16 0 ${O}`);
  const bots: Awaited<ReturnType<typeof c.bot>>[] = [];
  for (const [i, name] of NAMES.entries()) {
    const bot = await c.bot(name);
    await c.admin(`teleport ${name} ${16 + (i % 5) * 2} ${11 + Math.floor(i / 5) * 4} 0 ${O}`);
    bots.push(bot);
  }
  await c.waitFor(() => bots.every((b) => b.mapId() === O), { message: 'all ten in the outpost' });
  await c.wait(1500);
  c.record({ fps: 10 });
  await c.wait(500);
  for (const bot of bots) {
    void bot.intent('core:moveTo', { x: 35, y: 13, floor: 0 });
    await c.wait(150);
  }
  await c.waitFor(() => bots.filter((b) => b.mapId() === O).length <= 2, { timeoutMs: 25_000, message: 'most get through' }).catch(() => undefined);
  await c.wait(1000);
  c.expect(bots.some((b) => b.mapId() !== O), 'some delvers reach the Ash-Warren');
  await c.stop('gate-crowd');
});
