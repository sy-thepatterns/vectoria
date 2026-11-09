import { battleLevels } from '../config.js';
import { battleResult, distance } from '../rules.js';

const format = n => n.toFixed(1);
export function createBattle({ root, feedback, complete }) {
  let level = 0, angle = 40, power = 2, attempts = 0, landing = null, observer, cueUntil = 0, cueTimer;
  function redraw() {
    const canvas = root.querySelector('canvas'); if (!canvas) return;
    const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!box.width) return;
    canvas.width = box.width * dpr; canvas.height = box.height * dpr;
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const w = box.width, h = box.height, unit = Math.min(w / 13, h / 9);
    const point = v => ({ x: w / 2 + v.x * unit, y: h / 2 - v.y * unit });
    const challenge = battleLevels[level]; ctx.fillStyle = '#112d3c'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#345564'; ctx.lineWidth = 1;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath(); ctx.moveTo(w / 2 + i * unit, 0); ctx.lineTo(w / 2 + i * unit, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, h / 2 + i * unit); ctx.lineTo(w, h / 2 + i * unit); ctx.stroke();
    }
    const safe = point(challenge.safe);
    ctx.fillStyle = '#96e9ae44'; ctx.strokeStyle = '#a8f0b8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(safe.x, safe.y, challenge.radius * unit, 0, 7); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#dbf7dd'; ctx.font = '12px system-ui'; ctx.fillText('SAFE ZONE', safe.x, safe.y - challenge.radius * unit - 10);
    const result = battleResult(challenge, angle, power);
    const show = challenge.support !== 'cues' || performance.now() < cueUntil;
    if (show) {
      arrow(ctx, point, result.movement, '#8ce8eb'); arrow(ctx, point, challenge.enemy, '#ff858d');
      if (level > 0) arrow(ctx, point, challenge.drift, '#b8a0f5');
      if (challenge.support === 'result') { arrow(ctx, point, result.landing, '#ffda92', true); }
    }
    if (landing) {
      const p = point(landing); ctx.fillStyle = '#ffda92'; ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#fcebbd'; ctx.fillText('YOUR LAST LANDING', p.x, p.y - 15);
    }
    blob(ctx, point({ x: 0, y: 0 }), '#ffa3c4', 'YOU');
    blob(ctx, point({ x: 4.3, y: -2.1 }), '#b8a0f5', 'ENEMY');
  }
  function refresh() {
    const challenge = battleLevels[level], result = battleResult(challenge, angle, power);
    root.querySelector('[data-level]').textContent = `${level + 1} / ${battleLevels.length}`;
    root.querySelector('[data-angle]').value = `${angle}°`;
    root.querySelector('[data-power]').value = format(power);
    root.querySelector('[data-support]').textContent = {
      result: 'Your move and enemy push are shown, along with a landing preview.',
      components: 'The enemy push and drift are shown, but the final landing is yours to predict.',
      cues: 'Watch the brief cues, then combine the pushes yourself. You can replay them.',
    }[challenge.support];
    root.querySelector('[data-enemy]').textContent = `Enemy: ${format(challenge.enemy.x)} across, ${format(challenge.enemy.y)} up`;
    root.querySelector('[data-drift]').textContent = level ? `Drift: ${format(challenge.drift.x)} across, ${format(challenge.drift.y)} up` : 'No drift yet';
    root.querySelector('[data-preview]').textContent = level === 0 ? `Your projected landing: ${format(result.landing.x)} across, ${format(result.landing.y)} up` : 'The landing preview is hidden. Try an angle and see what happens.';
    root.querySelector('[data-replay]').hidden = challenge.support !== 'cues';
    redraw();
  }
  function showCue() { cueUntil = performance.now() + 1450; redraw(); clearTimeout(cueTimer); cueTimer = setTimeout(redraw, 1550); }
  return {
    mount() {
      root.innerHTML = `<div class="game-grid"><div class="viewport battle-viewport"><canvas role="img" aria-label="Two blobs on a coordinate field and a green safe zone"></canvas><div class="battle-legend">● your movement &nbsp; <span>● enemy push</span> &nbsp; <i>● drift</i></div></div>
        <div class="control-panel"><span class="eyebrow">DEFEND YOUR BLOB · ROUND <b data-level></b></span><h3>Where will you land?</h3><p data-support></p>
          <div class="intel"><b>Incoming effects</b><span data-enemy></span><span data-drift></span></div>
          <label class="slider-head" for="angle">Your direction <output data-angle></output></label><input id="angle" type="range" min="-180" max="180" step="1" value="40">
          <label class="slider-head" for="power">Your strength <output data-power></output></label><input id="power" type="range" min="0" max="4" step="0.1" value="2">
          <p class="small" data-preview></p><div class="actions"><button class="primary" type="button" data-fire>Execute turn ↗</button><button class="quiet" type="button" data-replay hidden>Replay the cues</button></div>
          <p class="small">A miss is a new clue, not a game over. The next round only starts after a safe landing.</p></div></div>`;
      root.querySelector('#angle').addEventListener('input', e => { angle = Number(e.target.value); refresh(); });
      root.querySelector('#power').addEventListener('input', e => { power = Number(e.target.value); refresh(); });
      root.querySelector('[data-replay]').addEventListener('click', showCue);
      root.querySelector('[data-fire]').addEventListener('click', () => {
        const challenge = battleLevels[level], result = battleResult(challenge, angle, power);
        attempts++; landing = result.landing; redraw();
        if (result.hit) {
          if (level < battleLevels.length - 1) { level++; landing = null; attempts = 0; refresh(); if (level === 2) showCue(); feedback('Safe landing! Another effect is joining the next encounter.', 'success'); }
          else { feedback('BATTLE complete! You combined the effects, even when the arrows disappeared.', 'success'); complete(); }
        } else feedback(`Missed by ${format(Math.max(0, distance(result.landing, challenge.safe) - challenge.radius))} world units. Adjust your move and retry; no lives are lost.`);
      });
      observer = new ResizeObserver(redraw); observer.observe(root.querySelector('canvas')); refresh();
    },
    hint() { const c = battleLevels[level]; const needed = { x: c.safe.x - c.enemy.x - c.drift.x, y: c.safe.y - c.enemy.y - c.drift.y };
      feedback(`Try moving roughly ${needed.x < 0 ? 'left' : 'right'} and ${needed.y < 0 ? 'down' : 'up'} to balance the incoming effects.`); },
    destroy() { clearTimeout(cueTimer); observer?.disconnect(); root.innerHTML = ''; },
  };
}

function arrow(ctx, screen, end, color, dashed = false) {
  const a = screen({ x: 0, y: 0 }), b = screen(end), heading = Math.atan2(b.y - a.y, b.x - a.x);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3; ctx.setLineDash(dashed ? [7, 5] : []);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - 10 * Math.cos(heading - .5), b.y - 10 * Math.sin(heading - .5));
  ctx.lineTo(b.x - 10 * Math.cos(heading + .5), b.y - 10 * Math.sin(heading + .5)); ctx.fill();
}
function blob(ctx, p, color, label) {
  ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, 24, 21, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#182c36'; ctx.beginPath(); ctx.arc(p.x - 8, p.y - 3, 3, 0, 7); ctx.arc(p.x + 8, p.y - 3, 3, 0, 7); ctx.fill();
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.font = 'bold 12px system-ui'; ctx.fillText(label, p.x, p.y + 39);
}
