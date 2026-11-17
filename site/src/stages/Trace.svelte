<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { traceLevels, traceTools } from '../config.js';
  import { clamp, traceCheck, waveValue } from '../rules.js';

  let { feedback, complete } = $props();
  let world, level = $state(0), selected = $state('rope'), active = $state('small');
  let assignments = $state({}), running = $state(false);
  let collision = $state(null), walkerPosition = $state(null);
  const challenge = $derived(traceLevels[level]);
  const activeObstacle = $derived(challenge.obstacles.find(obstacle => obstacle.id === active) || challenge.obstacles[0]);
  const activeAnswer = $derived(assignments[active]);
  const baseRoute = [[35,294],[90,270],[130,260],[170,270],[220,300],[260,275],[300,240],[349,197],[410,235],[463,295],[486,295],[486,145],[530,145],[575,250],[630,235],[685,225]];
  const minimumWidth = 50;

  function baselineY(x) {
    for(let i=1;i<baseRoute.length;i++){
      const[x1,y1]=baseRoute[i-1],[x2,y2]=baseRoute[i];
      if(x<=x2)return y1+(y2-y1)*((x-x1)/(x2-x1));
    }
    return baseRoute.at(-1)[1];
  }

  function wavePoints(toolId,start,end){
    const tool=traceTools[toolId],width=Math.max(1,end-start);
    const xs=d3.range(start,end+2,Math.max(2,width/48));
    if(xs.at(-1)!==end)xs.push(end);
    return xs.map(x=>[x,baselineY(x)-tool.height*waveValue(tool.profile,clamp((x-start)/width,0,1))]);
  }

  function routePoints(stopX=685){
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

  function selectTool(toolId){
    if(running)return;
    selected=toolId;
    const tool=traceTools[toolId],answer=assignments[activeObstacle.id];
    const[start,end]=answer?[answer.start,answer.end]:activeObstacle.defaultInterval;
    const peakX=(start+end)/2,peakY=baselineY(peakX)-tool.height;
    feedback(`${tool.label}: ${tool.profile} profile, peak ${tool.height}. Drop it on a hill, then drag both endpoints.`);
    d3.select(world).select('#walker').interrupt().transition().duration(350).ease(d3.easeCubicOut)
      .attr('transform',`translate(${peakX} ${peakY})`)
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
      ||[...challenge.obstacles].sort((a,b)=>{
        const am=(a.clearance[0]+a.clearance[1])/2,bm=(b.clearance[0]+b.clearance[1])/2;
        return Math.abs(x-am)-Math.abs(x-bm);
      })[0];
  }

  function placeWave(obstacle,toolId){
    const[start,end]=obstacle.defaultInterval;
    assignments={...assignments,[obstacle.id]:{tool:toolId,start,end}};
    active=obstacle.id;collision=null;walkerPosition=null;
    feedback(`${traceTools[toolId].label} placed on ${obstacle.label}. Drag START and END until the wave covers the full hill.`,'success');
  }

  function terrainDrop(event){
    event.preventDefault();
    if(running)return;
    const toolId=event.dataTransfer.getData('text/plain')||selected;
    placeWave(nearestObstacle(d3.pointer(event,world)[0]),toolId);
  }

  function updateEndpoint(obstacleId,kind,value,announce=false){
    if(running)return;
    const obstacle=challenge.obstacles.find(item=>item.id===obstacleId),answer=assignments[obstacleId];
    if(!obstacle||!answer)return;
    let start=answer.start,end=answer.end;
    if(kind==='start')start=clamp(Math.round(value),obstacle.bounds[0],end-minimumWidth);
    else end=clamp(Math.round(value),start+minimumWidth,obstacle.bounds[1]);
    assignments={...assignments,[obstacleId]:{...answer,start,end}};
    active=obstacleId;collision=null;walkerPosition=null;
    if(announce)feedback(`Wave ${obstacle.order}: START ${start}, END ${end}. Run the journey when it covers the climb and landing.`);
  }

  function drawBlob(s){
    const position=walkerPosition||{x:baseRoute[0][0],y:baseRoute[0][1]};
    const blob=s.append('g').attr('id','walker').attr('transform',`translate(${position.x} ${position.y})`);
    blob.append('ellipse').attr('rx',21).attr('ry',19).attr('fill','#ffa3c4').attr('stroke','white').attr('stroke-width',2);
    blob.selectAll('circle').data([-7,7]).join('circle').attr('cx',d=>d).attr('cy',-3).attr('r',3).attr('fill','#1c2c37');
    blob.append('path').attr('d','M-9 16 L-12 27 M9 16 L12 27').attr('stroke','#ffa3c4').attr('stroke-width',4);
  }

  function waveHandle(s,obstacle,answer,kind){
    const x=answer[kind],y=baselineY(x),isStart=kind==='start';
    const colour=isStart?'#ffda92':'#a8f0b8',label=isStart?'START':'END';
    const g=s.append('g').attr('class','wave-handle').attr('transform',`translate(${x} ${y})`)
      .style('cursor','ew-resize')
      .call(d3.drag()
        .on('start',event=>{event.sourceEvent?.stopPropagation();active=obstacle.id})
        .on('drag',event=>updateEndpoint(obstacle.id,kind,event.x))
        .on('end',()=>updateEndpoint(obstacle.id,kind,assignments[obstacle.id][kind],true)));
    g.append('line').attr('y1',-24).attr('y2',18).attr('stroke',colour).attr('stroke-width',3);
    g.append('circle').attr('r',10).attr('fill',colour).attr('stroke','#102a38').attr('stroke-width',3);
    g.append('path').attr('d','M-4 0 H4 M-1 -3 L-4 0 L-1 3 M1 -3 L4 0 L1 3').attr('fill','none').attr('stroke','#102a38').attr('stroke-width',1.5);
    g.append('text').attr('y',30).attr('text-anchor','middle').attr('fill',colour).attr('font-size',9).attr('font-weight',900).text(label);
  }

  function collisionMessage(outcome){
    const n=outcome.obstacle.order,name=outcome.obstacle.label;
    if(outcome.reason==='missing')return `The blob ran into hill ${n}: ${name} has no wave yet. Drop an item there first.`;
    if(outcome.reason==='late-start')return `The blob hit the front of hill ${n}. Drag START left so the wave begins before the climb.`;
    if(outcome.reason==='early-end')return `The blob landed too early on hill ${n}. Drag END right until it clears the far side.`;
    if(outcome.reason==='tool')return `The blob could not clear hill ${n} with that profile. Try the item shaped for ${name}.`;
    if(outcome.reason==='bounds')return `Wave ${n} has left its terrain section. Move its endpoint back toward the hill.`;
    return `Wave ${n} has an invalid interval. Keep START to the left of END.`;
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
      const[clearStart,clearEnd]=obstacle.clearance,answer=assignments[obstacle.id];
      const hill=d3.range(clearStart,clearEnd+2,3).map(x=>[x,baselineY(x)]);
      s.append('path').attr('d',line(hill)).attr('fill','none')
        .attr('stroke',active===obstacle.id?'#ffda92':'#d9f5ec')
        .attr('stroke-width',challenge.showClearance?4:2)
        .attr('stroke-dasharray',answer?null:'7 6').attr('opacity',answer ? .45 : .9).attr('pointer-events','none');
      s.append('text').attr('x',(clearStart+clearEnd)/2).attr('y',Math.min(...hill.map(point=>point[1]))-14)
        .attr('text-anchor','middle').attr('fill','#f4fbf5').attr('font-size',12).attr('font-weight',800)
        .text(answer?`${obstacle.order} · ${obstacle.label.toUpperCase()}`:`DROP WAVE ${obstacle.order} · ${obstacle.label.toUpperCase()}`);

      if(!answer){
        if(challenge.showToolHint){
          const expected=traceTools[obstacle.tool];
          s.append('text').attr('x',(clearStart+clearEnd)/2).attr('y',Math.max(baselineY(clearStart),baselineY(clearEnd))+40)
            .attr('text-anchor','middle').attr('fill',expected.colour).attr('font-size',10).attr('font-weight',800)
            .text(`TRY ${expected.label.toUpperCase()}`);
        }
        continue;
      }

      const tool=traceTools[answer.tool],points=wavePoints(answer.tool,answer.start,answer.end),group=s.append('g').attr('class','adjustable-wave');
      group.append('path').attr('d',line(points)).attr('fill','none').attr('stroke',tool.colour).attr('stroke-width',8)
        .attr('stroke-linecap','round').style('cursor','pointer').on('click',()=>active=obstacle.id);
      const centre=(answer.start+answer.end)/2,peakY=Math.min(...points.map(point=>point[1]));
      group.append('g').attr('transform',`translate(${centre} ${peakY-20})`).attr('pointer-events','none')
        .call(g=>{g.append('rect').attr('x',-32).attr('y',-12).attr('width',64).attr('height',22).attr('rx',11).attr('fill','#102a38dd').attr('stroke',tool.colour);g.append('text').attr('text-anchor','middle').attr('dy',4).attr('fill',tool.colour).attr('font-size',10).attr('font-weight',900).text(`${obstacle.order} · ${tool.label.toUpperCase()}`)});
      waveHandle(s,obstacle,answer,'start');
      waveHandle(s,obstacle,answer,'end');
    }

    if(collision){
      const g=s.append('g').attr('transform',`translate(${collision.x} ${collision.y})`).attr('pointer-events','none');
      g.append('circle').attr('r',25).attr('fill','none').attr('stroke','#ff748c').attr('stroke-width',4).attr('stroke-dasharray','5 4');
      g.append('path').attr('d','M-10 -10 L10 10 M10 -10 L-10 10').attr('stroke','#ff748c').attr('stroke-width',5).attr('stroke-linecap','round');
    }

    const completed=challenge.obstacles.filter(obstacle=>assignments[obstacle.id]).length;
    s.append('g').attr('transform','translate(18 20)').call(g=>{
      g.append('rect').attr('width',148).attr('height',28).attr('rx',14).attr('fill','#102a38dd').attr('stroke','#8ce8eb');
      g.append('text').attr('x',74).attr('y',18).attr('text-anchor','middle').attr('fill','#dff8f2').attr('font-size',11).attr('font-weight',900).text(`JOURNEY ${completed} / 3 WAVES`);
    });
    drawBlob(s);
  }

  function play(){
    if(running)return;
    collision=null;walkerPosition=null;drawWorld();
    const outcome=traceCheck(challenge,assignments);
    const stopX=outcome.ok?685:outcome.collisionX;
    const points=routePoints(stopX),last=points.at(-1);
    const path=d3.select(world).append('path').attr('d',d3.line()(points)).attr('fill','none').attr('stroke','none'),node=path.node();
    running=true;
    d3.select(world).select('#walker').raise().transition().duration(Math.max(1200,(stopX-35)*4)).ease(d3.easeLinear)
      .attrTween('transform',()=>t=>{const point=node.getPointAtLength(t*node.getTotalLength());return`translate(${point.x} ${point.y})`})
      .on('end',()=>{
        path.remove();running=false;
        if(!outcome.ok){
          walkerPosition={x:last[0],y:last[1]};collision={x:last[0],y:last[1]};active=outcome.obstacle.id;drawWorld();
          d3.select(world).select('#walker').transition().duration(70).attr('transform',`translate(${last[0]-7} ${last[1]})`)
            .transition().duration(70).attr('transform',`translate(${last[0]+7} ${last[1]})`)
            .transition().duration(70).attr('transform',`translate(${last[0]} ${last[1]})`);
          feedback(collisionMessage(outcome));
        }else if(level<traceLevels.length-1){
          level++;assignments={};active=traceLevels[level].obstacles[0].id;collision=null;walkerPosition=null;
          feedback('Journey complete! The same three hills remain, but the placement guidance is reduced.','success');
        }else{
          feedback('TRACE complete! The blob cleared all three hills using your combined wave intervals.','success');complete();
        }
      });
  }

  function clearAll(){if(!running){assignments={};active=challenge.obstacles[0].id;collision=null;walkerPosition=null}}
  function hint(){
    const obstacle=activeObstacle,answer=assignments[obstacle.id];
    if(!answer){feedback(`Drop ${traceTools[obstacle.tool].label} onto hill ${obstacle.order}, then adjust its endpoints.`);return}
    if(answer.start>obstacle.clearance[0])feedback(`Wave ${obstacle.order} starts on the slope. Move START left, before the climb.`);
    else if(answer.end<obstacle.clearance[1])feedback(`Wave ${obstacle.order} ends on the terrain. Move END right, past the landing.`);
    else feedback(`Wave ${obstacle.order} covers the hill. Check that its item profile matches the terrain.`);
  }
  $effect(()=>{assignments;active;level;collision;walkerPosition;drawWorld()});
  onMount(drawWorld);
