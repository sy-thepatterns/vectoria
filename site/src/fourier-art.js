// Runtime Fourier illustration for Vectoria.
// Artwork is stored as small point/colour records, never exported SVG markup.
export const TAU = Math.PI * 2;

export function resample(points, count = 64, closed = true) {
  const source = points.map(([x, y]) => ({ x, y }));
  const chain = closed ? [...source, source[0]] : source;
  const distance = [0];
  for (let i = 1; i < chain.length; i++) {
    distance.push(distance.at(-1) + Math.hypot(chain[i].x - chain[i - 1].x, chain[i].y - chain[i - 1].y));
  }
  const total = distance.at(-1) || 1;
  let cursor = 1;
  return Array.from({ length: count }, (_, index) => {
    const at = total * index / (closed ? count : count - 1);
    while (cursor < distance.length - 1 && distance[cursor] < at) cursor++;
    const mix = (at - distance[cursor - 1]) / (distance[cursor] - distance[cursor - 1] || 1);
    return {
      x: chain[cursor - 1].x + (chain[cursor].x - chain[cursor - 1].x) * mix,
      y: chain[cursor - 1].y + (chain[cursor].y - chain[cursor - 1].y) * mix
    };
  });
}

export function transform(points, closed = true) {
  const periodic = closed ? points : [...points, ...points.slice(1, -1).reverse()];
  const count = periodic.length;
  return periodic.map((_, index) => {
    const frequency = index <= count / 2 ? index : index - count;
    let re = 0, im = 0;
    for (let sample = 0; sample < count; sample++) {
      const angle = TAU * frequency * sample / count;
      const cosine = Math.cos(angle), sine = Math.sin(angle);
      re += periodic[sample].x * cosine + periodic[sample].y * sine;
      im += periodic[sample].y * cosine - periodic[sample].x * sine;
    }
    return { frequency, re: re / count, im: im / count };
  });
}

export function mutateSource(source, amount = 0, seed = 1) {
  if (!amount) return source;
  let state = seed >>> 0;
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return source.map(([x, y]) => [x + (random() - .5) * amount, y + (random() - .5) * amount]);
}

export function reconstruct(source, { closed = true, harmonics = 18, samples = 120, time = 0, wiggle = 0 } = {}) {
  const coefficients = transform(resample(source, 64, closed), closed);
  return Array.from({ length: samples }, (_, index) => {
    const t = index / (samples - 1), u = closed ? t : t / 2;
    let x = 0, y = 0;
    for (const coefficient of coefficients) {
      if (Math.abs(coefficient.frequency) > harmonics) continue;
      const angle = TAU * coefficient.frequency * u;
      x += coefficient.re * Math.cos(angle) - coefficient.im * Math.sin(angle);
      y += coefficient.re * Math.sin(angle) + coefficient.im * Math.cos(angle);
    }
    const envelope = closed ? 1 : Math.sin(Math.PI * t);
    x += wiggle * envelope * Math.sin(TAU * 3 * t + time);
    y += wiggle * envelope * Math.sin(TAU * 5 * t - time);
    return [x, y];
  });
}

export function pathData(source, options = {}) {
  const closed = options.closed ?? true;
  const points = reconstruct(mutateSource(source, options.mutate ?? .45, options.seed ?? 1), { ...options, closed });
  return points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ') + (closed ? ' Z' : '');
}

export const artData = {
  blob: [[-33,-7],[-30,-25],[-16,-38],[4,-42],[24,-34],[35,-18],[34,4],[28,27],[10,37],[-13,35],[-29,22]],
  eye: [[-4,-5],[2,-6],[5,-1],[4,5],[-2,6],[-5,2]],
  smile: [[-12,3],[-6,9],[0,11],[7,9],[12,3]],
  leg: [[-11,30],[-14,44],[-20,48]],
  spark: [[0,-22],[5,-6],[20,0],[5,6],[0,22],[-5,6],[-20,0],[-5,-6]],
  cloud: [[-42,8],[-34,-5],[-21,-8],[-12,-22],[5,-25],[17,-12],[32,-10],[43,4],[34,15],[-34,15]],
  mountainA: [[-70,46],[-52,20],[-29,-18],[-10,-48],[12,-22],[32,8],[70,46]],
  mountainB: [[-70,46],[-46,23],[-24,-5],[-2,-35],[21,-14],[39,13],[70,46]],
  loop: [[-36,0],[-28,-25],[-5,-34],[22,-25],[36,0],[25,25],[0,34],[-26,24]],
  lampShade: [[-48,8],[-35,-18],[-12,-32],[14,-31],[38,-16],[49,8],[32,20],[-33,20]],
  lampArm: [[0,0],[18,-36],[34,-69],[56,-92]],
  pencil: [[-48,-5],[30,-5],[48,0],[30,5],[-48,5],[-55,0]],
  tape: [[-29,-8],[-8,-10],[11,-8],[29,-10],[30,7],[8,10],[-12,8],[-28,10]],
  flagPole: [[0,-38],[0,12]],
  flagCloth: [[0,-36],[25,-30],[20,-15],[0,-20]]
};

