<script>
import { stages } from './config.js';
import HeroScene from './components/HeroScene.svelte';
import Shift from './stages/Shift.svelte';
import Trace from './stages/Trace.svelte';
import Battle from './stages/Battle.svelte';
let current=$state(null),completed=$state([]),message=$state(''),tone=$state('');
const stage=$derived(stages.find(x=>x.id===current));
const index=$derived(stages.findIndex(x=>x.id===current));
function open(id){current=id;message='Make a choice and see what happens. You can always try again.';tone='';window.scrollTo({top:0,behavior:'smooth'})}
function reset(){current=null;completed=[];message='';tone=''}
function feedback(text,kind=''){message=text;tone=kind}
function complete(){if(!completed.includes(current))completed=[...completed,current]}
function next(){const n=stages[index+1];if(n)open(n.id);else{message='The little world is yours now. Replay any stage and experiment freely!';tone='success'}}
</script>
<svelte:head><title>Vectoria — visual mathematical logic</title></svelte:head>
<div class="app"><header class="topbar"><button class="brand button-reset" onclick={reset} aria-label="Vectoria home"><span class="brand-mark">✦</span> VECTORIA</button><span class="top-label">Three experiments. One little world.</span><button class="quiet" onclick={reset}>Start over</button></header><main>
{#if !current}<section class="home" aria-labelledby="home-title"><div class="home-copy"><span class="eyebrow">A FIVE-MINUTE WORLD TO EXPLORE</span><h1 id="home-title">Think with your eyes.<br><em>Move with your ideas.</em></h1><p>Help a little blob navigate a changing world. Pick a move, test a path, and outsmart an incoming attack. No formulas or sign-in needed.</p><button class="primary large" onclick={()=>open('shift')}>Enter the world ↗</button><p class="small">This core build does not collect or upload gameplay data.</p></div><HeroScene/></section>
{:else}<section class="play" aria-label="Game"><div class="stagebar"><div><span class="eyebrow">{String(index+1).padStart(2,'0')} / 03</span><h2>{stage.title}</h2><p>{stage.subtitle}</p></div><div class="stage-nav" role="group" aria-label="Choose a stage">{#each stages as item}<button class:selected={item.id===current} class:done={completed.includes(item.id)} onclick={()=>open(item.id)} aria-current={item.id===current?'step':undefined}>{item.title}</button>{/each}</div></div>
{#if current==='shift'}<Shift {feedback} {complete}/>{:else if current==='trace'}<Trace {feedback} {complete}/>{:else}<Battle {feedback} {complete}/>{/if}
<div class="stage-footer"><p class="feedback" data-tone={tone} role="status" aria-live="polite">{message}</p><div class="footer-actions">{#if completed.includes(current)}<button class="primary" onclick={next}>{index<2?'Next stage ↗':'Enter free play ↗'}</button>{/if}</div></div></section>{/if}
</main><footer>VECTORIA · Explore a choice, see what happens, try again. <span>Svelte + D3 core · no tracking in this build</span></footer></div>
