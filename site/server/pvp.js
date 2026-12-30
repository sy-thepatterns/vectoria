import crypto from 'node:crypto';

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));
const wrap = degrees => ((degrees % 360) + 360) % 360;
const polar = (degrees, magnitude) => ({ x: Math.cos(degrees * Math.PI / 180) * magnitude, y: Math.sin(degrees * Math.PI / 180) * magnitude });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const bound = point => ({ x: clamp(point.x, .7, 11.3), y: clamp(point.y, .7, 7.3) });

function pointToSegmentDistance(point, start, end) {
  const dx = end.x - start.x, dy = end.y - start.y;
  const length = dx * dx + dy * dy;
  const t = length ? clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / length, 0, 1) : 0;
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

const id = prefix => `${prefix}_${crypto.randomUUID()}`;
const secret = () => crypto.randomBytes(24).toString('base64url');
const RESERVED_TAGS = new Set(['ADMIN', 'SYSTEM', 'MODERATOR', 'VECTORIA', 'ANON']);
const cleanTag = value => {
  const tag = String(value || 'ANON').normalize('NFKD').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 14) || 'ANON';
  return RESERVED_TAGS.has(tag) && tag !== 'ANON' ? 'BLOB' : tag;
};
const cleanBrowserId = value => String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || id('browser');

function inviteCode(random = Math.random) {
  return Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join('');
}

function player({ browserId, tag, position, heading }) {
  return { id: id('participant'), secret: secret(), browserId: cleanBrowserId(browserId), tag: cleanTag(tag), hp: 100, score: 0, position, heading, movementIntent: { steer: 0, thrust: 1.5 }, command: null };
}

function publicPlayer(item) {
  return { id: item.id, tag: item.tag, hp: item.hp, score: item.score, position: item.position, heading: item.heading, movementIntent: item.movementIntent };
}

