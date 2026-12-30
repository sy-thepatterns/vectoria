import test from 'node:test';
import assert from 'node:assert/strict';
import { createPvpEngine } from '../server/pvp.js';

function setup() {
  let time = 1_700_000_000_000;
  const state = { matches: {}, runs: [], events: [] };
  const engine = createPvpEngine(state, { now: () => time++, random: () => .1 });
  const host = engine.createMatch({ browserId: 'browser-a', tag: 'ALPHA' });
  const guest = engine.joinMatch({ code: host.code, browserId: 'browser-b', tag: 'BETA' });
  return { engine, state, host, guest };
}

test('invite code creates a two-player anonymous battle', () => {
  const { engine, host, guest } = setup();
  const view = engine.viewMatch(host.matchId, host.participantId, host.reconnectToken);
  assert.equal(view.status, 'active');
  assert.equal(view.you.tag, 'ALPHA');
  assert.equal(view.opponent.tag, 'BETA');
  assert.equal(view.code.length, 6);
  assert.equal('secret' in view.you, false);
  assert.equal(guest.matchId, host.matchId);
});

test('commands remain private until both players lock and then resolve together', () => {
  const { engine, host, guest } = setup();
  const first = engine.submitCommand(host.matchId, { participantId: host.participantId, reconnectToken: host.reconnectToken, turn: 1, command: { steer: 0, thrust: 0, bearing: 0 } });
  assert.equal(first.turn, 1); assert.equal(first.youLocked, true); assert.equal(first.opponentLocked, false); assert.equal(first.lastTurn, null);
  const second = engine.submitCommand(guest.matchId, { participantId: guest.participantId, reconnectToken: guest.reconnectToken, turn: 1, command: { steer: 0, thrust: 0, bearing: 180 } });
  assert.equal(second.turn, 2); assert.equal(second.lastTurn.turn, 1); assert.equal(second.you.hp, 75); assert.equal(second.opponent.hp, 75);
});

test('movement previews are shared live without exposing projectile aim', () => {
  const { engine, host, guest } = setup();
  engine.submitPreview(host.matchId, { participantId: host.participantId, reconnectToken: host.reconnectToken, turn: 1, intent: { steer: 35, thrust: 2.4 } });
  const view = engine.viewMatch(guest.matchId, guest.participantId, guest.reconnectToken);
  assert.deepEqual(view.opponent.movementIntent, { steer: 35, thrust: 2.4 });
  assert.equal('command' in view.opponent, false);
});

test('four simultaneous hits finish a draw and create one run per participant', () => {
  const { engine, state, host, guest } = setup();
  for (let turn = 1; turn <= 4; turn++) {
    engine.submitCommand(host.matchId, { participantId: host.participantId, reconnectToken: host.reconnectToken, turn, command: { thrust: 0, bearing: 0 } });
    engine.submitCommand(guest.matchId, { participantId: guest.participantId, reconnectToken: guest.reconnectToken, turn, command: { thrust: 0, bearing: 180 } });
  }
  const view = engine.viewMatch(host.matchId, host.participantId, host.reconnectToken);
  assert.equal(view.status, 'finished'); assert.equal(view.result, 'draw'); assert.equal(state.runs.length, 2);
  assert.deepEqual(state.runs.map(run => run.result), ['draw', 'draw']);
});

test('solo leaderboard keeps shared runs separate and ranks highest score first', () => {
  let time = 1_700_000_000_000;
  const state = { matches: {}, runs: [
    { id: 'a', mode: 'solo', tag: 'ALPHA', stage: 'shift', score: 420, durationMs: 1000, endedAt: time },
    { id: 'b', mode: 'solo', tag: 'BETA', stage: 'battle', score: 900, durationMs: 2000, endedAt: time + 1 },
  ], events: [] };
  const engine = createPvpEngine(state, { now: () => ++time });
  assert.deepEqual(engine.soloLeaderboard().map(entry => entry.tag), ['BETA', 'ALPHA']);
  assert.equal(engine.soloLeaderboard()[0].rank, 1);
});

test('expired rooms are pruned while completed runs remain available', () => {
  let time = 1_700_000_000_000;
  const state = { matches: { old: { id: 'old', status: 'expired', updatedAt: time - 2 * 24 * 60 * 60_000 } }, runs: [], events: [] };
  const engine = createPvpEngine(state, { now: () => time });
  engine.prune();
  assert.equal(state.matches.old, undefined);
});
