// Schools can edit challenge content here without changing rendering or scoring code.
// All targets are generated from reachable settings. Keep a new id/version for rule changes.
export const stages = [
  { id: 'shift', title: 'SHIFT', subtitle: 'Change the whole world until the gold outline and the land agree.' },
  { id: 'trace', title: 'TRACE', subtitle: 'Equip the blob for each part of the terrain, then time the movement.' },
  { id: 'battle', title: 'BATTLE', subtitle: 'Counter an incoming push and land in the safe zone.' },
];

export const shiftLevels = [
  { id: 'shift-1', version: 1, kind: 'rotate', amount: 55, tolerance: 12, revealKind: true },
  { id: 'shift-2', version: 1, kind: 'shear', amount: -60, tolerance: 8, revealKind: false },
  { id: 'shift-3', version: 1, kind: 'stretch', amount: 68, tolerance: 5, revealKind: false },
];

export const traceTools = {
  rope: { label: 'Rope', icon: '〰', profile: 'arc', height: 55 },
  ladder: { label: 'Ladder', icon: '▥', profile: 'ramp', height: 80 },
  jetpack: { label: 'Jetpack', icon: '✦', profile: 'pulse', height: 120 },
};

// These are authored game rules, not a physical simulation or a derivative test.
export const traceLevels = [
  { id: 'trace-1', version: 1, obstacles: [
    { id: 'gap', label: 'The gap', tool: 'rope', start: [8, 36], x: 162, y: 195 },
    { id: 'hill', label: 'The hill', tool: 'ladder', start: [0, 30], x: 349, y: 165 },
    { id: 'cliff', label: 'The cliff', tool: 'jetpack', start: [30, 67], x: 548, y: 123 },
  ] },
  { id: 'trace-2', version: 1, obstacles: [
    { id: 'gap', label: 'The gap', tool: 'rope', start: [15, 30], x: 162, y: 195 },
    { id: 'hill', label: 'The hill', tool: 'ladder', start: [5, 23], x: 349, y: 165 },
    { id: 'cliff', label: 'The cliff', tool: 'jetpack', start: [37, 59], x: 548, y: 123 },
  ] },
];

export const battleLevels = [
  { id: 'battle-1', version: 1, enemy: { x: -1.5, y: .6 }, drift: { x: 0, y: 0 }, safe: { x: .5, y: 1.3 }, radius: .9, support: 'result' },
  { id: 'battle-2', version: 1, enemy: { x: 1.3, y: -.8 }, drift: { x: -.5, y: .4 }, safe: { x: -.2, y: 1.1 }, radius: .8, support: 'components' },
  { id: 'battle-3', version: 1, enemy: { x: -1.2, y: -.5 }, drift: { x: .6, y: -.6 }, safe: { x: .8, y: .9 }, radius: .75, support: 'cues' },
];
