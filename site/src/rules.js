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

export function shiftMatch(challenge, kind, amount) {
  return kind === challenge.kind && Math.abs(clamp(amount, -100, 100) - challenge.amount) <= challenge.tolerance;
}

export function traceCheck(challenge, assignments) {
  for (const obstacle of challenge.obstacles) {
    const answer = assignments[obstacle.id];
    if (!answer) return { ok: false, obstacle, reason: 'missing' };
    if (answer.tool !== obstacle.tool) return { ok: false, obstacle, reason: 'tool' };
    if (answer.start < obstacle.start[0] || answer.start > obstacle.start[1]) return { ok: false, obstacle, reason: 'start' };
  }
  return { ok: true };
}

export function battleResult(challenge, degrees, strength) {
  const movement = polar(degrees, clamp(strength, 0, 4));
  const landing = add(movement, challenge.enemy, challenge.drift);
  return { movement, landing, hit: distance(landing, challenge.safe) <= challenge.radius };
}
