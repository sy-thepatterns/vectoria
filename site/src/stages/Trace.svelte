<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { traceLevels, traceTools } from '../config.js';
  import { clamp, localizedPulseValue, pulseTraceCheck } from '../rules.js';

  let { feedback, complete } = $props();
  const terrain = [[35,294],[90,270],[130,260],[170,270],[220,300],[260,275],[300,240],[349,197],[410,235],[463,295],[486,295],[486,145],[530,145],[575,250],[630,235],[685,225]];
  const presets = [
    [{center:115,width:125,amplitude:72}],
    [{center:315,width:260,amplitude:90},{center:390,width:220,amplitude:100}],
    [{center:135,width:200,amplitude:120},{center:315,width:260,amplitude:90},{center:390,width:220,amplitude:100},{center:545,width:210,amplitude:195}]
  ];
  const baseline=315;
  let world, level=$state(0), selectedTool=$state('rope'), selectedPulse=$state(0);
  let assignments=$state({}), running=$state(false), collision=$state(null), walker=$state(null);
  const challenge=$derived(traceLevels[level]);
  const active=$derived(assignments[challenge.obstacles[selectedPulse]?.id]);

  function terrainY(x){
    for(let i=1;i<terrain.length;i++){const [x1,y1]=terrain[i-1],[x2,y2]=terrain[i];if(x<=x2)return y1+(y2-y1)*(x-x1)/(x2-x1)}
    return terrain.at(-1)[1];
  }
  function name(profile){return profile==='sine'?'sine pulse':profile==='triangle'?'triangle pulse':'smooth square pulse'}
  function lift(item,x){
    if(!item)return 0;
    return item.amplitude*localizedPulseValue(traceTools[item.tool].profile,(x-(item.center-item.width/2))/item.width);
  }
  function componentY(item,x){return baseline-lift(item,x)}
  function combinedY(x){return baseline-Object.values(assignments).reduce((sum,item)=>sum+lift(item,x),0)}
  function obstacleAt(x){return challenge.collisionZones.findIndex(zone=>x>=zone.clearance[0]&&x<=zone.clearance[1])}
  // The wave is a trajectory, never a collider. Away from an obstacle the
  // blob rolls on the ground; over an obstacle its feet follow the wave.
  function routeY(x){return obstacleAt(x)>=0?combinedY(x):terrainY(x)}
  function points(fn,start=35,end=685){return d3.range(start,end+2,2).map(x=>[x,fn(x)])}

  function selectTool(id){if(running)return;selectedTool=id;feedback(`${traceTools[id].label} makes a ${name(traceTools[id].profile)}. Drop it into a numbered circle.`)}
  function dragTool(event,id){selectTool(id);event.dataTransfer.effectAllowed='copy';event.dataTransfer.setData('text/plain',id)}
  function place(index,tool){
    if(running)return;const obstacle=challenge.obstacles[index];
    assignments={...assignments,[obstacle.id]:{tool,...presets[level][index]}};
    selectedPulse=index;collision=null;walker=null;
    feedback(`${traceTools[tool].label} placed. Drag its crest, or tune position, width, and amplitude.`,'success');
  }
  function nearest(x){return challenge.obstacles.reduce((best,item,i)=>Math.abs(x-item.socket[0])<Math.abs(x-challenge.obstacles[best].socket[0])?i:best,0)}
  function dropTerrain(event){event.preventDefault();if(!running)place(nearest(d3.pointer(event,world)[0]),event.dataTransfer.getData('text/plain')||selectedTool)}
  function update(index,changes,announce=false){
    const obstacle=challenge.obstacles[index],item=assignments[obstacle.id];if(!item||running)return;
    const next={...item,...changes};
    next.center=clamp(Math.round(next.center),obstacle.bounds[0],obstacle.bounds[1]);
    next.width=clamp(Math.round(next.width),70,320);next.amplitude=clamp(Math.round(next.amplitude),35,210);
    assignments={...assignments,[obstacle.id]:next};collision=null;walker=null;
    if(announce)feedback(`Wave ${index+1}: position ${next.center}, width ${next.width}, amplitude ${next.amplitude}.`);
  }
  function reset(){if(!running){assignments={};selectedPulse=0;collision=null;walker=null;feedback('All three wave slots are empty again.')}}
  function firstBlobTerrainCollision(){
    for(const zone of challenge.collisionZones){
      for(let x=zone.clearance[0];x<=zone.clearance[1];x+=2){
        const blobFeetY=routeY(x);
        if(blobFeetY>terrainY(x)+1){
          const index=zone.pulses.reduce((best,next)=>{
            const bestItem=assignments[challenge.obstacles[best].id],nextItem=assignments[challenge.obstacles[next].id];
            return Math.abs(nextItem.center-x)<Math.abs(bestItem.center-x)?next:best;
          },zone.pulses[0]);
          return{ok:false,obstacle:challenge.obstacles[index],index,reason:'terrain',collisionX:x,collisionY:terrainY(x)};
        }
      }
    }
    return null;
  }
  function message(outcome){
    if(outcome.reason==='missing')return `Wave slot ${outcome.index+1} is empty. Drop an item into its circle.`;
    if(outcome.reason==='tool')return `Wave ${outcome.index+1} has the wrong shape for this terrain. Try another item.`;
    if(outcome.reason==='parameters')return `Wave ${outcome.index+1} has invalid settings. Reset it and try again.`;
    return `The blob touched the terrain near x = ${Math.round(outcome.collisionX)}. The wave itself is safe—move pulse ${outcome.index+1}, make it wider, or increase its amplitude.`;
  }
  function drawBlob(s){
    const p=walker||{x:challenge.startX,y:terrainY(challenge.startX)},g=s.append('g').attr('id','walker').attr('transform',`translate(${p.x} ${p.y-19})`);
    g.append('ellipse').attr('rx',21).attr('ry',19).attr('fill','#ffa3c4').attr('stroke','white').attr('stroke-width',2);
    g.selectAll('circle').data([-7,7]).join('circle').attr('cx',d=>d).attr('cy',-3).attr('r',3).attr('fill','#1c2c37');
    g.append('path').attr('d','M-9 16 L-12 27 M9 16 L12 27').attr('stroke','#ffa3c4').attr('stroke-width',4);
  }
  function socket(s,index){
    const obstacle=challenge.obstacles[index],item=assignments[obstacle.id],tool=item&&traceTools[item.tool];
    const colour=tool?tool.colour:(challenge.showToolHint?traceTools[obstacle.tool].colour:'#e5f7f1');
    const g=s.append('g').attr('transform',`translate(${obstacle.socket[0]} ${obstacle.socket[1]})`).style('cursor','pointer')
      .on('click',()=>{selectedPulse=index;if(!item)place(index,selectedTool)})
      .on('dragover',event=>event.preventDefault()).on('drop',event=>{event.preventDefault();event.stopPropagation();place(index,event.dataTransfer.getData('text/plain')||selectedTool)});
    g.append('circle').attr('r',24).attr('fill',item?'#102a38ee':'#102a3855').attr('stroke',colour).attr('stroke-width',selectedPulse===index?5:3).attr('stroke-dasharray',item?null:'6 5');
    if(tool)g.append('text').attr('text-anchor','middle').attr('dy',7).attr('fill',colour).attr('font-size',22).attr('font-weight',900).text(tool.icon);
    g.append('circle').attr('cx',-18).attr('cy',-18).attr('r',9).attr('fill','#102a38').attr('stroke',colour);
    g.append('text').attr('x',-18).attr('y',-14).attr('text-anchor','middle').attr('fill',colour).attr('font-size',10).attr('font-weight',900).text(index+1);
  }
  function crest(s,index,item){
    const colour=traceTools[item.tool].colour,g=s.append('g').attr('transform',`translate(${item.center} ${componentY(item,item.center)})`).style('cursor','ew-resize')
      .call(d3.drag().on('start',()=>selectedPulse=index).on('drag',event=>update(index,{center:event.x})).on('end',()=>update(index,{},true)));
    g.append('circle').attr('r',selectedPulse===index?10:8).attr('fill','#102a38').attr('stroke',colour).attr('stroke-width',3);
    g.append('path').attr('d','M-5 0 H5 M-5 0 L-2 -3 M-5 0 L-2 3 M5 0 L2 -3 M5 0 L2 3').attr('stroke',colour).attr('fill','none');
  }
  function draw(){
    if(!world)return;const s=d3.select(world).attr('viewBox','0 0 720 400');s.selectAll('*').remove();
    const gradient=s.append('defs').append('linearGradient').attr('id','trace-sky').attr('x2',0).attr('y2',1);
    gradient.append('stop').attr('stop-color','#396f83');gradient.append('stop').attr('offset',1).attr('stop-color','#c8dbc3');
    s.append('rect').attr('width',720).attr('height',400).attr('fill','url(#trace-sky)');
    s.append('path').attr('d','M0 312 Q70 310 101 267 Q148 252 184 300 Q226 317 246 288 Q286 205 329 209 Q381 207 413 305 L486 305 L486 144 L530 144 Q555 155 578 250 Q611 268 720 230 L720 400 L0 400Z').attr('fill','#6fa67d').attr('stroke','#c3e2a6').attr('stroke-width',4);
    const line=d3.line();
    challenge.obstacles.forEach((obstacle,index)=>{const item=assignments[obstacle.id];if(!item)return;const start=item.center-item.width/2,end=item.center+item.width/2;
      s.append('path').attr('d',line(points(x=>componentY(item,x),start,end))).attr('fill','none').attr('stroke',traceTools[item.tool].colour).attr('stroke-width',7).attr('stroke-linejoin','round').attr('stroke-linecap','round').attr('opacity',.78);crest(s,index,item);
    });
    if(Object.keys(assignments).length)s.append('path').attr('d',line(points(combinedY))).attr('fill','none').attr('stroke','#f3fff8').attr('stroke-width',3).attr('stroke-dasharray','7 5');
    challenge.obstacles.forEach((_,index)=>socket(s,index));
    s.append('text').attr('x',challenge.startX).attr('y',terrainY(challenge.startX)+31).attr('fill','#8ce8eb').attr('font-size',9).attr('font-weight',900).text('START');
    s.append('text').attr('x',challenge.finishX).attr('y',terrainY(challenge.finishX)-12).attr('text-anchor','middle').attr('fill','#8ce8eb').attr('font-size',9).attr('font-weight',900).text('FINISH');
    if(collision){const g=s.append('g').attr('transform',`translate(${collision.x} ${collision.y})`);g.append('circle').attr('r',24).attr('fill','none').attr('stroke','#ff748c').attr('stroke-width',4).attr('stroke-dasharray','5 4');g.append('path').attr('d','M-9 -9 L9 9 M9 -9 L-9 9').attr('stroke','#ff748c').attr('stroke-width',5)}
    const badge=s.append('g').attr('transform','translate(18 18)');badge.append('rect').attr('width',165).attr('height',28).attr('rx',14).attr('fill','#102a38dd').attr('stroke','#8ce8eb');badge.append('text').attr('x',82).attr('y',18).attr('text-anchor','middle').attr('fill','#dff8f2').attr('font-size',11).attr('font-weight',900).text(`WAVES ${Object.keys(assignments).length} / ${challenge.obstacles.length} PLACED`);drawBlob(s);
  }
  function play(){
    if(running)return;collision=null;walker=null;draw();let outcome=pulseTraceCheck(challenge,assignments);if(outcome.ok)outcome=firstBlobTerrainCollision()||outcome;
    const stop=outcome.ok?challenge.finishX:(outcome.collisionX||challenge.startX),pts=points(routeY,challenge.startX,stop),last=pts.at(-1);
    const path=d3.select(world).append('path').attr('d',d3.line()(pts)).attr('fill','none').attr('stroke','none'),node=path.node();running=true;
    d3.select(world).select('#walker').raise().transition().duration(Math.max(1200,(stop-35)*4)).ease(d3.easeLinear).attrTween('transform',()=>t=>{const p=node.getPointAtLength(t*node.getTotalLength());return`translate(${p.x} ${p.y-19})`}).on('end',()=>{path.remove();running=false;
      if(!outcome.ok){walker={x:last[0],y:last[1]};collision={x:last[0],y:outcome.collisionY??terrainY(last[0])};selectedPulse=outcome.index;draw();feedback(message(outcome))}
      else if(level<traceLevels.length-1){level++;assignments={};selectedPulse=0;collision=null;walker=null;feedback(level===1?'One wave tuned! Now overlap two waves—their heights add together.':'Two waves combined! Now build the complete four-wave journey.','success')}
      else{feedback('TRACE complete! Four localized waves combined into one successful route.','success');complete()}
    });
  }
  function hint(){
    const missing=challenge.obstacles.findIndex(o=>!assignments[o.id]);if(missing>=0){feedback(`Put ${traceTools[challenge.obstacles[missing].tool].label} in circle ${missing+1}.`);return}
    const wrong=challenge.obstacles.findIndex(o=>assignments[o.id].tool!==o.tool);if(wrong>=0){feedback(`Circle ${wrong+1} needs the ${name(traceTools[challenge.obstacles[wrong].tool].profile)}.`);return}
    feedback('Run the journey. At a collision, centre that pulse over the hill, widen its base, or raise its amplitude.');
  }
  $effect(()=>{assignments;level;selectedPulse;collision;walker;draw()});
  onMount(draw);