export function createPvpEngine(state = {}, options = {}) {
  state.matches ||= {};
  state.runs ||= [];
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const retentionMs = options.retentionMs ?? 365 * 24 * 60 * 60_000;

  function uniqueCode() {
    let code;
    do code = inviteCode(random); while (Object.values(state.matches).some(match => match.code === code && match.status !== 'expired'));
    return code;
  }

  function createMatch(input) {
    const host = player({ browserId: input.browserId, tag: input.tag, position: { x: 2.2, y: 4 }, heading: 0 });
    const match = { id: id('match'), code: uniqueCode(), status: 'lobby', createdAt: now(), updatedAt: now(), startedAt: null, finishedAt: null, turn: 1, players: [host], history: [] };
    state.matches[match.id] = match;
    return { matchId: match.id, code: match.code, participantId: host.id, reconnectToken: host.secret };
  }

  function joinMatch(input) {
    const code = String(input.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const match = Object.values(state.matches).find(item => item.code === code && item.status === 'lobby');
    if (!match) throw Object.assign(new Error('Invite code not found or no longer open.'), { status: 404 });
    const guest = player({ browserId: input.browserId, tag: input.tag, position: { x: 9.8, y: 4 }, heading: 180 });
    match.players.push(guest); match.status = 'active'; match.startedAt = now(); match.updatedAt = now();
    return { matchId: match.id, code: match.code, participantId: guest.id, reconnectToken: guest.secret };
  }

  function authenticate(matchId, participantId, reconnectToken) {
    const match = state.matches[matchId];
    if (!match) throw Object.assign(new Error('Battle not found.'), { status: 404 });
    const participant = match.players.find(item => item.id === participantId && item.secret === reconnectToken);
    if (!participant) throw Object.assign(new Error('Battle access expired.'), { status: 403 });
    return { match, participant };
  }

  function viewMatch(matchId, participantId, reconnectToken) {
    const { match, participant } = authenticate(matchId, participantId, reconnectToken);
    const opponent = match.players.find(item => item.id !== participant.id);
    return {
      id: match.id, code: match.code, status: match.status, turn: match.turn,
      you: publicPlayer(participant), opponent: opponent ? publicPlayer(opponent) : null,
      youLocked: Boolean(participant.command), opponentLocked: Boolean(opponent?.command),
      lastTurn: match.history.at(-1) || null, winnerId: match.winnerId || null, result: match.result || null,
      createdAt: match.createdAt, startedAt: match.startedAt, finishedAt: match.finishedAt,
    };
  }

  function normalizeCommand(command = {}) {
    return { steer: clamp(command.steer, -70, 70), thrust: clamp(command.thrust, 0, 2.6), bearing: wrap(clamp(command.bearing, -720, 720)) };
  }

  function normalizeMovementIntent(command = {}) {
    return { steer: clamp(command.steer, -70, 70), thrust: clamp(command.thrust, 0, 2.6) };
  }

  function submitPreview(matchId, input) {
    const { match, participant } = authenticate(matchId, input.participantId, input.reconnectToken);
    if (match.status !== 'active') throw Object.assign(new Error('This battle is not accepting commands.'), { status: 409 });
    if (participant.command) throw Object.assign(new Error('Your command is already locked.'), { status: 409 });
    participant.movementIntent = normalizeMovementIntent(input.intent);
    match.updatedAt = now();
    return viewMatch(match.id, participant.id, participant.secret);
  }

  function resolve(match) {
    const [a, b] = match.players;
    const next = match.players.map(item => {
      const movement = polar(item.heading + item.command.steer / 2, item.command.thrust);
      return { position: bound(add(item.position, movement)), heading: wrap(item.heading + item.command.steer), movement };
    });
    const shots = match.players.map((item, index) => ({ start: next[index].position, end: add(next[index].position, polar(item.command.bearing, 7.5)) }));
    const hits = [pointToSegmentDistance(next[1].position, shots[0].start, shots[0].end) <= .58, pointToSegmentDistance(next[0].position, shots[1].start, shots[1].end) <= .58];
    match.players.forEach((item, index) => { item.position = next[index].position; item.heading = next[index].heading; if (hits[index]) item.score += 100; });
    if (hits[0]) b.hp = Math.max(0, b.hp - 25);
    if (hits[1]) a.hp = Math.max(0, a.hp - 25);
    const summary = { turn: match.turn, players: match.players.map((item, index) => ({ id: item.id, from: shots[index].start, to: shots[index].end, movement: next[index].movement, hit: hits[index], hp: item.hp })) };
    match.history.push(summary); match.history = match.history.slice(-20); match.updatedAt = now();
    match.players.forEach(item => { item.command = null; });
    if (a.hp <= 0 || b.hp <= 0) finish(match, a.hp <= 0 && b.hp <= 0 ? null : a.hp > 0 ? a.id : b.id);
    else match.turn += 1;
  }

  function finish(match, winnerId) {
    match.status = 'finished'; match.finishedAt = now(); match.updatedAt = now(); match.winnerId = winnerId; match.result = winnerId ? 'win' : 'draw';
    if (winnerId) match.players.find(item => item.id === winnerId).score += 250;
    for (const item of match.players) state.runs.push({
      id: id('run'), mode: 'pvp', matchId: match.id, participantId: item.id, browserId: item.browserId, tag: item.tag,
      result: winnerId ? item.id === winnerId ? 'win' : 'loss' : 'draw', score: item.score, turns: match.turn,
      startedAt: match.startedAt, endedAt: match.finishedAt, durationMs: match.finishedAt - match.startedAt,
    });
    state.runs = state.runs.slice(-5000);
  }

  function submitCommand(matchId, input) {
    const { match, participant } = authenticate(matchId, input.participantId, input.reconnectToken);
    if (match.status !== 'active') throw Object.assign(new Error('This battle is not accepting commands.'), { status: 409 });
    if (Number(input.turn) !== match.turn) throw Object.assign(new Error('That command belongs to another turn.'), { status: 409 });
    if (participant.command) throw Object.assign(new Error('Your command is already locked.'), { status: 409 });
    participant.command = normalizeCommand(input.command); participant.movementIntent = { steer: participant.command.steer, thrust: participant.command.thrust }; match.updatedAt = now();
    if (match.players.length === 2 && match.players.every(item => item.command)) resolve(match);
    return viewMatch(match.id, participant.id, participant.secret);
  }

  function leaderboard() {
    const players = new Map();
    for (const run of state.runs.filter(item => item.mode === 'pvp')) {
      const item = players.get(run.browserId) || { browserId: run.browserId, tag: run.tag, wins: 0, matches: 0, totalScore: 0, bestScore: 0, lastPlayedAt: 0 };
      item.tag = run.tag; item.matches++; item.wins += run.result === 'win' ? 1 : 0; item.totalScore += run.score; item.bestScore = Math.max(item.bestScore, run.score); item.lastPlayedAt = Math.max(item.lastPlayedAt, run.endedAt);
      players.set(run.browserId, item);
    }
    return [...players.values()].sort((a, b) => b.wins - a.wins || b.totalScore - a.totalScore || b.lastPlayedAt - a.lastPlayedAt).slice(0, 50)
      .map(({ browserId, ...item }, index) => ({ rank: index + 1, ...item }));
  }

  function soloLeaderboard(limit = 50) {
    return [...state.runs].filter(item => item.mode === 'solo').sort((a, b) => b.score - a.score || b.endedAt - a.endedAt)
      .slice(0, limit).map((item, index) => ({ rank: index + 1, id: item.id, tag: item.tag, stage: item.stage, score: item.score, durationMs: item.durationMs, createdAt: item.endedAt }));
  }

  function expire() {
    const time = now();
    for (const match of Object.values(state.matches)) {
      const limit = match.status === 'lobby' ? 10 * 60_000 : match.status === 'active' ? 30 * 60_000 : 2 * 60 * 60_000;
      if (time - match.updatedAt > limit && match.status !== 'expired') { match.status = 'expired'; match.updatedAt = time; }
    }
  }

  function prune() {
    const cutoff = now() - 24 * 60 * 60_000;
    for (const [matchId, match] of Object.entries(state.matches)) {
      if (match.status === 'expired' && match.updatedAt < cutoff) delete state.matches[matchId];
    }
    const recordsCutoff = now() - retentionMs;
    state.events = (state.events || []).filter(event => !event.timestamp || Date.parse(event.timestamp) >= recordsCutoff);
    state.runs = state.runs.filter(run => !run.endedAt || run.endedAt >= recordsCutoff);
  }

  return { state, createMatch, joinMatch, viewMatch, submitCommand, submitPreview, leaderboard, soloLeaderboard, expire, prune };
}