</script>

<div class="game-grid">
  <div class="viewport terrain drop-terrain">
    <svg bind:this={world} role="img" aria-label="Three hills with adjustable wave start and end handles"
      ondragover={event=>event.preventDefault()} ondrop={terrainDrop}></svg>
  </div>
  <div class="control-panel">
    <span class="eyebrow">DIFFICULTY {level+1} · {challenge.difficulty} · {level+1} / {traceLevels.length}</span>
    <h3>Clear all three hills.</h3>
    <p>Drag one item onto each hill. Then drag its <b>START</b> and <b>END</b> handles so the wave begins before the climb and finishes after the landing.</p>
    <div class="tool-list" role="group" aria-label="Draggable movement profiles">
      {#each Object.entries(traceTools) as [id,tool]}
        <button class="choice-card trace-tool" class:active={selected===id} style={`--tool-colour:${tool.colour}`}
          draggable="true" ondragstart={event=>startToolDrag(event,id)} onclick={()=>selectTool(id)} aria-pressed={selected===id}>
          <span class="tool-icon">{tool.icon}</span><span><b>{tool.label}</b><small>{tool.profile} wave · peak {tool.height}</small></span>
        </button>
      {/each}
    </div>
    <div class="interval-help"><b>Place, adjust, run</b><span>The coloured wave is your route. Its two round handles move independently; failed runs stop exactly where the blob meets the terrain.</span></div>
    <div class="placements">
      {#each challenge.obstacles as obstacle}
        {@const answer=assignments[obstacle.id]}
        <button class:active={active===obstacle.id} onclick={()=>active=obstacle.id}>{obstacle.order}. {obstacle.label}: <b>{answer?traceTools[answer.tool].label:'empty'}</b></button>
      {/each}
    </div>
    {#if activeAnswer}
      <div class="interval-help" style={`--tool-colour:${traceTools[activeAnswer.tool].colour}`}>
        <b>Adjust wave {activeObstacle.order}</b>
        <label>START · {Math.round(activeAnswer.start)}
          <input type="range" min={activeObstacle.bounds[0]} max={activeAnswer.end-minimumWidth} value={activeAnswer.start}
            oninput={event=>updateEndpoint(activeObstacle.id,'start',+event.currentTarget.value)} onchange={event=>updateEndpoint(activeObstacle.id,'start',+event.currentTarget.value,true)} />
        </label>
        <label>END · {Math.round(activeAnswer.end)}
          <input type="range" min={activeAnswer.start+minimumWidth} max={activeObstacle.bounds[1]} value={activeAnswer.end}
            oninput={event=>updateEndpoint(activeObstacle.id,'end',+event.currentTarget.value)} onchange={event=>updateEndpoint(activeObstacle.id,'end',+event.currentTarget.value,true)} />
        </label>
      </div>
    {:else}
      <button class="quiet place-accessible" disabled={running} onclick={()=>placeWave(activeObstacle,selected)}>Place selected item on hill {activeObstacle.order}</button>
    {/if}
    <div class="actions"><button class="primary" disabled={running} onclick={play}>Run the journey ↗</button><button class="quiet" disabled={running} onclick={clearAll}>Clear waves</button><button class="quiet" onclick={hint}>A little hint</button></div>
  </div>
</div>