</script>

<div class="game-grid">
  <div class="viewport terrain drop-terrain"><svg bind:this={world} role="img" aria-label="Three localized waves combining into one route over three terrain obstacles" ondragover={event=>event.preventDefault()} ondrop={dropTerrain}></svg></div>
  <div class="control-panel">
    <span class="eyebrow">DIFFICULTY {level+1} · {challenge.difficulty} · {level+1} / {traceLevels.length}</span>
    <h3>{challenge.instruction}</h3>
    <p>Drop one item into each circle. Tune its pulse; overlapping pulses add to form the bright route. Waves are safe—the blob only collides with terrain.</p>
    <div class="tool-list" role="group" aria-label="Draggable wave shapes">
      {#each Object.entries(traceTools) as [id,tool]}
        <button class="choice-card trace-tool" class:active={selectedTool===id} style={`--tool-colour:${tool.colour}`} draggable="true" ondragstart={event=>dragTool(event,id)} onclick={()=>selectTool(id)} aria-pressed={selectedTool===id}><span class="tool-icon">{tool.icon}</span><span><b>{tool.label}</b><small>{name(tool.profile)}</small></span></button>
      {/each}
    </div>
    <div class="interval-help"><b>How the waves combine</b><span>Pᵢ(x) = Aᵢ φᵢ((x − Cᵢ) / Wᵢ)</span><span><b>Route L(x) = Σ Pᵢ(x) · {challenge.obstacles.length} {challenge.obstacles.length===1?'wave':'waves'}</b></span></div>
    <div class="placements">{#each challenge.obstacles as obstacle,index}{@const item=assignments[obstacle.id]}<button class:active={selectedPulse===index} onclick={()=>{selectedPulse=index;if(!item)place(index,selectedTool)}}>Wave {index+1}: <b>{item?name(traceTools[item.tool].profile):'empty'}</b></button>{/each}</div>
    {#if active}
      <div class="wave-controls">
        <label><span>Position <b>{active.center}</b></span><input type="range" min={challenge.obstacles[selectedPulse].bounds[0]} max={challenge.obstacles[selectedPulse].bounds[1]} value={active.center} oninput={event=>update(selectedPulse,{center:+event.currentTarget.value})}></label>
        <label><span>Width <b>{active.width}</b></span><input type="range" min="70" max="320" value={active.width} oninput={event=>update(selectedPulse,{width:+event.currentTarget.value})}></label>
        <label><span>Amplitude <b>{active.amplitude}</b></span><input type="range" min="35" max="210" value={active.amplitude} oninput={event=>update(selectedPulse,{amplitude:+event.currentTarget.value})}></label>
      </div>
    {:else}<div class="interval-help"><b>Select a wave slot</b><span>Its position, width, and amplitude controls will appear here.</span></div>{/if}
    <div class="actions"><button class="primary" disabled={running} onclick={play}>Run the journey ↗</button><button class="quiet" disabled={running} onclick={reset}>Reset waves</button><button class="quiet" onclick={hint}>A little hint</button></div>
  </div>
</div>

<style>
  .wave-controls{display:grid;gap:.7rem;padding:.85rem;border:1px solid #376579;border-radius:12px;background:#183b49}
  .wave-controls label{display:grid;gap:.25rem}.wave-controls span{display:flex;justify-content:space-between;font-size:.82rem}.wave-controls input{width:100%;accent-color:#8ce8eb}
</style>
