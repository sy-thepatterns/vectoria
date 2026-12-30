import http from 'node:http';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createPvpEngine } from './pvp.js';
import { challengeCatalog, challengeCatalogVersion } from '../src/challenge-catalog.js';

function loadDotEnv() {
  try {
    const contents = fsSync.readFileSync(path.resolve('.env'), 'utf8');
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch {}
}
loadDotEnv();

const missingConfig = ['VECTORIA_ADMIN_TOKEN', 'VECTORIA_DATA_FILE'].filter(key => !String(process.env[key] || '').trim());
if (missingConfig.length) {
  console.error(`Vectoria API will not start. Configure ${missingConfig.join(' and ')} first.`);
  console.error('Copy .env.example to .env, fill both values, or provide them in the hosting environment.');
  process.exit(1);
}

const port = Number(process.env.PORT || 8787);
const host = process.env.VECTORIA_HOST || '0.0.0.0';
const dataFile = path.resolve(process.env.VECTORIA_DATA_FILE || './data/vectoria.json');
const allowedOrigin = process.env.VECTORIA_ALLOWED_ORIGIN || '';
const retentionDays = Math.max(30, Math.min(3650, Number(process.env.VECTORIA_RETENTION_DAYS || 365)));

async function loadState() {
  try { return JSON.parse(await fs.readFile(dataFile, 'utf8')); }
  catch (error) {
    if (error?.code === 'ENOENT') return { matches: {}, runs: [], events: [] };
    console.error(`Vectoria API could not read VECTORIA_DATA_FILE: ${error.message}`);
    process.exit(1);
  }
}

const state = await loadState();
const relevantEvents = new Set(['session_started','page_viewed','run_started','run_ended','stage_started','stage_completed','stage_abandoned','freeplay_completed','first_input','idle_started','idle_ended','page_hidden','api_error','shift_reset','shift_check','shift_level_completed','shift_hint_used','battle_turn','battle_tutorial_completed','battle_run_started','battle_encounter_completed','battle_run_ended','battle_hint_used','pvp_opened','pvp_match_created','pvp_match_joined','pvp_match_started','pvp_turn_locked','pvp_turn_resolved','pvp_match_finished','pvp_disconnected','pvp_reconnected','pvp_api_error']);
state.events = (state.events || []).filter(event => relevantEvents.has(event?.name));
const engine = createPvpEngine(state, { retentionMs: retentionDays * 86_400_000 });
const eventHashes = new Map((state.events || []).map(event => [event.id, JSON.stringify(event)]).filter(([id]) => id));
const startedAt = Date.now();
const rateBuckets = new Map();
const adminToken = String(process.env.VECTORIA_ADMIN_TOKEN || '').trim();
let saveTimer, writeChain = Promise.resolve();
async function writeState() {
  await fs.mkdir(path.dirname(dataFile), { recursive: true });
  const temporary = `${dataFile}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(state));
  await fs.rename(temporary, dataFile);
}
function persistNow() {
  writeChain = writeChain.then(writeState);
  return writeChain;
}
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persistNow().catch(error => console.error(`Vectoria API persistence failed: ${error.message}`)), 50);
}

function send(response, status, payload, origin = '') {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store', ...(origin ? { 'access-control-allow-origin': origin, vary: 'origin' } : {}),
  });
  response.end(body);
}

function readBody(request) {
  if (!String(request.headers['content-type'] || '').toLowerCase().includes('application/json')) throw Object.assign(new Error('Content-Type must be application/json.'), { status: 415 });
  return new Promise((resolve, reject) => {
    let raw = '';
    request.on('data', chunk => { raw += chunk; if (raw.length > 65_536) reject(Object.assign(new Error('Request too large.'), { status: 413 })); });
    request.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(Object.assign(new Error('Invalid JSON.'), { status: 400 })); } });
    request.on('error', reject);
  });
}

function clientKey(request, body = {}) { return String(body.browserId || request.socket.remoteAddress || 'unknown').slice(0, 100); }
function allowRequest(request, body = {}) {
  const key = clientKey(request, body), now = Date.now(), bucket = rateBuckets.get(key) || { startedAt: now, count: 0 };
  if (now - bucket.startedAt > 60_000) { bucket.startedAt = now; bucket.count = 0; }
  bucket.count += 1; rateBuckets.set(key, bucket);
  if (rateBuckets.size > 5000) {
    for (const [candidate, value] of rateBuckets) if (now - value.startedAt > 120_000) rateBuckets.delete(candidate);
  }
  if (bucket.count > 90) throw Object.assign(new Error('Too many requests. Please wait a moment.'), { status: 429 });
}

function adminAuthorized(request, url) {
  if (!adminToken) return false;
  return request.headers['x-vectoria-admin-token'] === adminToken;
}

function validateEvent(event) {
  if (!event || event.app !== 'vectoria' || event.schemaVersion !== 2) throw Object.assign(new Error('Unsupported analytics schema.'), { status: 400 });
  if (!event.id || typeof event.id !== 'string' || event.id.length > 100) throw Object.assign(new Error('Event id is required.'), { status: 400 });
  if (!relevantEvents.has(event.name) || !/^[a-z][a-z0-9_]{1,59}$/.test(event.name)) throw Object.assign(new Error('Event type is not allowlisted.'), { status: 400 });
  if (event.sessionId != null && (typeof event.sessionId !== 'string' || event.sessionId.length > 100)) throw Object.assign(new Error('Invalid session id.'), { status: 400 });
  if (event.runId != null && (typeof event.runId !== 'string' || event.runId.length > 100)) throw Object.assign(new Error('Invalid run id.'), { status: 400 });
  if (!event.timestamp || Number.isNaN(Date.parse(event.timestamp))) throw Object.assign(new Error('Invalid event timestamp.'), { status: 400 });
  if (!event.properties || typeof event.properties !== 'object' || Array.isArray(event.properties) || Object.keys(event.properties).length > 30) throw Object.assign(new Error('Invalid event properties.'), { status: 400 });
  const serialized = JSON.stringify(event);
  if (serialized.length > 8_000) throw Object.assign(new Error('Event payload is too large.'), { status: 413 });
  return event;
}

function analyticsSummary(events, filters = {}) {
  const filtered = events.filter(event => {
    const stage = event.properties?.stage || '';
    const screen = event.properties?.screen || '';
    const time = Date.parse(event.timestamp || '') || 0;
    return (!filters.stage || stage === filters.stage) && (!filters.screen || screen === filters.screen)
      && (!filters.from || time >= Date.parse(filters.from)) && (!filters.to || time <= Date.parse(`${filters.to}T23:59:59.999Z`));
  });
  const sessions = new Set(filtered.map(event => event.sessionId).filter(Boolean));
  const browserSessions = new Map(), byStage = new Map(), byCohort = new Map(), byLevel = new Map();
  let starts = 0, completions = 0, interactions = 0, duration = 0, durationCount = 0, tutorialStarts = 0, tutorialCompletions = 0, apiErrors = 0, totalIdleMs = 0, firstInputTotalMs = 0, firstInputCount = 0, pvpLatencyTotalMs = 0, pvpLatencyCount = 0, pvpWaitTotalMs = 0, pvpWaitCount = 0, disconnects = 0, reconnects = 0;
  for (const event of filtered) {
    if (event.browserId && event.sessionId) { const sessionsForBrowser = browserSessions.get(event.browserId) || new Set(); sessionsForBrowser.add(event.sessionId); browserSessions.set(event.browserId, sessionsForBrowser); }
    if (event.name === 'api_error' || event.name === 'pvp_api_error') apiErrors++;
    if (event.name === 'idle_ended') totalIdleMs += Number(event.properties?.idleDurationMs) || 0;
    if (event.name === 'first_input') { firstInputTotalMs += Number(event.properties?.timeToFirstInputMs) || 0; firstInputCount++; }
    if (event.name === 'pvp_turn_resolved') { pvpLatencyTotalMs += Number(event.properties?.latencyMs) || 0; pvpLatencyCount++; }
    if (event.name === 'pvp_match_started' && event.properties?.waitMs != null) { pvpWaitTotalMs += Number(event.properties.waitMs) || 0; pvpWaitCount++; }
    if (event.name === 'pvp_disconnected') disconnects++;
    if (event.name === 'pvp_reconnected') reconnects++;
    if (event.name === 'stage_started' && event.properties?.stage === 'battle') tutorialStarts++;
    if (event.name === 'battle_tutorial_completed') tutorialCompletions++;
    const stage = event.properties?.stage; if (!stage) continue;
    const row = byStage.get(stage) || { stage, starts: 0, completions: 0, interactions: 0, score: 0, duration: 0 };
    const cohort = event.properties?.screen || 'unknown'; const cohortRow = byCohort.get(cohort) || { cohort, sessions: new Set(), starts: 0, completions: 0 };
    if (event.sessionId) cohortRow.sessions.add(event.sessionId);
    if (event.name === 'stage_started') { starts++; row.starts++; cohortRow.starts++; }
    if (event.name === 'stage_completed') { completions++; row.completions++; cohortRow.completions++; row.score += Number(event.properties?.score) || 0; const ms = Number(event.properties?.durationMs); if (ms >= 0) { duration += ms; durationCount++; row.duration += ms; } }
    if (event.name === 'shift_check' || event.name === 'battle_turn') { interactions++; row.interactions++; }
    if (event.name === 'shift_check' && event.properties?.level) {
      const level = byLevel.get(event.properties.level) || { level: event.properties.level, attempts: 0, successes: 0, hints: 0, errorTotal: 0, errorCount: 0 };
      level.attempts++; if (event.properties.success) level.successes++; if (event.name === 'shift_check') level.errorTotal += Number(event.properties.meanAbsoluteError) || 0; level.errorCount++; byLevel.set(event.properties.level, level);
    }
    if (event.name === 'shift_hint_used' && event.properties?.level) { const level = byLevel.get(event.properties.level) || { level: event.properties.level, attempts: 0, successes: 0, hints: 0, errorTotal: 0, errorCount: 0 }; level.hints++; byLevel.set(event.properties.level, level); }
    byStage.set(stage, row); byCohort.set(cohort, cohortRow);
  }
  return { sessions: sessions.size, events: filtered.length, starts, completions, completionRate: starts ? completions / starts : 0, interactions, averageCompletionMs: durationCount ? Math.round(duration / durationCount) : 0,
    byStage: [...byStage.values()].map(row => ({ stage: row.stage, starts: row.starts, completions: row.completions, completionRate: row.starts ? row.completions / row.starts : 0, interactions: row.interactions, averageCompletionMs: row.completions ? Math.round(row.duration / row.completions) : 0, averageScore: row.completions ? Math.round(row.score / row.completions) : 0 })),
    byLevel: [...byLevel.values()].map(row => ({ level: row.level, attempts: row.attempts, successes: row.successes, hints: row.hints, averageAbsoluteError: row.errorCount ? Number((row.errorTotal / row.errorCount).toFixed(2)) : 0 })),
    byCohort: [...byCohort.values()].map(row => ({ cohort: row.cohort, sessions: row.sessions.size, starts: row.starts, completions: row.completions, completionRate: row.starts ? row.completions / row.starts : 0 })),
    returningPlayers: [...browserSessions.values()].filter(items => items.size > 1).length,
    tutorial: { starts: tutorialStarts, completions: tutorialCompletions, completionRate: tutorialStarts ? tutorialCompletions / tutorialStarts : 0 },
    technical: { apiErrors, totalIdleMs, averageFirstInputMs: firstInputCount ? Math.round(firstInputTotalMs / firstInputCount) : 0, averagePvpTurnLatencyMs: pvpLatencyCount ? Math.round(pvpLatencyTotalMs / pvpLatencyCount) : 0, averagePvpWaitMs: pvpWaitCount ? Math.round(pvpWaitTotalMs / pvpWaitCount) : 0, disconnects, reconnects } };
}

function runAwareAnalyticsSummary(events, filters = {}) {
  const runs = new Map();
  for (const event of events) {
    if (!event.runId) continue;
    const run = runs.get(event.runId) || { id: event.runId, stage: '', screen: '', sessionId: event.sessionId, startedAt: 0, status: null, durationMs: 0, score: 0 };
    run.stage ||= event.properties?.stage || ''; run.screen ||= event.properties?.screen || '';
    if (event.name === 'run_started') { run.startedAt = Date.parse(event.timestamp || '') || run.startedAt; run.started = true; }
    if (event.name === 'run_ended' && !run.status) { run.status = event.properties?.reason || 'unknown'; run.durationMs = Number(event.properties?.durationMs) || 0; run.score = Number(event.properties?.score) || 0; }
    runs.set(event.runId, run);
  }
  if (!runs.size) return analyticsSummary(events, filters);
  const from = filters.from ? Date.parse(filters.from) : -Infinity, to = filters.to ? Date.parse(`${filters.to}T23:59:59.999Z`) : Infinity;
  const eligible = [...runs.values()].filter(run => run.started && (!filters.stage || run.stage === filters.stage) && (!filters.screen || run.screen === filters.screen) && run.startedAt >= from && run.startedAt <= to);
  const eligibleIds = new Set(eligible.map(run => run.id));
  const scoped = events.filter(event => {
    if (event.runId) return eligibleIds.has(event.runId);
    const stage = event.properties?.stage || '', screen = event.properties?.screen || '', time = Date.parse(event.timestamp || '') || 0;
    return (!filters.stage || stage === filters.stage) && (!filters.screen || screen === filters.screen) && time >= from && time <= to;
  });
  const byStage = new Map(), byCohort = new Map(), browserSessions = new Map(), sessions = new Set();
  let interactions = 0, apiErrors = 0, totalIdleMs = 0, firstInputTotalMs = 0, firstInputCount = 0;
  for (const run of eligible) {
    const row = byStage.get(run.stage) || { stage: run.stage, starts: 0, completions: 0, interactions: 0, score: 0, duration: 0 }; row.starts++;
    if (run.status === 'completed') { row.completions++; row.score += run.score; row.duration += run.durationMs; }
    byStage.set(run.stage, row);
    const cohort = run.screen || 'unknown', cohortRow = byCohort.get(cohort) || { cohort, sessions: new Set(), starts: 0, completions: 0 }; cohortRow.starts++; if (run.status === 'completed') cohortRow.completions++; if (run.sessionId) cohortRow.sessions.add(run.sessionId); byCohort.set(cohort, cohortRow);
  }
  for (const event of scoped) {
    if (event.sessionId) sessions.add(event.sessionId);
    if (event.browserId && event.sessionId) { const set = browserSessions.get(event.browserId) || new Set(); set.add(event.sessionId); browserSessions.set(event.browserId, set); }
    if (event.name === 'shift_check' || event.name === 'battle_turn') interactions++;
    if (event.name === 'api_error' || event.name === 'pvp_api_error') apiErrors++;
    if (event.name === 'idle_ended') totalIdleMs += Number(event.properties?.idleDurationMs) || 0;
    if (event.name === 'first_input') { firstInputTotalMs += Number(event.properties?.timeToFirstInputMs) || 0; firstInputCount++; }
    const stage = event.properties?.stage; if (stage && (event.name === 'shift_check' || event.name === 'battle_turn')) { const row = byStage.get(stage) || { stage, starts: 0, completions: 0, interactions: 0, score: 0, duration: 0 }; row.interactions++; byStage.set(stage, row); }
  }
  const starts = eligible.length, completions = eligible.filter(run => run.status === 'completed').length, durationRuns = eligible.filter(run => run.status === 'completed');
  return { sessions: sessions.size, events: scoped.length, starts, completions, completionRate: starts ? completions / starts : 0, interactions,
    averageCompletionMs: durationRuns.length ? Math.round(durationRuns.reduce((sum, run) => sum + run.durationMs, 0) / durationRuns.length) : 0,
    byStage: [...byStage.values()].map(row => ({ stage: row.stage, starts: row.starts, completions: row.completions, completionRate: row.starts ? row.completions / row.starts : 0, interactions: row.interactions, averageCompletionMs: row.completions ? Math.round(row.duration / row.completions) : 0, averageScore: row.completions ? Math.round(row.score / row.completions) : 0 })),
    byLevel: [], byCohort: [...byCohort.values()].map(row => ({ cohort: row.cohort, sessions: row.sessions.size, starts: row.starts, completions: row.completions, completionRate: row.starts ? row.completions / row.starts : 0 })),
    returningPlayers: [...browserSessions.values()].filter(set => set.size > 1).length, tutorial: { starts: 0, completions: 0, completionRate: 0 },
    technical: { apiErrors, totalIdleMs, averageFirstInputMs: firstInputCount ? Math.round(firstInputTotalMs / firstInputCount) : 0, averagePvpTurnLatencyMs: 0, averagePvpWaitMs: 0, disconnects: 0, reconnects: 0 } };
}

const server = http.createServer(async (request, response) => {
  const requestOrigin = request.headers.origin || '';
  const origin = allowedOrigin && requestOrigin === allowedOrigin ? requestOrigin : '';
  if (request.method === 'OPTIONS') {
      response.writeHead(204, { ...(origin ? { 'access-control-allow-origin': origin } : {}), 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-vectoria-admin-token,x-vectoria-participant,x-vectoria-reconnect-token' }); return response.end();
  }
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  try {
    engine.expire();
    if (request.method === 'GET' && url.pathname === '/api/health') return send(response, 200, { ok: true, uptimeMs: Date.now() - startedAt, matches: Object.values(state.matches).filter(match => match.status === 'active').length, runs: state.runs.length, events: state.events.length });
    if (request.method === 'POST' && url.pathname === '/api/events') {
      const body = await readBody(request); allowRequest(request, body);
      if (!Array.isArray(body.events) || body.events.length > 100) throw Object.assign(new Error('events must contain at most 100 records.'), { status: 400 });
      const accepted = [], acceptedIds = [], duplicateIds = [];
      for (const rawEvent of body.events) {
        const event = validateEvent(rawEvent), serialized = JSON.stringify(event), prior = eventHashes.get(event.id);
        if (prior) {
          if (prior !== serialized) throw Object.assign(new Error(`Event ${event.id} conflicts with an earlier payload.`), { status: 409 });
          duplicateIds.push(event.id); continue;
        }
        accepted.push(event); acceptedIds.push(event.id); eventHashes.set(event.id, serialized);
      }
      state.events.push(...accepted);
      await persistNow();
      return send(response, 202, { accepted: accepted.length, acceptedIds, duplicateIds, rejectedIds: [] }, origin);
    }
    if (request.method === 'POST' && url.pathname === '/api/runs/solo') {
      const body = await readBody(request); allowRequest(request, body);
      const score = Math.max(0, Math.min(100_000, Math.round(Number(body.score) || 0)));
      const stage = String(body.stage || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 24);
      if (!['shift', 'battle'].includes(stage)) throw Object.assign(new Error('Unknown solo stage.'), { status: 400 });
      if (body.runId && state.runs.some(item => item.id === body.runId)) return send(response, 200, { accepted: true, duplicate: true, entry: state.runs.find(item => item.id === body.runId) }, origin);
      if (body.mode && body.mode !== 'solo') throw Object.assign(new Error('Solo route only accepts solo mode.'), { status: 400 });
      const run = { id: String(body.runId || `run_${crypto.randomUUID()}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100), mode: 'solo', competitionMode: String(body.competitionMode || 'solo').slice(0, 24), competition: 'casual', verified: false, browserId: String(body.browserId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'browser', tag: String(body.tag || 'ANON').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 14) || 'ANON', stage, score, durationMs: Math.max(0, Math.min(86_400_000, Math.round(Number(body.durationMs) || 0))), endedAt: Date.now() };
      state.runs.push(run); await persistNow(); return send(response, 201, { accepted: true, entry: run }, origin);
    }
    if (request.method === 'POST' && url.pathname === '/api/matches') { const body = await readBody(request); allowRequest(request, body); const result = engine.createMatch(body); await persistNow(); return send(response, 201, result, origin); }
    if (request.method === 'POST' && url.pathname === '/api/matches/join') { const body = await readBody(request); allowRequest(request, body); const result = engine.joinMatch(body); await persistNow(); return send(response, 200, result, origin); }
    const participantId = request.headers['x-vectoria-participant'];
    const reconnectToken = request.headers['x-vectoria-reconnect-token'];
    const match = url.pathname.match(/^\/api\/matches\/([^/]+)$/);
    if (match && request.method === 'GET') return send(response, 200, engine.viewMatch(match[1], participantId, reconnectToken), origin);
    const commands = url.pathname.match(/^\/api\/matches\/([^/]+)\/commands$/);
    if (commands && request.method === 'POST') { const body = await readBody(request); allowRequest(request, body); const result = engine.submitCommand(commands[1], { ...body, participantId, reconnectToken }); await persistNow(); return send(response, 200, result, origin); }
    const preview = url.pathname.match(/^\/api\/matches\/([^/]+)\/preview$/);
    if (preview && request.method === 'POST') { const body = await readBody(request); allowRequest(request, body); const result = engine.submitPreview(preview[1], { ...body, participantId, reconnectToken }); await persistNow(); return send(response, 200, result, origin); }
    if (request.method === 'GET' && url.pathname === '/api/leaderboards') { const mode = url.searchParams.get('mode') === 'solo' ? 'solo' : 'pvp'; return send(response, 200, { mode, entries: mode === 'solo' ? engine.soloLeaderboard() : engine.leaderboard() }, origin); }
    if (request.method === 'GET' && url.pathname === '/api/challenges') return send(response, 200, { questionSetId: challengeCatalogVersion, challenges: challengeCatalog }, origin);
    if (request.method === 'GET' && url.pathname === '/api/analytics') {
      if (!adminAuthorized(request, url)) return send(response, 401, { error: 'Analytics admin token required.' }, origin);
      return send(response, 200, runAwareAnalyticsSummary(state.events || [], { stage: url.searchParams.get('stage') || '', screen: url.searchParams.get('screen') || '', from: url.searchParams.get('from') || '', to: url.searchParams.get('to') || '' }), origin);
    }
    if (request.method === 'GET' && url.pathname === '/api/admin/export') {
      if (!adminAuthorized(request, url)) return send(response, 401, { error: 'Analytics admin token required.' }, origin);
      const consentedRuns = new Set((state.events || []).filter(event => event.name === 'run_started' && event.properties?.consent === true).map(event => event.runId).filter(Boolean));
      const rows = [['session_id','challenge_id','challenge_version','attempt_number','correctness','hints_used','response_time_ms','event_at','route','run_id','presentation_id','assessment_phase','event_id','game_version','error_type']];
      for (const event of state.events || []) {
        if (!consentedRuns.has(event.runId) || event.name !== 'shift_check') continue;
        const properties = event.properties || {};
        rows.push([event.sessionId || '', properties.level || '', properties.challengeVersion || '', properties.attempt || 1, properties.success == null ? '' : Boolean(properties.success), properties.hintsUsed || 0, properties.responseTimeMs || '', event.timestamp, properties.route || 'diagnostic', event.runId, properties.presentationId || '', properties.assessmentPhase || 'independent', event.id, 'vectoria', properties.errorType || '']);
      }
      const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
      response.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="gameplay_attempts.csv"', 'cache-control': 'no-store', ...(origin ? { 'access-control-allow-origin': origin, vary: 'origin' } : {}) });
      return response.end(csv);
    }
    return send(response, 404, { error: 'Not found.' }, origin);
  } catch (error) {
    return send(response, error.status || 500, { error: error.status ? error.message : 'Server error.' }, origin);
  }
});

server.listen(port, host, () => console.log(`Vectoria server listening on http://${host}:${port}`));
const cleanupTimer = setInterval(() => { engine.expire(); engine.prune(); persist(); }, 60_000);
cleanupTimer.unref?.();
