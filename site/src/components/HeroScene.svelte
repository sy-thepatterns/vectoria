<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { appendFourierPath, artData, drawBlob } from '../fourier-art.js';
  let svg;
  onMount(() => {
    const s = d3.select(svg).attr('viewBox', '0 0 650 500');
    s.append('rect').attr('width', 650).attr('height', 500).attr('fill', '#1f6651');
    const grid = s.append('g').attr('stroke', '#cbe3cc').attr('opacity', .2);
    d3.range(0, 651, 25).forEach(x => grid.append('line').attr('x1', x).attr('x2', x).attr('y1', 0).attr('y2', 500));
    d3.range(0, 501, 25).forEach(y => grid.append('line').attr('x1', 0).attr('x2', 650).attr('y1', y).attr('y2', y));
    s.append('rect').attr('x', 53).attr('y', 62).attr('width', 525).attr('height', 372).attr('rx', 8).attr('fill', '#fff4d8').attr('stroke', '#211a2e').attr('stroke-width', 4).attr('transform', 'rotate(-2 325 250)');
    appendFourierPath(s.append('g').attr('transform', 'translate(530 125) scale(.9)'), artData.cloud, { fill: '#fffdf5', stroke: '#211a2e', width: 3, harmonics: 14 });
    [[175, 345, '#6dd6b0', artData.mountainA, 1.55], [455, 350, '#75c9ef', artData.mountainB, 1.8]].forEach(([x, y, fill, data, scale]) =>
      appendFourierPath(s.append('g').attr('transform', `translate(${x} ${y}) scale(${scale})`), data, { fill, stroke: '#251a3b', width: 2.3 / scale, harmonics: 14 }));
    s.append('path').attr('d', 'M0 375 Q105 335 210 375 T430 370 T650 360 V500 H0Z').attr('fill', '#f7f0dc').attr('stroke', '#251a3b').attr('stroke-width', 4);
    s.append('path').attr('d', 'M0 420 Q110 380 215 424 T430 415 T650 405 V500 H0Z').attr('fill', '#70dfba').attr('stroke', '#251a3b').attr('stroke-width', 4);
    appendFourierPath(s.append('g').attr('transform', 'translate(94 235)'), artData.spark, { fill: '#ffd33d', stroke: '#251a3b', width: 3, harmonics: 12 });
    const lamp = s.append('g').attr('transform', 'translate(566 80) rotate(-12)');
    appendFourierPath(lamp, artData.lampArm, { closed: false, fill: 'none', stroke: '#211a2e', width: 13, harmonics: 14 });
    appendFourierPath(lamp.append('g').attr('transform', 'translate(-2 8)'), artData.lampShade, { fill: '#ff5b1f', stroke: '#211a2e', width: 4, harmonics: 14 });
    appendFourierPath(s.append('g').attr('transform', 'translate(500 430) rotate(-16)'), artData.pencil, { fill: '#ff5b1f', stroke: '#211a2e', width: 3, harmonics: 12 });
    const blob = drawBlob(s, { x: 300, y: 387, scale: 1.18, fill: '#ff637f' });
    const loop = () => blob.transition().duration(950).ease(d3.easeCubicInOut).attr('transform','translate(300 377) scale(1.18,1.08)').transition().duration(950).ease(d3.easeCubicInOut).attr('transform','translate(300 387) scale(1.18)').on('end',loop); loop();
    return () => s.selectAll('*').interrupt();
  });
</script>
<div class="hero-art" aria-label="A colourful Fourier-drawn landscape and the Vectoria blob"><svg bind:this={svg} role="img"></svg></div>
