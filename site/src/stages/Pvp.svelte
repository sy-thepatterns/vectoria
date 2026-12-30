<script>
  import { onMount } from 'svelte';
  import { apiBase } from '../api.js';
  import { bearingBetween } from '../rules.js';

  let { tag = 'ANON', browserId, initialCode = '', track = () => {}, onComplete = () => {}, onExit = () => {} } = $props();
  let phase = $state('lobby'), joinCode = $state(''), credentials = $state(null), match = $state(null);
  let steer = $state(0), thrust = $state(1.5), bearing = $state(0), busy = $state(false), error = $state(''), copied = $state(false), resultRecorded = $state(false), online = $state(true);
  let aimDragging = $state(false), steerDragging = $state(false);
  let aimDial, steerDial;
  let resolutionPhase = $state('ready'), resolutionTimer;
  let pollTimer, previewTimer, pollDelay = 1400, pollInFlight = false, matchCreatedAt = 0, turnLockedAt = 0, offlineAt = 0;

  const wrap = value => ((Number(value) % 360) + 360) % 360;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value)));
  const polar = (degrees, magnitude) => ({ x: Math.cos(Number(degrees) * Math.PI / 180) * Number(magnitude), y: Math.sin(Number(degrees) * Math.PI / 180) * Number(magnitude) });
  const bound = point => ({ x: clamp(point.x, .7, 11.3), y: clamp(point.y, .7, 7.3) });
  const position = $derived(match?.you?.position || { x: 2, y: 4 });
  const heading = $derived(match?.you?.heading || 0);
  const moveBearing = $derived(wrap(heading + Number(steer) / 2));
  const playerNext = $derived({ x: clamp(position.x + Math.cos(moveBearing * Math.PI / 180) * Number(thrust), .7, 11.3), y: clamp(position.y + Math.sin(moveBearing * Math.PI / 180) * Number(thrust), .7, 7.3) });
  const shotEnd = $derived({ x: playerNext.x + Math.cos(Number(bearing) * Math.PI / 180) * 7.5, y: playerNext.y + Math.sin(Number(bearing) * Math.PI / 180) * 7.5 });
  const opponentIntent = $derived(match?.opponent?.movementIntent || { steer: 0, thrust: 1.5 });
  const opponentMoveBearing = $derived(wrap((match?.opponent?.heading || 0) + Number(opponentIntent.steer) / 2));
  const opponentNext = $derived(match?.opponent ? bound({ x: match.opponent.position.x + polar(opponentMoveBearing, opponentIntent.thrust).x, y: match.opponent.position.y + polar(opponentMoveBearing, opponentIntent.thrust).y }) : null);
  const opponentAimBearing = $derived(opponentNext ? wrap(bearingBetween(playerNext, opponentNext)) : 0);
  const sx = value => value / 12 * 760, sy = value => (8 - value) / 8 * 480;

  function aimFromDial(event) {
    if (busy || match?.youLocked || match?.status !== 'active') return;
    const box = (aimDial || event.currentTarget).getBoundingClientRect();
    bearing = Math.round(wrap(Math.atan2(-(event.clientY - box.top - box.height / 2), event.clientX - box.left - box.width / 2) * 180 / Math.PI));
  }

  function steerFromDial(event) {
    if (busy || match?.youLocked || match?.status !== 'active') return;
    const box = (steerDial || event.currentTarget).getBoundingClientRect();
    const angle = Math.atan2(-(event.clientY - box.top - box.height / 2), event.clientX - box.left - box.width / 2) * 180 / Math.PI;
    steer = Math.round(clamp(angle - heading, -70, 70));
  }

  function startAim(event) { aimDial = event.currentTarget; aimDragging = true; aimDial.setPointerCapture?.(event.pointerId); window.addEventListener('pointermove', moveAim); window.addEventListener('pointerup', endAim, { once: true }); aimFromDial(event); }
  function moveAim(event) { if (aimDragging) aimFromDial(event); }
  function endAim() { aimDragging = false; aimDial = null; window.removeEventListener('pointermove', moveAim); }
  function startSteer(event) { steerDial = event.currentTarget; steerDragging = true; steerDial.setPointerCapture?.(event.pointerId); window.addEventListener('pointermove', moveSteer); window.addEventListener('pointerup', endSteer, { once: true }); steerFromDial(event); }
  function moveSteer(event) { if (steerDragging) steerFromDial(event); }
  function endSteer() { steerDragging = false; steerDial = null; window.removeEventListener('pointermove', moveSteer); }

  function schedulePreview() {
    clearTimeout(previewTimer);
    if (!match || match.status !== 'active' || match.youLocked || !credentials) return;
    previewTimer = setTimeout(async () => {
      try {
        match = await request(`/matches/${match.id}/preview`, { method: 'POST', headers: { 'x-vectoria-participant': credentials.participantId, 'x-vectoria-reconnect-token': credentials.reconnectToken }, body: JSON.stringify({ turn: match.turn, intent: { steer: Number(steer), thrust: Number(thrust) } }) });
      } catch (problem) { if (problem.message !== 'Your command is already locked.') error = problem.message; }
    }, 120);
  }

  function animateResolution(previous, next) {
    if (!previous?.turn || next.turn <= previous.turn) return;
    resolutionPhase = 'moving';
    clearTimeout(resolutionTimer);
    resolutionTimer = setTimeout(() => {
      resolutionPhase = 'firing';
      resolutionTimer = setTimeout(() => resolutionPhase = 'ready', 520);
    }, 650);
  }

  $effect(() => {
    steer; thrust; phase; match?.status; match?.youLocked;
    if (phase === 'battle' && match?.status === 'active' && !match.youLocked) schedulePreview();
  });

  $effect(() => {
    heading; steer;
    const dial = document.querySelector('.pvp-shell .turn-dial');
    dial?.style.setProperty('--heading', `${Number(heading)}deg`);
    dial?.querySelector('.dial-line')?.style.setProperty('transform', `rotate(${-Number(heading) - Number(steer)}deg)`);
  });

  async function request(path, options = {}) {
    const response = await fetch(`${apiBase}${path}`, { ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'The battle server could not complete that request.');
    return body;
  }

  function remember(next) {
    credentials = next;
    localStorage.setItem(`vectoria-pvp-room-${next.code}`, JSON.stringify(next));
    const url = new URL(window.location.href); url.searchParams.set('pvp', next.code); history.replaceState({}, '', url);
  }

  async function createBattle() {
    busy = true; error = '';
    try {
      matchCreatedAt = Date.now();
      const result = await request('/matches', { method: 'POST', body: JSON.stringify({ browserId, tag }) });
      remember(result); phase = 'room'; track('pvp_match_created', { code: result.code }); await loadMatch();
    } catch (problem) { error = problem.message; } finally { busy = false; }
  }

  async function joinBattle() {
    const code = joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (code.length !== 6) { error = 'Enter the six-character invite code.'; return; }
    busy = true; error = '';
    try {
      const saved = JSON.parse(localStorage.getItem(`vectoria-pvp-room-${code}`) || 'null');
      const result = saved || await request('/matches/join', { method: 'POST', body: JSON.stringify({ code, browserId, tag }) });
      remember(result); phase = 'room'; track('pvp_match_joined', { code }); await loadMatch();
    } catch (problem) { error = problem.message; } finally { busy = false; }
  }

  async function loadMatch() {
    if (!credentials) return;
    try {
      const previous = match;
      const next = await request(`/matches/${credentials.matchId}`, { headers: { 'x-vectoria-participant': credentials.participantId, 'x-vectoria-reconnect-token': credentials.reconnectToken } });
      if (previous?.status === 'lobby' && next.status === 'active') track('pvp_match_started', { matchId: next.id, waitMs: matchCreatedAt ? Date.now() - matchCreatedAt : null });
      if (previous?.turn && next.turn > previous.turn && turnLockedAt) { track('pvp_turn_resolved', { matchId: next.id, turn: previous.turn, latencyMs: Date.now() - turnLockedAt }); turnLockedAt = 0; }
      animateResolution(previous, next);
      match = next; phase = match.status === 'lobby' ? 'room' : 'battle'; error = '';
      if (match.status === 'finished' && !resultRecorded) {
        resultRecorded = true;
        const result = match.winnerId ? match.winnerId === match.you.id ? 'win' : 'loss' : 'draw';
        track('pvp_match_finished', { matchId: match.id, result, score: match.you.score, turns: match.turn });
        onComplete({ result, score: match.you.score, turns: match.turn });
      }
    } catch (problem) { error = !navigator.onLine ? 'You are offline. Reconnect to continue the duel.' : problem.message; track('pvp_api_error', { reason: problem.message?.slice(0, 100) }); }
  }

  function schedulePoll(delay = pollDelay) {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(async () => {
      if (document.visibilityState === 'hidden' || pollInFlight) return schedulePoll(delay);
      pollInFlight = true;
      await loadMatch();
      pollInFlight = false;
      pollDelay = match?.status === 'active' ? 1200 : 2600;
      schedulePoll(pollDelay);
    }, delay);
  }

  async function lockTurn() {
    if (!match || match.youLocked || match.status !== 'active') return;
    busy = true; error = '';
    try {
      turnLockedAt = Date.now();
      const previous = match;
      match = await request(`/matches/${match.id}/commands`, { method: 'POST', headers: { 'x-vectoria-participant': credentials.participantId, 'x-vectoria-reconnect-token': credentials.reconnectToken }, body: JSON.stringify({
        turn: match.turn,
        command: { steer: Number(steer), thrust: Number(thrust), bearing: Number(bearing) },
      }) });
      animateResolution(previous, match);
      track('pvp_turn_locked', { matchId: match.id, turn: match.turn, steer: Number(steer), thrust: Number(thrust), bearing: Number(bearing) });
    } catch (problem) { error = !navigator.onLine ? 'You are offline. Reconnect to continue the duel.' : problem.message; } finally { busy = false; }
  }

  async function copyInvite() {
    const link = `${window.location.origin}${window.location.pathname}?pvp=${credentials.code}`;
    try { await navigator.clipboard?.writeText(link); copied = true; } catch { copied = false; error = link; } setTimeout(() => copied = false, 1400);
  }

  function rematch() {
    clearTimeout(pollTimer); credentials = null; match = null; resultRecorded = false; phase = 'lobby'; error = ''; const url = new URL(window.location.href); url.searchParams.delete('pvp'); history.replaceState({}, '', url); schedulePoll(2600);
  }

  function leave() {
    clearTimeout(pollTimer); const url = new URL(window.location.href); url.searchParams.delete('pvp'); history.replaceState({}, '', url); onExit();
  }

  onMount(() => {
    joinCode = initialCode;
    if (initialCode) {
      const saved = JSON.parse(localStorage.getItem(`vectoria-pvp-room-${initialCode}`) || 'null');
      if (saved) { credentials = saved; phase = 'room'; loadMatch(); }
    }
    online = navigator.onLine;
    const onOnline = () => { online = true; error = ''; if (offlineAt) { track('pvp_reconnected', { downtimeMs: Date.now() - offlineAt }); offlineAt = 0; } loadMatch(); };
    const onOffline = () => { online = false; offlineAt = Date.now(); error = 'You are offline. Reconnect to continue the duel.'; track('pvp_disconnected', { matchId: match?.id || null }); };
    const onVisible = () => document.visibilityState === 'visible' && loadMatch();
    window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline); document.addEventListener('visibilitychange', onVisible);
    schedulePoll(900);
    return () => { clearTimeout(pollTimer); clearTimeout(previewTimer); clearTimeout(resolutionTimer); window.removeEventListener('pointermove', moveAim); window.removeEventListener('pointermove', moveSteer); window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); document.removeEventListener('visibilitychange', onVisible); };
  });
