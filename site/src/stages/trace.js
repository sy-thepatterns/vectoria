import { traceLevels, traceTools } from '../config.js';
import { traceCheck } from '../rules.js';

export function createTrace({ root, feedback, complete }) {
  let level = 0, selected = 'rope', active = null, assignments = {}, running = false, timer;
  const zone = id => root.querySelector(`[data-zone="${id}"]`);
  function refresh() {
    const challenge = traceLevels[level];
    root.querySelector('[data-level]').textContent = `${level + 1} / ${traceLevels.length}`;
    root.querySelectorAll('[data-tool]').forEach(button => {
      const on = button.dataset.tool === selected; button.classList.toggle('active', on); button.setAttribute('aria-pressed', String(on));
    });
    for (const obstacle of challenge.obstacles) {
      const assignment = assignments[obstacle.id];
      const node = zone(obstacle.id);
      node.querySelector('text').textContent = assignment ? traceTools[assignment.tool].icon : '+';
      node.classList.toggle('placed', Boolean(assignment)); node.classList.toggle('focused', active === obstacle.id);
    }
    const assignment = assignments[active];
    root.querySelector('#start').disabled = !assignment;
    root.querySelector('#start').value = assignment?.start ?? 0;
    root.querySelector('[data-start-label]').textContent = assignment ? `${challenge.obstacles.find(o => o.id === active).label} · ${traceTools[assignment.tool].label}` : 'Choose an item and place it on the terrain';
    root.querySelector('[data-start-value]').textContent = assignment ? `${assignment.start}%` : '—';
    root.querySelector('[data-placements]').innerHTML = challenge.obstacles.map(o => {
      const a = assignments[o.id]; return `<span>${o.label}: <b>${a ? `${traceTools[a.tool].label} · ${a.start}%` : 'empty'}</b></span>`;
    }).join('');
    const shape = assignment ? traceTools[assignment.tool].profile : 'none';
    root.querySelector('[data-profile]').innerHTML = profileSvg(shape, assignment?.start ?? 0);
  }
  function place(id, tool) { if (running || !traceTools[tool]) return; assignments[id] = { tool, start: 0 }; active = id; selected = tool; refresh(); feedback(`Placed ${traceTools[tool].label}. Now choose when its movement starts.`); }
  function reset() { assignments = {}; active = null; root.querySelector('#walker').setAttribute('transform', 'translate(35 294)'); refresh(); }
  return {
    mount() {
      root.innerHTML = `<div class="game-grid"><div class="viewport terrain">
        <svg viewBox="0 0 720 400" role="img" aria-label="A friendly landscape with a gap, a hill and a cliff">
          <defs><linearGradient id="trace-sky" x2="0" y2="1"><stop stop-color="#396f83"/><stop offset="1" stop-color="#c8dbc3"/></linearGradient></defs>
          <rect width="720" height="400" fill="url(#trace-sky)"/><circle cx="621" cy="63" r="30" fill="#f9d995"/>
          <path d="M0 312 Q70 310 101 267 Q148 252 184 300 Q226 317 246 288 Q286 205 329 209 Q381 207 413 305 L486 305 L486 144 L530 144 Q555 155 578 250 Q611 268 720 230 L720 400 L0 400Z" fill="#6fa67d" stroke="#c3e2a6" stroke-width="4"/>
          <path d="M0 337 Q100 342 182 330 Q302 340 415 338 L488 337 L489 400 L0 400Z" fill="#456d63" opacity=".55"/>
          ${traceLevels[0].obstacles.map(o => `<g class="drop-zone" data-zone="${o.id}" tabindex="0" role="button" aria-label="${o.label}, place selected item" transform="translate(${o.x} ${o.y})"><circle r="30" fill="#173c49" stroke="#8ce8eb" stroke-width="3" stroke-dasharray="5 5"/><text text-anchor="middle" dy="6" font-size="22" fill="white">+</text></g>`).join('')}
          <g id="walker" transform="translate(35 294)"><ellipse rx="21" ry="19" fill="#ffa3c4" stroke="white" stroke-width="2"/><circle cx="-7" cy="-3" r="3" fill="#1c2c37"/><circle cx="7" cy="-3" r="3" fill="#1c2c37"/><path d="M-9 16 L-12 27 M9 16 L12 27" stroke="#ffa3c4" stroke-width="4"/></g>
        </svg></div><div class="control-panel"><span class="eyebrow">EQUIP YOUR BLOB · ROUND <b data-level></b></span><h3>Choose an item. Choose when.</h3><p>Each item has a fixed movement shape. Drag it to a glowing spot, or select it and tap the spot.</p>
        <div class="tool-list" role="group" aria-label="Movement items">${Object.entries(traceTools).map(([id, tool]) => `<button class="choice-card" draggable="true" type="button" data-tool="${id}" aria-pressed="false"><span class="tool-icon">${tool.icon}</span><span><b>${tool.label}</b><small>${tool.profile} · height ${tool.height}</small></span></button>`).join('')}</div>
        <div class="profile" data-profile aria-label="Fixed movement profile and start point"></div>
        <label class="slider-head" for="start"><span data-start-label></span><output data-start-value>—</output></label><input id="start" type="range" min="0" max="100" value="0" disabled>
        <div class="placements" data-placements></div><div class="actions"><button class="primary" type="button" data-play>Play the route ↗</button><button class="quiet" type="button" data-reset>Clear</button></div></div></div>`;
      root.querySelectorAll('[data-tool]').forEach(button => { button.addEventListener('click', () => { selected = button.dataset.tool; refresh(); }); button.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', button.dataset.tool)); });
      root.querySelectorAll('[data-zone]').forEach(node => {
        const act = () => { if (assignments[node.dataset.zone] && selected === assignments[node.dataset.zone].tool) { active = node.dataset.zone; refresh(); } else place(node.dataset.zone, selected); };
        node.addEventListener('click', act); node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
        node.addEventListener('dragover', e => e.preventDefault()); node.addEventListener('drop', e => { e.preventDefault(); place(node.dataset.zone, e.dataTransfer.getData('text/plain')); });
      });
      root.querySelector('#start').addEventListener('input', e => { if (active && assignments[active]) { assignments[active].start = Number(e.target.value); refresh(); } });
      root.querySelector('[data-reset]').addEventListener('click', () => { reset(); feedback('The route is clear. Try a new arrangement.'); });
      root.querySelector('[data-play]').addEventListener('click', () => {
        if (running) return;
        const outcome = traceCheck(traceLevels[level], assignments);
        if (outcome.reason === 'missing') { feedback(`Place an item at ${outcome.obstacle.label} first.`); return; }
        running = true; root.querySelector('[data-play]').disabled = true;
        const route = [[35, 294], [162, 247], [260, 275], [349, 197], [463, 295], [508, 145], [630, 235], [685, 225]];
        const stop = outcome.ok ? route.length - 1 : { gap: 1, hill: 3, cliff: 5 }[outcome.obstacle.id];
        let step = 0;
        timer = setInterval(() => { const [x, y] = route[step]; root.querySelector('#walker')?.setAttribute('transform', `translate(${x} ${y})`); if (step++ < stop) return;
          clearInterval(timer); running = false; root.querySelector('[data-play]').disabled = false;
          if (!outcome.ok) feedback(`Stopped at ${outcome.obstacle.label}. The ${outcome.reason === 'tool' ? 'item' : 'start timing'} needs another look.`);
          else if (level < traceLevels.length - 1) { level++; reset(); feedback('Made it through! The next route needs more careful timing.', 'success'); }
          else { feedback('TRACE complete! Your items and their start points worked together.', 'success'); complete(); }
        }, 220);
      });
      refresh();
    },
    hint() { const challenge = traceLevels[level]; const o = active ? challenge.obstacles.find(item => item.id === active) : challenge.obstacles.find(item => !assignments[item.id]) || challenge.obstacles[0]; feedback(`For ${o.label}, think about the movement shape. Start it ${o.start[0] > 25 ? 'near the middle' : 'early'} in the section.`); },
    destroy() { clearInterval(timer); root.innerHTML = ''; },
  };
}

function profileSvg(shape, start) {
  const x = 12 + start * 2.6, baseline = 74;
  const path = { arc: `M${x} ${baseline} Q${(x + 285) / 2} 5 285 ${baseline}`, ramp: `M${x} ${baseline} L285 14`, pulse: `M${x} ${baseline} L${x} 14 L${Math.min(285, x + 90)} 14 L${Math.min(285, x + 90)} ${baseline}` }[shape] || '';
  return `<svg viewBox="0 0 300 90" aria-hidden="true"><path d="M12 74 H289" stroke="#456b79" stroke-width="2"/><path d="${path}" fill="none" stroke="#8ce8eb" stroke-width="4" stroke-linecap="round"/><path d="M${x} 10 V78" stroke="#ffda92" stroke-dasharray="4 4" stroke-width="2"/></svg>`;
}
