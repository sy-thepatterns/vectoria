import test from 'node:test';
import assert from 'node:assert/strict';
import { add, applyOperations, BATTLE_BOUNDS, bearingBetween, resolveBattleTurn, resolveVectorCommand, shiftMatch, transform } from '../src/rules.js';
import { battleLevels, shiftLevels } from '../src/config.js';
import { localizedPulseValue, periodicWaveValue, pulseTraceCheck, waveValue } from '../archive/trace/rules.js';
import { traceLevels } from '../archive/trace/config.js';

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
test('SHIFT final build uses the obvious rotate-then-move sequence', () => {
  assert.deepEqual(shiftLevels[2].operations.map(operation => operation.kind), ['rotate', 'move']);
  assert.equal(shiftLevels[2].revealKind, true);
  assert.ok(shiftLevels[2].tolerance >= 12);
});
test('SHIFT accepts a forgiving near-match without accepting the wrong transformation', () => {
  for (const challenge of shiftLevels) {
    const near = challenge.operations.map(operation => ({ ...operation, amount: operation.amount + challenge.tolerance - 1 }));
    const far = challenge.operations.map(operation => ({ ...operation, amount: operation.amount + challenge.tolerance + 2 }));
    assert.equal(shiftMatch(challenge, near), true);
    assert.equal(shiftMatch(challenge, far), false);
    assert.ok(challenge.tolerance >= 20);
  }
});
test('TRACE accepts complete pulse parameters and diagnoses invalid waves', () => {
  for (const c of traceLevels) {
    const availableTools = ['rope','ladder','jetpack'];
    const assignments = Object.fromEntries(c.obstacles.map((o,index) => [o.id, {
      tool: o.tool === 'any' ? availableTools[index] : o.tool,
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
test('TRACE difficulty progresses from one wave to two and then three', () => {
  assert.deepEqual(traceLevels.map(level => level.obstacles.length), [1, 2, 3]);
  assert.ok(traceLevels.every(level => level.startX === 35 && level.finishX === 685));
});
test('echo terrain safely guides every valid pair and three-wave order', () => {
  const profiles = ['sine','triangle','smooth-square'];
  const targets = [
    [[26,3.69,188],[72,1,194]],
    [[37,1.5,79],[21,3.65,63],[83,.51,336]],
  ];
  const orders = count => {
    const visit = prefix => prefix.length === count
      ? [prefix]
      : profiles.flatMap(profile => prefix.includes(profile) ? [] : visit([...prefix,profile]));
    return visit([]);
  };
  targets.forEach(settings => {
    for (let step=0;step<=200;step++) {
      const u=step/200;
      const routes=orders(settings.length).map(order => 210-settings.reduce(
        (sum,[amplitude,frequency,phase],index) =>
          sum+amplitude*periodicWaveValue(order[index],frequency*u+phase/360),0));
      const terrainY=Math.max(...routes)+10;
      assert.ok(routes.every(routeY => routeY <= terrainY));
      assert.ok(terrainY > 80 && terrainY < 340);
    }
  });
});
test('every distinct two-wave pair and three-wave order is accepted', () => {
  const tools = ['rope','ladder','jetpack'];
  const orders = count => {
    const visit = prefix => prefix.length === count
      ? [prefix]
      : tools.flatMap(tool => prefix.includes(tool) ? [] : visit([...prefix,tool]));
    return visit([]);
  };
  for (const levelIndex of [1,2]) {
    const challenge = traceLevels[levelIndex];
    for (const order of orders(challenge.obstacles.length)) {
      const assignments = Object.fromEntries(challenge.obstacles.map((slot,index) => [
        slot.id, { tool: order[index], amplitude: 50, frequency: 2, phase: 0 },
      ]));
      assert.deepEqual(pulseTraceCheck(challenge, assignments), { ok: true });
    }
    const duplicate = Object.fromEntries(challenge.obstacles.map(slot => [
      slot.id, { tool: 'rope', amplitude: 50, frequency: 2, phase: 0 },
    ]));
    assert.equal(pulseTraceCheck(challenge, duplicate).reason, 'duplicate');
  }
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
test('BATTLE continuous command fires from the planned end position', () => {
  assert.deepEqual(add({ x: 1, y: 2 }, { x: -3, y: 4 }), { x: -2, y: 6 });
  const player = { x: 2, y: 3.5 }, enemy = { x: 6.5, y: 3.5 }, enemyMove = { x: 0, y: 1 };
  const playerMove = { x: 1.4, y: .9 };
  const playerNext = add(player, playerMove), enemyNext = add(enemy, enemyMove);
  const bearing = bearingBetween(playerNext, enemyNext);
  const result = resolveVectorCommand({ player, enemy, enemyMove, playerMove, bearing });
  assert.equal(result.playerHit, true);
  assert.deepEqual(result.playerNext, playerNext);
  assert.deepEqual(result.enemyNext, enemyNext);
});
test('BATTLE tutorial fires from the chosen movement destination', () => {
  assert.equal(battleLevels.filter(level => level.tutorial).length, 1);
  const player = { x: 2, y: 4 }, enemy = { x: 8, y: 4 }, enemyMove = { x: 0, y: 1 };
  const result = resolveBattleTurn({
    player, enemy, enemyMove,
    playerMove: { x: 0, y: 1.2 },
    playerShot: { x: 6, y: -.2 },
  });
  assert.equal(result.playerHit, true);
  assert.equal(result.enemyHit, false);
});
test('BATTLE misses when firing at the enemy origin instead of leading it', () => {
  const result = resolveVectorCommand({
    player: { x: 2, y: 3.5 }, enemy: { x: 6.5, y: 3.5 }, enemyMove: { x: 0, y: 1.2 },
    playerMove: { x: 0, y: 0 }, bearing: 0,
  });
  assert.equal(result.playerHit, false);
});
test('BATTLE collision and rendering positions share bounded wall coordinates', () => {
  const result = resolveVectorCommand({
    player: { x: 11.2, y: 7.2 }, enemy: { x: 10, y: 7 },
    enemyMove: { x: 2, y: 2 }, playerMove: { x: 2, y: 2 }, bearing: 0, bounds: BATTLE_BOUNDS,
  });
  assert.deepEqual(result.playerNext, { x: BATTLE_BOUNDS.maxX, y: BATTLE_BOUNDS.maxY });
  assert.deepEqual(result.enemyNext, { x: BATTLE_BOUNDS.maxX, y: BATTLE_BOUNDS.maxY });
  assert.equal(Number.isFinite(result.playerShotEnd.x), true);
});
