import http from 'node:http';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createPvpEngine } from './pvp.js';

function loadDotEnv() {
  try {
    const contents = fsSync.readFileSync(path.resolve('.env'), 'utf8');
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch { /* Environment variables may be supplied by the host instead. */ }
}
loadDotEnv();

const missingConfig = ['VECTORIA_ADMIN_TOKEN', 'VECTORIA_DATA_FILE'].filter(key => !String(process.env[key] || '').trim());
if (missingConfig.length) {
  console.error(`Vectoria API will not start. Configure ${missingConfig.join(' and ')} first.`);
  console.error('Copy .env.example to .env, fill both values, or provide them in the hosting environment.');
  process.exit(1);
}

const port = Number(process.env.PORT || 8787);
const dataFile = path.resolve(process.env.VECTORIA_DATA_FILE || './data/vectoria.json');
const allowedOrigin = process.env.VECTORIA_ALLOWED_ORIGIN || '';

async function loadState() {
  try { return JSON.parse(await fs.readFile(dataFile, 'utf8')); }
  catch { return { matches: {}, runs: [], events: [] }; }
}

const state = await loadState();
const relevantEvents = new Set(['session_started','page_viewed','run_started','run_ended','stage_started','stage_completed','stage_abandoned','first_input','idle_started','idle_ended','page_hidden','api_error','shift_reset','shift_check','shift_level_completed','shift_hint_used','battle_turn','battle_tutorial_completed','battle_run_started','battle_encounter_completed','battle_run_ended','battle_hint_used','pvp_opened','pvp_match_created','pvp_match_joined','pvp_match_started','pvp_turn_locked','pvp_turn_resolved','pvp_match_finished','pvp_disconnected','pvp_reconnected','pvp_api_error']);
state.events = (state.events || []).filter(event => relevantEvents.has(event?.name));
const engine = createPvpEngine(state);
const seenEventIds = new Set((state.events || []).map(event => event.id).filter(Boolean));
const startedAt = Date.now();
const rateBuckets = new Map();
const adminToken = String(process.env.VECTORIA_ADMIN_TOKEN || '').trim();
let saveTimer;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    await fs.mkdir(path.dirname(dataFile), { recursive: true });
    const temporary = `${dataFile}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(state));
    await fs.rename(temporary, dataFile);
  }, 50);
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
  if (bucket.count > 90) throw Object.assign(new Error('Too many requests. Please wait a moment.'), { status: 429 });
}

function adminAuthorized(request, url) {
  if (!adminToken) return false;
  return request.headers['x-vectoria-admin-token'] === adminToken || url.searchParams.get('token') === adminToken;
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

const server = http.createServer(async (request, response) => {
  const requestOrigin = request.headers.origin || '';
  const origin = allowedOrigin && requestOrigin === allowedOrigin ? requestOrigin : '';
  if (request.method === 'OPTIONS') {
    response.writeHead(204, { ...(origin ? { 'access-control-allow-origin': origin } : {}), 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' }); return response.end();
  }
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  try {
    engine.expire();
    if (request.method === 'GET' && url.pathname === '/api/health') return send(response, 200, { ok: true, uptimeMs: Date.now() - startedAt, matches: Object.values(state.matches).filter(match => match.status === 'active').length, runs: state.runs.length, events: state.events.length });
    if (request.method === 'POST' && url.pathname === '/api/events') {
      const body = await readBody(request); allowRequest(request, body); const events = Array.isArray(body.events) ? body.events.slice(0, 100) : [];
      const accepted = events.filter(event => event?.app === 'vectoria' && typeof event.name === 'string' && (!event.id || !seenEventIds.has(event.id)));
      accepted.forEach(event => event.id && seenEventIds.add(event.id)); state.events.push(...accepted);
      state.events = state.events.slice(-20_000); persist(); return send(response, 202, { accepted: accepted.length }, origin);
    }
    if (request.method === 'POST' && url.pathname === '/api/runs/solo') {
      const body = await readBody(request); allowRequest(request, body);
      const score = Math.max(0, Math.min(100_000, Math.round(Number(body.score) || 0)));
      const stage = String(body.stage || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 24);
      if (!['shift', 'battle'].includes(stage)) throw Object.assign(new Error('Unknown solo stage.'), { status: 400 });
      const run = { id: `run_${crypto.randomUUID()}`, mode: 'solo', browserId: String(body.browserId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'browser', tag: String(body.tag || 'ANON').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 14) || 'ANON', stage, score, durationMs: Math.max(0, Math.min(86_400_000, Math.round(Number(body.durationMs) || 0))), endedAt: Date.now() };
      state.runs.push(run); state.runs = state.runs.slice(-10_000); persist(); return send(response, 201, { accepted: true, entry: run }, origin);
    }
    if (request.method === 'POST' && url.pathname === '/api/matches') { const body = await readBody(request); allowRequest(request, body); const result = engine.createMatch(body); persist(); return send(response, 201, result, origin); }
    if (request.method === 'POST' && url.pathname === '/api/matches/join') { const body = await readBody(request); allowRequest(request, body); const result = engine.joinMatch(body); persist(); return send(response, 200, result, origin); }
    const match = url.pathname.match(/^\/api\/matches\/([^/]+)$/);
    if (match && request.method === 'GET') return send(response, 200, engine.viewMatch(match[1], url.searchParams.get('participantId'), url.searchParams.get('reconnectToken')), origin);
    const commands = url.pathname.match(/^\/api\/matches\/([^/]+)\/commands$/);
    if (commands && request.method === 'POST') { const body = await readBody(request); allowRequest(request, body); const result = engine.submitCommand(commands[1], body); persist(); return send(response, 200, result, origin); }
    if (request.method === 'GET' && url.pathname === '/api/leaderboards') { const mode = url.searchParams.get('mode') === 'solo' ? 'solo' : 'pvp'; return send(response, 200, { mode, entries: mode === 'solo' ? engine.soloLeaderboard() : engine.leaderboard() }, origin); }
    if (request.method === 'GET' && url.pathname === '/api/analytics') {
      if (!adminAuthorized(request, url)) return send(response, 401, { error: 'Analytics admin token required.' }, origin);
      return send(response, 200, analyticsSummary(state.events || [], { stage: url.searchParams.get('stage') || '', screen: url.searchParams.get('screen') || '', from: url.searchParams.get('from') || '', to: url.searchParams.get('to') || '' }), origin);
    }
    return send(response, 404, { error: 'Not found.' }, origin);
  } catch (error) {
    return send(response, error.status || 500, { error: error.status ? error.message : 'Server error.' }, origin);
  }
});

server.listen(port, '127.0.0.1', () => console.log(`Vectoria server listening on http://127.0.0.1:${port}`));
const cleanupTimer = setInterval(() => { engine.expire(); engine.prune(); persist(); }, 60_000);
cleanupTimer.unref?.();
