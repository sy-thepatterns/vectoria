// Schools can edit challenge content here without changing rendering or scoring code.
// All targets are generated from reachable settings. Keep a new id/version for rule changes.
export const stages = [
  { id: 'shift', title: 'SHIFT', subtitle: 'Change the whole world until the gold outline and the land agree.' },
  { id: 'trace', title: 'TRACE', subtitle: 'Equip the blob for each part of the terrain, then time the movement.' },
  { id: 'battle', title: 'BATTLE', subtitle: 'Counter an incoming push and land in the safe zone.' },
];

export const shiftLevels = [
  {
    id: 'shift-1', version: 2, difficulty: 'Guided', revealKind: true, tolerance: 12,
    operations: [{ kind: 'rotate', amount: 55 }],
  },
  {
    id: 'shift-2', version: 2, difficulty: 'Recognition', revealKind: false, tolerance: 9,
    operations: [{ kind: 'shear', amount: -60 }],
  },
  {
    id: 'shift-3', version: 2, difficulty: 'Composition', revealKind: false, tolerance: 10,
    operations: [{ kind: 'stretch', amount: 62 }, { kind: 'move', amount: -45 }],
  },
];

export const traceTools = {
  rope: { label: 'Rope', icon: '∿', profile: 'sine', colour: '#8ce8eb' },
  ladder: { label: 'Ladder', icon: '△', profile: 'triangle', colour: '#ffda92' },
  jetpack: { label: 'Jetpack', icon: '▔', profile: 'smooth-square', colour: '#b8a0f5' },
};

const smallWave = { id: 'small', tool: 'rope', socket: [135, 210], bounds: [35, 250] };
const highTriangle = { id: 'high-triangle', tool: 'ladder', socket: [315, 150], bounds: [175, 500] };
const highSine = { id: 'high-sine', tool: 'rope', socket: [395, 150], bounds: [175, 500] };
const cliffWave = { id: 'cliff', tool: 'jetpack', socket: [525, 92], bounds: [420, 685] };

// Levels isolate the idea before asking for a complete journey: tune one
// pulse, see two pulses add, then build a four-pulse superposition.
export const traceLevels = [
  {
    id: 'trace-1', version: 8, difficulty: 'Tune one wave', showToolHint: true,
    instruction: 'Tune one wave.', startX: 35, finishX: 205,
    obstacles: [smallWave],
    collisionZones: [{ clearance: [75, 195], pulses: [0] }],
  },
  {
    id: 'trace-2', version: 8, difficulty: 'Combine two waves', showToolHint: true,
    instruction: 'Combine two waves.', startX: 205, finishX: 460,
    obstacles: [highTriangle, highSine],
    collisionZones: [{ clearance: [225, 455], pulses: [0, 1] }],
  },
  {
    id: 'trace-3', version: 8, difficulty: 'Combine four waves', showToolHint: false,
    instruction: 'Build the four-wave journey.', startX: 35, finishX: 685,
    obstacles: [smallWave, highTriangle, highSine, cliffWave],
    collisionZones: [
      { clearance: [75, 195], pulses: [0] },
      { clearance: [225, 455], pulses: [1, 2] },
      { clearance: [475, 595], pulses: [3] },
    ],
  },
];

export const battleLevels = [
  { id: 'battle-1', version: 2, difficulty: 'Result shown', enemy: { x: -1.5, y: .6 }, drift: { x: 0, y: 0 }, safe: { x: .5, y: 1.3 }, radius: .9, support: 'result' },
  { id: 'battle-2', version: 2, difficulty: 'Components only', enemy: { x: 1.3, y: -.8 }, drift: { x: -.5, y: .4 }, safe: { x: -.2, y: 1.1 }, radius: .8, support: 'components' },
  { id: 'battle-3', version: 2, difficulty: 'Memory and addition', enemy: { x: -1.2, y: -.5 }, drift: { x: .6, y: -.6 }, safe: { x: .8, y: .9 }, radius: .75, support: 'cues' },
];
