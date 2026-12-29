<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { shiftLevels } from '../config.js';
  import { applyOperations, shiftMatch } from '../rules.js';
  import { appendFourierPath, artData, drawBlob } from '../fourier-art.js';
  import FourierIcon from '../components/FourierIcon.svelte';

  let { feedback, complete, reward = () => {}, track = () => {}, onReadyForBattle = () => {} } = $props();
  const labels = { rotate: 'Rotate', stretch: 'Stretch', shear: 'Shear', move: 'Move' };
  const terrain = [{x:-3.2,y:-1.6},{x:-2.6,y:.2},{x:-1.1,y:.6},{x:.4,y:-.5},{x:2.5,y:-1.5}];
  let svg;
  let level = $state(0);
  let activeStep = $state(0);
  let steps = $state([{ kind: 'rotate', amount: 0 }]);
  let attempts = $state(0);
  let hintExposed = $state(false);
  let battleReady = $state(false), transitionTimer;
  const target = $derived(shiftLevels[level]);
  const step = $derived(steps[activeStep]);
  const aligned = $derived(shiftMatch(target, steps));
  const alignment = $derived.by(() => {
    const scores = steps.map((item, index) => item.kind === target.operations[index].kind
      ? Math.max(0, 1 - Math.abs(Number(item.amount) - target.operations[index].amount) / 80)
      : 0);
    return scores.reduce((sum, value) => sum + value, 0) / scores.length;
  });
  const alignmentLabel = $derived(aligned ? 'Locked in!' : alignment > .72 ? 'Almost there' : alignment > .42 ? 'Getting closer' : 'Keep shaping');

  function buzz(pattern = 6) { if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern); }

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
    const [flagX,flagY] = screen(applyOperations(target.operations,terrain[4]));
    s.append('path').attr('d',`M${x+18},${y-20} Q${(x+flagX)/2},${Math.min(y,flagY)-58} ${flagX-5},${flagY-20}`).attr('fill','none').attr('stroke','#f36b4a').attr('stroke-width',3).attr('stroke-dasharray','3 8').attr('stroke-linecap','round').attr('opacity',.72);
    const flag=s.append('g').attr('transform',`translate(${flagX} ${flagY-8}) scale(.72)`);
    appendFourierPath(flag,artData.flagPole,{closed:false,fill:'none',stroke:'#251a3b',width:4,mutate:.5,seed:81});
    appendFourierPath(flag,artData.flagCloth,{fill:'#f36b4a',stroke:'#251a3b',width:3,mutate:.6,seed:82});
    drawBlob(s, { x, y, scale: .55, fill: '#ff637f' });
  }

  function choose(kind) {
    steps = steps.map((item, index) => index === activeStep ? { kind, amount: 0 } : item);
    buzz(8);
  }

  function setAmount(amount) {
    const wasAligned = shiftMatch(target, steps);
    steps = steps.map((item, index) => index === activeStep ? { ...item, amount } : item);
    if (!wasAligned && shiftMatch(target, steps)) buzz([10, 25, 14]);
  }

  function resetLevel() {
    track('shift_reset', { level: target.id, levelIndex: level + 1, attempt: attempts });
    activeStep = 0; attempts = 0; hintExposed = false;
    steps = freshSteps();
  }

  function check() {
    if (battleReady) return;
    attempts++;
    const success = shiftMatch(target, steps);
    const errors = steps.map((item, index) => ({ step: index + 1, kindCorrect: item.kind === target.operations[index]?.kind, amountDelta: target.operations[index] ? Number(item.amount) - Number(target.operations[index].amount) : null, absoluteAmountError: target.operations[index] ? Math.abs(Number(item.amount) - Number(target.operations[index].amount)) : null }));
    track('shift_check', { level: target.id, challengeVersion: target.version, levelIndex: level + 1, attempt: attempts, success, hintsUsed: hintExposed ? 1 : 0, assessmentPhase: hintExposed ? 'assisted' : 'independent', meanAbsoluteError: errors.filter(item => item.absoluteAmountError !== null).reduce((sum, item) => sum + item.absoluteAmountError, 0) / Math.max(1, errors.length), errors, operations: steps.map(item => ({ kind: item.kind, amount: Number(item.amount) })) });
    if (success) {
      track('shift_level_completed', { level: target.id, levelIndex: level + 1, attempts });
      if (level < shiftLevels.length - 1) {
        reward({ points: 55, label: 'Map repaired' });
        level++;
        resetLevel();
        feedback('The paper path lines up! The next fold needs another kind of repair.', 'success');
      } else {
        complete({ score: Math.max(450, 1800 - attempts * 70) });
        battleReady = true;
        clearTimeout(transitionTimer);
        transitionTimer = setTimeout(onReadyForBattle, 1600);
      }
      return;
    }
    const incorrect = steps.findIndex((item, index) => item.kind !== target.operations[index].kind);
    if (incorrect >= 0) feedback(`Step ${incorrect + 1} uses a different kind of change. Compare the whole grid.`);
    else feedback('The cards are right. Tune the highlighted slider until the land meets the gold outline.');
  }

  function hint() {
    const unresolved = steps.findIndex((item, index) => item.kind !== target.operations[index].kind || Math.abs(Number(item.amount) - target.operations[index].amount) > target.tolerance);
    if (unresolved >= 0) activeStep = unresolved;
    const operation = target.operations[Math.max(0, unresolved)];
    const current = steps[Math.max(0, unresolved)];
    hintExposed = true;
    track('shift_hint_used', { level: target.id, challengeVersion: target.version, levelIndex: level + 1, activeStep: Math.max(0, unresolved) + 1, attempt: attempts });
    if (current.kind !== operation.kind) feedback(`Step ${Math.max(0, unresolved) + 1}: choose ${labels[operation.kind]}.`);
    else if (Math.abs(Number(current.amount) - operation.amount) <= target.tolerance) feedback('That step is lined up. Submit the map.');
    else feedback(`Step ${Math.max(0, unresolved) + 1}: move the strength ${Number(current.amount) < operation.amount ? 'right' : 'left'} toward ${operation.amount}.`);
  }

  $effect(() => { steps; level; draw(); });
  onMount(() => { draw(); return () => clearTimeout(transitionTimer); });
