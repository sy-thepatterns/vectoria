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
  rope: { label: 'Rope', icon: '⌒', profile: 'arc', height: 35, colour: '#8ce8eb' },
  ladder: { label: 'Ladder', icon: '╱', profile: 'linear', height: 0, colour: '#ffda92' },
  jetpack: { label: 'Jetpack', icon: '⌁', profile: 'lift', height: 55, colour: '#b8a0f5' },
};

// Each socket selects the rule between two shared nodes. Moving an interior node
// changes both neighbouring pieces, so the finished piecewise route stays continuous.
const piecewiseJourney = [
  { id: 'small', order: 1, label: 'section 1', tool: 'rope', socket: [135, 210], clearance: [75, 195], bounds: [35, 250], defaultInterval: [55, 220], zone: [35, 205] },
  { id: 'high', order: 2, label: 'section 2', tool: 'ladder', socket: [345, 140], clearance: [225, 455], bounds: [175, 500], defaultInterval: [205, 475], zone: [205, 460] },
  { id: 'cliff', order: 3, label: 'section 3', tool: 'jetpack', socket: [525, 92], clearance: [475, 595], bounds: [420, 685], defaultInterval: [450, 625], zone: [460, 685] },
];

export const traceLevels = [
  {
    id: 'trace-1', version: 6, difficulty: 'Place the pieces', showToolHint: true,
    obstacles: piecewiseJourney,
  },
  {
    id: 'trace-2', version: 6, difficulty: 'Move the joins', showToolHint: true,
    obstacles: piecewiseJourney,
  },
  {
    id: 'trace-3', version: 6, difficulty: 'Build without hints', showToolHint: false,
    obstacles: piecewiseJourney,
  },
];
export const battleLevels = [
  { id: 'battle-1', version: 2, difficulty: 'Result shown', enemy: { x: -1.5, y: .6 }, drift: { x: 0, y: 0 }, safe: { x: .5, y: 1.3 }, radius: .9, support: 'result' },
  { id: 'battle-2', version: 2, difficulty: 'Components only', enemy: { x: 1.3, y: -.8 }, drift: { x: -.5, y: .4 }, safe: { x: -.2, y: 1.1 }, radius: .8, support: 'components' },
  { id: 'battle-3', version: 2, difficulty: 'Memory and addition', enemy: { x: -1.2, y: -.5 }, drift: { x: .6, y: -.6 }, safe: { x: .8, y: .9 }, radius: .75, support: 'cues' },
];
