<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { traceLevels, traceTools } from '../config.js';
  import { clamp, traceCheck, waveValue } from '../rules.js';

  let { feedback, complete } = $props();
  let world, level = $state(0), selected = $state('rope'), active = $state('gap');
  let assignments = $state({}), running = $state(false);
  const challenge = $derived(traceLevels[level]);
  const baseRoute = [[35,294],[90,270],[130,260],[170,270],[220,300],[260,275],[300,240],[349,197],[410,235],[463,295],[486,295],[486,145],[530,145],[575,250],[630,235],[685,225]];

  function baselineY(x) {
    for (let i = 1; i < baseRoute.length; i++) {
      const [x1,y1] = baseRoute[i-1], [x2,y2] = baseRoute[i];
      if (x <= x2) return y1 + (y2-y1) * ((x-x1)/(x2-x1));
    }
    return baseRoute.at(-1)[1];
  }

  function wavePoints(toolId, start, end) {
    const tool = traceTools[toolId], width = Math.max(1, end-start);
    const xs = d3.range(start, end+2, Math.max(2,width/40));
    if (xs.at(-1) !== end) xs.push(end);
    return xs.map(x => [x, baselineY(x) - tool.height * waveValue(tool.profile, clamp((x-start)/width,0,1))]);
  }

  function routePoints(stopX=685) {
    return d3.range(35,stopX+2,2).map(x => {
      let offset=0;
      for (const answer of Object.values(assignments)) {
        if (!Number.isFinite(answer.start) || !Number.isFinite(answer.end) || x<answer.start || x>answer.end) continue;
        const tool=traceTools[answer.tool], t=(x-answer.start)/(answer.end-answer.start);
        offset=Math.max(offset,tool.height*waveValue(tool.profile,t));
      }
      return [x,baselineY(x)-offset];
    });
  }

  function intervalClick(event,obstacle) {
    if (running) return;
    active=obstacle.id;
    const x=clamp(d3.pointer(event,world)[0],obstacle.zone[0],obstacle.zone[1]);
    const answer=assignments[obstacle.id];
    if (!answer || Number.isFinite(answer.end) || answer.tool!==selected) {
      assignments={...assignments,[obstacle.id]:{tool:selected,start:x,end:null}};
      feedback(`${obstacle.label}: start marked. Click farther right on the same overlay to mark the end.`);
    } else if (x<=answer.start+24) {
      feedback('The end must be farther right than the start so the wave has a visible interval.');
    } else {
      assignments={...assignments,[obstacle.id]:{...answer,end:x}};
      feedback(`${obstacle.label}: complete jump interval marked.`,'success');
    }
  }

  function drawBlob(s) {
    const blob=s.append('g').attr('id','walker').attr('transform',`translate(${baseRoute[0][0]} ${baseRoute[0][1]})`);
    blob.append('ellipse').attr('rx',21).attr('ry',19).attr('fill','#ffa3c4').attr('stroke','white').attr('stroke-width',2);
    blob.selectAll('circle').data([-7,7]).join('circle').attr('cx',d=>d).attr('cy',-3).attr('r',3).attr('fill','#1c2c37');
    blob.append('path').attr('d','M-9 16 L-12 27 M9 16 L12 27').attr('stroke','#ffa3c4').attr('stroke-width',4);
  }

  function drawWorld() {
    if (!world) return;
    const s=d3.select(world).attr('viewBox','0 0 720 400'); s.selectAll('*').remove();
    const defs=s.append('defs'), sky=defs.append('linearGradient').attr('id','trace-sky').attr('x2',0).attr('y2',1);
    sky.append('stop').attr('stop-color','#396f83'); sky.append('stop').attr('offset',1).attr('stop-color','#c8dbc3');
    s.append('rect').attr('width',720).attr('height',400).attr('fill','url(#trace-sky)');
    s.append('circle').attr('cx',621).attr('cy',63).attr('r',30).attr('fill','#f9d995');
    s.append('path').attr('d','M0 312 Q70 310 101 267 Q148 252 184 300 Q226 317 246 288 Q286 205 329 209 Q381 207 413 305 L486 305 L486 144 L530 144 Q555 155 578 250 Q611 268 720 230 L720 400 L0 400Z').attr('fill','#6fa67d').attr('stroke','#c3e2a6').attr('stroke-width',4);
    const line=d3.line();

    for (const obstacle of challenge.obstacles) {
      const lanePoints=d3.range(obstacle.zone[0],obstacle.zone[1]+2,3).map(x=>[x,baselineY(x)]);
      const lane=s.append('g').attr('class',`wave-lane ${active===obstacle.id?'active':''}`).attr('tabindex',0).attr('role','button')
        .attr('aria-label',`${obstacle.label}: click to mark wave start and end`)
        .on('click',event=>intervalClick(event,obstacle))
        .on('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();active=obstacle.id;feedback(`Use the terrain overlay for ${obstacle.label} to mark the interval.`)}});
      lane.append('path').attr('d',line(lanePoints)).attr('fill','none').attr('stroke','transparent').attr('stroke-width',30);
      lane.append('path').attr('d',line(lanePoints)).attr('fill','none').attr('stroke',active===obstacle.id?'#ffda92':'#d9f5ec').attr('stroke-width',3).attr('stroke-dasharray','7 6').attr('pointer-events','none');
      lane.append('text').attr('x',(obstacle.zone[0]+obstacle.zone[1])/2).attr('y',Math.min(...lanePoints.map(p=>p[1]))-14).attr('text-anchor','middle').attr('fill','#f4fbf5').attr('font-size',12).attr('font-weight',800).attr('pointer-events','none').text(obstacle.label.toUpperCase());

      const answer=assignments[obstacle.id];
      if (!answer) continue;
      const end=Number.isFinite(answer.end)?answer.end:obstacle.zone[1];
      s.append('path').attr('d',line(wavePoints(answer.tool,answer.start,end))).attr('fill','none').attr('stroke',traceTools[answer.tool].colour).attr('stroke-width',6).attr('stroke-linecap','round').attr('stroke-dasharray',Number.isFinite(answer.end)?null:'9 7').attr('pointer-events','none');
      for (const [name,x] of [['START',answer.start],['END',answer.end]]) {
        if (!Number.isFinite(x)) continue;
        s.append('circle').attr('cx',x).attr('cy',baselineY(x)).attr('r',7).attr('fill','#ffda92').attr('stroke','#102a38').attr('stroke-width',2).attr('pointer-events','none');
        s.append('text').attr('x',x).attr('y',baselineY(x)+24).attr('text-anchor','middle').attr('fill','#fff3cd').attr('font-size',10).attr('pointer-events','none').text(name);
      }
    }
    drawBlob(s);
  }

  function selectTool(toolId) {
    if (running) return;
    selected=toolId;
    if (!challenge.obstacles.some(o=>o.id===active)) active=challenge.obstacles[0].id;
    const tool=traceTools[toolId];
    feedback(`${tool.label}: fixed ${tool.profile} profile, ${tool.height} units high. Now mark its interval on the terrain.`);
    d3.select(world).select('#walker').interrupt().transition().duration(320).ease(d3.easeCubicOut)
      .attr('transform',`translate(${baseRoute[0][0]} ${baseRoute[0][1]-tool.height})`)
      .transition().duration(360).ease(d3.easeCubicIn).attr('transform',`translate(${baseRoute[0][0]} ${baseRoute[0][1]})`);
  }

  function play() {
    if (running) return;
    const outcome=traceCheck(challenge,assignments);
    if (outcome.reason==='missing'){feedback(`Mark a start and end at ${outcome.obstacle.label} first.`);return}
    if (outcome.reason==='interval'){feedback(`Finish the interval at ${outcome.obstacle.label} by marking its end.`);return}
    running=true;
    const stopX=outcome.ok?685:outcome.obstacle.end[1];
    const path=d3.select(world).append('path').attr('d',d3.line()(routePoints(stopX))).attr('fill','none').attr('stroke','none'), node=path.node();
    d3.select(world).select('#walker').raise().transition().duration(Math.max(1500,(stopX-35)*5)).ease(d3.easeLinear)
      .attrTween('transform',()=>t=>{const p=node.getPointAtLength(t*node.getTotalLength());return `translate(${p.x} ${p.y})`})
      .on('end',()=>{
        path.remove();running=false;
        if(!outcome.ok){const reason=outcome.reason==='tool'?'item':outcome.reason==='start'?'start point':'end point';feedback(`Stopped at ${outcome.obstacle.label}. The ${reason} needs another look.`)}
        else if(level<traceLevels.length-1){level++;assignments={};active=traceLevels[level].obstacles[0].id;feedback('Made it through! The next route asks you to coordinate more wave intervals.','success')}
        else{feedback('TRACE complete! The blob followed the exact waves you placed on the terrain.','success');complete()}
      });
  }

  function clearAll(){if(!running){assignments={};active=challenge.obstacles[0].id}}
  function hint(){const o=challenge.obstacles.find(x=>x.id===active)||challenge.obstacles[0];feedback(`For ${o.label}, compare the required height and shape, then place one complete wave from left to right.`)}
  $effect(()=>{assignments;active;level;drawWorld()});
  onMount(drawWorld);
</script>

<div class="game-grid">
  <div class="viewport terrain"><svg bind:this={world} role="img" aria-label="Terrain with clickable wave-placement overlays and a blob"></svg></div>
  <div class="control-panel">
    <span class="eyebrow">DIFFICULTY {level+1} · {challenge.difficulty} · {level+1} / {traceLevels.length}</span>
    <h3>Place the jump on the terrain.</h3>
    <p>Click an item to see its fixed peak. On a dashed terrain overlay, click once for <b>start</b> and again farther right for <b>end</b>.</p>
    <div class="tool-list" role="group" aria-label="Movement profiles">
      {#each Object.entries(traceTools) as [id,tool]}
        <button class="choice-card trace-tool" class:active={selected===id} style={`--tool-colour:${tool.colour}`} onclick={()=>selectTool(id)} aria-pressed={selected===id}>
          <span class="tool-icon">{tool.icon}</span><span><b>{tool.label}</b><small>{tool.profile} wave · peak {tool.height}</small></span>
        </button>
      {/each}
    </div>
    <div class="interval-help"><b>Why start and end?</b><span>The fixed wave is mapped onto the interval [start, end]. Those endpoints determine where the complete jump happens.</span></div>
    <div class="placements">
      {#each challenge.obstacles as obstacle}
        {@const answer=assignments[obstacle.id]}
        <button class:active={active===obstacle.id} onclick={()=>active=obstacle.id}>{obstacle.label}: <b>{answer?`${traceTools[answer.tool].label} · ${Math.round(answer.start)}→${Number.isFinite(answer.end)?Math.round(answer.end):'?'}`:'not marked'}</b></button>
      {/each}
    </div>
    <div class="actions"><button class="primary" disabled={running} onclick={play}>Follow the waves ↗</button><button class="quiet" disabled={running} onclick={clearAll}>Clear</button><button class="quiet" onclick={hint}>A little hint</button></div>
  </div>
</div>
