<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { traceLevels, traceTools } from '../config.js';
  import { clamp, profilePathY, traceCheck } from '../rules.js';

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

  function pieceY(answer,x){
    const tool=traceTools[answer.tool],width=Math.max(1,answer.end-answer.start);
    return profilePathY(tool.profile,clamp((x-answer.start)/width,0,1),baselineY(answer.start),baselineY(answer.end),tool.height);
  }

  function wavePoints(toolId,start,end){
    const tool=traceTools[toolId],startY=baselineY(start),endY=baselineY(end);
    if(tool.profile==='square'){
      const topY=Math.min(startY,endY)-tool.height;
      return[[start,startY],[start,topY],[end,topY],[end,endY]];
    }
    const width=Math.max(1,end-start),xs=d3.range(start,end+2,Math.max(2,width/64));
    if(xs.at(-1)!==end)xs.push(end);
    return xs.map(x=>[x,profilePathY(tool.profile,(x-start)/width,startY,endY,tool.height)]);
  }

  function routeY(x){
    let y=baselineY(x);
    for(const answer of Object.values(assignments)){
      if(x<answer.start||x>answer.end)continue;
      y=Math.min(y,pieceY(answer,x));
    }
    return y;
  }

  function routePoints(stopX=685){
    return d3.range(35,stopX+2,2).map(x=>[x,routeY(x)]);
  }

  function firstTerrainCollision(){
    for(const obstacle of challenge.obstacles){
      for(let x=obstacle.clearance[0];x<=obstacle.clearance[1];x+=2){
        if(routeY(x)>baselineY(x)-4)return{ok:false,obstacle,reason:'terrain',collisionX:x};
      }
    }
    return null;
  }

  function selectTool(toolId){
    if(running)return;
    selected=toolId;
    const tool=traceTools[toolId],answer=assignments[activeObstacle.id];
    const[start,end]=answer?[answer.start,answer.end]:activeObstacle.defaultInterval;
    const peakX=(start+end)/2,peakY=baselineY(peakX)-tool.height;
    feedback(`${tool.label}: ${tool.profile} piece, height ${tool.height}. Drop it into an empty circle, then adjust its interval.`);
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
    feedback(`${traceTools[toolId].label} added as piece ${obstacle.order}. Adjust START and END to choose its interval.`,'success');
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
    if(announce)feedback(`Piece ${obstacle.order}: START ${start}, END ${end}. Run the path when the coloured piece clears the terrain.`);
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
    const n=outcome.obstacle.order;
    if(outcome.reason==='missing')return `The path stops at socket ${n}. Drop an item into that empty circle.`;
    if(outcome.reason==='late-start')return `Piece ${n} begins too late. Drag START left so the path rises before the terrain.`;
    if(outcome.reason==='early-end')return `Piece ${n} ends too early. Drag END right so the path reaches clear ground.`;
    if(outcome.reason==='tool')return `Piece ${n} has the wrong shape for this section. Try a different item.`;
    if(outcome.reason==='bounds')return `Piece ${n} has left its section. Move its endpoint back toward the drop circle.`;
    if(outcome.reason==='terrain')return `The path still intersects the terrain in section ${n}. Reposition its interval so the coloured piece stays above the ground.`;
    return `Piece ${n} has an invalid interval. Keep START to the left of END.`;
  }

  function drawSocket(s,obstacle,answer){
    const[x,y]=obstacle.socket,tool=answer?traceTools[answer.tool]:null;
    const socketColour=answer?tool.colour:(challenge.showToolHint?traceTools[obstacle.tool].colour:'#e5f7f1');
    const g=s.append('g').attr('class','drop-socket').attr('transform',`translate(${x} ${y})`)
      .style('cursor','pointer').on('click',()=>{active=obstacle.id});
    g.append('circle').attr('r',24).attr('fill',answer?'#102a38ee':'#102a3855')
      .attr('stroke',socketColour).attr('stroke-width',3)
      .attr('stroke-dasharray',answer?null:'6 5');
    g.append('text').attr('text-anchor','middle').attr('dy',7).attr('fill',socketColour)
      .attr('font-size',23).attr('font-weight',900).text(answer?tool.icon:'');
    g.append('circle').attr('cx',-18).attr('cy',-18).attr('r',9).attr('fill','#102a38').attr('stroke',socketColour);
    g.append('text').attr('x',-18).attr('y',-14).attr('text-anchor','middle').attr('fill',socketColour)
      .attr('font-size',10).attr('font-weight',900).text(obstacle.order);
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
      const answer=assignments[obstacle.id];
      drawSocket(s,obstacle,answer);
      if(!answer)continue;

      const tool=traceTools[answer.tool],points=wavePoints(answer.tool,answer.start,answer.end);
      const group=s.append('g').attr('class','adjustable-piece');
      group.append('path').attr('d',line(points)).attr('fill','none').attr('stroke',tool.colour).attr('stroke-width',8)
        .attr('stroke-linejoin','round').attr('stroke-linecap','round').style('cursor','pointer').on('click',()=>active=obstacle.id);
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
      g.append('text').attr('x',74).attr('y',18).attr('text-anchor','middle').attr('fill','#dff8f2').attr('font-size',11).attr('font-weight',900).text(`PATH ${completed} / 3 PIECES`);
    });
    drawBlob(s);
  }

  function play(){
    if(running)return;
    collision=null;walkerPosition=null;drawWorld();
    let outcome=traceCheck(challenge,assignments);
    if(outcome.ok)outcome=firstTerrainCollision()||outcome;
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
          feedback('Path complete! Build the same three-piece function again with less guidance.','success');
        }else{
          feedback('TRACE complete! The blob followed your three-piece function across the terrain.','success');complete();
        }
      });
  }

  function clearAll(){if(!running){assignments={};active=challenge.obstacles[0].id;collision=null;walkerPosition=null}}
  function hint(){
    const obstacle=activeObstacle,answer=assignments[obstacle.id];
    if(!answer){feedback(`Drop ${traceTools[obstacle.tool].label} into empty socket ${obstacle.order}.`);return}
    if(answer.start>obstacle.clearance[0])feedback(`Piece ${obstacle.order} starts on the slope. Move START left.`);
    else if(answer.end<obstacle.clearance[1])feedback(`Piece ${obstacle.order} ends on the terrain. Move END right.`);
    else feedback(`Piece ${obstacle.order} covers its section. Check that its function shape fits the terrain.`);
  }
  $effect(()=>{assignments;active;level;collision;walkerPosition;drawWorld()});
  onMount(drawWorld);
