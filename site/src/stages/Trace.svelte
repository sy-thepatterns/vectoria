<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { traceLevels, traceTools } from '../config.js';
  import { clamp, traceCheck, waveValue } from '../rules.js';

  let { feedback, complete } = $props();
  let world, level = $state(0), selected = $state('rope'), active = $state('gap');
  let assignments = $state({}), running = $state(false);
  let draggingWave = null;
  const challenge = $derived(traceLevels[level]);
  const activeObstacle = $derived(challenge.obstacles.find(obstacle => obstacle.id === active) || challenge.obstacles[0]);
  const baseRoute = [[35,294],[90,270],[130,260],[170,270],[220,300],[260,275],[300,240],[349,197],[410,235],[463,295],[486,295],[486,145],[530,145],[575,250],[630,235],[685,225]];

  function baselineY(x) {
    for (let i=1;i<baseRoute.length;i++) {
      const [x1,y1]=baseRoute[i-1],[x2,y2]=baseRoute[i];
      if (x<=x2) return y1+(y2-y1)*((x-x1)/(x2-x1));
    }
    return baseRoute.at(-1)[1];
  }

  function wavePoints(toolId,start,end) {
    const tool=traceTools[toolId],width=Math.max(1,end-start);
    const xs=d3.range(start,end+2,Math.max(2,width/40));
    if(xs.at(-1)!==end)xs.push(end);
    return xs.map(x=>[x,baselineY(x)-tool.height*waveValue(tool.profile,clamp((x-start)/width,0,1))]);
  }

  function routePoints(stopX=685) {
    return d3.range(35,stopX+2,2).map(x=>{
      let offset=0;
      for(const answer of Object.values(assignments)){
        if(x<answer.start||x>answer.end)continue;
        const tool=traceTools[answer.tool],t=(x-answer.start)/(answer.end-answer.start);
        offset=Math.max(offset,tool.height*waveValue(tool.profile,t));
      }
      return[x,baselineY(x)-offset];
    });
  }

  function selectTool(toolId) {
    if(running)return;
    selected=toolId;
    const tool=traceTools[toolId];
    feedback(`${tool.label}: fixed ${tool.profile} wave, peak ${tool.height}, span ${tool.span}. Drag it onto the terrain.`);
    d3.select(world).select('#walker').interrupt().transition().duration(300).ease(d3.easeCubicOut)
      .attr('transform',`translate(${baseRoute[0][0]} ${baseRoute[0][1]-tool.height})`)
      .transition().duration(350).ease(d3.easeCubicIn)
      .attr('transform',`translate(${baseRoute[0][0]} ${baseRoute[0][1]})`);
  }

  function startToolDrag(event,toolId){
    selectTool(toolId);
    event.dataTransfer.effectAllowed='copy';
    event.dataTransfer.setData('text/plain',toolId);
  }

  function nearestObstacle(x){
    return challenge.obstacles.find(obstacle=>x>=obstacle.zone[0]&&x<=obstacle.zone[1])
      || [...challenge.obstacles].sort((a,b)=>Math.abs(x-(a.zone[0]+a.zone[1])/2)-Math.abs(x-(b.zone[0]+b.zone[1])/2))[0];
  }

  function placeWave(obstacle,toolId,centreX=(obstacle.zone[0]+obstacle.zone[1])/2){
    const tool=traceTools[toolId];
    const start=clamp(centreX-tool.span/2,obstacle.zone[0],obstacle.zone[1]-tool.span);
    assignments={...assignments,[obstacle.id]:{tool:toolId,start,end:start+tool.span}};
    active=obstacle.id;
    feedback(`${tool.label} placed on ${obstacle.label}. Drag the coloured wave left or right to position it.`,'success');
  }

  function terrainDrop(event){
    event.preventDefault();
    if(running)return;
    const toolId=event.dataTransfer.getData('text/plain')||selected;
    const x=d3.pointer(event,world)[0];
    placeWave(nearestObstacle(x),toolId,x);
  }

  function beginWaveDrag(event,obstacle,answer){
    if(running)return;
    event.preventDefault();
    event.stopPropagation();
    active=obstacle.id;
    const x=d3.pointer(event,world)[0];
    draggingWave={pointerId:event.pointerId,obstacle,toolId:answer.tool,offset:x-answer.start};
    world.setPointerCapture?.(event.pointerId);
  }

  function moveWave(event){
    if(!draggingWave||event.pointerId!==draggingWave.pointerId)return;
    const {obstacle,toolId,offset}=draggingWave,tool=traceTools[toolId];
    const start=clamp(d3.pointer(event,world)[0]-offset,obstacle.zone[0],obstacle.zone[1]-tool.span);
    assignments={...assignments,[obstacle.id]:{tool:toolId,start,end:start+tool.span}};
  }

  function endWaveDrag(event){
    if(!draggingWave||event.pointerId!==draggingWave.pointerId)return;
    world.releasePointerCapture?.(event.pointerId);
    const obstacle=draggingWave.obstacle;
    draggingWave=null;
    feedback(`${obstacle.label}: wave positioned. You can drag it again at any time.`,'success');
  }

  function drawBlob(s){
    const blob=s.append('g').attr('id','walker').attr('transform',`translate(${baseRoute[0][0]} ${baseRoute[0][1]})`);
    blob.append('ellipse').attr('rx',21).attr('ry',19).attr('fill','#ffa3c4').attr('stroke','white').attr('stroke-width',2);
    blob.selectAll('circle').data([-7,7]).join('circle').attr('cx',d=>d).attr('cy',-3).attr('r',3).attr('fill','#1c2c37');
    blob.append('path').attr('d','M-9 16 L-12 27 M9 16 L12 27').attr('stroke','#ffa3c4').attr('stroke-width',4);
  }

  function drawWorld(){
    if(!world)return;
    const s=d3.select(world).attr('viewBox','0 0 720 400');s.selectAll('*').remove();
    const defs=s.append('defs'),sky=defs.append('linearGradient').attr('id','trace-sky').attr('x2',0).attr('y2',1);
    sky.append('stop').attr('stop-color','#396f83');sky.append('stop').attr('offset',1).attr('stop-color','#c8dbc3');
    s.append('rect').attr('width',720).attr('height',400).attr('fill','url(#trace-sky)');
    s.append('circle').attr('cx',621).attr('cy',63).attr('r',30).attr('fill','#f9d995');
    s.append('path').attr('d','M0 312 Q70 310 101 267 Q148 252 184 300 Q226 317 246 288 Q286 205 329 209 Q381 207 413 305 L486 305 L486 144 L530 144 Q555 155 578 250 Q611 268 720 230 L720 400 L0 400Z').attr('fill','#6fa67d').attr('stroke','#c3e2a6').attr('stroke-width',4);
    const line=d3.line();

    for(const obstacle of challenge.obstacles){
      const lanePoints=d3.range(obstacle.zone[0],obstacle.zone[1]+2,3).map(x=>[x,baselineY(x)]);
      s.append('path').attr('d',line(lanePoints)).attr('fill','none').attr('stroke',active===obstacle.id?'#ffda92':'#d9f5ec').attr('stroke-width',3).attr('stroke-dasharray','7 6').attr('pointer-events','none');
      s.append('text').attr('x',(obstacle.zone[0]+obstacle.zone[1])/2).attr('y',Math.min(...lanePoints.map(p=>p[1]))-14).attr('text-anchor','middle').attr('fill','#f4fbf5').attr('font-size',12).attr('font-weight',800).text(assignments[obstacle.id]?obstacle.label.toUpperCase():`DROP ON ${obstacle.label.toUpperCase()}`);

      const answer=assignments[obstacle.id];
      if(!answer)continue;
      const tool=traceTools[answer.tool],points=wavePoints(answer.tool,answer.start,answer.end),group=s.append('g').attr('class','placed-wave');
      group.append('path').attr('d',line(points)).attr('fill','none').attr('stroke',tool.colour).attr('stroke-width',7).attr('stroke-linecap','round').attr('pointer-events','none');
      group.append('path').attr('d',line(points)).attr('fill','none').attr('stroke','transparent').attr('stroke-width',30).attr('class','wave-drag-target').on('pointerdown',event=>beginWaveDrag(event,obstacle,answer));
      for(const x of [answer.start,answer.end])group.append('circle').attr('cx',x).attr('cy',baselineY(x)).attr('r',7).attr('fill',tool.colour).attr('stroke','#102a38').attr('stroke-width',2).attr('pointer-events','none');
      const centre=(answer.start+answer.end)/2,peakY=Math.min(...points.map(p=>p[1]));
      group.append('g').attr('transform',`translate(${centre} ${peakY-20})`).attr('pointer-events','none')
        .call(g=>{g.append('rect').attr('x',-34).attr('y',-12).attr('width',68).attr('height',22).attr('rx',11).attr('fill','#102a38dd').attr('stroke',tool.colour);g.append('text').attr('text-anchor','middle').attr('dy',4).attr('fill',tool.colour).attr('font-size',10).attr('font-weight',900).text('↔ DRAG')});
    }
    drawBlob(s);
  }

  function play(){
    if(running)return;
    const outcome=traceCheck(challenge,assignments);
    if(outcome.reason==='missing'){feedback(`Drag an item onto ${outcome.obstacle.label} first.`);return}
    running=true;
    const stopX=outcome.ok?685:outcome.obstacle.end[1];
    const path=d3.select(world).append('path').attr('d',d3.line()(routePoints(stopX))).attr('fill','none').attr('stroke','none'),node=path.node();
    d3.select(world).select('#walker').raise().transition().duration(Math.max(1500,(stopX-35)*5)).ease(d3.easeLinear)
      .attrTween('transform',()=>t=>{const p=node.getPointAtLength(t*node.getTotalLength());return`translate(${p.x} ${p.y})`})
      .on('end',()=>{
        path.remove();running=false;
        if(!outcome.ok){const reason=outcome.reason==='tool'?'item':'wave position';feedback(`Stopped at ${outcome.obstacle.label}. The ${reason} needs another look.`)}
        else if(level<traceLevels.length-1){level++;assignments={};active=traceLevels[level].obstacles[0].id;feedback('Made it through! The next route needs more coordinated waves.','success')}
        else{feedback('TRACE complete! The blob followed the exact waves you positioned.','success');complete()}
      });
  }

  function clearAll(){if(!running){assignments={};active=challenge.obstacles[0].id}}
  function hint(){const o=activeObstacle;feedback(`For ${o.label}, choose a wave with the right height and shape, then drag the whole overlay until it covers the obstacle.`)}
  $effect(()=>{assignments;active;level;drawWorld()});
  onMount(drawWorld);
