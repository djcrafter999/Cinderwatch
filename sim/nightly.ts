import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import type { Report } from './report.ts';
import { judgeNight } from './targets.ts';

/**
 * The nightly sim: several days of the full sim, each with its own seed, one
 * process per processor, judged together (`judgeNight` in sim/targets.ts).
 * Each day's log goes to <out>/seed-<n>/, the verdict to <out>/nightly.md.
 *
 *   node sim/nightly.ts [--seed 1] [--days 32] [--minutes 40] [--out data/sim] [--check]
 *
 * --seed is the first day's; the others follow it.
 */

export interface Day {
  seed: number;
  /** Undefined when the run itself failed; `failure` says how. */
  report?: Report;
  failure?: string;
}

/** The verdict as Markdown, and whether the night passed: every target met on enough days, every day played to its end without errors. */
export function verdict(days: readonly Day[]): { ok: boolean; text: string } {
  const played = days.flatMap((d) => (d.report === undefined ? [] : [d.report]));
  const targets = judgeNight(played);
  const errors = days.flatMap((d) => [...(d.failure === undefined ? [] : [d.failure]), ...(d.report?.errors ?? [])].map((e) => `seed ${d.seed}: ${e}`));
  const ok = days.length > 0 && errors.length === 0 && played.length === days.length && targets.every((t) => t.ok);
  const names = targets.map((t) => t.name);
  const lines = [
    `# Nightly sim: ${ok ? 'passed' : 'failed'}`,
    '',
    `${days.length} days, seeds ${days[0]?.seed} to ${days.at(-1)?.seed}. Each target must be met on enough of the days; a single missed day is chance.`,
    '',
    '| Target | Wanted | Days met | Needed | |',
    '|--------|--------|----------|--------|---|',
    ...targets.map((t) => `| ${t.name} | ${t.wanted} | ${t.met} of ${played.length} | ${t.needed} | ${t.ok ? 'met' : '**missed**'} |`),
    '',
    ...(errors.length === 0 ? [] : ['## Errors', '', ...errors.map((e) => `- ${e}`), '']),
    '## Day by day',
    '',
    `| Seed | ${names.join(' | ')} |`,
    `|------|${names.map(() => '---|').join('')}`,
    ...days.map((d) => `| ${d.seed} | ${names.map((_, i) => { const t = d.report?.targets[i]; return t === undefined ? 'not played' : t.ok ? t.now : `**${t.now}**`; }).join(' | ')} |`),
    '',
    'Bold: the day missed that target. To play one again: `node sim/run.ts --seed <seed>`.',
    '',
  ];
  return { ok, text: lines.join('\n') };
}

const exec = promisify(execFile);
const runner = fileURLToPath(new URL('run.ts', import.meta.url));

async function play(seed: number, minutes: number, out: string): Promise<Day> {
  const dir = `${out}/seed-${seed}`;
  try {
    await exec(process.execPath, [runner, '--seed', String(seed), '--minutes', String(minutes), '--out', dir, '--quiet']);
    return { seed, report: JSON.parse(readFileSync(`${dir}/economy.json`, 'utf8')) as Report };
  } catch (e) {
    return { seed, failure: e instanceof Error ? e.message : String(e) };
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      seed: { type: 'string', default: '1' },
      days: { type: 'string', default: '32' },
      minutes: { type: 'string', default: '40' },
      out: { type: 'string', default: 'data/sim' },
      check: { type: 'boolean', default: false },
    },
  });
  const first = Number(values.seed);
  const count = Number(values.days);
  if (!Number.isInteger(first) || !Number.isInteger(count) || count < 1) throw new Error('--seed and --days must be whole numbers, --days at least 1');
  const started = performance.now();
  const days: Day[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < count) {
      const i = next++;
      const day = await play(first + i, Number(values.minutes), values.out);
      days[i] = day;
      const missed = day.report?.targets.filter((t) => !t.ok).map((t) => `${t.name} ${t.now}`) ?? [];
      console.log(`seed ${day.seed}: ${day.failure ?? (missed.length === 0 ? 'all targets met' : `missed ${missed.join(', ')}`)}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(count, availableParallelism()) }, worker));
  const night = verdict(days);
  mkdirSync(values.out, { recursive: true });
  writeFileSync(`${values.out}/nightly.md`, night.text);
  console.log(`\n${night.text}`);
  console.log(`Ran in ${((performance.now() - started) / 1000).toFixed(0)} s; wrote ${values.out}/nightly.md.`);
  if (values.check && !night.ok) process.exitCode = 1;
}
