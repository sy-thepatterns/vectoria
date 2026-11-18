import test from 'node:test';
import assert from 'node:assert/strict';
import { add, applyOperations, battleResult, connectedPathY, connectedTraceCheck, profilePathY, shiftMatch, traceCheck, transform, waveValue } from '../src/rules.js';
import { shiftLevels, traceLevels, battleLevels } from '../src/config.js';

test('all shift goals are reachable and a wrong card never passes', () => {
  for (const challenge of shiftLevels) {
    assert.equal(shiftMatch(challenge, challenge.operations), true);
    const wrong = challenge.operations.map((operation, index) => index ? operation : { ...operation, kind: 'invalid' });
    assert.equal(shiftMatch(challenge, wrong), false);
  }
});

test('preview is pure and remains finite for every card at both bounds', () => {
  for (const kind of ['rotate', 'stretch', 'shear', 'move']) for (const amount of [-100, 0, 100]) {
    const point = { x: 2, y: 3 }, before = { ...point };
    const result = transform(kind, amount, point);
    assert.ok(Number.isFinite(result.x) && Number.isFinite(result.y));
    assert.deepEqual(point, before);
  }
});

test('SHIFT composition applies operations in order', () => {
  const point = { x: 2, y: 3 };
  const operations = [{ kind: 'stretch', amount: 50 }, { kind: 'move', amount: -20 }];
  assert.deepEqual(applyOperations(operations, point), transform('move', -20, transform('stretch', 50, point)));
});

test('TRACE uses all three hills and reports interval collisions precisely', () => {
  for (const challenge of traceLevels) {
    assert.equal(challenge.obstacles.length, 3);
    const assignments = Object.fromEntries(challenge.obstacles.map(obstacle => {
      const [start, end] = obstacle.defaultInterval;
      return [obstacle.id, { tool: obstacle.tool, start, end }];
    }));
    assert.deepEqual(traceCheck(challenge, assignments), { ok: true });

    const obstacle = challenge.obstacles[0];
    assignments[obstacle.id].start = obstacle.clearance[0] + 1;
    assert.equal(traceCheck(challenge, assignments).reason, 'late-start');

    assignments[obstacle.id].start = obstacle.defaultInterval[0];
    assignments[obstacle.id].end = obstacle.clearance[1] - 1;
    assert.equal(traceCheck(challenge, assignments).reason, 'early-end');

    assignments[obstacle.id].end = obstacle.defaultInterval[1];
    assignments[obstacle.id].tool = 'invalid';
    assert.equal(traceCheck(challenge, assignments).reason, 'tool');

    assignments[obstacle.id].tool = obstacle.tool;
    assignments[obstacle.id].start = obstacle.bounds[0] - 1;
    assert.equal(traceCheck(challenge, assignments).reason, 'bounds');

    assignments[obstacle.id].start = obstacle.defaultInterval[0];
    assignments[obstacle.id].end = null;
    assert.equal(traceCheck(challenge, assignments).reason, 'interval');

    delete assignments[obstacle.id];
    assert.equal(traceCheck(challenge, assignments).reason, 'missing');
  }
});

test('TRACE profiles have fixed endpoints and a normalized peak', () => {
  for (const profile of ['sine', 'triangle']) {
    assert.equal(waveValue(profile, 0), 0);
    assert.equal(waveValue(profile, 1), 0);
    assert.equal(waveValue(profile, .5), 1);
  }
  assert.equal(waveValue('square', 0), 0);
  assert.equal(waveValue('square', .5), 1);
  assert.equal(waveValue('square', 1), 0);
});

test('TRACE path geometry keeps triangle linear and square genuinely flat', () => {
  assert.equal(profilePathY('triangle', 0, 100, 100, 80), 100);
  assert.equal(profilePathY('triangle', .25, 100, 100, 80), 60);
  assert.equal(profilePathY('triangle', .5, 100, 100, 80), 20);
  assert.equal(profilePathY('triangle', .75, 100, 100, 80), 60);
  assert.equal(profilePathY('triangle', 1, 100, 100, 80), 100);

  assert.equal(profilePathY('square', 0, 100, 140, 120), 100);
  assert.equal(profilePathY('square', .25, 100, 140, 120), -20);
  assert.equal(profilePathY('square', .75, 100, 140, 120), -20);
  assert.equal(profilePathY('square', 1, 100, 140, 120), 140);
});

test('TRACE connected pieces share exact endpoints and use their intended rules', () => {
  assert.equal(connectedPathY('arc', 0, 280, 160, 35), 280);
  assert.equal(connectedPathY('arc', 1, 280, 160, 35), 160);
  assert.equal(connectedPathY('linear', .5, 160, 120, 0), 140);
  assert.equal(connectedPathY('lift', 0, 120, 230, 55), 120);
  assert.equal(connectedPathY('lift', 1, 120, 230, 55), 230);
  assert.ok(connectedPathY('lift', .5, 120, 230, 55) < 175);

  for (const challenge of traceLevels) {
    const assignments = Object.fromEntries(challenge.obstacles.map(obstacle => [obstacle.id, obstacle.tool]));
    assert.deepEqual(connectedTraceCheck(challenge, assignments), { ok: true });
    delete assignments[challenge.obstacles[1].id];
    assert.equal(connectedTraceCheck(challenge, assignments).reason, 'missing');
    assignments[challenge.obstacles[1].id] = 'invalid';
    assert.equal(connectedTraceCheck(challenge, assignments).reason, 'tool');
  }
});

test('BATTLE vector addition is exact and each safe zone can be reached', () => {
  assert.deepEqual(add({ x: 1, y: 2 }, { x: -3, y: 4 }), { x: -2, y: 6 });
  for (const challenge of battleLevels) {
    const needed = { x: challenge.safe.x - challenge.enemy.x - challenge.drift.x, y: challenge.safe.y - challenge.enemy.y - challenge.drift.y };
    const angle = Math.atan2(needed.y, needed.x) * 180 / Math.PI;
    assert.equal(battleResult(challenge, angle, Math.hypot(needed.x, needed.y)).hit, true);
  }
});