export const iconLayers = {
  rope: [
    { source: [[-26,7],[-19,-5],[-10,-11],[0,-10],[10,-3],[18,9],[26,4]], closed: false }
  ],
  ladder: [
    { source: [[-18,-25],[-18,25]], closed: false }, { source: [[18,-25],[18,25]], closed: false },
    ...[-18,-6,6,18].map(y => ({ source: [[-18,y],[18,y]], closed: false }))
  ],
  jetpack: [
    { source: [[-15,-20],[12,-20],[19,-8],[18,16],[8,23],[-13,20],[-19,8]], closed: true, fill: true },
    { source: [[-12,21],[-7,30],[-1,22]], closed: false }, { source: [[8,23],[13,30],[17,20]], closed: false }
  ],
  rotate: [
    { source: [[19,10],[12,20],[-2,25],[-16,19],[-24,7],[-23,-8],[-15,-20],[-2,-25],[12,-20],[20,-10]], closed: false },
    { source: [[17,-20],[23,-10],[12,-9]], closed: true, fill: true }
  ],
  stretch: [
    { source: [[-10,-14],[10,-14],[10,14],[-10,14]], closed: true },
    { source: [[-12,0],[-27,0]], closed: false },
    { source: [[-27,0],[-18,-8],[-18,8]], closed: true, fill: true },
    { source: [[12,0],[27,0]], closed: false },
    { source: [[27,0],[18,-8],[18,8]], closed: true, fill: true }
  ],
  shear: [
    { source: [[-22,18],[-8,-18],[22,-18],[8,18]], closed: true },
    { source: [[-26,25],[18,25]], closed: false }, { source: [[18,25],[10,19],[10,30]], closed: true, fill: true }
  ],
  move: [
    { source: [[-25,0],[25,0]], closed: false },
    { source: [[-25,0],[-16,-8],[-16,8]], closed: true, fill: true },
    { source: [[25,0],[16,-8],[16,8]], closed: true, fill: true }
  ]
};

export function appendFourierPath(selection, source, options = {}) {
  const path = selection.append('path').attr('d', pathData(source, options));
  if (options.fill !== undefined) path.attr('fill', options.fill);
  if (options.stroke) path.attr('stroke', options.stroke);
  if (options.width) path.attr('stroke-width', options.width);
  path.attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
  return path;
}

export function drawBlob(selection, { x, y, scale = 1, fill = '#ff637f', stroke = '#251a3b', label, time = 0 } = {}) {
  const group = selection.append('g').attr('class', 'fourier-blob').attr('transform', `translate(${x} ${y}) scale(${scale})`);
  appendFourierPath(group, artData.blob, { fill: '#fffdf5', stroke: '#fffdf5', width: 10 / scale, time, wiggle: .35, mutate: .7, seed: 17 });
  appendFourierPath(group, artData.blob, { fill, stroke, width: 2.6 / scale, time, wiggle: .35, mutate: .7, seed: 17 });
  [-11, 11].forEach(offset => appendFourierPath(group.append('g').attr('transform', `translate(${offset} -7) scale(.45)`), artData.eye, { fill: '#251a3b', harmonics: 10 }));
  appendFourierPath(group, artData.smile, { closed: false, fill: 'none', stroke, width: 2.2 / scale, harmonics: 12 });
  [-12, 12].forEach(offset => appendFourierPath(group.append('g').attr('transform', `translate(${offset} 0)`), artData.leg, { closed: false, fill: 'none', stroke: fill, width: 4 / scale, harmonics: 12 }));
  if (label) group.append('text').attr('y', 63).attr('text-anchor', 'middle').attr('fill', stroke).attr('font-size', 12 / scale).attr('font-weight', 900).text(label);
  return group;
}
