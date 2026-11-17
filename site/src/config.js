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
  rope: { label: 'Rope', icon: '〰', profile: 'sine', height: 55, span: 74, colour: '#8ce8eb' },
  ladder: { label: 'Ladder', icon: '▥', profile: 'triangle', height: 80, span: 100, colour: '#ffda92' },
  jetpack: { label: 'Jetpack', icon: '✦', profile: 'square', height: 120, span: 82, colour: '#b8a0f5' },
};

// TRACE keeps each item's height, profile, and span fixed. Dragging changes only the interval start.
// These remain authored game rules, not a physical simulation or a derivative test.
export const traceLevels = [
  {
    id: 'trace-1', version: 2, difficulty: 'One interval',
    obstacles: [
      { id: 'gap', label: 'The gap', tool: 'rope', span: 74, zone: [105, 235], start: [121, 154], end: [195, 228], x: 162, y: 247 },
    ],
  },
  {
    id: 'trace-2', version: 2, difficulty: 'Two intervals',
    obstacles: [
      { id: 'gap', label: 'The gap', tool: 'rope', span: 74, zone: [105, 235], start: [121, 154], end: [195, 228], x: 162, y: 247 },
      { id: 'hill', label: 'The hill', tool: 'ladder', span: 100, zone: [265, 435], start: [286, 316], end: [386, 416], x: 349, y: 197 },
    ],
  },
  {
    id: 'trace-3', version: 2, difficulty: 'Plan the route',
    obstacles: [
      { id: 'gap', label: 'The gap', tool: 'rope', span: 74, zone: [105, 235], start: [132, 144], end: [206, 218], x: 162, y: 247 },
      { id: 'hill', label: 'The hill', tool: 'ladder', span: 100, zone: [265, 435], start: [290, 309], end: [390, 409], x: 349, y: 197 },
      { id: 'cliff', label: 'The cliff', tool: 'jetpack', span: 82, zone: [465, 625], start: [480, 510], end: [562, 592], x: 548, y: 145 },
    ],
  },
];

export const battleLevels = [
  { id: 'battle-1', version: 2, difficulty: 'Result shown', enemy: { x: -1.5, y: .6 }, drift: { x: 0, y: 0 }, safe: { x: .5, y: 1.3 }, radius: .9, support: 'result' },
  { id: 'battle-2', version: 2, difficulty: 'Components only', enemy: { x: 1.3, y: -.8 }, drift: { x: -.5, y: .4 }, safe: { x: -.2, y: 1.1 }, radius: .8, support: 'components' },
  { id: 'battle-3', version: 2, difficulty: 'Memory and addition', enemy: { x: -1.2, y: -.5 }, drift: { x: .6, y: -.6 }, safe: { x: .8, y: .9 }, radius: .75, support: 'cues' },
];
