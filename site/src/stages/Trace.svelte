<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { traceLevels, traceTools } from '../config.js';
  import { clamp, periodicWaveValue, pulseTraceCheck } from '../rules.js';

  let { feedback, complete } = $props();
  const presets=[
    [{amplitude:55,frequency:3,phase:0}],
    [{amplitude:26,frequency:3.69,phase:188},{amplitude:72,frequency:1,phase:194}],
    [{amplitude:37,frequency:1.5,phase:79},{amplitude:21,frequency:3.65,phase:63},{amplitude:83,frequency:.51,phase:336}]
  ];
  const targets=[
    [{amplitude:55,frequency:3,phase:0}],
    [{amplitude:26,frequency:3.69,phase:188},{amplitude:72,frequency:1,phase:194}],
    [{amplitude:37,frequency:1.5,phase:79},{amplitude:21,frequency:3.65,phase:63},{amplitude:83,frequency:.51,phase:336}]
  ];
  const profiles=['sine','triangle','smooth-square'];
  let world,level=$state(0),selectedTool=$state('rope'),selectedWave=$state(0);
  let assignments=$state({}),running=$state(false),collision=$state(null),walker=$state(null);
  const challenge=$derived(traceLevels[level]);
  const active=$derived(assignments[challenge.obstacles[selectedWave]?.id]);

  function profileOrders(count,prefix=[]){
    if(prefix.length===count)return[prefix];
    return profiles.flatMap(profile=>prefix.includes(profile)?[]:profileOrders(count,[...prefix,profile]));
  }
  function targetEnvelopeY(x){
    const u=(x-challenge.startX)/(challenge.finishX-challenge.startX);
    return Math.max(...profileOrders(challenge.obstacles.length).map(order=>
      challenge.baseline-targets[level].reduce((sum,item,index)=>
        sum+item.amplitude*periodicWaveValue(order[index],item.frequency*u+item.phase/360),0)
    ))+10;
  }

  function terrainY(x){
    if(level===0){
      const u=(clamp(x,challenge.startX,challenge.finishX)-challenge.startX)/(challenge.finishX-challenge.startX);
      return 280-40*Math.max(0,Math.sin(2*Math.PI*3*u));
    }
    return targetEnvelopeY(clamp(x,challenge.startX,challenge.finishX));
  }
  function waveName(profile){return profile==='sine'?'sine wave':profile==='triangle'?'triangle wave':'smooth square wave'}
  function value(item,x){
    const u=(x-challenge.startX)/(challenge.finishX-challenge.startX);
    return item.amplitude*periodicWaveValue(traceTools[item.tool].profile,item.frequency*u+item.phase/360);
  }
  function componentY(item,x){return challenge.baseline-value(item,x)}
  function combinedY(x){return challenge.baseline-Object.values(assignments).reduce((sum,item)=>sum+value(item,x),0)}
  function points(fn,start=challenge.startX,end=challenge.finishX){return d3.range(start,end+2,2).map(x=>[x,fn(x)])}
  function allWavesPlaced(){return challenge.obstacles.every(slot=>assignments[slot.id])}

  function selectTool(id){if(!running){selectedTool=id;feedback(`${traceTools[id].label} creates a full-width ${waveName(traceTools[id].profile)}.`)}}
  function dragTool(event,id){selectTool(id);event.dataTransfer.effectAllowed='copy';event.dataTransfer.setData('text/plain',id)}
  function place(index,tool){
    if(running)return;const slot=challenge.obstacles[index];
    if(challenge.uniqueTools&&Object.entries(assignments).some(([id,item])=>id!==slot.id&&item.tool===tool)){
      feedback(`${traceTools[tool].label} is already in the mixer. Choose a different wave shape.`);return;
    }
    assignments={...assignments,[slot.id]:{tool,...presets[level][index]}};
    selectedWave=index;collision=null;walker=null;
    feedback(`Wave ${index+1} now spans the whole terrain. Tune its amplitude, frequency, and phase.`,'success');
  }
  function firstEmpty(){const index=challenge.obstacles.findIndex(slot=>!assignments[slot.id]);return index<0?selectedWave:index}
  function dropTerrain(event){event.preventDefault();if(!running)place(firstEmpty(),event.dataTransfer.getData('text/plain')||selectedTool)}
  function update(index,changes,announce=false){
    const slot=challenge.obstacles[index],item=assignments[slot.id];if(!item||running)return;
    const next={...item,...changes};
    next.amplitude=clamp(Math.round(next.amplitude),5,100);
    next.frequency=clamp(Math.round(next.frequency*100)/100,.5,5);
    next.phase=((Math.round(next.phase)%360)+360)%360;
    assignments={...assignments,[slot.id]:next};collision=null;walker=null;
    if(announce)feedback(`Wave ${index+1}: amplitude ${next.amplitude}, frequency ${next.frequency}, phase ${next.phase}°.`);
  }
  function reset(){if(!running){assignments={};selectedWave=0;collision=null;walker=null;feedback('The wave mixer has been reset.')}}
  function fitSelected(){
    const slot=challenge.obstacles[selectedWave],item=assignments[slot.id];if(!item||running)return;
    assignments={...assignments,[slot.id]:{...item,...targets[level][selectedWave]}};
    collision=null;walker=null;
    feedback(`Wave ${selectedWave+1} restored to a safe fit. You can run now or keep experimenting.`,'success');
  }
  function firstBlobTerrainCollision(){
    const startY=combinedY(challenge.startX),groundY=terrainY(challenge.startX);
    if(startY>groundY+10)return{ok:false,index:0,obstacle:challenge.obstacles[0],reason:'start-terrain',collisionX:challenge.startX,collisionY:groundY};
    // The blob launches from the wave endpoint. Ignore tiny endpoint/tangent
    // mismatches during the first 24 px, then apply ordinary collision.
    for(let x=challenge.startX+24;x<=challenge.finishX;x+=2){
      if(combinedY(x)>terrainY(x)+8){
        const index=challenge.obstacles.reduce((best,slot,next)=>{
          const a=assignments[challenge.obstacles[best].id],b=assignments[slot.id];
          return Math.abs(value(b,x))>Math.abs(value(a,x))?next:best;
        },0);
        return{ok:false,index,obstacle:challenge.obstacles[index],reason:'terrain',collisionX:x,collisionY:terrainY(x)};
      }
    }
    return null;
  }
  function message(outcome){
    if(outcome.reason==='missing')return`Wave ${outcome.index+1} is empty. Add the required wave first.`;
    if(outcome.reason==='tool')return`Wave ${outcome.index+1} needs a different waveform.`;
    if(outcome.reason==='parameters')return`Wave ${outcome.index+1} has invalid settings.`;
    if(outcome.reason==='duplicate')return'Use different waveform shapes so each component contributes something new.';
    if(outcome.reason==='start-terrain')return'The wave starts inside the terrain. Lift its left endpoint slightly; an exact ground match is not required.';
    return`The blob touched terrain near x = ${Math.round(outcome.collisionX)}. Make a small adjustment or use “Fit selected wave” to continue.`;
  }
  function handleX(item){
    const phase=item.phase/360,frequency=item.frequency;
    let u=(.25-phase)/frequency;while(u<.08)u+=1/frequency;while(u>.92)u-=1/frequency;
    return challenge.startX+clamp(u,.08,.92)*(challenge.finishX-challenge.startX);
  }
  function drawBlob(s){
    const p=walker||{x:challenge.startX,y:allWavesPlaced()?combinedY(challenge.startX):terrainY(challenge.startX)},g=s.append('g').attr('id','walker').attr('transform',`translate(${p.x} ${p.y-19})`);
    g.append('ellipse').attr('rx',21).attr('ry',19).attr('fill','#ffa3c4').attr('stroke','white').attr('stroke-width',2);
    g.selectAll('circle').data([-7,7]).join('circle').attr('cx',d=>d).attr('cy',-3).attr('r',3).attr('fill','#1c2c37');
    g.append('path').attr('d','M-9 16 L-12 27 M9 16 L12 27').attr('stroke','#ffa3c4').attr('stroke-width',4);
  }
  function drawHandle(s,index,item){
    const x=handleX(item),y=componentY(item,x),colour=traceTools[item.tool].colour;
    const g=s.append('g').attr('transform',`translate(${x} ${y})`).style('cursor','ew-resize')
      .call(d3.drag().on('start',()=>selectedWave=index).on('drag',event=>{
        const u=clamp((event.x-challenge.startX)/(challenge.finishX-challenge.startX),0,1);
        update(index,{phase:(.25-item.frequency*u)*360});
      }).on('end',()=>update(index,{},true)));
    g.append('circle').attr('r',selectedWave===index?10:8).attr('fill','#102a38').attr('stroke',colour).attr('stroke-width',3);
  }
  function draw(){
    if(!world)return;const s=d3.select(world).attr('viewBox','0 0 720 400');s.selectAll('*').remove();
    const gradient=s.append('defs').append('linearGradient').attr('id','trace-sky').attr('x2',0).attr('y2',1);
    gradient.append('stop').attr('stop-color','#396f83');gradient.append('stop').attr('offset',1).attr('stop-color','#c8dbc3');
    s.append('rect').attr('width',720).attr('height',400).attr('fill','url(#trace-sky)');
    for(const y of [90,150,210,270])s.append('line').attr('x1',35).attr('x2',685).attr('y1',y).attr('y2',y).attr('stroke','#dff8f2').attr('opacity',.14);
    const line=d3.line().curve(d3.curveLinear);
    const ground=line(d3.range(0,722,2).map(x=>[x,terrainY(x)]));
    s.append('path').attr('d',`${ground} L720 400 L0 400Z`).attr('fill','#6fa67d').attr('stroke','#c3e2a6').attr('stroke-width',4);
    if(level===0)[89,306,522].forEach((x,index)=>s.append('text').attr('x',x).attr('y',terrainY(x)-12).attr('text-anchor','middle').attr('fill','#dff8f2').attr('font-size',9).attr('font-weight',900).text(`REPEAT ${index+1}`));
    if(level===1)s.append('text').attr('x',360).attr('y',48).attr('text-anchor','middle').attr('fill','#dff8f2').attr('font-size',10).attr('font-weight',900).text('BROAD SHAPE + SMALL RIPPLE');
    if(level===2)s.append('text').attr('x',360).attr('y',48).attr('text-anchor','middle').attr('fill','#dff8f2').attr('font-size',10).attr('font-weight',900).text('MAKE THE WHITE SUM ECHO THIS CONTOUR');
    challenge.obstacles.forEach((slot,index)=>{const item=assignments[slot.id];if(!item)return;
      s.append('path').attr('d',line(points(x=>componentY(item,x)))).attr('fill','none').attr('stroke',traceTools[item.tool].colour).attr('stroke-width',5).attr('opacity',.55).attr('pointer-events','none');drawHandle(s,index,item);
    });
    if(Object.keys(assignments).length)s.append('path').attr('d',line(points(combinedY))).attr('fill','none').attr('stroke','#f3fff8').attr('stroke-width',8).attr('stroke-linecap','round').attr('pointer-events','none');
    s.append('text').attr('x',35).attr('y',terrainY(35)+31).attr('fill','#8ce8eb').attr('font-size',9).attr('font-weight',900).text('START');
    s.append('text').attr('x',685).attr('y',terrainY(685)-12).attr('text-anchor','middle').attr('fill','#8ce8eb').attr('font-size',9).attr('font-weight',900).text('FINISH');
    if(collision){const g=s.append('g').attr('transform',`translate(${collision.x} ${collision.y})`);g.append('circle').attr('r',24).attr('fill','none').attr('stroke','#ff748c').attr('stroke-width',4).attr('stroke-dasharray','5 4');g.append('path').attr('d','M-9 -9 L9 9 M9 -9 L-9 9').attr('stroke','#ff748c').attr('stroke-width',5)}
    const badge=s.append('g').attr('transform','translate(18 18)');badge.append('rect').attr('width',170).attr('height',28).attr('rx',14).attr('fill','#102a38dd').attr('stroke','#8ce8eb');badge.append('text').attr('x',85).attr('y',18).attr('text-anchor','middle').attr('fill','#dff8f2').attr('font-size',11).attr('font-weight',900).text(`WAVES ${Object.keys(assignments).length} / ${challenge.obstacles.length}`);drawBlob(s);
  }
  function play(){
    if(running)return;collision=null;walker=null;draw();let outcome=pulseTraceCheck(challenge,assignments);if(outcome.ok)outcome=firstBlobTerrainCollision()||outcome;
    const stop=outcome.ok?challenge.finishX:(outcome.collisionX||challenge.startX),pts=points(combinedY,challenge.startX,stop),last=pts.at(-1);
    const path=d3.select(world).append('path').attr('d',d3.line()(pts)).attr('fill','none').attr('stroke','none'),node=path.node();running=true;
    d3.select(world).select('#walker').raise().transition().duration(Math.max(1200,(stop-35)*4)).ease(d3.easeLinear).attrTween('transform',()=>t=>{const p=node.getPointAtLength(t*node.getTotalLength());return`translate(${p.x} ${p.y-19})`}).on('end',()=>{path.remove();running=false;
      if(!outcome.ok){walker={x:last[0],y:last[1]};collision={x:last[0],y:outcome.collisionY??terrainY(last[0])};selectedWave=outcome.index;draw();feedback(message(outcome))}
      else if(level<traceLevels.length-1){level++;assignments={};selectedWave=0;collision=null;walker=null;feedback(level===1?'One wave tuned. Now watch two full-width waves add together.':'Two waves combined. Now mix three different shapes into one route.','success')}
      else{feedback('TRACE complete! Three periodic waves superposed into one terrain-clearing route.','success');complete()}
    });
  }
  function hint(){
    const missing=challenge.obstacles.findIndex(slot=>!assignments[slot.id]);if(missing>=0){feedback(challenge.obstacles[missing].tool==='any'?`Choose an unused wave shape for wave ${missing+1}.`:`Add the ${waveName(traceTools[challenge.obstacles[missing].tool].profile)} as wave ${missing+1}.`);return}
    const wrong=challenge.obstacles.findIndex(slot=>assignments[slot.id].tool!==slot.tool);if(wrong>=0){feedback(`Wave ${wrong+1} needs the ${waveName(traceTools[challenge.obstacles[wrong].tool].profile)}.`);return}
    if(level===0)feedback('Count the three equal hills: try frequency 3. Keep phase at 0°, then raise amplitude toward 55.');
    else feedback(level===1?'The broad component is close. Make small frequency or phase adjustments until the white sum follows the terrain.':'Settings begin near the target. Select the colour that differs most from the terrain contour and make a small adjustment.');
  }
  $effect(()=>{assignments;level;selectedWave;collision;walker;draw()});
  onMount(draw);
