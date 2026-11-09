import { stages } from './config.js';
import { createShift } from './stages/shift.js';
import { createTrace } from './stages/trace.js';
import { createBattle } from './stages/battle.js';

const $ = id => document.getElementById(id);
const factories = { shift: createShift, trace: createTrace, battle: createBattle };
let current = null;
let currentId = null;
const completed = new Set();

function feedback(message, tone = '') {
  const node = $('stage-feedback');
  node.textContent = message;
  node.dataset.tone = tone;
}

function openStage(id) {
  if (!factories[id]) return;
  current?.destroy();
  currentId = id;
  $('home').classList.add('hidden');
  $('play').classList.remove('hidden');
  const stage = stages.find(item => item.id === id);
  $('stage-index').textContent = `${String(stages.indexOf(stage) + 1).padStart(2, '0')} / 03`;
  $('stage-title').textContent = stage.title;
  $('stage-subtitle').textContent = stage.subtitle;
  for (const button of document.querySelectorAll('[data-stage]')) {
    button.classList.toggle('selected', button.dataset.stage === id);
    button.setAttribute('aria-current', button.dataset.stage === id ? 'step' : 'false');
    button.classList.toggle('done', completed.has(button.dataset.stage));
  }
  $('stage-next').hidden = !completed.has(id);
  feedback('Make a choice and see what happens. You can always try again.');
  current = factories[id]({ root: $('stage-root'), feedback, complete: () => {
    completed.add(id);
    $('stage-next').hidden = false;
    document.querySelector(`[data-stage="${id}"]`).classList.add('done');
  } });
  current.mount();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('start').addEventListener('click', () => openStage('shift'));
$('home').querySelector('#start').setAttribute('aria-controls', 'play');
$('restart').addEventListener('click', resetGame);
document.querySelector('.brand').addEventListener('click', event => { event.preventDefault(); resetGame(); });
function resetGame() {
  current?.destroy(); current = null; currentId = null; completed.clear();
  $('play').classList.add('hidden'); $('home').classList.remove('hidden');
  history.replaceState(null, '', '#home');
}
for (const button of document.querySelectorAll('[data-stage]')) button.addEventListener('click', () => openStage(button.dataset.stage));
$('stage-hint').addEventListener('click', () => current?.hint());
$('stage-next').addEventListener('click', () => {
  const next = stages[stages.findIndex(stage => stage.id === currentId) + 1];
  if (next) openStage(next.id);
  else feedback('The little world is yours now. Replay any stage and experiment freely!', 'success');
});
