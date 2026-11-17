<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { traceLevels, traceTools } from '../config.js';
  import { clamp, traceCheck, waveValue } from '../rules.js';

  let { feedback, complete } = $props();
  let world, level = $state(0), selected = $state('rope'), active = $state('gap');
  let assignments = $state({}), running = $state(false);
  const challenge = $derived(traceLevels[level]);
  const activeObstacle = $derived(challenge.obstacles.find(obstacle => obstacle.id === active) || challenge.obstacles[0]);
  const baseRoute = [[35,294],[90,270],[130,260],[170,270],[220,300],[260,275],[300,240],[349,197],[410,235],[463,295],[486,295],[486,145],[530,145],[575,250],[630,235],[685,225]];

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
    const tool=traceTools[toolId];
    feedback(`${tool.label}: ${tool.profile} profile with a fixed peak of ${tool.height}. Drag it onto a numbered hill.`);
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
      ||[...challenge.obstacles].sort((a,b)=>Math.abs(x-(a.anchors[0]+a.anchors[1])/2)-Math.abs(x-(b.anchors[0]+b.anchors[1])/2))[0];
  }

  function placeWave(obstacle,toolId){
    const[start,end]=obstacle.anchors;
    assignments={...assignments,[obstacle.id]:{tool:toolId,start,end}};
    active=obstacle.id;
    const next=challenge.obstacles.find(item=>!assignments[item.id]);
    if(next)active=next.id;
    feedback(`${traceTools[toolId].label} anchored from the entry to the landing of ${obstacle.label}. Add the next wave to continue the chain.`,'success');
  }

  function terrainDrop(event){
    event.preventDefault();
    if(running)return;
    const toolId=event.dataTransfer.getData('text/plain')||selected;
    placeWave(nearestObstacle(d3.pointer(event,world)[0]),toolId);
  }

  function drawBlob(s){
    const blob=s.append('g').attr('id','walker').attr('transform',`translate(${baseRoute[0][0]} ${baseRoute[0][1]})`);
    blob.append('ellipse').attr('rx',21).attr('ry',19).attr('fill','#ffa3c4').attr('stroke','white').attr('stroke-width',2);
    blob.selectAll('circle').data([-7,7]).join('circle').attr('cx',d=>d).attr('cy',-3).attr('r',3).attr('fill','#1c2c37');
    blob.append('path').attr('d','M-9 16 L-12 27 M9 16 L12 27').attr('stroke','#ffa3c4').attr('stroke-width',4);
  }

  function anchorGate(s,x,label,colour,side){
    const y=baselineY(x),g=s.append('g').attr('class','journey-anchor').attr('pointer-events','none');
    g.append('line').attr('x1',x).attr('x2',x).attr('y1',y-22).attr('y2',y+13).attr('stroke',colour).attr('stroke-width',3);
    g.append('circle').attr('cx',x).attr('cy',y).attr('r',7).attr('fill',colour).attr('stroke','#102a38').attr('stroke-width',2);
    g.append('text').attr('x',x+(side==='left'?-7:7)).attr('y',y+28).attr('text-anchor',side==='left'?'end':'start').attr('fill',colour).attr('font-size',9).attr('font-weight',900).text(label);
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
      const[start,end]=obstacle.anchors,answer=assignments[obstacle.id];
      const socket=d3.range(start,end+2,3).map(x=>[x,baselineY(x)]);
      s.append('path').attr('d',line(socket)).attr('fill','none').attr('stroke',active===obstacle.id?'#ffda92':'#d9f5ec').attr('stroke-width',3).attr('stroke-dasharray',answer?null:'7 6').attr('opacity', answer ? .7 : 1).attr('pointer-events','none');
      anchorGate(s,start,`${obstacle.order} START`,'#ffda92','left');
      anchorGate(s,end,`${obstacle.order} LAND`,'#a8f0b8','right');
      s.append('text').attr('x',(start+end)/2).attr('y',Math.min(...socket.map(point=>point[1]))-14).attr('text-anchor','middle').attr('fill','#f4fbf5').attr('font-size',12).attr('font-weight',800).text(answer?`${obstacle.order} · ${obstacle.label.toUpperCase()}`:`DROP WAVE ${obstacle.order} · ${obstacle.label.toUpperCase()}`);

      if(!answer){
        if(challenge.showToolHint){
          const expected=traceTools[obstacle.tool];
          s.append('text').attr('x',(start+end)/2).attr('y',Math.max(baselineY(start),baselineY(end))+42).attr('text-anchor','middle').attr('fill',expected.colour).attr('font-size',10).attr('font-weight',800).text(`TRY ${expected.label.toUpperCase()}`);
        }
        continue;
      }

      const tool=traceTools[answer.tool],points=wavePoints(answer.tool,start,end),group=s.append('g').attr('class','anchored-wave');
      group.append('path').attr('d',line(points)).attr('fill','none').attr('stroke',tool.colour).attr('stroke-width',8).attr('stroke-linecap','round').attr('pointer-events','none');
      const centre=(start+end)/2,peakY=Math.min(...points.map(point=>point[1]));
      group.append('g').attr('transform',`translate(${centre} ${peakY-20})`).attr('pointer-events','none')
        .call(g=>{g.append('rect').attr('x',-30).attr('y',-12).attr('width',60).attr('height',22).attr('rx',11).attr('fill','#102a38dd').attr('stroke',tool.colour);g.append('text').attr('text-anchor','middle').attr('dy',4).attr('fill',tool.colour).attr('font-size',10).attr('font-weight',900).text(`${obstacle.order} · ${tool.label.toUpperCase()}`)});
    }

    const completed=challenge.obstacles.filter(obstacle=>assignments[obstacle.id]).length;
    s.append('g').attr('transform','translate(18 20)').call(g=>{
      g.append('rect').attr('width',148).attr('height',28).attr('rx',14).attr('fill','#102a38dd').attr('stroke','#8ce8eb');
      g.append('text').attr('x',74).attr('y',18).attr('text-anchor','middle').attr('fill','#dff8f2').attr('font-size',11).attr('font-weight',900).text(`JOURNEY ${completed} / ${challenge.obstacles.length} WAVES`);
    });
    drawBlob(s);
  }

  function play(){
    if(running)return;
    const outcome=traceCheck(challenge,assignments);
    if(outcome.reason==='missing'){feedback(`The journey stops at wave ${outcome.obstacle.order}. Drag an item onto ${outcome.obstacle.label}.`);return}
    running=true;
    const stopX=outcome.ok?685:outcome.obstacle.anchors[1];
    const path=d3.select(world).append('path').attr('d',d3.line()(routePoints(stopX))).attr('fill','none').attr('stroke','none'),node=path.node();
    d3.select(world).select('#walker').raise().transition().duration(Math.max(1800,(stopX-35)*5)).ease(d3.easeLinear)
      .attrTween('transform',()=>t=>{const point=node.getPointAtLength(t*node.getTotalLength());return`translate(${point.x} ${point.y})`})
      .on('end',()=>{
        path.remove();running=false;
        if(!outcome.ok){feedback(`Wave ${outcome.obstacle.order} uses the wrong item, so the chain breaks at ${outcome.obstacle.label}.`)}
        else if(level<traceLevels.length-1){level++;assignments={};active=traceLevels[level].obstacles[0].id;feedback('Journey complete! Now build a longer wave chain.','success')}
        else{feedback('TRACE complete! The blob crossed the whole journey as one combined chain of waves.','success');complete()}
      });
  }

  function clearAll(){if(!running){assignments={};active=challenge.obstacles[0].id}}
  function hint(){const obstacle=activeObstacle;feedback(`Wave ${obstacle.order} must begin at its gold START gate and land at its green LAND gate. Choose the profile that clears ${obstacle.label}.`)}
  $effect(()=>{assignments;active;level;drawWorld()});
  onMount(drawWorld);
