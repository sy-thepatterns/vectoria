// Pure rules: no DOM, rendering, or network access. Inputs are game-world units.
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const toRadians = degrees => degrees * Math.PI / 180;
export const add = (...vectors) => vectors.reduce((sum, vector) => ({ x: sum.x + vector.x, y: sum.y + vector.y }), { x: 0, y: 0 });
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const polar = (degrees, strength) => ({ x: Math.cos(toRadians(degrees)) * strength, y: Math.sin(toRadians(degrees)) * strength });
export const BATTLE_BOUNDS = Object.freeze({ minX: .7, maxX: 11.3, minY: .7, maxY: 7.3 });
export const boundPoint = (point, bounds = BATTLE_BOUNDS) => ({ x: clamp(point.x, bounds.minX, bounds.maxX), y: clamp(point.y, bounds.minY, bounds.maxY) });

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

export function battleResult(challenge, degrees, strength) {
  const movement = polar(degrees, clamp(strength, 0, 4));
  const landing = add(movement, challenge.enemy, challenge.drift);
  return { movement, landing, hit: distance(landing, challenge.safe) <= challenge.radius };
}

export function pointToSegmentDistance(point, start, end) {
  const dx = end.x - start.x, dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return distance(point, start);
  const t = clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1);
  return distance(point, { x: start.x + t * dx, y: start.y + t * dy });
}

// A BATTLE turn resolves both movements and both projectiles together. The
// enemy fires at the player's starting position, so moving off that line is
// the dodge. The player must aim at the enemy's destination, not its origin.
export function resolveBattleTurn({ player, enemy, playerMove, playerShot, enemyMove, hitRadius = .58, bounds = null }) {
  const playerNext = bounds ? boundPoint(add(player, playerMove), bounds) : add(player, playerMove);
  const enemyNext = bounds ? boundPoint(add(enemy, enemyMove), bounds) : add(enemy, enemyMove);
  const playerShotEnd = add(playerNext, playerShot);
  const enemyShotEnd = { ...player };
  return {
    playerNext,
    enemyNext,
    playerShotEnd,
    enemyShotEnd,
    playerHit: pointToSegmentDistance(enemyNext, playerNext, playerShotEnd) <= hitRadius,
    enemyHit: pointToSegmentDistance(playerNext, enemyNext, enemyShotEnd) <= hitRadius,
  };
}

export const bearingBetween = (from, to) => Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;

// Continuous command model used by the BATTLE test range. Movement resolves
// first, then the fast player shell is fired from the planned end position.
export function resolveVectorCommand({ player, enemy, playerMove, enemyMove, bearing, range = 7.5, hitRadius = .55, bounds = null }) {
  const playerNext = bounds ? boundPoint(add(player, playerMove), bounds) : add(player, playerMove);
  const enemyNext = bounds ? boundPoint(add(enemy, enemyMove), bounds) : add(enemy, enemyMove);
  const playerShotEnd = add(playerNext, polar(bearing, range));
  return {
    playerNext,
    enemyNext,
    playerShotEnd,
    playerHit: pointToSegmentDistance(enemyNext, playerNext, playerShotEnd) <= hitRadius,
  };
}