</script>

<div class="game-grid">
  <div class="viewport shift-viewport" class:map-aligned={aligned} class:map-close={!aligned && alignment > .72}><svg bind:this={svg} role="img" aria-label="The Crooked Map with a transforming paper island, blob, route, and destination flag"></svg><div class="alignment-chip" class:ready={aligned} aria-live="polite"><i style={`--alignment:${Math.round(alignment * 100)}%`}></i><b>{alignmentLabel}</b></div><button class="quiet map-reset" onclick={resetLevel}>Reset preview</button></div>
  <div class="control-panel">
    <div class="shift-stage-head"><span>STAGE {level + 1}/{shiftLevels.length}</span><h3>{target.operations.length > 1 ? 'Repair the map with two changes.' : level === 0 ? 'Unfold the first island.' : 'Repair the crooked map.'}</h3></div>
    <p>The blob's paper map has slipped out of shape. {target.revealKind ? `Try the ${labels[target.operations[0].kind]} card, then tune its amount.` : target.operations.length > 1 ? 'Use two ordered changes to line it up with the gold destination.' : 'Which card makes the island agree with the gold destination?'}</p>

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
    <input id="warp" aria-label={target.operations.length > 1 ? `Step ${activeStep + 1} strength` : 'Warp strength'} type="range" min="-100" max="100" value={step.amount} oninput={event => setAmount(Number(event.currentTarget.value))}>
    <div class="actions stage-actions"><button class="quiet hint-icon" onclick={hint} disabled={battleReady} aria-label="Hint" title="Hint">💡</button><button class="primary" onclick={check} disabled={battleReady}>Submit</button></div>
  </div>
</div>
{#if battleReady}<div class="shift-ready-overlay" role="status" aria-live="assertive"><span>✦</span><b>It’s time for battle!</b><small>Opening the next chapter…</small></div>{/if}