</script>

<div class="game-grid">
  <div class="viewport terrain drop-terrain">
    <svg bind:this={world} role="img" aria-label="Terrain where complete waves can be dropped and repositioned"
      ondragover={event=>event.preventDefault()} ondrop={terrainDrop}
      onpointermove={moveWave} onpointerup={endWaveDrag} onpointercancel={endWaveDrag}></svg>
  </div>
  <div class="control-panel">
    <span class="eyebrow">DIFFICULTY {level+1} · {challenge.difficulty} · {level+1} / {traceLevels.length}</span>
    <h3>Drag a complete jump into place.</h3>
    <p>Drag an item card onto a dashed terrain section. Then drag its coloured wave left or right—the peak and length stay fixed.</p>
    <div class="tool-list" role="group" aria-label="Draggable movement profiles">
      {#each Object.entries(traceTools) as [id,tool]}
        <button class="choice-card trace-tool" class:active={selected===id} style={`--tool-colour:${tool.colour}`}
          draggable="true" ondragstart={event=>startToolDrag(event,id)} onclick={()=>selectTool(id)} aria-pressed={selected===id}>
          <span class="tool-icon">{tool.icon}</span><span><b>{tool.label}</b><small>{tool.profile} · peak {tool.height} · span {tool.span}</small></span>
        </button>
      {/each}
    </div>
    <div class="interval-help"><b>One draggable wave</b><span>Its shape is (w((x-a)/L)). Dragging changes only the start (a); the fixed span (L) determines the end automatically.</span></div>
    <div class="placements">
      {#each challenge.obstacles as obstacle}
        {@const answer=assignments[obstacle.id]}
        <button class:active={active===obstacle.id} onclick={()=>active=obstacle.id}>{obstacle.label}: <b>{answer?`${traceTools[answer.tool].label} · ${Math.round(answer.start)}→${Math.round(answer.end)}`:'empty'}</b></button>
      {/each}
    </div>
    <button class="quiet place-accessible" disabled={running} onclick={()=>placeWave(activeObstacle,selected)}>Place selected on {activeObstacle.label}</button>
    <div class="actions"><button class="primary" disabled={running} onclick={play}>Follow the waves ↗</button><button class="quiet" disabled={running} onclick={clearAll}>Clear</button><button class="quiet" onclick={hint}>A little hint</button></div>
  </div>
</div>
