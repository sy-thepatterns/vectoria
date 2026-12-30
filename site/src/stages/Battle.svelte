<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import 'd3-transition';
  import { battleLevels } from '../config.js';
  import { add, bearingBetween, BATTLE_BOUNDS, clamp, distance, pointToSegmentDistance, polar, resolveBattleTurn, resolveVectorCommand } from '../rules.js';
  import { drawBlob } from '../fourier-art.js';
  import { playSound } from '../audio.js';

  let { feedback, complete, completeFreePlay = complete, beginFreePlayRun = () => {}, reward = () => {}, resetRunScore = () => {}, track = () => {}, onPvp = () => {} } = $props();
  let svg = $state();
  let mode = $state('tutorial');
  let encounter = $state(0), turn = $state(0);
  let player = $state({ x: 2, y: 4 }), enemy = $state({ x: 8, y: 4 });
  let heading = $state(0), steer = $state(0), speed = $state(1.5), bearing = $state(0);
  let selectedMove = $state(0), selectedShot = $state(0);
  let playerHP = $state(100), enemyHP = $state(60);
  let combo = $state(0), bestRunCombo = $state(0), score = $state(0);
  let resolving = $state(false), runOver = $state(false), recorded = $state(false), showPlans = $state(true);
  let torpedoes = $state([]), lastTurn = $state(null), timer, animationTimer;
  let resolutionPhase = $state('ready');
  let aimDragging = $state(false), steerDragging = $state(false);
  let mobileArena = $state(false);

  const foe = $derived(mode === 'tutorial' ? battleLevels[0] : battleLevels[1 + ((encounter - 1) % (battleLevels.length - 1))]);
  const enemyMove = $derived(foe.moves[(turn + encounter) % foe.moves.length]);
  const enemyNext = $derived(bound(add(enemy, enemyMove)));
  const tutorialMoves = $derived(moveChoices(player, turn));
  const tutorialShots = $derived(shotChoices(playerNext, enemy, enemyNext, turn));
  const tutorialMove = $derived(tutorialMoves[selectedMove]?.vector || { x: 0, y: 0 });
  const tutorialShot = $derived(tutorialShots[selectedShot]?.vector || { x: 0, y: 0 });
  const playerMove = $derived(mode === 'tutorial' ? tutorialMove : polar(heading + Number(steer), Number(speed)));
  const playerNext = $derived(bound(add(player, playerMove)));
  const shotEnd = $derived(mode === 'tutorial' ? add(playerNext, tutorialShot) : add(playerNext, polar(Number(bearing), 7.5)));
  const idealBearing = $derived(wrap(bearingBetween(playerNext, enemyNext)));
  const leadError = $derived(Math.abs(angleDifference(Number(bearing), idealBearing)));
  const projectedHit = $derived(pointToSegmentDistance(enemyNext, playerNext, shotEnd) <= .55);

  const sx = value => value / 12 * 760, sy = value => (8 - value) / 8 * 480;
  const bound = point => ({ x: clamp(point.x, .7, 11.3), y: clamp(point.y, .7, 7.3) });
  const wrap = degrees => ((degrees % 360) + 360) % 360;
  const angleDifference = (from, to) => ((to - from + 540) % 360) - 180;
  const vectorText = vector => `(${vector.x >= 0 ? '+' : ''}${vector.x.toFixed(1)}, ${vector.y >= 0 ? '+' : ''}${vector.y.toFixed(1)})`;
  function buzz(pattern = 6) { if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern); }
  function selectMove(index) { selectedMove = index; buzz(8); }
  function selectShot(index) { selectedShot = index; buzz(8); }

  function moveChoices(position, round) {
    const directions = round % 2
      ? [{ x: 0, y: -1.2 }, { x: -1.15, y: .3 }, { x: 0, y: 1.2 }]
      : [{ x: 0, y: 1.2 }, { x: 1.05, y: -.45 }, { x: 0, y: -1.2 }];
    return [{ label: 'Hold', vector: { x: 0, y: 0 } }, ...directions.map((vector, index) => {
      const destination = bound(add(position, vector));
      return { label: `Dash ${index + 1}`, vector: { x: destination.x - position.x, y: destination.y - position.y } };
    })];
  }

  function shotChoices(origin, enemyNow, destination, round) {
    const vector = target => ({ x: target.x - origin.x, y: target.y - origin.y });
    const choices = [
      { kind: 'current', vector: vector(enemyNow) },
      { kind: 'lead', vector: vector(destination) },
      { kind: 'over', vector: vector(bound(add(destination, { x: enemyMove.x * .72, y: enemyMove.y * .72 }))) },
    ];
    const shift = round % choices.length;
    return [...choices.slice(shift), ...choices.slice(0, shift)].map((choice, index) => ({ ...choice, label: `Vector ${String.fromCharCode(65 + index)}` }));
  }

  function vectorLabel(vector) {
    const degrees = Math.round(wrap(bearingBetween({ x: 0, y: 0 }, vector)));
    return `${degrees}° · ${Math.hypot(vector.x, vector.y).toFixed(1)}`;
  }

  function marker(defs, id, colour) {
    const size = mobileArena ? 8 : 6;
    defs.append('marker').attr('id', id).attr('viewBox', '0 -5 10 10').attr('refX', 9).attr('markerWidth', size).attr('markerHeight', size).attr('orient', 'auto').append('path').attr('d', 'M0,-5L10,0L0,5').attr('fill', colour);
  }

  function arrow(group, start, end, colour, id, dash = '', width = 3, label = '') {
    const lineWidth = width * (mobileArena ? 1.65 : 1);
    const length = distance(start, end) || 1, inset = label ? Math.min(.52, length * .28) : 0;
    const visibleEnd = { x: end.x - (end.x - start.x) / length * inset, y: end.y - (end.y - start.y) / length * inset };
    group.append('line').attr('x1', sx(start.x)).attr('y1', sy(start.y)).attr('x2', sx(visibleEnd.x)).attr('y2', sy(visibleEnd.y)).attr('stroke', colour).attr('stroke-width', lineWidth).attr('stroke-dasharray', dash).attr('marker-end', `url(#${id})`);
    group.append('line').attr('class', 'direction-flow').attr('x1', sx(start.x)).attr('y1', sy(start.y)).attr('x2', sx(visibleEnd.x)).attr('y2', sy(visibleEnd.y)).attr('stroke', '#fffdf5').attr('stroke-width', Math.max(1.5, lineWidth * .42)).attr('stroke-dasharray', mobileArena ? '3 15' : '2 12').attr('pointer-events', 'none');
    if (label) group.append('text').attr('x', (sx(start.x) + sx(visibleEnd.x)) / 2).attr('y', (sy(start.y) + sy(visibleEnd.y)) / 2 - (mobileArena ? 12 : 8)).attr('text-anchor', 'middle').attr('fill', colour).attr('font-size', mobileArena ? 13 : 9).attr('paint-order', 'stroke').attr('stroke', '#fff8e9').attr('stroke-width', mobileArena ? 4 : 2).attr('font-weight', 900).text(label);
  }

  function blob(group, position, colour, label, className) {
    return drawBlob(group, { x: sx(position.x), y: sy(position.y), scale: mobileArena ? .88 : .63, fill: colour, label }).classed(className, true);
  }

  function blobHealth(group, position, value, colour) {
    const width = mobileArena ? 100 : 74, x = sx(position.x) - width / 2, y = sy(position.y) + (mobileArena ? 57 : 43);
    group.append('rect').attr('x', x).attr('y', y).attr('width', width).attr('height', 10).attr('rx', 5).attr('fill', '#fffdf5').attr('stroke', '#251a3b').attr('stroke-width', 2);
    group.append('rect').attr('x', x + 2).attr('y', y + 2).attr('width', Math.max(0, width - 4) * Math.max(0, value) / 100).attr('height', 6).attr('rx', 3).attr('fill', colour);
  }

  function draw() {
    if (!svg) return;
    const s = d3.select(svg).attr('viewBox', mobileArena ? '-67 0 760 480' : '0 0 760 480');
    s.selectAll('*').remove();
    const defs = s.append('defs');
    [['move-player','#16a6b6'],['move-enemy','#f36b4a'],['shot-player','#e9a900'],['shot-enemy','#ff4770']].forEach(([id, colour]) => marker(defs, id, colour));
    s.append('rect').attr('width', 760).attr('height', 480).attr('fill', '#fff8e9');
    const grid = s.append('g').attr('stroke', '#8f80c9').attr('opacity', .38);
    d3.range(0, 13).forEach(value => grid.append('line').attr('x1', sx(value)).attr('x2', sx(value)).attr('y1', 0).attr('y2', 480));
    d3.range(0, 9).forEach(value => grid.append('line').attr('x1', 0).attr('x2', 760).attr('y1', sy(value)).attr('y2', sy(value)));
    const plans = s.append('g').attr('opacity', resolving ? .35 : 1);
    arrow(plans, player, playerNext, '#16a6b6', 'move-player', '6 5', 3, 'YOUR MOVE');
    arrow(plans, playerNext, shotEnd, '#e9a900', 'shot-player', '', 3, 'YOUR SHOT');
    if (showPlans || mode === 'tutorial') {
      arrow(plans, enemy, enemyNext, '#f36b4a', 'move-enemy', '6 5', 3, 'BLOB MOVE');
      const threatEnd = mode === 'tutorial' ? player : add(enemyNext, polar(bearingBetween(enemyNext, player), 8));
      arrow(plans, enemyNext, threatEnd, '#ff4770', 'shot-enemy', '4 6', 2.5, 'INCOMING');
      const zone = s.append('g').attr('class', 'current-zone');
      zone.append('circle').attr('cx', sx(enemyNext.x)).attr('cy', sy(enemyNext.y)).attr('r', 43).attr('fill', '#f4cf5566').attr('stroke', '#f36b4a').attr('stroke-width', 4).attr('stroke-dasharray', '7 5');
      zone.append('circle').attr('cx', sx(enemyNext.x)).attr('cy', sy(enemyNext.y)).attr('r', 14).attr('fill', '#fff8e9').attr('stroke', '#f36b4a').attr('stroke-width', 3);
      zone.append('path').attr('d', `M${sx(enemyNext.x)-54},${sy(enemyNext.y)}H${sx(enemyNext.x)+54}M${sx(enemyNext.x)},${sy(enemyNext.y)-54}V${sy(enemyNext.y)+54}`).attr('stroke', '#f36b4a').attr('stroke-width', 2).attr('opacity', .75);
      zone.append('text').attr('x', sx(enemyNext.x)).attr('y', sy(enemyNext.y) - 52).attr('text-anchor', 'middle').attr('fill', '#f36b4a').attr('font-size', mobileArena ? 14 : 11).attr('font-weight', 900).attr('paint-order', 'stroke').attr('stroke', '#fff8e9').attr('stroke-width', 5).text('AIM HERE');
    }
    s.append('circle').attr('cx', sx(playerNext.x)).attr('cy', sy(playerNext.y)).attr('r', 19).attr('fill', 'none').attr('stroke', '#16a6b6').attr('stroke-dasharray', '4 4');
    if (projectedHit) s.append('circle').attr('cx', sx(enemyNext.x)).attr('cy', sy(enemyNext.y)).attr('r', 33).attr('fill', '#f4cf5533').attr('stroke', '#e9a900').attr('stroke-width', 3);
    torpedoes.forEach((projectile, index) => {
      const end = add(projectile, polar(projectile.bearing, 2.6));
      arrow(s.append('g').attr('class', `torpedo-${index}`), projectile, end, '#ff4770', 'shot-enemy', '3 4', 2);
      s.append('circle').attr('cx', sx(projectile.x)).attr('cy', sy(projectile.y)).attr('r', 6).attr('fill', '#ff4770').attr('stroke', '#251a3b').attr('stroke-width', 2);
    });
    if (lastTurn) {
      if (lastTurn.playerHit) s.append('circle').attr('cx', sx(lastTurn.enemyNext.x)).attr('cy', sy(lastTurn.enemyNext.y)).attr('r', 23).attr('fill', 'none').attr('stroke', '#e9a900').attr('stroke-width', 5);
      if (lastTurn.enemyHit) s.append('path').attr('d', `M${sx(lastTurn.playerNext.x)-12},${sy(lastTurn.playerNext.y)-12}l24,24m0,-24l-24,24`).attr('stroke', '#ff4770').attr('stroke-width', 5);
    }
    blob(s, player, '#ff637f', '', 'player-blob');
    blob(s, enemy, '#7957e8', '', 'enemy-blob');
    blobHealth(s, player, playerHP, '#76d4b0');
    blobHealth(s, enemy, Math.max(0, enemyHP / foe.hp * 100), '#f36b4a');
  }

  function aimAt(point) { bearing = Math.round(wrap(bearingBetween(playerNext, point))); }
  function aimAtEnemy() { aimAt(enemy); feedback('We’re aimed at the enemy but they might dodge.'); }
  function aimAtPrediction() { aimAt(enemyNext); }
  function aimFromDial(event) {
    if (resolving || runOver) return;
    const box = event.currentTarget.getBoundingClientRect(), x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2;
    bearing = Math.round(wrap(Math.atan2(-y, x) * 180 / Math.PI));
  }
  function steerFromDial(event) {
    if (resolving || runOver) return;
    const box = event.currentTarget.getBoundingClientRect(), x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2;
    const angle = Math.atan2(-y, x) * 180 / Math.PI;
    steer = Math.round(clamp(angleDifference(heading, angle), -70, 70));
  }
  function startAim(event) { aimDragging = true; event.currentTarget.setPointerCapture?.(event.pointerId); aimFromDial(event); }
  function moveAim(event) { if (aimDragging) aimFromDial(event); }
  function endAim() { if (aimDragging) buzz(9); aimDragging = false; }
  function startSteer(event) { steerDragging = true; event.currentTarget.setPointerCapture?.(event.pointerId); steerFromDial(event); }
  function moveSteer(event) { if (steerDragging) steerFromDial(event); }
  function endSteer() { if (steerDragging) buzz(9); steerDragging = false; }

  function animateTurn(result, enemyProjectile) {
    const s = d3.select(svg);
    const scale = mobileArena ? .88 : .63;
    resolutionPhase = 'moving';
    s.select('.player-blob').transition().duration(650).ease(d3.easeCubicInOut).attr('transform', `translate(${sx(result.playerNext.x)} ${sy(result.playerNext.y)}) scale(${scale})`);
    s.select('.enemy-blob').transition().duration(650).ease(d3.easeCubicInOut).attr('transform', `translate(${sx(result.enemyNext.x)} ${sy(result.enemyNext.y)}) scale(${scale})`);
    clearTimeout(animationTimer);
    animationTimer = setTimeout(() => {
      resolutionPhase = 'firing';
      s.append('circle').attr('class', 'player-projectile').attr('cx', sx(result.playerNext.x)).attr('cy', sy(result.playerNext.y)).attr('r', 8).attr('fill', '#e9a900').attr('stroke', '#251a3b').attr('stroke-width', 2).transition().duration(420).attr('cx', sx(result.playerShotEnd.x)).attr('cy', sy(result.playerShotEnd.y));
      if (enemyProjectile) s.append('circle').attr('class', 'enemy-projectile').attr('cx', sx(enemyProjectile.start.x)).attr('cy', sy(enemyProjectile.start.y)).attr('r', 8).attr('fill', '#ff4770').attr('stroke', '#251a3b').attr('stroke-width', 2).transition().duration(420).attr('cx', sx(enemyProjectile.end.x)).attr('cy', sy(enemyProjectile.end.y));
    }, 800);
  }

  function resolveTurn() {
    if (resolving || runOver) return;
    if (mode === 'tutorial') resolveTutorial(); else resolveSandbox();
  }

  function resolveTutorial() {
    const result = resolveBattleTurn({ player, enemy, playerMove: tutorialMove, playerShot: tutorialShot, enemyMove, bounds: BATTLE_BOUNDS });
    const enemyProjectile = { start: enemy, end: player };
    resolving = true; animateTurn(result, enemyProjectile); clearTimeout(timer);
    timer = setTimeout(() => {
      const nextEnemyHP = Math.max(0, enemyHP - (result.playerHit ? 30 : 0));
      const nextPlayerHP = Math.max(0, playerHP - (result.enemyHit ? foe.damage : 0));
      buzz(result.playerHit && !result.enemyHit ? [18, 35, 24] : result.enemyHit ? [45, 25, 45] : 12);
      playSound(result.playerHit ? 'hit' : result.enemyHit ? 'miss' : 'select');
      track('battle_turn', { mode: 'tutorial', turn: turn + 1, playerHit: result.playerHit, enemyHit: result.enemyHit, moveChoice: tutorialMoves[selectedMove]?.label, shotKind: tutorialShots[selectedShot]?.kind });
      lastTurn = { ...result, enemyHit: result.enemyHit }; player = result.playerNext; enemy = result.enemyNext; enemyHP = nextEnemyHP; playerHP = nextPlayerHP; turn = 1; resolving = false; resolutionPhase = 'ready';
      const tutorialScore = 300 + (result.playerHit ? 150 : 0) + (!result.enemyHit ? 100 : 0);
      reward({ points: tutorialScore, label: 'First duel complete' });
      track('battle_tutorial_completed', { turns: 1, playerHP: nextPlayerHP, playerHit: result.playerHit, enemyHit: result.enemyHit });
      complete({ score: tutorialScore }); mode = 'choice';
      feedback('You are ready for your next opponent.', 'success');
    }, 1500);
  }

  function resolveSandbox() {
    const result = resolveVectorCommand({ player, enemy, playerMove, enemyMove, bearing: Number(bearing), bounds: BATTLE_BOUNDS });
    const projectiles = [...torpedoes];
    if (turn % 2 === 0) projectiles.push({ ...result.enemyNext, bearing: wrap(bearingBetween(result.enemyNext, player)), life: 4, fresh: true });
    let enemyHit = false, launched = null; const nextProjectiles = [];
    for (const projectile of projectiles) {
      const end = add(projectile, polar(projectile.bearing, 2.6));
      if (pointToSegmentDistance(result.playerNext, projectile, end) <= .58) enemyHit = true;
      else if (projectile.life > 1 && end.x > -.5 && end.x < 12.5 && end.y > -.5 && end.y < 8.5) nextProjectiles.push({ ...end, bearing: projectile.bearing, life: projectile.life - 1 });
      if (projectile.fresh) launched = { start: projectile, end };
    }
    resolving = true; animateTurn(result, launched); clearTimeout(timer);
    timer = setTimeout(() => finishSandboxTurn(result, enemyHit, nextProjectiles), 1500);
  }

  function finishSandboxTurn(result, enemyHit, nextProjectiles) {
    const nextEnemyHP = Math.max(0, enemyHP - (result.playerHit ? 30 : 0)), nextPlayerHP = Math.max(0, playerHP - (enemyHit ? foe.damage : 0));
    const nextCombo = result.playerHit && !enemyHit ? combo + 1 : 0;
    const points = (result.playerHit ? 80 : 0) + (!enemyHit ? 35 : 0) + nextCombo * 15;
    buzz(result.playerHit && !enemyHit ? [18, 30, 24] : enemyHit ? [45, 22, 45] : result.playerHit ? [20, 18, 20] : 10);
    playSound(result.playerHit ? 'hit' : enemyHit ? 'miss' : 'select');
    track('battle_turn', { mode: 'sandbox', encounter, turn: turn + 1, playerHit: result.playerHit, enemyHit, projectedHit, steer: Number(steer), thrust: Number(speed), bearing: Number(bearing), threats: torpedoes.length, combo: nextCombo, points });
    if (points) { score += points; reward({ points, combo: nextCombo, label: result.playerHit && !enemyHit ? `Clean turn · ${nextCombo}×` : result.playerHit ? 'Target hit' : 'Projectile dodged' }); }
    combo = nextCombo; bestRunCombo = Math.max(bestRunCombo, nextCombo); lastTurn = { ...result, enemyHit }; player = result.playerNext; enemy = result.enemyNext; heading = wrap(heading + Number(steer)); enemyHP = nextEnemyHP; playerHP = nextPlayerHP; torpedoes = nextProjectiles; turn += 1; resolving = false; resolutionPhase = 'ready';
    if (nextEnemyHP <= 0) nextEncounter(nextPlayerHP);
    else if (nextPlayerHP <= 0) endRun(`You’ve been knocked out! Your run ends here at ${score} points.`, 'knockout');
    else feedback(result.playerHit && !enemyHit ? `Combo ${nextCombo}x` : result.playerHit ? 'You might want to dodge' : enemyHit ? 'They’re aiming straight at us! Dodge!' : 'Both blobs missed!');
  }

  function enterSandbox() {
    beginFreePlayRun();
    mode = 'sandbox'; encounter = 1; turn = 0; player = { x: 2, y: 4 }; enemy = { x: 8.7, y: 4.8 }; heading = 0; steer = 0; speed = 1.5; bearing = 0; playerHP = 100; enemyHP = battleLevels[1].hp; torpedoes = []; lastTurn = null; combo = 0; bestRunCombo = 0; score = 0;
    track('battle_run_started', { source: 'choice', encounter: 1 });
    feedback('The boss is here!', 'success');
  }

  function nextEncounter(health) {
    track('battle_encounter_completed', { encounter, turns: turn, health, score, combo, bestRunCombo });
    const bonus = 150 + encounter * 25; score += bonus; reward({ points: bonus, combo, label: `${foe.name} cleared` }); encounter += 1; turn = 0; playerHP = Math.min(100, health + 14); enemy = { x: player.x < 6 ? 9.4 : 2.6, y: 1.8 + (encounter * 1.7) % 4.8 }; enemyHP = battleLevels[1 + ((encounter - 1) % (battleLevels.length - 1))].hp + Math.min(36, encounter * 4); lastTurn = null; feedback(`Another blob has arrived, you’ve been healed 14HP. You have ${score} points so far.`, 'success');
  }
  function endRun(text, reason = 'banked') { runOver = true; feedback(text); if (!recorded) { recorded = true; track('battle_run_ended', { reason, encounter, turns: turn, score, bestRunCombo, health: playerHP }); completeFreePlay({ score: Math.max(1, score), combo: bestRunCombo }); } }
  function restartSandbox() { beginFreePlayRun(); track('battle_run_started', { source: 'restart', encounter: 1 }); resetRunScore(); mode = 'sandbox'; encounter = 1; turn = 0; player = { x: 2, y: 4 }; enemy = { x: 8.7, y: 4.8 }; heading = 0; steer = 0; speed = 1.5; bearing = 0; playerHP = 100; enemyHP = battleLevels[1].hp; torpedoes = []; lastTurn = null; combo = 0; bestRunCombo = 0; score = 0; resolving = false; runOver = false; recorded = false; feedback('New sandbox run.'); }
  function tutorialHint() {
    track('battle_hint_used', { mode: 'tutorial', turn: turn + 1 });
    const lead = tutorialShots.findIndex(choice => choice.kind === 'lead');
    const safe = tutorialMoves.findIndex(choice => distance(add(player, choice.vector), player) > .7);
    feedback(`Try Dash ${Math.max(1, safe)}, then Vector ${String.fromCharCode(65 + lead)} to lead the orange destination.`);
  }

  $effect(() => { mode; encounter; turn; player; enemy; heading; steer; speed; bearing; selectedMove; selectedShot; torpedoes; lastTurn; showPlans; resolving; mobileArena; draw(); });
  onMount(() => {
    const media = window.matchMedia('(max-width: 600px)');
    const updateArena = event => mobileArena = event.matches;
    mobileArena = media.matches; media.addEventListener('change', updateArena); draw();
    return () => { clearTimeout(timer); clearTimeout(animationTimer); media.removeEventListener('change', updateArena); };
  });
