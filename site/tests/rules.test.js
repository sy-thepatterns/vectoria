import test from 'node:test';
import assert from 'node:assert/strict';
import { add, battleResult, shiftMatch, traceCheck, transform } from '../src/rules.js';
import { shiftLevels, traceLevels, battleLevels } from '../src/config.js';

test('all shift goals are reachable and a wrong card never passes', () => {
  for (const challenge of shiftLevels) {
    assert.equal(shiftMatch(challenge, challenge.kind, challenge.amount), true);
    assert.equal(shiftMatch(challenge, 'invalid', challenge.amount), false);
  }
});
test('preview is pure and remains finite for every card at both bounds', () => {
  for (const kind of ['rotate', 'stretch', 'shear', 'move']) for (const amount of [-100, 0, 100]) {
    const point = { x: 2, y: 3 }; const before = { ...point };
    const result = transform(kind, amount, point);
    assert.ok(Number.isFinite(result.x) && Number.isFinite(result.y));
    assert.deepEqual(point, before);
  }
});
test('TRACE accepts authored placements and distinguishes wrong item and timing', () => {
  for (const c of traceLevels) {
    const assignments = Object.fromEntries(c.obstacles.map(o => [o.id, { tool: o.tool, start: (o.start[0] + o.start[1]) / 2 }]));
    assert.deepEqual(traceCheck(c, assignments), { ok: true });
    assignments.gap.tool = 'jetpack'; assert.equal(traceCheck(c, assignments).reason, 'tool');
    assignments.gap.tool = 'rope'; assignments.gap.start = 100; assert.equal(traceCheck(c, assignments).reason, 'start');
  }
});
test('BATTLE vector addition is exact and each safe zone can be reached', () => {
  assert.deepEqual(add({ x: 1, y: 2 }, { x: -3, y: 4 }), { x: -2, y: 6 });
  for (const c of battleLevels) {
    const needed = { x: c.safe.x - c.enemy.x - c.drift.x, y: c.safe.y - c.enemy.y - c.drift.y };
    const angle = Math.atan2(needed.y, needed.x) * 180 / Math.PI;
    assert.equal(battleResult(c, angle, Math.hypot(needed.x, needed.y)).hit, true);
  }
});
