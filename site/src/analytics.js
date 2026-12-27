const LOG_KEY = 'vectoria-analytics-v1';
const QUEUE_KEY = 'vectoria-analytics-queue-v1';
const SESSION_KEY = 'vectoria-analytics-session-v1';
const BROWSER_KEY = 'vectoria-anonymous-browser-v1';
const MAX_EVENTS = 2000;
const MAX_QUEUE = 500;
const RELEVANT_EVENTS = new Set(['session_started','page_viewed','run_started','run_ended','stage_started','stage_completed','stage_abandoned','first_input','idle_started','idle_ended','page_hidden','api_error','shift_reset','shift_check','shift_level_completed','shift_hint_used','battle_turn','battle_tutorial_completed','battle_run_started','battle_encounter_completed','battle_run_ended','battle_hint_used','pvp_opened','pvp_match_created','pvp_match_joined','pvp_match_started','pvp_turn_locked','pvp_turn_resolved','pvp_match_finished','pvp_disconnected','pvp_reconnected','pvp_api_error']);

function safeJson(storage, key, fallback) {
  if (!storage) return fallback;
  try {
    const value = JSON.parse(storage.getItem(key) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function save(storage, key, value) {
  if (!storage) return;
  try { storage.setItem(key, JSON.stringify(value)); } catch { /* Storage can be disabled or full. */ }
}

function randomId(random = Math.random) {
  const native = globalThis.crypto?.randomUUID?.();
  if (native) return native;
  return `${Date.now().toString(36)}-${Math.floor(random() * 0x100000000).toString(36)}`;
}

function clean(value, depth = 0) {
  if (depth > 3 || value === undefined || typeof value === 'function') return undefined;
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') return value.slice(0, 180);
  if (Array.isArray(value)) return value.slice(0, 20).map(item => clean(item, depth + 1)).filter(item => item !== undefined);
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).slice(0, 30)
    .map(([key, item]) => [key.slice(0, 60), clean(item, depth + 1)])
    .filter(([, item]) => item !== undefined));
  return undefined;
}

export function summarizeAnalytics(events = []) {
  const sessions = new Set();
  const browserSessions = new Map(), stages = new Map(), levels = new Map();
  let starts = 0, completions = 0, interactions = 0, totalCompletionMs = 0, completionDurations = 0, tutorialStarts = 0, tutorialCompletions = 0, apiErrors = 0, totalIdleMs = 0, firstInputTotalMs = 0, firstInputCount = 0, pvpLatencyTotalMs = 0, pvpLatencyCount = 0, pvpWaitTotalMs = 0, pvpWaitCount = 0, disconnects = 0, reconnects = 0;
  for (const event of events) {
    if (event.sessionId) sessions.add(event.sessionId);
    if (event.browserId && event.sessionId) { const browser = browserSessions.get(event.browserId) || new Set(); browser.add(event.sessionId); browserSessions.set(event.browserId, browser); }
    if (event.name === 'api_error' || event.name === 'pvp_api_error') apiErrors++;
    if (event.name === 'idle_ended') totalIdleMs += Number(event.properties?.idleDurationMs) || 0;
    if (event.name === 'first_input') { firstInputTotalMs += Number(event.properties?.timeToFirstInputMs) || 0; firstInputCount++; }
    if (event.name === 'pvp_turn_resolved') { pvpLatencyTotalMs += Number(event.properties?.latencyMs) || 0; pvpLatencyCount++; }
    if (event.name === 'pvp_match_started' && event.properties?.waitMs != null) { pvpWaitTotalMs += Number(event.properties.waitMs) || 0; pvpWaitCount++; }
    if (event.name === 'pvp_disconnected') disconnects++;
    if (event.name === 'pvp_reconnected') reconnects++;
    if (event.name === 'stage_started' && event.properties?.stage === 'battle') tutorialStarts++;
    if (event.name === 'battle_tutorial_completed') tutorialCompletions++;
    const stage = event.properties?.stage;
    if (!stage) continue;
    const item = stages.get(stage) || { stage, starts: 0, completions: 0, interactions: 0, averageCompletionMs: 0, totalScore: 0, _duration: 0 };
    if (event.name === 'stage_started') { starts++; item.starts++; }
    if (event.name === 'stage_completed') {
      completions++; item.completions++; item.totalScore += Number(event.properties.score) || 0;
      const duration = Number(event.properties.durationMs);
      if (duration >= 0) { totalCompletionMs += duration; completionDurations++; item._duration += duration; }
    }
    if (event.name === 'shift_check' || event.name === 'battle_turn') { interactions++; item.interactions++; }
    if (event.name === 'shift_check' && event.properties?.level) {
      const level = levels.get(event.properties.level) || { level: event.properties.level, attempts: 0, successes: 0, hints: 0, errorTotal: 0, errorCount: 0 };
      level.attempts++; if (event.properties.success) level.successes++; level.errorTotal += Number(event.properties.meanAbsoluteError) || 0; level.errorCount++; levels.set(event.properties.level, level);
    }
    if (event.name === 'shift_hint_used' && event.properties?.level) { const level = levels.get(event.properties.level) || { level: event.properties.level, attempts: 0, successes: 0, hints: 0, errorTotal: 0, errorCount: 0 }; level.hints++; levels.set(event.properties.level, level); }
    stages.set(stage, item);
  }
  const byStage = [...stages.values()].map(item => ({
    stage: item.stage,
    starts: item.starts,
    completions: item.completions,
    completionRate: item.starts ? item.completions / item.starts : 0,
    interactions: item.interactions,
    averageCompletionMs: item.completions ? Math.round(item._duration / item.completions) : 0,
    averageScore: item.completions ? Math.round(item.totalScore / item.completions) : 0,
  })).sort((a, b) => a.stage.localeCompare(b.stage));
  return {
    sessions: sessions.size,
    events: events.length,
    starts,
    completions,
    completionRate: starts ? completions / starts : 0,
    interactions,
    averageCompletionMs: completionDurations ? Math.round(totalCompletionMs / completionDurations) : 0,
    byStage,
    byLevel: [...levels.values()].map(item => ({ level: item.level, attempts: item.attempts, successes: item.successes, hints: item.hints, averageAbsoluteError: item.errorCount ? Number((item.errorTotal / item.errorCount).toFixed(2)) : 0 })),
    byCohort: [], returningPlayers: [...browserSessions.values()].filter(item => item.size > 1).length,
    tutorial: { starts: tutorialStarts, completions: tutorialCompletions, completionRate: tutorialStarts ? tutorialCompletions / tutorialStarts : 0 },
    technical: { apiErrors, totalIdleMs, averageFirstInputMs: firstInputCount ? Math.round(firstInputTotalMs / firstInputCount) : 0, averagePvpTurnLatencyMs: pvpLatencyCount ? Math.round(pvpLatencyTotalMs / pvpLatencyCount) : 0, averagePvpWaitMs: pvpWaitCount ? Math.round(pvpWaitTotalMs / pvpWaitCount) : 0, disconnects, reconnects },
  };
}

export function createAnalytics(options = {}) {
  const local = options.storage ?? globalThis.localStorage;
  const session = options.sessionStorage ?? globalThis.sessionStorage;
  const configuredApi = (import.meta.env?.VITE_API_BASE || '/api').replace(/\/$/, '');
  const endpoint = (options.endpoint ?? import.meta.env?.VITE_ANALYTICS_ENDPOINT ?? `${configuredApi}/events`).trim();
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const fetcher = options.fetch ?? globalThis.fetch?.bind(globalThis);
  let events = safeJson(local, LOG_KEY, []).filter(event => RELEVANT_EVENTS.has(event?.name));
  let queue = safeJson(local, QUEUE_KEY, []).filter(event => RELEVANT_EVENTS.has(event?.name));
  let browserId = local?.getItem?.(BROWSER_KEY);
  if (!browserId) { browserId = randomId(random); try { local?.setItem?.(BROWSER_KEY, browserId); } catch { /* Local storage is optional. */ } }
  let sessionId = session?.getItem?.(SESSION_KEY);
  const newSession = !sessionId;
  if (!sessionId) {
    sessionId = randomId(random);
    try { session?.setItem?.(SESSION_KEY, sessionId); } catch { /* Session storage is optional. */ }
  }
  let flushTimer, activeRunId = null;

  function persist() {
    save(local, LOG_KEY, events);
    save(local, QUEUE_KEY, queue);
  }

  function track(name, properties = {}) {
    if (!/^[a-z][a-z0-9_]{1,59}$/.test(name)) throw new Error(`Invalid analytics event: ${name}`);
    const eventRunId = properties.runId || activeRunId;
    const eventProperties = { ...properties }; delete eventProperties.runId;
    const event = {
      id: randomId(random), schemaVersion: 2, app: 'vectoria',
      browserId, sessionId, runId: eventRunId || null, name, timestamp: new Date(now()).toISOString(), properties: clean(eventProperties) || {},
    };
    events = [...events, event].slice(-MAX_EVENTS);
    queue = [...queue, event].slice(-MAX_QUEUE);
    persist();
    if (endpoint && options.autoFlush !== false) {
      clearTimeout(flushTimer);
      flushTimer = setTimeout(flush, options.flushDelay ?? 2500);
    }
    return event;
  }

  async function flush() {
    clearTimeout(flushTimer);
    if (!endpoint || !fetcher || !queue.length) return { sent: 0, pending: queue.length };
    const batch = queue.slice(0, 100);
    try {
      const response = await fetcher(endpoint, {
        method: 'POST', credentials: 'omit', keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ app: 'vectoria', schemaVersion: 2, events: batch }),
      });
      if (!response.ok) throw new Error(`Analytics endpoint returned ${response.status}`);
      const sent = new Set(batch.map(event => event.id));
      queue = queue.filter(event => !sent.has(event.id));
      persist();
      return { sent: batch.length, pending: queue.length };
    } catch {
      return { sent: 0, pending: queue.length };
    }
  }

  function start(properties = {}) {
    return track(newSession ? 'session_started' : 'page_viewed', properties);
  }

  function beginRun(properties = {}) {
    activeRunId = randomId(random);
    track('run_started', { ...properties, runId: activeRunId });
    return activeRunId;
  }

  function endRun(reason, properties = {}) {
    if (!activeRunId) return null;
    const runId = activeRunId;
    track('run_ended', { ...properties, reason, runId });
    activeRunId = null;
    return runId;
  }

  function getEvents() { return events.map(event => ({ ...event, properties: { ...event.properties } })); }
  function getSummary() { return summarizeAnalytics(events); }
  function exportData() {
    return { app: 'vectoria', schemaVersion: 2, exportedAt: new Date(now()).toISOString(), summary: getSummary(), events: getEvents() };
  }
  function destroy() { clearTimeout(flushTimer); }

  return { track, start, beginRun, endRun, flush, getEvents, getSummary, exportData, destroy, endpoint, remoteEnabled: Boolean(endpoint), sessionId, browserId, get activeRunId() { return activeRunId; } };
}

export const analytics = createAnalytics();
