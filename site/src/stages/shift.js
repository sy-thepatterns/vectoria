import { shiftLevels } from '../config.js';
import { shiftMatch, transform } from '../rules.js';

const cardLabels = { rotate: '↻ Rotate', stretch: '↔ Stretch', shear: '⇢ Shear', move: '✦ Move' };
const terrain = [{ x: -3.2, y: -1.6 }, { x: -2.6, y: .2 }, { x: -1.1, y: .6 }, { x: .4, y: -.5 }, { x: 2.5, y: -1.5 }];
const blob = { x: -1.2, y: -.55 };

export function createShift({ root, feedback, complete }) {
  let level = 0, kind = 'rotate', amount = 0, frame = 0, observer;
  const redraw = () => {
    const canvas = root.querySelector('canvas');
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), box = canvas.getBoundingClientRect();
    if (!box.width) return;
    canvas.width = Math.round(box.width * dpr); canvas.height = Math.round(box.height * dpr);
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const w = box.width, h = box.height, scale = Math.min(w / 13, h / 9);
    const screen = p => ({ x: w / 2 + p.x * scale, y: h / 2 - p.y * scale });
    ctx.fillStyle = '#102c3b'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ecce8f'; ctx.beginPath(); ctx.arc(w - 75, 74, 32, 0, 7); ctx.fill();
    const drawGrid = (k, a, color, width) => {
      ctx.strokeStyle = color; ctx.lineWidth = width;
      for (let i = -7; i <= 7; i++) for (const [p, q] of [
        [{ x: i, y: -6 }, { x: i, y: 6 }], [{ x: -8, y: i }, { x: 8, y: i }],
      ]) {
        const u = screen(transform(k, a, p)), v = screen(transform(k, a, q));
        ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(v.x, v.y); ctx.stroke();
      }
    };
    drawGrid(kind, amount, '#456b79', 1);
    const shape = (k, a, fill, stroke, dashed = false) => {
      ctx.beginPath(); terrain.forEach((point, index) => {
        const p = screen(transform(k, a, point)); index ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      }); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke;
      ctx.lineWidth = 3; ctx.setLineDash(dashed ? [8, 6] : []); ctx.stroke(); ctx.setLineDash([]);
    };
    const target = shiftLevels[level];
    shape(target.kind, target.amount, '#ffda9222', '#ffda92', true);
    shape(kind, amount, '#659b81', '#b6e8a2');
    const p = screen(transform(kind, amount, blob));
    ctx.fillStyle = '#ffa3c4'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, 22, 19, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1b2c38'; ctx.beginPath(); ctx.arc(p.x - 7, p.y - 4, 2.6, 0, 7); ctx.arc(p.x + 7, p.y - 4, 2.6, 0, 7); ctx.fill();
    ctx.fillStyle = '#f6e7bb'; ctx.font = '12px system-ui'; ctx.fillText('GOLD OUTLINE = TARGET', 17, 25);
  };
  function renderLevel() {
    root.querySelector('[data-level]').textContent = `${level + 1} / ${shiftLevels.length}`;
    root.querySelector('[data-goal]').textContent = shiftLevels[level].revealKind
      ? `Try the ${cardLabels[shiftLevels[level].kind]} card, then tune its amount.`
      : 'Which card produces this shape? Compare the entire grid.';
    redraw();
  }
  return {
    mount() {
      root.innerHTML = `<div class="game-grid"><div class="viewport"><canvas class="shift-canvas" role="img" aria-label="Transforming grid, land, blob, and a gold target outline"></canvas></div>
        <div class="control-panel"><span class="eyebrow">TRANSFORM THE SPACE · ROUND <b data-level></b></span><h3>Choose a move.</h3><p data-goal></p>
          <div class="card-grid" role="group" aria-label="Transformation cards">${Object.entries(cardLabels).map(([id, label]) => `<button class="choice-card" type="button" data-card="${id}" aria-pressed="false">${label}</button>`).join('')}</div>
          <label class="slider-head" for="warp">Warp strength <output id="warp-value">0</output></label><input id="warp" type="range" min="-100" max="100" value="0">
          <p class="small">Every choice is a safe preview of the original world. Nothing accumulates or gets lost.</p>
          <div class="actions"><button class="primary" type="button" data-check>Check the match</button><button class="quiet" type="button" data-zero>Back to zero</button></div></div></div>`;
      const buttons = [...root.querySelectorAll('[data-card]')];
      const select = id => { kind = id; amount = 0; root.querySelector('#warp').value = '0'; root.querySelector('#warp-value').value = '0';
        buttons.forEach(button => { const active = button.dataset.card === id; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); }); redraw(); };
      buttons.forEach(button => button.addEventListener('click', () => select(button.dataset.card)));
      root.querySelector('#warp').addEventListener('input', event => { amount = Number(event.target.value); root.querySelector('#warp-value').value = String(amount); redraw(); });
      root.querySelector('[data-zero]').addEventListener('click', () => { root.querySelector('#warp').value = '0'; amount = 0; root.querySelector('#warp-value').value = '0'; redraw(); });
      root.querySelector('[data-check]').addEventListener('click', () => {
        const target = shiftLevels[level];
        if (shiftMatch(target, kind, amount)) {
          if (level < shiftLevels.length - 1) { level++; amount = 0; root.querySelector('#warp').value = '0'; root.querySelector('#warp-value').value = '0'; renderLevel(); feedback('Yes! The whole grid moved together. A new shape is ready.', 'success'); }
          else { feedback('SHIFT complete! Wrong cards were only previews; you could always change your mind.', 'success'); complete(); }
        } else feedback(kind !== target.kind ? 'Look at how the grid lines move. Try another card.' : `Right move. Turn the slider ${amount < target.amount ? 'further right' : 'further left'}.`);
      });
      select(kind); observer = new ResizeObserver(redraw); observer.observe(root.querySelector('canvas')); renderLevel();
    },
    hint() { const target = shiftLevels[level]; feedback(target.revealKind ? `Keep ${cardLabels[target.kind]} selected and slowly adjust the slider.` : `Look at the grid: ${target.kind === 'shear' ? 'rows slide sideways' : target.kind === 'stretch' ? 'one direction grows while another shrinks' : 'the whole space changes together'}.`); },
    destroy() { observer?.disconnect(); cancelAnimationFrame(frame); root.innerHTML = ''; },
  };
}
