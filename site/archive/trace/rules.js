export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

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
    const localized = [answer.center, answer.width, answer.amplitude].every(Number.isFinite) && answer.width > 0 && answer.amplitude > 0;
    const periodic = [answer.frequency, answer.phase, answer.amplitude].every(Number.isFinite) && answer.frequency > 0 && answer.amplitude > 0;
    if (!localized && !periodic) return { ok: false, obstacle, index, reason: 'parameters' };
  }
  if (challenge.uniqueTools) {
    const tools = challenge.obstacles.map(obstacle => assignments[obstacle.id].tool);
    const duplicate = tools.findIndex((tool, index) => tools.indexOf(tool) !== index);
    if (duplicate >= 0) return { ok: false, obstacle: challenge.obstacles[duplicate], index: duplicate, reason: 'duplicate' };
  }
  return { ok: true };
}
