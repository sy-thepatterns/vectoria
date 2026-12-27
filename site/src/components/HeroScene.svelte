<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { appendFourierPath, artData, pathData } from '../fourier-art.js';
  let { completed = [], onShift = () => {}, onBattle = () => {}, onDuel = () => {} } = $props();
  let svg;
  let mobile = $state(false);
  const blobPath = pathData(artData.blob, { harmonics: 18, samples: 90, mutate: .55, seed: 17 });
  const flagPolePath = pathData(artData.flagPole, { closed: false, harmonics: 14, samples: 60, mutate: .25, seed: 81 });
  const flagPath = pathData(artData.flagCloth, { harmonics: 14, samples: 70, mutate: .35, seed: 82 });
  const shiftDone = $derived(completed.includes('shift'));
  const battleDone = $derived(completed.includes('battle'));
  const mapViewBox = $derived(mobile ? '250 0 400 780' : '0 0 900 500');
  const shiftPosition = $derived(mobile ? 'translate(350 122)' : 'translate(175 300)');
  const battlePosition = $derived(mobile ? 'translate(500 365)' : 'translate(465 205)');
  const duelPosition = $derived(mobile ? 'translate(390 610)' : 'translate(735 300)');
  const firstTrail = $derived(mobile ? 'M377 155 C438 190 447 288 497 327' : 'M208 286 C275 245 300 335 370 288 S405 185 450 205');
  const secondTrail = $derived(mobile ? 'M500 406 C445 462 445 538 412 564' : 'M505 212 C570 225 555 325 625 302 S670 245 694 274');
  onMount(() => {
    const media = window.matchMedia('(max-width: 600px)');
    const updateLayout = event => mobile = event.matches;
    mobile = media.matches;
    media.addEventListener('change', updateLayout);
    const s = d3.select(svg);
    s.append('path').attr('class', 'paper-sheet').attr('d', 'M24 35 Q120 17 225 31 T450 26 T675 34 T876 24 L886 458 Q760 480 650 467 T430 475 T210 466 T16 478 Z').attr('fill', '#fff4d8');
    const desktopScenery = s.append('g').attr('class', 'desktop-scenery');
    const mobileScenery = s.append('g').attr('class', 'mobile-scenery');
    const mountain = (group, points, fill = '#b8d4d2') => group.append('path').attr('d', `${points} Z`).attr('fill', fill).attr('stroke', '#251a3b').attr('stroke-width', 2.5).attr('stroke-linejoin', 'round');
    const tree = (group, x, y, scale = 1) => {
      const g = group.append('g').attr('transform', `translate(${x} ${y}) scale(${scale})`);
      g.append('path').attr('d', 'M0 38 L0 12 M-13 32 L0 8 L13 32 Z M-10 23 L0 2 L10 23 Z').attr('fill', '#76b88d').attr('stroke', '#251a3b').attr('stroke-width', 2).attr('stroke-linejoin', 'round');
      g.append('path').attr('d', 'M-3 38 L3 38 L3 30 L-3 30 Z').attr('fill', '#b77b5e').attr('stroke', '#251a3b').attr('stroke-width', 1.5);
    };
    const desktopRange = desktopScenery.append('g').attr('class', 'mountain-range');
    mountain(desktopRange, 'M45 178 L118 95 L160 142 L205 74 L270 178', '#b9d8d4');
    mountain(desktopRange, 'M630 178 L688 102 L730 145 L780 84 L856 178', '#c9dfe1');
    [92, 124, 156, 704, 736, 768].forEach((x, index) => tree(desktopScenery, x, index % 2 ? 250 : 266, .72));
    desktopScenery.append('path').attr('d', 'M92 330 C210 278 286 355 382 315 S555 273 690 330 S790 350 850 309').attr('fill', 'none').attr('stroke', '#82b6c4').attr('stroke-width', 7).attr('opacity', .7);
    const mobileRange = mobileScenery.append('g').attr('class', 'mountain-range');
    mountain(mobileRange, 'M255 205 L300 145 L328 180 L365 122 L410 205', '#b9d8d4');
    mountain(mobileRange, 'M500 505 L542 440 L570 475 L608 420 L650 505', '#c9dfe1');
    [275, 305, 590, 620, 280, 610].forEach((x, index) => tree(mobileScenery, x, [270, 300, 278, 308, 500, 530][index], .8));
    mobileScenery.append('path').attr('d', 'M270 430 C340 390 370 470 420 430 S505 388 628 450').attr('fill', 'none').attr('stroke', '#82b6c4').attr('stroke-width', 8).attr('opacity', .72);
    mobileScenery.append('path').attr('d', 'M272 430 C340 390 370 470 420 430 S505 388 628 450').attr('fill', 'none').attr('stroke', '#fff4d8').attr('stroke-width', 2).attr('stroke-dasharray', '2 10');
    mobileScenery.append('g').attr('class', 'map-label').attr('transform', 'translate(590 92)').call(group => { group.append('text').attr('text-anchor', 'middle').text('N'); group.append('path').attr('d', 'M0 10 L8 28 L0 24 L-8 28 Z').attr('fill', '#ffb08c').attr('stroke', '#251a3b').attr('stroke-width', 2); });
    s.append('path').attr('d', 'M55 110 C155 62 235 130 330 82 S505 58 594 106 S760 135 842 78').attr('fill', 'none').attr('stroke', '#e2d3b5').attr('stroke-width', 3).attr('stroke-dasharray', '4 11').attr('stroke-linecap', 'round');
    s.append('path').attr('d', 'M66 405 C175 360 250 424 348 390 S535 370 628 414 S760 430 836 382').attr('fill', 'none').attr('stroke', '#e2d3b5').attr('stroke-width', 3).attr('stroke-dasharray', '4 11').attr('stroke-linecap', 'round');
    [[80,102,.52],[815,405,.42]].forEach(([x,y,scale]) => appendFourierPath(s.append('g').attr('transform', `translate(${x} ${y}) scale(${scale})`), artData.spark, { fill: '#f4cf55', stroke: '#251a3b', width: 3 / scale, harmonics: 12 }));
    [[270,405,'#76d4b0',artData.mountainA,.62],[625,115,'#82c7e5',artData.mountainB,.54]].forEach(([x,y,fill,data,scale]) => appendFourierPath(s.append('g').attr('transform', `translate(${x} ${y}) scale(${scale})`), data, { fill, stroke: '#251a3b', width: 2.5 / scale, harmonics: 14 }));
    const compass=s.append('g').attr('transform','translate(790 120) scale(.72)');
    appendFourierPath(compass,artData.spark,{fill:'#ffb08c',stroke:'#251a3b',width:3.5,mutate:.35,seed:22});
    compass.append('text').attr('y',-30).attr('text-anchor','middle').attr('font-size',11).attr('font-weight',900).attr('fill','#251a3b').text('N');
    return () => { media.removeEventListener('change', updateLayout); s.selectAll('*').interrupt(); };
  });
  $effect(() => {
    if (!svg) return;
    d3.select(svg).select('.paper-sheet').attr('d', mobile
      ? 'M245 -10 L655 -10 L655 738 Q585 754 520 742 T385 752 T245 740 Z'
      : 'M24 35 Q120 17 225 31 T450 26 T675 34 T876 24 L886 458 Q760 480 650 467 T430 475 T210 466 T16 478 Z');
  });