</script>

<section class="pvp-shell" aria-labelledby="pvp-title">
  <header class="pvp-titlebar"><div><h2 id="pvp-title">Duel With Friends!</h2></div>{#if match}<div class="pvp-turn"><small>TURN</small><b>{match.turn}</b></div>{/if}</header>

  {#if phase === 'lobby'}
    <div class="pvp-lobby"><article><span class="eyebrow">HOST</span><h3>Invite a friend to battle</h3><button class="primary large" onclick={createBattle} disabled={busy}>{busy ? 'Creating…' : 'Create battle code'}</button></article><article><span class="eyebrow">JOIN</span><h3>Accept a battle invite</h3><p>The code expires if nobody joins within ten minutes.</p><label class="code-entry"><span>INVITE CODE</span><input value={joinCode} oninput={event => joinCode = event.currentTarget.value.toUpperCase()} maxlength="6" placeholder="ABC234" autocomplete="off"/></label><button class="primary" onclick={joinBattle} disabled={busy}>Join battle</button></article></div>
  {:else if phase === 'room' && match}
    <div class="pvp-waiting"><span class="eyebrow">BATTLE ROOM</span><h3>{match.opponent ? 'Opponent joined.' : 'Waiting for another blob.'}</h3><div class="invite-code">{match.code}</div><p>Share this code or send the invite link. The room starts automatically when the second player joins.</p><div class="actions"><button class="primary" onclick={copyInvite}>{copied ? 'Copied!' : 'Copy invite link'}</button><button class="quiet" onclick={loadMatch}>Check room</button></div></div>
  {:else if match}
    <div class="pvp-score"><div><span>YOU · {match.you.tag}</span><div class="health"><i style={`width:${match.you.hp}%`}></i></div><b>{match.you.hp} HP</b></div><div class="pvp-state" aria-live="polite"><b>{match.status === 'finished' ? match.winnerId ? match.winnerId === match.you.id ? 'YOU WIN' : 'OPPONENT WINS' : 'DRAW' : match.youLocked ? 'COMMAND LOCKED' : 'PLAN YOUR TURN'}</b><span>{match.opponentLocked ? 'Opponent ready' : 'Opponent planning'}</span></div><div><span>{match.opponent?.tag || 'OPPONENT'}</span><div class="health enemy"><i style={`width:${match.opponent?.hp || 0}%`}></i></div><b>{match.opponent?.hp || 0} HP</b></div></div>
    <div class="pvp-layout"><div class="viewport pvp-board"><svg viewBox="0 0 760 480" role="img" aria-label="Player versus player vector battle"><defs><marker id="pvp-teal" viewBox="0 -5 10 10" refX="9" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,-5L10,0L0,5" fill="#16a6b6"/></marker><marker id="pvp-gold" viewBox="0 -5 10 10" refX="9" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,-5L10,0L0,5" fill="#e9a900"/></marker></defs><rect width="760" height="480" fill="#fff8e9"/>{#each Array(13) as _, index}<line x1={index*760/12} x2={index*760/12} y1="0" y2="480" stroke="#8f80c9" opacity=".28"/>{/each}{#each Array(9) as _, index}<line x1="0" x2="760" y1={index*60} y2={index*60} stroke="#8f80c9" opacity=".28"/>{/each}{#if match.status === 'active' && !match.youLocked}<line class="direction-flow" x1={sx(position.x)} y1={sy(position.y)} x2={sx(playerNext.x)} y2={sy(playerNext.y)} stroke="#16a6b6" stroke-width="4" stroke-dasharray="7 6" marker-end="url(#pvp-teal)"/><line class="direction-flow" x1={sx(playerNext.x)} y1={sy(playerNext.y)} x2={sx(shotEnd.x)} y2={sy(shotEnd.y)} stroke="#e9a900" stroke-width="4" stroke-dasharray="9 7" marker-end="url(#pvp-gold)"/>{/if}<g transform={`translate(${sx(match.you.position.x)} ${sy(match.you.position.y)})`}><circle r="29" fill="#ff637f" stroke="#251a3b" stroke-width="4"/><circle cx="-9" cy="-5" r="3" fill="#251a3b"/><circle cx="9" cy="-5" r="3" fill="#251a3b"/><path d="M-10 7 Q0 15 10 7" fill="none" stroke="#251a3b" stroke-width="3"/></g>{#if match.opponent}<g transform={`translate(${sx(match.opponent.position.x)} ${sy(match.opponent.position.y)})`}><circle r="29" fill="#7957e8" stroke="#251a3b" stroke-width="4"/><circle cx="-9" cy="-5" r="3" fill="#251a3b"/><circle cx="9" cy="-5" r="3" fill="#251a3b"/><path d="M-10 7 Q0 15 10 7" fill="none" stroke="#251a3b" stroke-width="3"/></g>{/if}</svg><div class="map-note"><b>TEAL = MOVEMENT · GOLD = PROJECTILE</b><span>Your opponent’s command stays hidden until both players lock.</span></div></div><div class="command-rack pvp-command-rack"><section class="command-pane"><header><b>01 / MOVEMENT</b><span>Heading {Math.round(heading)}°</span></header><div class="movement-dial-layout"><button class="aim-dial turn-dial" class:dragging={steerDragging} onpointerdown={startSteer} onpointermove={moveSteer} onpointerup={endSteer} onpointercancel={endSteer} aria-label="Set turn angle"><i></i><span class="dial-line" style={`transform:rotate(${-Number(steer)}deg)`}></span><strong>{Number(steer)>0?'+':''}{steer}°</strong><small>TURN</small></button><label><span>Magnitude</span><output>{Number(thrust).toFixed(1)}</output><input aria-label="Movement magnitude" type="range" min="0" max="2.6" step=".1" bind:value={thrust} disabled={busy||match.youLocked||match.status!=='active'}/></label></div><div class="mini-readouts"><span><b>{Math.round(heading)}°</b>heading</span><span><b>{Number(thrust).toFixed(1)}</b>move</span><span><b>{Math.round(moveBearing)}°</b>end heading</span></div></section><section class="command-pane projectile-pane"><header><b>02 / PROJECTILE</b><span>Independent aim</span></header><div class="aim-layout projectile-aim"><button class="aim-dial" class:dragging={aimDragging} onpointerdown={startAim} onpointermove={moveAim} onpointerup={endAim} onpointercancel={endAim} aria-label="Set projectile bearing"><i></i><span class="dial-line" style={`transform:rotate(${-Number(bearing)}deg)`}></span><strong>{Math.round(bearing)}°</strong><small>N</small></button><div class="aim-actions"><button onclick={() => bearing = Math.round(wrap(bearingBetween(position, match.opponent?.position || position)))} disabled={busy||match.youLocked||match.status!=='active'}>Aim at blob</button><button class="lead-button" onclick={() => bearing = Math.round(wrap(bearingBetween(playerNext, match.opponent?.position || playerNext)))} disabled={busy||match.youLocked||match.status!=='active'}>Lead target</button></div></div></section><div class="pvp-command-footer"><span></span>{#if match.status === 'active'}<button class="commit-test" onclick={lockTurn} disabled={busy||match.youLocked}>{match.youLocked ? 'WAITING FOR OPPONENT…' : busy ? 'LOCKING…' : 'LOCK COMMAND ↗'}</button>{:else}<div class="pvp-finished-actions"><button class="primary large" onclick={rematch}>Rematch</button><button class="quiet" onclick={leave}>See leaderboard →</button></div>{/if}</div></div></div>
  {/if}
  {#if resolutionPhase !== 'ready'}<div class="pvp-resolution" role="status" aria-live="polite"><b>{resolutionPhase === 'moving' ? 'MOVE!' : 'FIRE!'}</b><span>{resolutionPhase === 'moving' ? 'Both blobs are moving…' : 'Watch the projectiles land…'}</span></div>{/if}
  {#if match?.status === 'active' && !match.youLocked && opponentNext}<div class="pvp-prediction-hint" role="status" aria-live="polite"><span class="prediction-ring">◎</span><b>AIM ZONE AHEAD · {Math.round(opponentAimBearing)}°</b><small>Yellow zone follows the opponent’s live movement intent.</small></div>{/if}
  {#if error}<p class="pvp-error" role="alert">{error}</p>{/if}
</section>
