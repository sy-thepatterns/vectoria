import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnalytics, summarizeAnalytics } from '../src/analytics.js';

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
}

test('analytics records events without an account or player tag', () => {
  const storage = memoryStorage(), sessionStorage = memoryStorage();
  const tracker = createAnalytics({ storage, sessionStorage, now: () => 1_700_000_000_000, random: () => .25, autoFlush: false });
  tracker.start({ screen: 'mobile' });
  tracker.track('stage_started', { stage: 'shift', returning: false });
  tracker.track('shift_check', { stage: 'shift', success: true, operations: [{ kind: 'rotate', amount: 55 }] });
  tracker.track('stage_completed', { stage: 'shift', score: 900, durationMs: 12_000 });
  const events = tracker.getEvents();
  assert.equal(events.length, 4);
  assert.equal(events.every(event => event.sessionId === tracker.sessionId), true);
  assert.equal(events.every(event => event.browserId === tracker.browserId), true);
  assert.equal(JSON.stringify(events).includes('VECTOR-'), false);
  assert.deepEqual(tracker.getSummary(), {
    sessions: 1, events: 4, starts: 1, completions: 1, completionRate: 1,
    interactions: 1, averageCompletionMs: 12_000,
    byStage: [{ stage: 'shift', starts: 1, completions: 1, completionRate: 1, interactions: 1, averageCompletionMs: 12_000, averageScore: 900 }],
    byLevel: [], byCohort: [], returningPlayers: 0,
    tutorial: { starts: 0, completions: 0, completionRate: 0 },
    technical: { apiErrors: 0, totalIdleMs: 0, averageFirstInputMs: 0, averagePvpTurnLatencyMs: 0, averagePvpWaitMs: 0, disconnects: 0, reconnects: 0 },
  });
  tracker.destroy();
});

test('analytics flushes a credential-free event batch and clears the queue', async () => {
  const calls = [];
  const tracker = createAnalytics({
    storage: memoryStorage(), sessionStorage: memoryStorage(), endpoint: 'https://example.test/events', autoFlush: false,
    fetch: async (url, options) => { calls.push({ url, options }); return { ok: true, status: 202 }; },
  });
  tracker.track('battle_turn', { stage: 'battle', playerHit: true, enemyHit: false });
  assert.deepEqual(await tracker.flush(), { sent: 1, pending: 0 });
  assert.equal(calls[0].url, 'https://example.test/events');
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(JSON.parse(calls[0].options.body).events[0].name, 'battle_turn');
  tracker.destroy();
});

test('summary keeps stage attempt and completion metrics separate', () => {
  const events = [
    { sessionId: 'a', name: 'stage_started', properties: { stage: 'battle' } },
    { sessionId: 'a', name: 'battle_turn', properties: { stage: 'battle' } },
    { sessionId: 'b', name: 'stage_started', properties: { stage: 'battle' } },
    { sessionId: 'a', name: 'stage_completed', properties: { stage: 'battle', durationMs: 10_000, score: 500 } },
  ];
  const summary = summarizeAnalytics(events);
  assert.equal(summary.sessions, 2);
  assert.equal(summary.completionRate, .5);
  assert.equal(summary.byStage[0].interactions, 1);
  assert.equal(summary.byStage[0].averageScore, 500);
});

test('run lifecycle summary counts duplicate terminal events once', () => {
  const events = [
    { id: 'start', runId: 'run-1', sessionId: 'session-1', name: 'run_started', timestamp: '2026-12-27T10:00:00.000Z', properties: { stage: 'shift', mode: 'diagnostic' } },
    { id: 'end-a', runId: 'run-1', sessionId: 'session-1', name: 'run_ended', timestamp: '2026-12-27T10:00:10.000Z', properties: { stage: 'shift', reason: 'completed', durationMs: 10_000, score: 700 } },
    { id: 'end-b', runId: 'run-1', sessionId: 'session-1', name: 'run_ended', timestamp: '2026-12-27T10:00:10.100Z', properties: { stage: 'shift', reason: 'completed', durationMs: 10_100, score: 800 } },
  ];
  const summary = summarizeAnalytics(events);
  assert.equal(summary.starts, 1);
  assert.equal(summary.completions, 1);
  assert.equal(summary.completionRate, 1);
  assert.equal(summary.byStage[0].completions, 1);
  assert.equal(summary.byStage[0].averageScore, 700);
});

test('disabled analytics creates no research events', () => {
  const tracker = createAnalytics({ storage: memoryStorage(), sessionStorage: memoryStorage(), enabled: false, autoFlush: false });
  assert.equal(tracker.start({ consent: false }), null);
  assert.equal(tracker.beginRun({ stage: 'shift' }), null);
  assert.equal(tracker.getEvents().length, 0);
  tracker.setEnabled(true);
  tracker.start({ consent: true });
  assert.equal(tracker.getEvents().length, 1);
  tracker.destroy();
});
