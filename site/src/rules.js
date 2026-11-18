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

// Screen-space y for one mathematical path piece. Sine and triangle sit on the
// straight chord between their endpoints; square uses one genuinely flat plateau.
export function profilePathY(profile, progress, startY, endY, height) {
  const t = clamp(progress, 0, 1);
  if (profile === 'square') {
    if (t === 0) return startY;
    if (t === 1) return endY;
    return Math.min(startY, endY) - height;
  }
  const chord = startY + (endY - startY) * t;
  return chord - height * waveValue(profile, t);
}

export function connectedPathY(profile, progress, startY, endY, height) {
  const t = clamp(progress, 0, 1);
  const chord = startY + (endY - startY) * t;
  if (profile === 'linear') return chord;
  if (profile === 'arc') return chord - height * Math.sin(Math.PI * t);
  if (profile === 'lift') {
    const smoothstep = value => value * value * (3 - 2 * value);
    const lift = t < .25 ? smoothstep(t / .25) : t > .75 ? smoothstep((1 - t) / .25) : 1;
    return chord - height * lift;
  }
  throw new Error(`Unknown connected profile: ${profile}`);
}

export function connectedTraceCheck(challenge, assignments) {
  for (let index = 0; index < challenge.obstacles.length; index++) {
    const obstacle = challenge.obstacles[index], answer = assignments[obstacle.id];
    if (!answer) return { ok: false, obstacle, index, reason: 'missing' };
    const tool = typeof answer === 'string' ? answer : answer.tool;
    if (tool !== obstacle.tool) return { ok: false, obstacle, index, reason: 'tool' };
  }
  return { ok: true };
}

export function traceCheck(challenge, assignments) {
  for (const obstacle of challenge.obstacles) {
    const answer = assignments[obstacle.id];
    const [climb, clearGround] = obstacle.clearance;
    if (!answer) return { ok: false, obstacle, reason: 'missing', collisionX: climb };
    if (!Number.isFinite(answer.start) || !Number.isFinite(answer.end) || answer.end <= answer.start) {
      return { ok: false, obstacle, reason: 'interval', collisionX: climb };
    }
    if (answer.start < obstacle.bounds[0] || answer.end > obstacle.bounds[1]) {
      return { ok: false, obstacle, reason: 'bounds', collisionX: clamp(answer.start, obstacle.bounds[0], obstacle.bounds[1]) };
    }
    if (answer.start > climb) {
      return { ok: false, obstacle, reason: 'late-start', collisionX: climb };
    }
    if (answer.end < clearGround) {
      return { ok: false, obstacle, reason: 'early-end', collisionX: answer.end };
    }
    if (answer.tool !== obstacle.tool) {
      return { ok: false, obstacle, reason: 'tool', collisionX: climb };
    }
  }
  return { ok: true };
}

export function battleResult(challenge, degrees, strength) {
  const movement = polar(degrees, clamp(strength, 0, 4));
  const landing = add(movement, challenge.enemy, challenge.drift);
  return { movement, landing, hit: distance(landing, challenge.safe) <= challenge.radius };
}