</script>

<div class="game-grid">
  <div class="viewport terrain drop-terrain">
    <svg bind:this={world} role="img" aria-label="A piecewise path built by dropping three items into empty circles"
      ondragover={event=>event.preventDefault()} ondrop={terrainDrop}></svg>
  </div>
  <div class="control-panel">
    <span class="eyebrow">DIFFICULTY {level+1} · {challenge.difficulty} · {level+1} / {traceLevels.length}</span>
    <h3>Build one path from three pieces.</h3>
    <p>Drop an item into each empty circle. Each item creates one function piece; drag <b>START</b> and <b>END</b> to choose where that piece applies.</p>
    <div class="tool-list" role="group" aria-label="Draggable movement profiles">
      {#each Object.entries(traceTools) as [id,tool]}
        <button class="choice-card trace-tool" class:active={selected===id} style={`--tool-colour:${tool.colour}`}
          draggable="true" ondragstart={event=>startToolDrag(event,id)} onclick={()=>selectTool(id)} aria-pressed={selected===id}>
          <span class="tool-icon">{tool.icon}</span><span><b>{tool.label}</b><small>{tool.profile} piece · height {tool.height}</small></span>
        </button>
      {/each}
    </div>
    <div class="interval-help"><b>Your piecewise path</b><span>Each item defines one formula on an interval [START, END]. Together, the three coloured pieces form f(x).</span>
      {#each challenge.obstacles as obstacle}
        {@const answer=assignments[obstacle.id]}
        <span><b>f{obstacle.order}(x)</b> · {answer ? `${traceTools[answer.tool].profile} on [${Math.round(answer.start)}, ${Math.round(answer.end)}]` : 'empty drop circle'}</span>
      {/each}
    </div>
    <div class="placements">
      {#each challenge.obstacles as obstacle}
        {@const answer=assignments[obstacle.id]}
        <button class:active={active===obstacle.id} onclick={()=>active=obstacle.id}>Piece {obstacle.order}: <b>{answer?traceTools[answer.tool].label:'empty'}</b></button>
      {/each}
    </div>
    {#if activeAnswer}
      <div class="interval-help" style={`--tool-colour:${traceTools[activeAnswer.tool].colour}`}>
        <b>Adjust piece {activeObstacle.order}</b>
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
      <button class="quiet place-accessible" disabled={running} onclick={()=>placeWave(activeObstacle,selected)}>Place selected item in socket {activeObstacle.order}</button>
    {/if}
    <div class="actions"><button class="primary" disabled={running} onclick={play}>Run the path ↗</button><button class="quiet" disabled={running} onclick={clearAll}>Clear path</button><button class="quiet" onclick={hint}>A little hint</button></div>
  </div>
</div>
