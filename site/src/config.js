// Schools can edit challenge content here without changing rendering or scoring code.
// All targets are generated from reachable settings. Keep a new id/version for rule changes.
export const stages = [
  { id: 'shift', title: 'SHIFT', subtitle: 'Repair the Crooked Map so the blob can reach its first stop.' },
  { id: 'battle', title: 'BATTLE', subtitle: 'Oh no! Our blob is in trouble!' },
];

export const shiftLevels = [
  {
    id: 'shift-1', version: 3, difficulty: 'Guided', revealKind: true, tolerance: 20,
    operations: [{ kind: 'rotate', amount: 55 }],
  },
  {
    id: 'shift-2', version: 3, difficulty: 'Recognition', revealKind: false, tolerance: 20,
    operations: [{ kind: 'shear', amount: -60 }],
  },
  {
    id: 'shift-3', version: 4, difficulty: 'Two-step build', revealKind: true, tolerance: 22,
    operations: [{ kind: 'rotate', amount: 40 }, { kind: 'move', amount: 50 }],
  },
];

export const battleLevels = [
  {
    id: 'battle-tutorial', version: 6, name: 'BLOB', difficulty: 'Guided vector duel', hp: 60,
    colour: '#ff9585', damage: 14, tutorial: true,
    moves: [{ x: 0, y: 1 }, { x: -.5, y: -.6 }],
  },
  {
    id: 'battle-scout', version: 5, name: 'SCOUT BLOB', difficulty: 'Open sandbox', hp: 58,
    colour: '#ffb36b', damage: 18,
    moves: [{ x: -.8, y: .8 }, { x: .7, y: 1 }, { x: .9, y: -.75 }, { x: -.65, y: -1 }],
  },
  {
    id: 'battle-weaver', version: 5, name: 'WEAVER BLOB', difficulty: 'Open sandbox', hp: 72,
    colour: '#c7a2ff', damage: 21,
    moves: [{ x: -1, y: -.85 }, { x: .75, y: -1.1 }, { x: .9, y: .9 }, { x: -.8, y: 1.05 }],
  },
];