</script>
<div class="hero-art adventure-paper" class:mobile-map={mobile} aria-label="Vectoria adventure map"><svg bind:this={svg} viewBox={mapViewBox} preserveAspectRatio="xMidYMid meet" role="img"></svg><svg class="trail-path" viewBox={mapViewBox} preserveAspectRatio="xMidYMid meet" aria-label="Adventure trail"><path class:reached={shiftDone} d={firstTrail}/><path class:reached={battleDone} d={secondTrail}/><g class:active={!shiftDone} class:done={shiftDone} class="trail-node trail-shift" transform={shiftPosition} role="button" tabindex="0" onclick={onShift} onkeydown={event => (event.key === 'Enter' || event.key === ' ') && onShift()}><circle class="node-backdrop" r="38"/><g class="node-icon flag-icon" transform="translate(-2 2) scale(.72)"><path d={flagPolePath}/><path class="flag-cloth" d={flagPath}/></g><text class="trail-label" text-anchor="middle" y="61">SHIFT</text><text class="trail-subtitle" text-anchor="middle" y="77">THE CROOKED MAP</text></g><g class:active={shiftDone&&!battleDone} class:done={battleDone} class:locked={!shiftDone} class="trail-node trail-battle" transform={battlePosition} role="button" tabindex={shiftDone ? '0' : '-1'} aria-disabled={!shiftDone} onclick={() => shiftDone && onBattle()} onkeydown={event => shiftDone && (event.key === 'Enter' || event.key === ' ') && onBattle()}><circle class="node-backdrop" r="55"/><g class="node-icon blob-icon" transform="scale(.82)"><path class="blob-body purple" d={blobPath}/><circle cx="-11" cy="-8" r="3"/><circle cx="11" cy="-8" r="3"/><path class="blob-smile" d="M-11 5 Q0 15 11 5"/></g><text class="trail-label" text-anchor="middle" y="82">BATTLE</text></g><g class:active={battleDone} class:locked={!battleDone} class="trail-node trail-duel" transform={duelPosition} role="button" tabindex={battleDone ? '0' : '-1'} aria-disabled={!battleDone} onclick={() => battleDone && onDuel()} onkeydown={event => battleDone && (event.key === 'Enter' || event.key === ' ') && onDuel()}><circle class="node-backdrop" r="88"/><g class="node-icon duel-blob duel-left" transform="translate(-30 7) scale(.58)"><path class="blob-body coral" d={blobPath}/><circle cx="-11" cy="-8" r="4"/><circle cx="11" cy="-8" r="4"/></g><g class="node-icon duel-blob duel-right" transform="translate(30 -8) scale(.58)"><path class="blob-body purple" d={blobPath}/><circle cx="-11" cy="-8" r="4"/><circle cx="11" cy="-8" r="4"/></g><path class="duel-spark" d="M0 -25 L7 -7 L24 0 L7 7 L0 25 L-7 7 L-24 0 L-7 -7 Z"/><text class="trail-label" text-anchor="middle" y="116">DUEL</text></g></svg></div>