</script>

<div class="game-grid">
  <div class="viewport terrain drop-terrain"><svg bind:this={world} role="img" aria-label="Periodic component waves and their white superposition over terrain" ondragover={event=>event.preventDefault()} ondrop={dropTerrain}></svg></div>
  <div class="control-panel">
    <span class="eyebrow">DIFFICULTY {level+1} · {challenge.difficulty} · {level+1} / {traceLevels.length}</span>
    <h3>{challenge.instruction}</h3>
    <p>{level===0?'Choose any wave shape. It begins safely fitted to the three repeating hills.':'Every coloured wave begins close to a safe fit; the thick white curve is their sum.'} Sliders are optional exploration.</p>
    <div class="tool-list" role="group" aria-label="Draggable wave shapes">
      {#each Object.entries(traceTools) as [id,tool]}<button class="choice-card trace-tool" class:active={selectedTool===id} style={`--tool-colour:${tool.colour}`} draggable="true" ondragstart={event=>dragTool(event,id)} onclick={()=>selectTool(id)} aria-pressed={selectedTool===id}><span class="tool-icon">{tool.icon}</span><span><b>{tool.label}</b><small>{waveName(tool.profile)}</small></span></button>{/each}
    </div>
    <div class="interval-help"><b>Superposition</b><span>Wᵢ(x) = Aᵢ φᵢ(fᵢx + θᵢ)</span><span><b>L(x) = Σ Wᵢ(x)</b> · the white route</span></div>
    <div class="placements">{#each challenge.obstacles as slot,index}{@const item=assignments[slot.id]}<button class:active={selectedWave===index} onclick={()=>{selectedWave=index;if(!item)place(index,selectedTool)}}>Wave {index+1}: <b>{item?waveName(traceTools[item.tool].profile):'empty'}</b></button>{/each}</div>
    {#if active}<div class="wave-controls">
      <label><span>Amplitude <b>{active.amplitude}</b></span><input type="range" min="5" max="100" value={active.amplitude} oninput={event=>update(selectedWave,{amplitude:+event.currentTarget.value})}></label>
      <label><span>Frequency <b>{active.frequency.toFixed(2)}</b></span><input type="range" min=".5" max="5" step=".01" value={active.frequency} oninput={event=>update(selectedWave,{frequency:+event.currentTarget.value})}></label>
      <label><span>Phase <b>{active.phase}°</b></span><input type="range" min="0" max="359" value={active.phase} oninput={event=>update(selectedWave,{phase:+event.currentTarget.value})}></label>
    </div>{:else}<div class="interval-help"><b>Add wave 1</b><span>Select the required card, then click the empty wave slot or drag the card onto the terrain.</span></div>{/if}
    <div class="actions"><button class="primary" disabled={running} onclick={play}>Run the journey ↗</button><button class="quiet" disabled={running||!active} onclick={fitSelected}>Fit selected wave</button><button class="quiet" disabled={running} onclick={reset}>Reset mixer</button><button class="quiet" onclick={hint}>A little hint</button></div>
  </div>
</div>

<style>
  .wave-controls{display:grid;gap:.7rem;padding:.85rem;border:1px solid #376579;border-radius:12px;background:#183b49}
  .wave-controls label{display:grid;gap:.25rem}.wave-controls span{display:flex;justify-content:space-between;font-size:.82rem}.wave-controls input{width:100%;accent-color:#8ce8eb}
</style>
