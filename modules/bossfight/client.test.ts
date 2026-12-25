import { expect, test } from 'vitest';
import { crosses } from './client.ts';

test('each tile about to be hit gets a cross inside it, on its own floor', () => {
  const lines = crosses([{ x: 3, y: 5 }, { x: 4, y: 5 }], 1);
  expect(lines).toHaveLength(4);
  for (const [i, line] of lines.entries()) {
    if (line.kind !== 'line') throw new Error('not a line');
    expect(line.floor).toBe(1);
    for (const x of [line.x1, line.x2]) expect(Math.floor(x)).toBe(i < 2 ? 3 : 4);
    for (const y of [line.y1, line.y2]) expect(Math.floor(y)).toBe(5);
    expect(line.x1).not.toBe(line.x2);
  }
});
