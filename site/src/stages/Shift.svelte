<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { shiftLevels } from '../config.js';
  import { applyOperations, shiftMatch } from '../rules.js';
  import { drawBlob } from '../fourier-art.js';
  import FourierIcon from '../components/FourierIcon.svelte';

  let { feedback, complete } = $props();
  const labels = { rotate: 'Rotate', stretch: 'Stretch', shear: 'Shear', move: 'Move' };
  const terrain = [{x:-3.2,y:-1.6},{x:-2.6,y:.2},{x:-1.1,y:.6},{x:.4,y:-.5},{x:2.5,y:-1.5}];
  let svg;
  let level = $state(0);
  let activeStep = $state(0);
  let steps = $state([{ kind: 'rotate', amount: 0 }]);
  const target = $derived(shiftLevels[level]);
  const step = $derived(steps[activeStep]);

  function freshSteps() {
    return target.operations.map((_, index) => ({ kind: index ? 'move' : 'rotate', amount: 0 }));
  }

  function draw() {
    if (!svg) return;
    const s = d3.select(svg), w = 760, h = 500, scale = 58;
    const screen = point => [w / 2 + point.x * scale, h / 2 - point.y * scale];
    s.selectAll('*').remove();
    s.attr('viewBox', `0 0 ${w} ${h}`);
    s.append('rect').attr('width', w).attr('height', h).attr('fill', '#fff8e9');

    const lines = [];
    for (let i = -8; i <= 8; i++) lines.push([{x:i,y:-6},{x:i,y:6}], [{x:-9,y:i},{x:9,y:i}]);
    s.append('g').selectAll('path').data(lines).join('path')
      .attr('d', line => d3.line()(line.map(point => screen(applyOperations(steps, point)))))
      .attr('fill', 'none').attr('stroke', '#8f80c9').attr('stroke-width', 1.25).attr('opacity', .55);

    const polygon = (operations, fill, stroke, dash) => {
      const offsets = [[-.5,.4],[.6,-.5],[-.4,.7],[.7,.3],[-.6,-.4]];
      const shape = d3.line().curve(d3.curveLinearClosed)(terrain.map((point,index) => {
        const [x,y] = screen(applyOperations(operations, point));
        return [x + offsets[index][0], y + offsets[index][1]];
      }));
      s.append('path').attr('d', shape).attr('fill', '#fffdf5').attr('stroke', '#fffdf5').attr('stroke-width', 13).attr('stroke-linejoin', 'round');
      return s.append('path').attr('d', shape).attr('fill', fill).attr('stroke', stroke).attr('stroke-width', 3).attr('stroke-dasharray', dash || null).attr('stroke-linejoin', 'round');
    };
    polygon(target.operations, '#ffd84d55', '#f2a900', '8 6');
    polygon(steps, '#70dfba', '#251a3b');

    const [x, y] = screen(applyOperations(steps, {x:-1.2,y:-.55}));
    drawBlob(s, { x, y, scale: .55, fill: '#ff637f' });
    s.append('text').attr('x', 18).attr('y', 27).attr('fill', '#251a3b').attr('font-size', 12).attr('font-weight', 900).text('GOLD OUTLINE = TARGET');
  }

  function choose(kind) {
    steps = steps.map((item, index) => index === activeStep ? { kind, amount: 0 } : item);
  }

  function setAmount(amount) {
    steps = steps.map((item, index) => index === activeStep ? { ...item, amount } : item);
  }

  function resetLevel() {
    activeStep = 0;
    steps = freshSteps();
  }

  function check() {
    if (shiftMatch(target, steps)) {
      if (level < shiftLevels.length - 1) {
        level++;
        resetLevel();
        feedback('Matched! The next target changes how many decisions must work together.', 'success');
      } else {
        feedback('SHIFT complete! Every attempt remained a safe preview of the original world.', 'success');
        complete();
      }
      return;
    }
    const incorrect = steps.findIndex((item, index) => item.kind !== target.operations[index].kind);
    if (incorrect >= 0) feedback(`Step ${incorrect + 1} uses a different kind of change. Compare the whole grid.`);
    else feedback('The cards are right. Tune the highlighted slider until the land meets the gold outline.');
  }

  function hint() {
    const operation = target.operations[activeStep];
    if (target.revealKind) feedback(`Keep ${labels[operation.kind]} selected and slowly adjust the slider.`);
    else if (target.operations.length > 1) feedback(`The target needs ${target.operations.length} changes in order. Work on one numbered slot at a time.`);
    else feedback(`Watch the grid: ${operation.kind === 'shear' ? 'rows slide sideways' : operation.kind === 'stretch' ? 'one direction grows while another shrinks' : 'the whole space changes together'}.`);
  }

  $effect(() => { steps; level; draw(); });
  onMount(draw);
</script>

<div class="game-grid">
  <div class="viewport"><svg bind:this={svg} role="img" aria-label="Transforming grid, land, blob, and gold target"></svg></div>
  <div class="control-panel">
    <span class="eyebrow">DIFFICULTY {level + 1} · {target.difficulty} · {level + 1} / {shiftLevels.length}</span>
    <h3>{target.operations.length > 1 ? 'Combine two changes.' : 'Choose a move.'}</h3>
    <p>{target.revealKind ? `Try the ${labels[target.operations[0].kind]} card, then tune its amount.` : target.operations.length > 1 ? 'Build the target with two ordered changes. Each slot remains editable.' : 'Which card produces this shape? Compare the entire grid.'}</p>

    {#if target.operations.length > 1}
      <div class="step-tabs" role="tablist" aria-label="Transformation order">
        {#each steps as item, index}
          <button class:active={activeStep === index} onclick={() => activeStep = index} role="tab" aria-selected={activeStep === index}>
            <b>{index + 1}</b> {labels[item.kind]} <small>{item.amount}</small>
          </button>
        {/each}
      </div>
    {/if}

    <div class="card-grid" role="group" aria-label="Transformation cards">
      {#each Object.entries(labels) as [id, label]}
        <button class="choice-card shift-card" class:active={step.kind === id} onclick={() => choose(id)} aria-pressed={step.kind === id}><FourierIcon name={id} size={29} /><span>{label}</span></button>
      {/each}
    </div>
    <label class="slider-head" for="warp"><span>{target.operations.length > 1 ? `Step ${activeStep + 1} strength` : 'Warp strength'}</span><output>{step.amount}</output></label>
    <input id="warp" type="range" min="-100" max="100" value={step.amount} oninput={event => setAmount(Number(event.currentTarget.value))}>
    <p class="small">Every choice recomputes a safe preview from the original world. Nothing accumulates or leaves the play area.</p>
    <div class="actions"><button class="primary" onclick={check}>Check the match</button><button class="quiet" onclick={resetLevel}>Reset preview</button><button class="quiet" onclick={hint}>A little hint</button></div>
  </div>
</div>