</script>

<div class="battle-shell">
  {#if mode === 'tutorial'}
    <div class="game-grid tutorial-battle-grid">
      <div class="viewport battle-viewport" class:target-locked={projectedHit}><svg bind:this={svg} preserveAspectRatio={mobileArena ? 'xMidYMid slice' : 'xMidYMid meet'} role="img" aria-label="Guided card-based vector duel"></svg>{#if resolving}<div class="battle-resolution" role="status" aria-live="polite"><b>{resolutionPhase === 'moving' ? 'MOVE!' : 'FIRE!'}</b><span>{resolutionPhase === 'moving' ? 'Both blobs are moving…' : 'Watch the projectiles land…'}</span></div>{/if}<div class="battle-legend"><b>━━ your shot</b><span>┄┄ blob shot</span><i>┄ blob move</i></div></div>
      <div class="control-panel tutorial-vector-panel"><span class="eyebrow">STEP 1 · PICK YOUR MOVE</span><h3>Dodge &amp; Attack!</h3><fieldset><legend><b>1</b> Your movement</legend><div class="vector-cards move-cards">{#each tutorialMoves as option,index}<button class:active={selectedMove===index} aria-label={`Movement ${option.label}, ${vectorLabel(option.vector)}`} onclick={()=>selectMove(index)} disabled={resolving}><span>{option.label}</span><b>{index===0?'• STAY':vectorLabel(option.vector)}</b></button>{/each}</div></fieldset><fieldset><legend><b>2</b> Your projectile</legend><div class="vector-cards shot-cards">{#each tutorialShots as option,index}<button class:active={selectedShot===index} aria-label={`Projectile ${option.label}, ${vectorLabel(option.vector)}`} onclick={()=>selectShot(index)} disabled={resolving}><span>{option.label}</span><b>{vectorLabel(option.vector)}</b></button>{/each}</div></fieldset><p class="target-zone-hint">AIM HERE: the glowing zone shows where the blob will be after it moves.</p><div class="actions stage-actions"><button class="quiet hint-icon" onclick={tutorialHint} disabled={resolving} aria-label="Hint" title="Hint">💡</button><button class="primary" onclick={resolveTurn} disabled={resolving}>{resolving?'Resolving…':'Resolve turn ↗'}</button></div></div>
    </div>
  {:else if mode === 'choice'}
    <section class="battle-choice" aria-labelledby="battle-choice-title"><span class="battle-choice-icon">✦</span><h3 id="battle-choice-title">You’re ready.</h3><div><button class="primary" onclick={() => onPvp()}>Battle against your friends</button><button class="quiet" onclick={enterSandbox}>Fight the boss</button></div></section>
  {:else}
    <div class="battle-hud"><div class="fighter player"><div class="health"><i style={`width:${playerHP}%`}></i></div><b>{playerHP}</b></div><div class="round-chip"><small>BOSS RUN {encounter}</small><b>{turn + 1}</b><span>{combo ? `${combo}× RUN COMBO` : 'MOVE · AIM · FIRE'}</span></div><div class="fighter enemy"><div class="health"><i style={`width:${Math.max(0, enemyHP / (foe.hp + Math.min(36, encounter * 4)) * 100)}%`}></i></div><b>{enemyHP}</b></div></div>
    <div class="command-layout"><div class="viewport command-map" class:target-locked={projectedHit}><svg bind:this={svg} preserveAspectRatio={mobileArena ? 'xMidYMid slice' : 'xMidYMid meet'} role="img" aria-label="Vector boss battle"></svg></div><div class="command-rack">
      <section class="command-pane"><header><b>01 / MOVEMENT</b><span>Your blob</span></header><div class="movement-dial-layout"><button class="aim-dial turn-dial" class:dragging={steerDragging} onpointerdown={startSteer} onpointermove={moveSteer} onpointerup={endSteer} onpointercancel={endSteer} aria-label="Set turn angle"><i></i><span class="dial-line" style={`transform:rotate(${-Number(steer)}deg)`}></span><strong>{Number(steer)>0?'+':''}{steer}°</strong><small>TURN</small></button><label><span>Magnitude</span><output>{Number(speed).toFixed(1)}</output><input aria-label="Movement magnitude" type="range" min="0" max="2.6" step=".1" bind:value={speed} disabled={resolving||runOver}/></label></div><div class="mini-readouts"><span><b>{Math.round(heading)}°</b>heading</span><span><b>{vectorText(playerMove)}</b>move</span><span><b>{Math.round(wrap(heading+Number(steer)))}°</b>end heading</span></div></section>
      <section class="command-pane projectile-pane" class:target-locked={projectedHit}><header><b>02 / PROJECTILE</b><span>{projectedHit ? 'Target lined up!' : 'Independent aim'}</span></header><div class="aim-layout projectile-aim"><button class="aim-dial" class:dragging={aimDragging} onpointerdown={startAim} onpointermove={moveAim} onpointerup={endAim} onpointercancel={endAim} aria-label="Set projectile bearing"><i></i><span class="dial-line" style={`transform:rotate(${-Number(bearing)}deg)`}></span><strong>{Math.round(bearing)}°</strong><small>N</small></button><div class="aim-actions"><button onclick={aimAtEnemy}>Aim at blob</button><button class="lead-button" onclick={aimAtPrediction}>Lead target</button></div></div></section>
    </div></div>
    <div class="command-bar"><div><b>{runOver?'RUN RECORDED':resolving?'TURN IN MOTION':`TURN ${String(turn+1).padStart(2,'0')} · READY`}</b><span>Movement resolves before projectiles</span></div><div class="command-buttons">{#if runOver}<button class="primary" onclick={restartSandbox}>New run ↻</button>{:else}<button class="commit-test" onclick={resolveTurn} disabled={resolving}>{resolving?'RUNNING…':'EXECUTE TURN ↗'}</button><button class="quiet" onclick={()=>endRun('Your score has been added to the leaderboard!')}>Bank score</button>{/if}</div></div>
  {/if}
</div>