</script>

<div class="game-grid">
  <div class="viewport terrain drop-terrain">
    <svg bind:this={world} role="img" aria-label="A journey built from several anchored wave segments"
      ondragover={event=>event.preventDefault()} ondrop={terrainDrop}></svg>
  </div>
  <div class="control-panel">
    <span class="eyebrow">DIFFICULTY {level+1} · {challenge.difficulty} · {level+1} / {traceLevels.length}</span>
    <h3>Build the whole journey.</h3>
    <p>Drag one item onto each numbered hill. Every wave snaps from that hill’s gold <b>START</b> gate to its green <b>LAND</b> gate.</p>
    <div class="tool-list" role="group" aria-label="Draggable movement profiles">
      {#each Object.entries(traceTools) as [id,tool]}
        <button class="choice-card trace-tool" class:active={selected===id} style={`--tool-colour:${tool.colour}`}
          draggable="true" ondragstart={event=>startToolDrag(event,id)} onclick={()=>selectTool(id)} aria-pressed={selected===id}>
          <span class="tool-icon">{tool.icon}</span><span><b>{tool.label}</b><small>{tool.profile} wave · peak {tool.height}</small></span>
        </button>
      {/each}
    </div>
    <div class="interval-help"><b>Combine anchored waves</b><span>Each profile is mapped onto its hill interval [aᵢ,bᵢ]. The blob follows the resulting piecewise chain from wave 1 to the final landing.</span></div>
    <div class="placements">
      {#each challenge.obstacles as obstacle}
        {@const answer=assignments[obstacle.id]}
        <button class:active={active===obstacle.id} onclick={()=>active=obstacle.id}>{obstacle.order}. {obstacle.label}: <b>{answer?traceTools[answer.tool].label:'empty'}</b></button>
      {/each}
    </div>
    <button class="quiet place-accessible" disabled={running} onclick={()=>placeWave(activeObstacle,selected)}>Anchor selected item to wave {activeObstacle.order}</button>
    <div class="actions"><button class="primary" disabled={running} onclick={play}>Run the journey ↗</button><button class="quiet" disabled={running} onclick={clearAll}>Clear chain</button><button class="quiet" onclick={hint}>A little hint</button></div>
  </div>
</div>
