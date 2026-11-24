import test from 'node:test';
import assert from 'node:assert/strict';
import { add, applyOperations, battleResult, localizedPulseValue, periodicWaveValue, pulseTraceCheck, shiftMatch, transform, waveValue } from '../src/rules.js';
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
    const point = { x: 2, y: 3 }; const before = { ...point };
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
test('TRACE accepts complete pulse parameters and diagnoses invalid waves', () => {
  for (const c of traceLevels) {
    const assignments = Object.fromEntries(c.obstacles.map(o => [o.id, {
      tool: o.tool,
      frequency: 2, phase: 90, amplitude: 50,
    }]));
    assert.deepEqual(pulseTraceCheck(c, assignments), { ok: true });
    const first = c.obstacles[0].id;
    assignments[first].tool = 'invalid';
    if (c.obstacles[0].tool === 'any') assert.equal(pulseTraceCheck(c, assignments).ok, true);
    else assert.equal(pulseTraceCheck(c, assignments).reason, 'tool');
    assignments[first].tool = c.obstacles[0].tool === 'any' ? 'rope' : c.obstacles[0].tool; assignments[first].frequency = 0;
    assert.equal(pulseTraceCheck(c, assignments).reason, 'parameters');
    delete assignments[first]; assert.equal(pulseTraceCheck(c, assignments).reason, 'missing');
  }
});
test('TRACE difficulty progresses from one wave to two and then four', () => {
  assert.deepEqual(traceLevels.map(level => level.obstacles.length), [1, 2, 4]);
  assert.ok(traceLevels.every(level => level.startX === 35 && level.finishX === 685));
});
test('guided TRACE accepts every waveform on the same terrain', () => {
  const challenge = traceLevels[0], slot = challenge.obstacles[0];
  for (const tool of ['rope', 'ladder', 'jetpack']) {
    assert.deepEqual(pulseTraceCheck(challenge, {
      [slot.id]: { tool, amplitude: 55, frequency: 3, phase: 0 },
    }), { ok: true });
  }
  for (const profile of ['sine', 'triangle', 'smooth-square']) {
    for (let step = 0; step <= 200; step++) {
      const u = step / 200;
      const terrainY = 280 - 40 * Math.max(0, Math.sin(2 * Math.PI * 3 * u));
      const waveY = 225 - 55 * periodicWaveValue(profile, 3 * u);
      assert.ok(waveY <= terrainY + 1);
    }
  }
});
test('periodic TRACE waves repeat across the full domain', () => {
  for (const profile of ['sine', 'triangle', 'smooth-square']) {
    assert.ok(Math.abs(periodicWaveValue(profile, .13) - periodicWaveValue(profile, 1.13)) < 1e-12);
    assert.ok(periodicWaveValue(profile, .25) > .99);
    assert.ok(periodicWaveValue(profile, .75) < -.99);
  }
});
test('localized pulses are bounded, normalized, and mathematically distinct', () => {
  for (const profile of ['sine', 'triangle', 'smooth-square']) {
    assert.equal(localizedPulseValue(profile, -.1), 0);
    assert.equal(localizedPulseValue(profile, 0), 0);
    assert.equal(localizedPulseValue(profile, .5), 1);
    assert.equal(localizedPulseValue(profile, 1), 0);
    assert.equal(localizedPulseValue(profile, 1.1), 0);
  }
  assert.equal(localizedPulseValue('triangle', .25), .5);
  assert.equal(localizedPulseValue('smooth-square', .4), 1);
  assert.equal(localizedPulseValue('smooth-square', .1), .5);
  assert.ok(Math.abs(localizedPulseValue('smooth-square', .9) - .5) < 1e-12);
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
test('BATTLE vector addition is exact and each safe zone can be reached', () => {
  assert.deepEqual(add({ x: 1, y: 2 }, { x: -3, y: 4 }), { x: -2, y: 6 });
  for (const c of battleLevels) {
    const needed = { x: c.safe.x - c.enemy.x - c.drift.x, y: c.safe.y - c.enemy.y - c.drift.y };
    const angle = Math.atan2(needed.y, needed.x) * 180 / Math.PI;
    assert.equal(battleResult(c, angle, Math.hypot(needed.x, needed.y)).hit, true);
  }
});
