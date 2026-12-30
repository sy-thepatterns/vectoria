<script>
  import { onMount } from 'svelte';
  import { stages } from './config.js';
  import { analytics } from './analytics.js';
  import HeroScene from './components/HeroScene.svelte';
  import FourierIcon from './components/FourierIcon.svelte';
  import Shift from './stages/Shift.svelte';
  import Battle from './stages/Battle.svelte';
  import Pvp from './stages/Pvp.svelte';
  import { apiUrl } from './api.js';
  import { isMuted, playSound, setMuted, startAmbient, stopAmbient } from './audio.js';

  const playable = stages;
  const configuredShareUrl = (import.meta.env.VITE_PUBLIC_URL || '').trim();
  const nameStarts = ['BRAVE','BUBBLY','COSMIC','DASHING','HAPPY','JOLLY','LUCKY','MIGHTY','QUICK','WIGGLY'];
  const nameEnds = ['BLOB','COMET','FOX','GECKO','MANTA','OTTER','PANDA','SPARK','TIGER','WOMBAT'];
  const rolledNames = new Set(nameStarts.flatMap(start => nameEnds.map(end => `${start}-${end}`)));
  function randomName(previous = '') {
    const choices = [...rolledNames].filter(name => name !== previous);
    return choices[Math.floor(Math.random() * choices.length)];
  }
  const freshProfile = () => ({ name: randomName(), xp: 0, wins: 0 });
  const collectionPolicyVersion = '2026-12-27-v1';
  let view = $state('entry'), current = $state(null), completed = $state([]), message = $state(''), tone = $state(''), runScore = $state(0);
  let researchChoice = $state('undecided'), researchEnabled = $state(false);
  let profile = $state(freshProfile()), board = $state([]), sharedBoard = $state([]), soloBoardLoading = $state(false), hydrated = $state(false), toast = $state(''), boardFilter = $state('all'), shareUrl = $state('');
  let pvpCode = $state(''), pvpBoard = $state([]), pvpLoading = $state(false);
  let analyticsSummary = $state(analytics.getSummary()), analyticsSource = $state('local'), adminToken = $state(''), analyticsStage = $state(''), analyticsScreen = $state(''), analyticsFrom = $state(''), analyticsTo = $state('');
  let soundMuted = $state(false);
  let stageStartedAt = $state(0), frozenElapsed = $state(0), clock = $state(Date.now()), activeStageCompleted = false, firstInputTracked = $state(false), idleStartedAt = 0, totalIdleMs = 0;
  let toastTimer, feedbackTimer;
  const stage = $derived(stages.find(item => item.id === current));
  const stageIndex = $derived(playable.findIndex(item => item.id === current));
  const playerLevel = $derived(Math.floor(profile.xp / 250) + 1), levelXP = $derived(profile.xp % 250);
  const baseCleared = $derived(playable.every(item => completed.includes(item.id)));
  const elapsedSeconds = $derived(stageStartedAt ? Math.max(0, Math.floor((clock - stageStartedAt) / 1000)) : frozenElapsed);
  const rankSource = $derived(sharedBoard.length ? sharedBoard : board);
  const ranked = $derived(rankSource.filter(entry => boardFilter === 'all' || entry.stage === boardFilter).toSorted((a, b) => b.score - a.score || b.createdAt - a.createdAt).slice(0, 12));
  const homeRanked = $derived(rankSource.toSorted((a, b) => b.score - a.score || b.createdAt - a.createdAt).slice(0, 5));
  const qrUrl = `${import.meta.env.BASE_URL}vectoria-qr.png`;

  function persist() {
    if (!hydrated) return;
    localStorage.setItem('vectoria-profile-v2', JSON.stringify(profile));
    localStorage.setItem('vectoria-board-v2', JSON.stringify(board));
    localStorage.setItem('vectoria-completed-v2', JSON.stringify(completed));
  }
  function celebrate(text) {
    toast = text; playSound('success'); clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast = '', 1900);
  }
  const screenBucket = () => window.innerWidth < 600 ? 'mobile' : window.innerWidth < 920 ? 'tablet' : 'desktop';
  const duration = () => stageStartedAt ? Math.max(0, Date.now() - stageStartedAt) : 0;
  function track(name, properties = {}) { return analytics.track(name, { stage: current, ...properties }); }
  function pvpTrack(name, properties = {}) { return analytics.track(name, { stage: 'pvp', ...properties }); }
  function leaveStage(destination) {
    if (view !== 'game' || !current || activeStageCompleted) return;
    track('stage_abandoned', { destination, durationMs: duration(), score: runScore });
    analytics.endRun('abandoned', { stage: current, destination, durationMs: duration(), score: runScore });
    stageStartedAt = 0;
  }
  function open(id) {
    leaveStage(id);
    current = id; view = 'game'; runScore = 0; tone = '';
    stageStartedAt = Date.now(); clock = stageStartedAt; frozenElapsed = 0; activeStageCompleted = false; firstInputTracked = false; idleStartedAt = 0; totalIdleMs = 0;
    analytics.beginRun({ stage: id, mode: 'diagnostic', consent: researchEnabled, policyVersion: collectionPolicyVersion, questionSetId: 'open-house-v1' });
    analytics.track('stage_started', { stage: id, returning: completed.includes(id), screen: screenBucket() });
    feedback(id === 'battle' ? 'Dodge the enemy’s attack and unleash a counter-attack!' : 'The map is crooked! Fix it so the blob can navigate to the flag.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function go(target) { leaveStage(target); if (view === 'pvp') analytics.endRun('left', { stage: 'pvp', destination: target }); clearTimeout(feedbackTimer); current = null; view = target; message = ''; tone = ''; if (target === 'analytics') refreshAnalytics(); if (target === 'leaderboard') fetchPvpBoard(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function feedback(text, kind = '') {
    message = text; tone = kind; playSound(kind === 'success' ? 'success' : 'select'); clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => message = '', kind === 'success' ? 2400 : 2100);
  }
  function reward({ points = 0, label = 'Nice move', combo = 0 } = {}) {
    if (!points) return; runScore += points;
    profile = { ...profile, xp: profile.xp + points }; celebrate(`+${points} pts · ${label}`);
  }
  function toggleSound() { soundMuted = setMuted(!soundMuted); localStorage.setItem('vectoria-sound-muted', String(soundMuted)); if (!soundMuted) { playSound('select'); startAmbient(); } }
  function complete(result = {}) {
    if (activeStageCompleted) return false;
    const firstClear = !completed.includes(current), bonus = firstClear ? 120 : 35;
    const finalScore = Math.max(1, Math.round(result.score ?? runScore + bonus));
    if (firstClear) completed = [...completed, current];
    profile = { ...profile, xp: profile.xp + bonus, wins: profile.wins + 1 };
    board = [{ id: `${Date.now()}-${Math.random()}`, name: profile.name.trim() || 'ANON', stage: current, score: finalScore, createdAt: Date.now() }, ...board].slice(0, 60);
    track('stage_completed', { score: finalScore, combo: Number(result.combo) || 0, firstClear, durationMs: duration() });
    analytics.endRun('completed', { stage: current, score: finalScore, combo: Number(result.combo) || 0, durationMs: duration() });
    submitSoloScore({ stage: current, score: finalScore, durationMs: duration() });
    frozenElapsed = Math.floor(duration() / 1000); stageStartedAt = 0;
    activeStageCompleted = true;
    celebrate(`MISSION CLEAR · +${bonus} XP`); persist();
    return true;
  }
  function beginFreePlayRun() {
    stageStartedAt = Date.now(); clock = stageStartedAt; frozenElapsed = 0; activeStageCompleted = false; runScore = 0;
    analytics.beginRun({ stage: 'battle', mode: 'solo_sandbox', consent: researchEnabled, questionSetId: null });
  }
  function completeFreePlay(result = {}) {
    if (activeStageCompleted) return false;
    const finalScore = Math.max(1, Math.round(result.score ?? runScore));
    track('freeplay_completed', { mode: 'solo_sandbox', score: finalScore, combo: Number(result.combo) || 0, durationMs: duration() });
    analytics.endRun('completed', { stage: 'battle', mode: 'solo_sandbox', score: finalScore, combo: Number(result.combo) || 0, durationMs: duration() });
    submitSoloScore({ stage: 'battle', score: finalScore, durationMs: duration(), competitionMode: 'solo_sandbox' });
    activeStageCompleted = true; frozenElapsed = Math.floor(duration() / 1000); stageStartedAt = 0; celebrate(`RUN BANKED · ${finalScore} pts`); return true;
  }
  function next() { const item = playable[stageIndex + 1]; if (item) open(item.id); else go('leaderboard'); }
  function resetRunScore() { runScore = 0; }
  function rollName() {
    profile = { ...profile, name: randomName(profile.name) };
    persist();
  }
  function formatTimer(seconds) { return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; }
  function refreshAnalytics() { analyticsSummary = analytics.getSummary(); }
  function chooseCollection(choice) {
    researchChoice = choice; researchEnabled = choice === 'accepted';
    localStorage.setItem('vectoria-research-choice-v1', JSON.stringify({ choice, policyVersion: collectionPolicyVersion, chosenAt: new Date().toISOString() }));
    analytics.setEnabled(researchEnabled);
    if (researchEnabled) analytics.start({ screen: screenBucket(), consent: true, policyVersion: collectionPolicyVersion });
    view = 'home'; window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function submitSoloScore(entry) {
    try {
      const response = await fetch(apiUrl('/runs/solo'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...entry, tag: profile.name, browserId: analytics.browserId }) });
      if (response.ok) await fetchSoloBoard();
    } catch { analytics.track('api_error', { endpoint: '/api/runs/solo', status: 0, reason: 'network' }); }
  }
  function normalizeSoloEntry(entry) { return { id: entry.id, name: entry.tag || 'ANON', tag: entry.tag || 'ANON', stage: entry.stage, score: Number(entry.score) || 0, createdAt: Number(entry.createdAt) || Date.now(), durationMs: entry.durationMs }; }
  async function fetchSoloBoard() {
    soloBoardLoading = true;
    try { const response = await fetch(apiUrl('/leaderboards?mode=solo')); const data = await response.json(); if (!response.ok) analytics.track('api_error', { endpoint: '/leaderboards', status: response.status }); if (response.ok && Array.isArray(data.entries)) sharedBoard = data.entries.map(normalizeSoloEntry); }
    catch { analytics.track('api_error', { endpoint: '/api/leaderboards', status: 0, reason: 'network' }); }
    finally { soloBoardLoading = false; }
  }
  async function fetchRemoteAnalytics() {
    if (!adminToken.trim()) { analyticsSource = 'local'; refreshAnalytics(); return; }
    const params = new URLSearchParams();
    if (analyticsStage) params.set('stage', analyticsStage); if (analyticsScreen) params.set('screen', analyticsScreen); if (analyticsFrom) params.set('from', analyticsFrom); if (analyticsTo) params.set('to', analyticsTo);
    try { const response = await fetch(`${apiUrl('/analytics')}?${params}`, { headers: { 'x-vectoria-admin-token': adminToken.trim() } }); if (!response.ok) throw new Error('Analytics access denied'); analyticsSummary = await response.json(); analyticsSource = 'server'; }
    catch { analyticsSource = 'error'; refreshAnalytics(); }
  }
  function exportAnalyticsCsv() {
    const rows = [['Stage', 'Starts', 'Completions', 'Completion rate', 'Interactions', 'Average time (ms)', 'Average score'], ...analyticsSummary.byStage.map(item => [item.stage, item.starts, item.completions, item.completionRate, item.interactions, item.averageCompletionMs, item.averageScore])];
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = `vectoria-analytics-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function formatDuration(milliseconds) { return milliseconds ? `${Math.round(milliseconds / 1000)}s` : '—'; }
  function exportAnalytics() {
    const blob = new Blob([JSON.stringify(analytics.exportData(), null, 2)], { type: 'application/json' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
    link.download = `vectoria-analytics-${new Date().toISOString().slice(0, 10)}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    refreshAnalytics();
  }
  async function fetchPvpBoard() {
    pvpLoading = true;
    try { const response = await fetch(apiUrl('/leaderboards?mode=pvp')); const data = await response.json(); pvpBoard = response.ok ? data.entries || [] : []; }
    catch { pvpBoard = []; }
    finally { pvpLoading = false; }
  }
  function selectBoardFilter(id) { boardFilter = id; if (id === 'pvp') fetchPvpBoard(); }
  function openPvp(code = '') {
    if (view === 'pvp') return;
    if (!baseCleared) {
      if (code) localStorage.setItem('vectoria-pending-pvp-code', code);
      const missing = playable.find(item => !completed.includes(item.id));
      if (missing) open(missing.id);
      message = 'Clear the chapters before fighting against friends';
      return;
    }
    leaveStage('pvp'); current = null; view = 'pvp'; runScore = 0; stageStartedAt = Date.now(); clock = stageStartedAt; frozenElapsed = 0; firstInputTracked = false; idleStartedAt = 0; totalIdleMs = 0; pvpCode = code || localStorage.getItem('vectoria-pending-pvp-code') || '';
    localStorage.removeItem('vectoria-pending-pvp-code'); analytics.beginRun({ stage: 'pvp', mode: 'pvp' }); pvpTrack('pvp_opened', { invite: Boolean(pvpCode) }); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function completePvp(result) { analytics.endRun('completed', { stage: 'pvp', ...result }); fetchPvpBoard(); }
  function exitPvp() { go('home'); }

  $effect(persist);
  onMount(() => {
    try {
      profile = { ...freshProfile(), ...JSON.parse(localStorage.getItem('vectoria-profile-v2') || '{}') };
      if (!rolledNames.has(profile.name)) profile = { ...profile, name: randomName() };
      board = JSON.parse(localStorage.getItem('vectoria-board-v2') || '[]'); completed = JSON.parse(localStorage.getItem('vectoria-completed-v2') || '[]');
    soundMuted = localStorage.getItem('vectoria-sound-muted') === 'true'; setMuted(soundMuted); if (!soundMuted) startAmbient();
    } catch { profile = freshProfile(); }
    const analyticsRequested = new URLSearchParams(window.location.search).get('analytics') === '1';
    shareUrl = configuredShareUrl || `${window.location.origin}${window.location.pathname}`;
    const userAgent = navigator.userAgent;
    const browser = /Edg\//.test(userAgent) ? 'edge' : /Firefox\//.test(userAgent) ? 'firefox' : /Chrome\//.test(userAgent) ? 'chrome' : /Safari\//.test(userAgent) ? 'safari' : 'other';
    const os = /Android/.test(userAgent) ? 'android' : /iPhone|iPad|iPod/.test(userAgent) ? 'ios' : /Mac OS X/.test(userAgent) ? 'macos' : /Windows/.test(userAgent) ? 'windows' : /Linux/.test(userAgent) ? 'linux' : 'other';
    const savedChoice = JSON.parse(localStorage.getItem('vectoria-research-choice-v1') || 'null');
    researchChoice = savedChoice?.choice || 'undecided'; researchEnabled = researchChoice === 'accepted'; analytics.setEnabled(researchEnabled);
    if (researchChoice !== 'undecided') view = 'home';
    if (researchEnabled) analytics.start({ screen: screenBucket(), consent: true, policyVersion: savedChoice?.policyVersion || collectionPolicyVersion, browser, os, language: navigator.language?.slice(0, 12), viewport: `${window.innerWidth}x${window.innerHeight}` });
    fetchSoloBoard();
    const inviteCode = (new URLSearchParams(window.location.search).get('pvp') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (analyticsRequested) { view = 'analytics'; refreshAnalytics(); }
    else if (inviteCode) openPvp(inviteCode);
    const clockTimer = setInterval(() => clock = Date.now(), 1000);
    const pageHidden = () => { if (idleStartedAt) { totalIdleMs += Date.now() - idleStartedAt; idleStartedAt = 0; } stopAmbient(); analytics.track('page_hidden', { view, stage: current, activeDurationMs: duration(), totalIdleMs }); analytics.flush(); };
    const pageShown = () => { if (!soundMuted) startAmbient(); };
    let lastRangeBuzz = 0, lastRangeSound = 0;
    const vibrate = pattern => { if ('vibrate' in navigator) navigator.vibrate(pattern); };
    const tactilePress = event => {
      const button = event.target.closest?.('button');
      if (button && !button.disabled) { vibrate(7); playSound('select'); }
    };
    const tactileInput = event => {
      if (event.target.matches?.('input[type="range"]') && performance.now() - lastRangeBuzz > 65) {
        lastRangeBuzz = performance.now(); vibrate(3);
      }
      if (event.target.matches?.('input[type="range"]') && performance.now() - lastRangeSound > 110) {
        lastRangeSound = performance.now(); playSound('select');
      }
    };
    let idleTimer;
    const activity = event => {
      if (!soundMuted) startAmbient();
      if (view !== 'game' && view !== 'pvp') return;
      const now = Date.now();
      if (!firstInputTracked && stageStartedAt) { firstInputTracked = true; analytics.track('first_input', { stage: current || 'pvp', inputType: event.type, timeToFirstInputMs: now - stageStartedAt }); }
      if (idleStartedAt) { const idleMs = now - idleStartedAt; totalIdleMs += idleMs; analytics.track('idle_ended', { stage: current || 'pvp', idleDurationMs: idleMs }); idleStartedAt = 0; }
      clearTimeout(idleTimer); idleTimer = setTimeout(() => { if (!idleStartedAt && (view === 'game' || view === 'pvp')) { idleStartedAt = Date.now(); analytics.track('idle_started', { stage: current || 'pvp' }); } }, 15_000);
    };
    window.addEventListener('pagehide', pageHidden); window.addEventListener('pageshow', pageShown);
    document.addEventListener('pointerdown', activity, { passive: true }); document.addEventListener('keydown', activity, { passive: true });
    document.addEventListener('pointerdown', tactilePress);
    document.addEventListener('input', tactileInput);
    hydrated = true; persist();
    return () => { clearInterval(clockTimer); clearTimeout(toastTimer); clearTimeout(feedbackTimer); clearTimeout(idleTimer); stopAmbient(); window.removeEventListener('pagehide', pageHidden); window.removeEventListener('pageshow', pageShown); document.removeEventListener('pointerdown', activity); document.removeEventListener('keydown', activity); document.removeEventListener('pointerdown', tactilePress); document.removeEventListener('input', tactileInput); analytics.destroy(); };
  });
</script>

<svelte:head><title>Vectoria — think with your eyes</title><meta name="description" content="A playful visual reasoning world."/><meta name="theme-color" content="#1f6651"/></svelte:head>
<div class="app" class:game-view={view === 'game'} class:home-view={view === 'home'}>
  <header class="topbar"><button class="brand button-reset" onclick={() => go('home')} aria-label="Vectoria home"><span class="brand-mark"><FourierIcon name="move" size={28}/></span><span><b>VECTORIA</b></span></button><div class="xp-chip" aria-label={`Level ${playerLevel}, ${levelXP} of 250 points`}><span>LVL {playerLevel}</span><i><b style={`width:${levelXP / 2.5}%`}></b></i><strong>{profile.xp} PTS</strong></div><button class="sound-toggle" onclick={toggleSound} aria-label={soundMuted ? 'Turn sound on' : 'Mute sound'}>{soundMuted ? '🔇' : '🔊'}</button><button class="avatar-button" onclick={() => go('leaderboard')} aria-label="Open profile and leaderboard">{profile.name.slice(0, 2)}</button></header>
  {#if toast}<div class="xp-toast" role="status">{toast}</div>{/if}
  <main>
    {#if view === 'entry'}
      <section class="collection-entry" aria-labelledby="collection-title"><div class="collection-card"><span class="eyebrow">WELCOME TO VECTORIA</span><h1 id="collection-title">Make the maths move.</h1><p>Play a short visual adventure. You can optionally let us collect your game responses to help course planners improve how the ideas are introduced.</p><p class="privacy-note">If you choose yes, we store a random visit ID, your responses, timing, hints and a broad device category. We do not ask for your name, school or account. Your choice is optional and you can still play every chapter if you choose no.</p><div class="collection-actions"><button class="primary large" onclick={() => chooseCollection('accepted')}>Play and share responses</button><button class="quiet large" onclick={() => chooseCollection('declined')}>Play without sharing</button></div><small>Collection policy {collectionPolicyVersion}. Please use the project information sheet for the approved retention and access details.</small></div></section>
    {:else if view === 'home'}
      <section class="home home-gateway" aria-label="Vectoria adventure"><div class="hero-wrap hero-full"><HeroScene {completed} onShift={() => open('shift')} onBattle={() => open('battle')} onDuel={() => openPvp()}/></div></section>
      <section class="home-scoreboard" aria-labelledby="home-board-title"><header><div><h2 id="home-board-title">SCOREBOARD</h2></div><div class="name-roll"><small>PLAYING AS</small><b>{profile.name}</b><button class="quiet" onclick={rollName} aria-label="Roll a new player name">Roll ↻</button></div></header><div class="leaderboard"><div class="leaderboard-head"><span>RANK</span><span>PLAYER</span><span>CHAPTER</span><span>SCORE</span></div>{#if homeRanked.length}{#each homeRanked as entry, index}<div class="leaderboard-row" class:podium={index < 3}><span>{index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : index + 1}</span><b>{entry.name}</b><span>{entry.stage.toUpperCase()}</span><strong>{entry.score.toLocaleString()}</strong></div>{/each}{:else}<div class="empty-board"><span>✦</span><b>Complete SHIFT to place the first score.</b></div>{/if}</div></section>
      {#if qrUrl}<section class="qr-share" aria-labelledby="qr-title"><div><h2 id="qr-title">SCAN TO PLAY ON MOBILE</h2></div><img src={qrUrl} width="280" height="280" alt="Owner-supplied Vectoria QR code"/></section>{/if}
    {:else if view === 'pvp'}
      <Pvp tag={profile.name} browserId={analytics.browserId} initialCode={pvpCode} track={pvpTrack} onComplete={completePvp} onExit={exitPvp}/>
    {:else if view === 'analytics'}
      <section class="analytics-page" aria-labelledby="analytics-title"><button class="back-link" onclick={() => go('home')}>← Home</button><span class="eyebrow">ANONYMOUS GAMEPLAY ANALYTICS</span><div class="analytics-head"><div><h1 id="analytics-title">Booth activity.</h1><p>Tracks attempts, completions and time without accounts or persistent device identifiers.</p></div><div class:remote={analyticsSource === 'server'} class="collection-mode"><small>COLLECTION MODE</small><b>{analyticsSource === 'server' ? 'PROTECTED SERVER' : analyticsSource === 'error' ? 'ACCESS DENIED' : 'THIS DEVICE'}</b></div></div><div class="analytics-admin"><label><span>ADMIN TOKEN</span><input type="password" bind:value={adminToken} placeholder="Set VECTORIA_ADMIN_TOKEN on the server" autocomplete="off"/></label><button class="primary" onclick={fetchRemoteAnalytics}>Load shared data</button></div><div class="analytics-filters"><label><span>STAGE</span><select bind:value={analyticsStage}><option value="">All stages</option><option value="shift">Shift</option><option value="battle">Battle</option><option value="pvp">PvP</option></select></label><label><span>SCREEN</span><select bind:value={analyticsScreen}><option value="">All screens</option><option value="mobile">Mobile</option><option value="tablet">Tablet</option><option value="desktop">Desktop</option></select></label><label><span>FROM</span><input type="date" bind:value={analyticsFrom}/></label><label><span>TO</span><input type="date" bind:value={analyticsTo}/></label><button class="quiet" onclick={fetchRemoteAnalytics}>Apply filters</button></div><div class="analytics-metrics"><article><span>SESSIONS</span><b>{analyticsSummary.sessions}</b></article><article><span>RETURNING PLAYERS</span><b>{analyticsSummary.returningPlayers || 0}</b></article><article><span>STAGE STARTS</span><b>{analyticsSummary.starts}</b></article><article><span>COMPLETIONS</span><b>{analyticsSummary.completions}</b></article><article><span>COMPLETION RATE</span><b>{Math.round(analyticsSummary.completionRate * 100)}%</b></article><article><span>FIRST INPUT</span><b>{formatDuration(analyticsSummary.technical?.averageFirstInputMs)}</b></article></div><div class="analytics-metrics analytics-metrics-secondary"><article><span>TUTORIAL COMPLETION</span><b>{Math.round((analyticsSummary.tutorial?.completionRate || 0) * 100)}%</b></article><article><span>IDLE TIME</span><b>{formatDuration(analyticsSummary.technical?.totalIdleMs)}</b></article><article><span>API ERRORS</span><b>{analyticsSummary.technical?.apiErrors || 0}</b></article><article><span>PVP TURN LATENCY</span><b>{formatDuration(analyticsSummary.technical?.averagePvpTurnLatencyMs)}</b></article><article><span>PVP WAIT TIME</span><b>{formatDuration(analyticsSummary.technical?.averagePvpWaitMs)}</b></article><article><span>DISCONNECTS</span><b>{analyticsSummary.technical?.disconnects || 0}</b></article></div><div class="analytics-table"><div class="analytics-row analytics-labels"><span>CHAPTER</span><span>STARTS</span><span>CLEARS</span><span>RATE</span><span>ACTIONS</span><span>AVG. TIME</span><span>AVG. SCORE</span></div>{#each analyticsSummary.byStage as item}<div class="analytics-row"><b>{item.stage.toUpperCase()}</b><span>{item.starts}</span><span>{item.completions}</span><span>{Math.round(item.completionRate * 100)}%</span><span>{item.interactions}</span><span>{formatDuration(item.averageCompletionMs)}</span><strong>{item.averageScore.toLocaleString()}</strong></div>{/each}{#if !analyticsSummary.byStage.length}<div class="analytics-empty">Play a chapter to start the analytics summary.</div>{/if}</div>{#if analyticsSummary.byLevel?.length}<div class="analytics-table level-table"><div class="analytics-row analytics-labels"><span>SHIFT LEVEL</span><span>ATTEMPTS</span><span>CLEARS</span><span>HINTS</span><span>AVG ERROR</span></div>{#each analyticsSummary.byLevel as item}<div class="analytics-row"><b>{item.level}</b><span>{item.attempts}</span><span>{item.successes}</span><span>{item.hints}</span><strong>{item.averageAbsoluteError}</strong></div>{/each}</div>{/if}{#if analyticsSummary.byCohort?.length}<div class="cohort-table"><b>DEVICE COMPARISON</b>{#each analyticsSummary.byCohort as cohort}<span>{cohort.cohort}: {cohort.sessions} sessions · {Math.round(cohort.completionRate * 100)}% completion</span>{/each}</div>{/if}<div class="analytics-actions"><button class="primary" onclick={exportAnalytics}>Download anonymous JSON</button><button class="quiet" onclick={exportAnalyticsCsv}>Download CSV</button><button class="quiet" onclick={refreshAnalytics}>Refresh local summary</button></div><p class="privacy-note">Server analytics require <code>VECTORIA_ADMIN_TOKEN</code>. Event payloads exclude player tags from the analytics view and remain anonymous.</p></section>
    {:else if view === 'leaderboard'}
      <section class="board-page" aria-labelledby="board-title"><button class="back-link" onclick={() => go('home')}>← Home</button><span class="eyebrow">SOLO + PVP SCORE BOARDS</span><h1 id="board-title">Little-world legends.</h1><div class="profile-card"><div class="profile-level"><span>LVL</span><b>{playerLevel}</b></div><div class="rolled-profile"><span>Player name</span><b>{profile.name}</b><button class="quiet" onclick={rollName}>Roll a new name ↻</button></div><div class="profile-stat"><b>{profile.xp}</b><span>total points</span></div><div class="profile-stat"><b>{profile.wins}</b><span>solo runs</span></div></div><p class="privacy-note">🔒 No account or personal data. A random browser ID connects runs from this browser and can disappear when browser storage is cleared.</p><div class="board-tabs" role="group" aria-label="Filter leaderboard">{#each [['all','Solo'],['shift','Shift'],['battle','Battle'],['pvp','PvP wins']] as option}<button class:active={boardFilter === option[0]} onclick={() => selectBoardFilter(option[0])}>{option[1]}</button>{/each}</div><div class="leaderboard">{#if boardFilter === 'pvp'}<div class="leaderboard-head pvp-board-head"><span>RANK</span><span>PLAYER</span><span>WINS</span><span>MATCHES</span></div>{#if pvpBoard.length}{#each pvpBoard as entry}<div class="leaderboard-row pvp-board-row" class:podium={entry.rank < 4}><span>{entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : entry.rank}</span><b>{entry.tag}</b><strong>{entry.wins}</strong><span>{entry.matches}</span></div>{/each}{:else}<div class="empty-board"><span>⚔</span><b>{pvpLoading ? 'Loading PvP scores…' : 'The first finished duel starts this board.'}</b>{#if baseCleared}<button class="primary" onclick={() => openPvp()}>Start a duel</button>{/if}</div>{/if}{:else}<div class="leaderboard-head"><span>RANK</span><span>PLAYER</span><span>CHAPTER</span><span>SCORE</span></div>{#if ranked.length}{#each ranked as entry, index}<div class="leaderboard-row" class:podium={index < 3}><span>{index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : index + 1}</span><b>{entry.name}</b><span>{entry.stage.toUpperCase()}</span><strong>{entry.score.toLocaleString()}</strong></div>{/each}{:else}<div class="empty-board"><span>✦</span><b>Your first score starts the board.</b><button class="primary" onclick={() => open('shift')}>Start the adventure</button></div>{/if}{/if}</div></section>
    {:else if stage}
      <section class="play" aria-label={`${stage.title} game`}><div class="game-corner-controls"><button class="game-back" onclick={() => go('home')} aria-label="Back to adventure map">←</button><div class="run-score"><span class="run-timer">{formatTimer(elapsedSeconds)}</span><b>{runScore.toLocaleString()}</b></div></div>{#if current === 'shift'}<Shift {feedback} {complete} {reward} {track} onReadyForBattle={() => open('battle')}/>{:else}<Battle {feedback} {complete} {completeFreePlay} {beginFreePlayRun} {reward} {resetRunScore} {track} onPvp={openPvp}/>{/if}{#if message}<div class="stage-feedback-overlay" data-tone={tone} role="status" aria-live="polite"><p>{message}</p></div>{/if}</section>
    {/if}
  </main>
</div>
