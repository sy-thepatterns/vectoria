// Pure rules: no DOM, rendering, or network access. Inputs are game-world units.
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const toRadians = degrees => degrees * Math.PI / 180;
export const add = (...vectors) => vectors.reduce((sum, vector) => ({ x: sum.x + vector.x, y: sum.y + vector.y }), { x: 0, y: 0 });
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const polar = (degrees, strength) => ({ x: Math.cos(toRadians(degrees)) * strength, y: Math.sin(toRadians(degrees)) * strength });

export function transform(kind, amount, point) {
  const t = clamp(amount, -100, 100) / 100;
  switch (kind) {
    case 'rotate': {
      const a = toRadians(t * 70);
      return { x: point.x * Math.cos(a) - point.y * Math.sin(a), y: point.x * Math.sin(a) + point.y * Math.cos(a) };
    }
    case 'stretch': return { x: point.x * (1 + .45 * t), y: point.y * (1 - .25 * t) };
    case 'shear': return { x: point.x + .65 * t * point.y, y: point.y };
    case 'move': return { x: point.x + 1.5 * t, y: point.y + .45 * t };
    default: throw new Error(`Unknown transformation: ${kind}`);
  }
}

export function applyOperations(operations, point) {
  return operations.reduce((result, operation) => transform(operation.kind, operation.amount, result), point);
}

export function shiftMatch(challenge, operations) {
  if (operations.length !== challenge.operations.length) return false;
  return operations.every((operation, index) => {
    const target = challenge.operations[index];
    return operation.kind === target.kind
      && Math.abs(clamp(operation.amount, -100, 100) - target.amount) <= challenge.tolerance;
  });
}

export function waveValue(profile, progress) {
  const t = clamp(progress, 0, 1);
  if (profile === 'sine') return t === 0 || t === 1 ? 0 : Math.sin(Math.PI * t);
  if (profile === 'triangle') return 1 - Math.abs(2 * t - 1);
  if (profile === 'square') return t > 0 && t < 1 ? 1 : 0;
  throw new Error(`Unknown wave profile: ${profile}`);
}

export function localizedPulseValue(profile, progress) {
  if (progress <= 0 || progress >= 1) return 0;
  const t = clamp(progress, 0, 1);
  if (profile === 'sine') return Math.sin(Math.PI * t);
  if (profile === 'triangle') return 1 - Math.abs(2 * t - 1);
  if (profile === 'smooth-square') {
    const edge = .2;
    const smoothstep = value => value * value * (3 - 2 * value);
    if (t < edge) return smoothstep(t / edge);
    if (t > 1 - edge) return smoothstep((1 - t) / edge);
    return 1;
  }
  throw new Error(`Unknown localized pulse profile: ${profile}`);
}

export function periodicWaveValue(profile, cycles) {
  const angle = 2 * Math.PI * cycles;
  if (profile === 'sine') return Math.sin(angle);
  if (profile === 'triangle') return 2 / Math.PI * Math.asin(Math.sin(angle));
  if (profile === 'smooth-square') return Math.tanh(4 * Math.sin(angle)) / Math.tanh(4);
  throw new Error(`Unknown periodic wave profile: ${profile}`);
}

export function pulseTraceCheck(challenge, assignments) {
  for (let index = 0; index < challenge.obstacles.length; index++) {
    const obstacle = challenge.obstacles[index], answer = assignments[obstacle.id];
    if (!answer) return { ok: false, obstacle, index, reason: 'missing' };
    if (obstacle.tool !== 'any' && answer.tool !== obstacle.tool) return { ok: false, obstacle, index, reason: 'tool' };
    const localized = [answer.center, answer.width, answer.amplitude].every(Number.isFinite)
      && answer.width > 0 && answer.amplitude > 0;
    const periodic = [answer.frequency, answer.phase, answer.amplitude].every(Number.isFinite)
      && answer.frequency > 0 && answer.amplitude > 0;
    if (!localized && !periodic) {
      return { ok: false, obstacle, index, reason: 'parameters' };
    }
  }
  if (challenge.uniqueTools) {
    const tools = challenge.obstacles.map(obstacle => assignments[obstacle.id].tool);
    const duplicate = tools.findIndex((tool, index) => tools.indexOf(tool) !== index);
    if (duplicate >= 0) return { ok: false, obstacle: challenge.obstacles[duplicate], index: duplicate, reason: 'duplicate' };
  }
  return { ok: true };
}

export function traceCheck(challenge, assignments) {
  for (const obstacle of challenge.obstacles) {
    const answer = assignments[obstacle.id];
    if (!answer) return { ok: false, obstacle, reason: 'missing' };
    if (answer.tool !== obstacle.tool) return { ok: false, obstacle, reason: 'tool' };
    if (!Number.isFinite(answer.start) || !Number.isFinite(answer.end) || answer.end <= answer.start) {
      return { ok: false, obstacle, reason: 'interval' };
    }
    if (answer.start < obstacle.start[0] || answer.start > obstacle.start[1]) return { ok: false, obstacle, reason: 'start' };
    if (answer.end < obstacle.end[0] || answer.end > obstacle.end[1]) return { ok: false, obstacle, reason: 'end' };
  }
  return { ok: true };
}

export function battleResult(challenge, degrees, strength) {
  const movement = polar(degrees, clamp(strength, 0, 4));
  const landing = add(movement, challenge.enemy, challenge.drift);
  return { movement, landing, hit: distance(landing, challenge.safe) <= challenge.radius };
}
