<script>
  import { onMount } from 'svelte';
  import * as d3 from 'd3';
  import { traceLevels, traceTools } from '../config.js';
  import { clamp, connectedPathY, connectedTraceCheck } from '../rules.js';

  let { feedback, complete } = $props();
  const baseRoute = [[35,294],[90,270],[130,260],[170,270],[220,300],[260,275],[300,240],[349,197],[410,235],[463,295],[486,295],[486,145],[530,145],[575,250],[630,235],[685,225]];
  const nodePresets = [
    [{x:50,y:288},{x:215,y:150},{x:470,y:120},{x:660,y:230}],
    [{x:50,y:288},{x:220,y:225},{x:470,y:195},{x:660,y:230}],
    [{x:50,y:288},{x:245,y:235},{x:445,y:220},{x:660,y:230}],
  ];

  let world,level=$state(0),selected=$state('rope'),activePiece=$state(0),activeJoin=$state(1);
  let assignments=$state({}),nodes=$state(nodePresets[0].map(node=>({...node}))),running=$state(false);
  let collision=$state(null),walkerPosition=$state(null);
  const challenge=$derived(traceLevels[level]);

  function terrainY(x){
    for(let i=1;i<baseRoute.length;i++){
      const[x1,y1]=baseRoute[i-1],[x2,y2]=baseRoute[i];
      if(x<=x2)return y1+(y2-y1)*((x-x1)/(x2-x1));
    }
    return baseRoute.at(-1)[1];
  }

  function profileName(profile){
    if(profile==='arc')return'smooth arc';
    if(profile==='linear')return'straight line';
    return'smooth lift';
  }

  function pieceY(index,x){
    const obstacle=challenge.obstacles[index],toolId=assignments[obstacle.id];
    if(!toolId)return terrainY(x);
    const a=nodes[index],b=nodes[index+1],t=clamp((x-a.x)/(b.x-a.x),0,1),tool=traceTools[toolId];
    return connectedPathY(tool.profile,t,a.y,b.y,tool.height);
  }

  function piecePoints(index){
    const a=nodes[index],b=nodes[index+1];
    return d3.range(0,1.001,.02).map(t=>[a.x+(b.x-a.x)*t,pieceY(index,a.x+(b.x-a.x)*t)]);
  }

  function routeY(x){
    if(x<nodes[0].x||x>nodes.at(-1).x)return terrainY(x);
    for(let index=0;index<nodes.length-1;index++){
      if(x<=nodes[index+1].x)return pieceY(index,x);
    }
    return terrainY(x);
  }

  function routePoints(stopX=685){
    return d3.range(35,stopX+2,2).map(x=>[x,routeY(x)]);
  }

  function firstTerrainCollision(){
    for(let index=0;index<challenge.obstacles.length;index++){
      const obstacle=challenge.obstacles[index];
      for(let x=obstacle.clearance[0];x<=obstacle.clearance[1];x+=2){
        if(routeY(x)>terrainY(x)-5)return{ok:false,obstacle,index,reason:'terrain',collisionX:x};
      }
    }
    return null;
  }

  function selectTool(toolId){
    if(running)return;
    selected=toolId;
    const tool=traceTools[toolId];
    feedback(`${tool.label} creates a ${profileName(tool.profile)}. Drag it into a circle, or click an empty circle to place it.`);
  }

  function startToolDrag(event,toolId){
    selectTool(toolId);
    event.dataTransfer.effectAllowed='copy';
    event.dataTransfer.setData('text/plain',toolId);
  }

  function placePiece(index,toolId){
    if(running)return;
    const obstacle=challenge.obstacles[index];
    assignments={...assignments,[obstacle.id]:toolId};
    activePiece=index;collision=null;walkerPosition=null;
    feedback(`${traceTools[toolId].label} now defines P${index+1}(x). The route remains connected at both shared nodes.`,'success');
  }

  function nearestPiece(x){
    let best=0,distance=Infinity;
    for(let index=0;index<nodes.length-1;index++){
      const middle=(nodes[index].x+nodes[index+1].x)/2,next=Math.abs(x-middle);
      if(next<distance){distance=next;best=index}
    }
    return best;
  }

  function terrainDrop(event){
    event.preventDefault();
    if(running)return;
    const toolId=event.dataTransfer.getData('text/plain')||selected;
    placePiece(nearestPiece(d3.pointer(event,world)[0]),toolId);
  }

  function updateNode(index,x,y,announce=false){
    if(running||index===0||index===nodes.length-1)return;
    const minX=nodes[index-1].x+90,maxX=nodes[index+1].x-90;
    const next={x:clamp(Math.round(x),minX,maxX),y:clamp(Math.round(y),65,285)};
    nodes=nodes.map((node,nodeIndex)=>nodeIndex===index?next:node);
    activeJoin=index;collision=null;walkerPosition=null;
    if(announce)feedback(`Join ${index} moved to (${next.x}, ${400-next.y}). It is the end of P${index}(x) and the start of P${index+1}(x).`);
  }

  function resetDemo(){
    if(running)return;
    assignments={};nodes=nodePresets[level].map(node=>({...node}));
    activePiece=0;activeJoin=1;collision=null;walkerPosition=null;
    feedback('The three pieces and shared joins have been reset.');
  }

  function drawBlob(s){
    const position=walkerPosition||{x:baseRoute[0][0],y:baseRoute[0][1]};
    const blob=s.append('g').attr('id','walker').attr('transform',`translate(${position.x} ${position.y})`);
    blob.append('ellipse').attr('rx',21).attr('ry',19).attr('fill','#ffa3c4').attr('stroke','white').attr('stroke-width',2);
    blob.selectAll('circle').data([-7,7]).join('circle').attr('cx',d=>d).attr('cy',-3).attr('r',3).attr('fill','#1c2c37');
    blob.append('path').attr('d','M-9 16 L-12 27 M9 16 L12 27').attr('stroke','#ffa3c4').attr('stroke-width',4);
  }

  function drawSocket(s,index){
    const obstacle=challenge.obstacles[index],toolId=assignments[obstacle.id],tool=toolId?traceTools[toolId]:null;
    const a=nodes[index],b=nodes[index+1],x=(a.x+b.x)/2,y=clamp((a.y+b.y)/2+56,70,330);
    const colour=tool?tool.colour:(challenge.showToolHint?traceTools[obstacle.tool].colour:'#e5f7f1');
    const g=s.append('g').attr('class','drop-socket').attr('transform',`translate(${x} ${y})`)
      .style('cursor','pointer').on('click',()=>{activePiece=index;if(!toolId)placePiece(index,selected)});
    g.append('circle').attr('r',25).attr('fill',tool?'#102a38ee':'#102a3855').attr('stroke',colour).attr('stroke-width',3)
      .attr('stroke-dasharray',tool?null:'6 5');
    if(tool)g.append('text').attr('text-anchor','middle').attr('dy',7).attr('fill',colour).attr('font-size',23).attr('font-weight',900).text(tool.icon);
    g.append('circle').attr('cx',-19).attr('cy',-19).attr('r',9).attr('fill','#102a38').attr('stroke',colour);
    g.append('text').attr('x',-19).attr('y',-15).attr('text-anchor','middle').attr('fill',colour).attr('font-size',10).attr('font-weight',900).text(index+1);
  }

  function drawJoin(s,index){
    const node=nodes[index],active=activeJoin===index;
    const g=s.append('g').attr('class','shared-join').attr('transform',`translate(${node.x} ${node.y})`)
      .attr('tabindex',0).attr('role','slider').attr('aria-label',`Shared join ${index}; use arrow keys to move`)
      .style('cursor','move')
      .call(d3.drag()
        .on('start',event=>{event.sourceEvent?.stopPropagation();activeJoin=index})
        .on('drag',event=>updateNode(index,event.x,event.y))
        .on('end',()=>updateNode(index,nodes[index].x,nodes[index].y,true)))
      .on('keydown',event=>{
        const step=event.shiftKey?10:4;
        let x=node.x,y=node.y;
        if(event.key==='ArrowLeft')x-=step;else if(event.key==='ArrowRight')x+=step;
        else if(event.key==='ArrowUp')y-=step;else if(event.key==='ArrowDown')y+=step;else return;
        event.preventDefault();updateNode(index,x,y,true);
      });
    g.append('circle').attr('r',active?18:16).attr('fill','#102a38').attr('stroke','#ffda92').attr('stroke-width',active?5:3);
    g.append('path').attr('d','M-8 0 H8 M0 -8 V8 M-5 -3 L-8 0 L-5 3 M5 -3 L8 0 L5 3 M-3 -5 L0 -8 L3 -5 M-3 5 L0 8 L3 5')
      .attr('fill','none').attr('stroke','#ffda92').attr('stroke-width',1.8).attr('stroke-linecap','round');
    g.append('text').attr('y',31).attr('text-anchor','middle').attr('fill','#ffda92').attr('font-size',9).attr('font-weight',900).text(`JOIN ${index}`);
  }

  function collisionMessage(outcome){
    if(outcome.reason==='missing')return`Piece ${outcome.index+1} is empty. Drop an item into its circle.`;
    if(outcome.reason==='tool')return`Piece ${outcome.index+1} uses the wrong movement rule. Try another item.`;
    return`The path intersects the terrain near x = ${Math.round(outcome.collisionX)}. Drag a gold shared join upward or sideways, then run again.`;
  }

  function drawWorld(){
    if(!world)return;
    const s=d3.select(world).attr('viewBox','0 0 720 400');s.selectAll('*').remove();
    const defs=s.append('defs'),sky=defs.append('linearGradient').attr('id','trace-sky').attr('x2',0).attr('y2',1);
    sky.append('stop').attr('stop-color','#396f83');sky.append('stop').attr('offset',1).attr('stop-color','#c8dbc3');
    s.append('rect').attr('width',720).attr('height',400).attr('fill','url(#trace-sky)');
    s.append('circle').attr('cx',621).attr('cy',63).attr('r',30).attr('fill','#f9d995');
    s.append('path').attr('d','M0 312 Q70 310 101 267 Q148 252 184 300 Q226 317 246 288 Q286 205 329 209 Q381 207 413 305 L486 305 L486 144 L530 144 Q555 155 578 250 Q611 268 720 230 L720 400 L0 400Z')
      .attr('fill','#6fa67d').attr('stroke','#c3e2a6').attr('stroke-width',4);

    const line=d3.line();
    for(let index=0;index<challenge.obstacles.length;index++){
      const toolId=assignments[challenge.obstacles[index].id];
      if(!toolId)continue;
      s.append('path').attr('d',line(piecePoints(index))).attr('fill','none').attr('stroke',traceTools[toolId].colour)
        .attr('stroke-width',9).attr('stroke-linecap','round').attr('stroke-linejoin','round').attr('pointer-events','none');
    }

    const endpoints=[nodes[0],nodes.at(-1)];
    s.selectAll('.fixed-node').data(endpoints).join('circle').attr('class','fixed-node').attr('cx',d=>d.x).attr('cy',d=>d.y)
      .attr('r',9).attr('fill','#8ce8eb').attr('stroke','#102a38').attr('stroke-width',3);
    s.append('text').attr('x',nodes[0].x).attr('y',nodes[0].y+25).attr('text-anchor','middle').attr('fill','#8ce8eb').attr('font-size',9).attr('font-weight',900).text('START');
    s.append('text').attr('x',nodes.at(-1).x).attr('y',nodes.at(-1).y+25).attr('text-anchor','middle').attr('fill','#8ce8eb').attr('font-size',9).attr('font-weight',900).text('FINISH');

    drawJoin(s,1);drawJoin(s,2);
    for(let index=0;index<challenge.obstacles.length;index++)drawSocket(s,index);

    if(collision){
      const g=s.append('g').attr('transform',`translate(${collision.x} ${collision.y})`).attr('pointer-events','none');
      g.append('circle').attr('r',25).attr('fill','none').attr('stroke','#ff748c').attr('stroke-width',4).attr('stroke-dasharray','5 4');
      g.append('path').attr('d','M-10 -10 L10 10 M10 -10 L-10 10').attr('stroke','#ff748c').attr('stroke-width',5).attr('stroke-linecap','round');
    }

    const completed=Object.keys(assignments).length;
    s.append('g').attr('transform','translate(18 20)').call(g=>{
      g.append('rect').attr('width',151).attr('height',28).attr('rx',14).attr('fill','#102a38dd').attr('stroke','#8ce8eb');
      g.append('text').attr('x',75).attr('y',18).attr('text-anchor','middle').attr('fill','#dff8f2').attr('font-size',11).attr('font-weight',900).text(`PATH ${completed} / 3 PIECES`);
    });
    drawBlob(s);
  }

  function play(){
    if(running)return;
    collision=null;walkerPosition=null;drawWorld();
    let outcome=connectedTraceCheck(challenge,assignments);
    if(!outcome.ok)outcome={...outcome,collisionX:nodes[outcome.index].x};
    else outcome=firstTerrainCollision()||outcome;
    const stopX=outcome.ok?685:outcome.collisionX,points=routePoints(stopX),last=points.at(-1);
    const path=d3.select(world).append('path').attr('d',d3.line()(points)).attr('fill','none').attr('stroke','none'),node=path.node();
    running=true;
    d3.select(world).select('#walker').raise().transition().duration(Math.max(1200,(stopX-35)*4)).ease(d3.easeLinear)
      .attrTween('transform',()=>t=>{const point=node.getPointAtLength(t*node.getTotalLength());return`translate(${point.x} ${point.y})`})
      .on('end',()=>{
        path.remove();running=false;
        if(!outcome.ok){
          walkerPosition={x:last[0],y:last[1]};collision={x:last[0],y:last[1]};activePiece=outcome.index;drawWorld();
          d3.select(world).select('#walker').transition().duration(70).attr('transform',`translate(${last[0]-7} ${last[1]})`)
            .transition().duration(70).attr('transform',`translate(${last[0]+7} ${last[1]})`)
            .transition().duration(70).attr('transform',`translate(${last[0]} ${last[1]})`);
          feedback(collisionMessage(outcome));
        }else if(level<traceLevels.length-1){
          level++;assignments={};nodes=nodePresets[level].map(item=>({...item}));activePiece=0;activeJoin=1;collision=null;walkerPosition=null;
          feedback('Path complete! The next route starts lower, so move the shared joins to clear the terrain.','success');
        }else{
          feedback('TRACE complete! You built one continuous piecewise path from three connected rules.','success');complete();
        }
      });
  }

  function hint(){
    const missing=challenge.obstacles.findIndex(obstacle=>!assignments[obstacle.id]);
    if(missing>=0){feedback(`Select ${traceTools[challenge.obstacles[missing].tool].label}, then click or drag it into circle ${missing+1}.`);return}
    const wrong=challenge.obstacles.findIndex(obstacle=>assignments[obstacle.id]!==obstacle.tool);
    if(wrong>=0){feedback(`Piece ${wrong+1} needs a different rule. Compare the socket colour with the item cards.`);return}
    feedback('Run the path. If the blob collides, drag the nearest gold join upward; both neighbouring pieces will update together.');
  }

  $effect(()=>{nodes;assignments;level;activeJoin;collision;walkerPosition;drawWorld()});
  onMount(drawWorld);
