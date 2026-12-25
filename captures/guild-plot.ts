import { capture } from '@flagstone-engine/cli';

const F = 'cinderwatch:frontier';
type Piece = readonly [what: string, x: number, y: number];
// The Ashwardens fence the top of their plot with walls, lay a walkway and light a camp.
const PLAN: readonly Piece[] = [
  ['wall', 5, 5], ['wall', 6, 5], ['wall', 7, 5], ['wall', 8, 5], ['wall', 9, 5], ['wall', 10, 5], ['wall', 11, 5], ['wall', 12, 5],
  ['walkway', 5, 8], ['walkway', 6, 8], ['walkway', 7, 8], ['walkway', 8, 8], ['walkway', 9, 8], ['walkway', 10, 8], ['walkway', 11, 8], ['walkway', 12, 8],
  ['forward_camp', 8, 6],
];

export const guildPlot = capture(async (c) => {
  await c.admin('lighting:time 17:30');
  const ann = await c.bot('ann');
  const ben = await c.bot('ben');
  for (const [item, n] of [['timber', 40], ['stone', 40], ['scrap', 10]] as const)
    for (const who of ['ann', 'ben']) await c.admin(`inventory:give ${who} cinderwatch:${item} ${n}`);
  c.expect((await ann.intent('guilds:create', { name: 'Ashwardens' })).ok, 'ann founds the Ashwardens');
  await ann.intent('guilds:invite', { name: 'ben' });
  await c.wait(300);
  const invite = ben.events().find((e) => e.name === 'guilds:invited') as { data?: { guild?: string } } | undefined;
  c.expect(invite?.data?.guild !== undefined, 'ben is invited');
  await ben.intent('guilds:answer', { guild: invite?.data?.guild, accept: true });
  await c.admin(`teleport ${c.player.name} 14 10 0 ${F}`);
  await c.admin(`teleport ann 7 7 0 ${F}`);
  await c.admin(`teleport ben 10 7 0 ${F}`);
  await c.waitFor(() => ann.mapId() === F && ben.mapId() === F, { message: 'both reach the frontier' });
  await c.wait(1500);
  c.record({ fps: 10 });
  await c.wait(600);
  c.expect((await ann.intent('building:claim', { for: 'guild' })).ok, 'ann claims the plot for the guild');
  await c.wait(800);
  let i = 0;
  for (const [what, x, y] of PLAN) {
    const bot = i++ % 2 === 0 ? ann : ben;
    await bot.moveTo(x, y === 5 ? 6 : y === 8 ? 7 : 7, 0, 1);
    const r = await bot.intent('building:place', { buildable: `cinderwatch:${what}`, x, y, floor: 0 });
    c.expect(r.ok, `${what} at ${x},${y}: ${JSON.stringify(r)}`);
    await c.wait(250);
  }
  await ann.moveTo(7, 9); await ben.moveTo(10, 9);
  await c.wait(1500);
  await c.stop('guild-plot');
  await c.shot('guild-plot');
});
