export const traceTools = {
  rope: { label: 'Rope', icon: '∿', profile: 'sine', colour: '#8ce8eb' },
  ladder: { label: 'Ladder', icon: '△', profile: 'triangle', colour: '#ffda92' },
  jetpack: { label: 'Jetpack', icon: '▔', profile: 'smooth-square', colour: '#b8a0f5' },
};

const guidedWave = { id: 'guided-wave', tool: 'any' };
const mixA = { id: 'mix-a', tool: 'any' };
const mixB = { id: 'mix-b', tool: 'any' };
const mixC = { id: 'mix-c', tool: 'any' };

export const traceLevels = [
  { id: 'trace-1', version: 10, difficulty: 'Tune one wave', showToolHint: false, instruction: 'Match three repeating hills.', startX: 35, finishX: 685, baseline: 225, obstacles: [guidedWave] },
  { id: 'trace-2', version: 11, difficulty: 'Combine two waves', showToolHint: false, uniqueTools: true, instruction: 'Superpose two full-width waves.', startX: 35, finishX: 685, baseline: 210, obstacles: [mixA, mixB] },
  { id: 'trace-3', version: 11, difficulty: 'Combine three waves', showToolHint: false, uniqueTools: true, instruction: 'Build a three-wave superposition.', startX: 35, finishX: 685, baseline: 210, obstacles: [mixA, mixB, mixC] },
];