</script>

<div class="game-grid">
  <div class="viewport terrain drop-terrain">
    <svg bind:this={world} role="img" aria-label="A continuous piecewise path with three item sockets and two draggable shared joins"
      ondragover={event=>event.preventDefault()} ondrop={terrainDrop}></svg>
  </div>
  <div class="control-panel">
    <span class="eyebrow">DIFFICULTY {level+1} · {challenge.difficulty} · {level+1} / {traceLevels.length}</span>
    <h3>Connect one continuous path.</h3>
    <p>Drop an item into each empty circle. Then drag the two gold <b>JOIN</b> nodes—the end of one piece is also the start of the next.</p>

    <div class="tool-list" role="group" aria-label="Draggable path rules">
      {#each Object.entries(traceTools) as [id,tool]}
        <button class="choice-card trace-tool" class:active={selected===id} style={`--tool-colour:${tool.colour}`}
          draggable="true" ondragstart={event=>startToolDrag(event,id)} onclick={()=>selectTool(id)} aria-pressed={selected===id}>
          <span class="tool-icon">{tool.icon}</span><span><b>{tool.label}</b><small>{profileName(tool.profile)}</small></span>
        </button>
      {/each}
    </div>

    <div class="interval-help">
      <b>One node, two connected pieces</b>
      <span>Moving JOIN 1 changes the end of P1(x) and the start of P2(x). JOIN 2 connects P2(x) to P3(x).</span>
    </div>

    <div class="placements">
      {#each challenge.obstacles as obstacle,index}
        {@const toolId=assignments[obstacle.id]}
        <button class:active={activePiece===index} onclick={()=>{activePiece=index;if(!toolId)placePiece(index,selected)}}>
          P{index+1}(x): <b>{toolId?profileName(traceTools[toolId].profile):'empty'}</b>
        </button>
      {/each}
    </div>

    <div class="interval-help">
      <b>Current piecewise rule</b>
      {#each challenge.obstacles as obstacle,index}
        {@const toolId=assignments[obstacle.id]}
        <span><b>P{index+1}(x)</b> = {toolId?profileName(traceTools[toolId].profile):'—'} · {Math.round(nodes[index].x)} ≤ x {index<2?'<':'≤'} {Math.round(nodes[index+1].x)}</span>
      {/each}
    </div>

    <div class="actions"><button class="primary" disabled={running} onclick={play}>Run the path ↗</button><button class="quiet" disabled={running} onclick={resetDemo}>Reset demo</button><button class="quiet" onclick={hint}>A little hint</button></div>
  </div>
</div>
