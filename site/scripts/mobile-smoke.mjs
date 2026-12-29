import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';

const baseUrl = process.env.VECTORIA_QA_URL || 'http://127.0.0.1:5173/';
const chromeCandidates = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
const chrome = chromeCandidates.find(existsSync);
if (!chrome) throw new Error('Chrome/Chromium is required for mobile smoke tests.');

const port = 9229;
const browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`, '--user-data-dir=/tmp/vectoria-mobile-smoke', 'about:blank'], { stdio: 'ignore' });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitForInspector() { for (let attempt = 0; attempt < 30; attempt++) { try { return await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await wait(200); } } throw new Error('Chrome inspector did not start.'); }
const pages = await waitForInspector();
const page = pages.find(item => item.type === 'page') || pages[0];
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
let nextId = 0; const pending = new Map();
socket.addEventListener('message', event => { const message = JSON.parse(event.data); if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); } });
const cdp = (method, params = {}) => new Promise(resolve => { const id = ++nextId; pending.set(id, resolve); socket.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => (await cdp('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;
try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp('Page.navigate', { url: baseUrl }); await wait(900);
  await evaluate(`document.querySelector('.collection-entry .primary')?.click()`); await wait(500);
  let home = await evaluate(`JSON.stringify({nav:document.querySelectorAll('.mobile-nav').length, stages:document.querySelectorAll('.trail-node').length, mapHeight:Math.round(document.querySelector('.hero-full')?.getBoundingClientRect().height || 0), horizontalOverflow:document.documentElement.scrollWidth > document.documentElement.clientWidth + 2})`); home = JSON.parse(home);
  assert.equal(home.nav, 0, 'bottom navigation should be absent'); assert.equal(home.stages, 3, 'home should show three adventure stages'); assert.ok(home.mapHeight >= 600, 'mobile map should fill the first screen'); assert.equal(home.horizontalOverflow, false, 'mobile page must not overflow horizontally');
  await evaluate(`localStorage.setItem('vectoria-research-choice-v1', JSON.stringify({choice:'accepted', policyVersion:'qa'})); localStorage.setItem('vectoria-completed-v2', JSON.stringify(['shift'])); location.reload()`); await wait(900); await evaluate(`document.querySelector('.trail-battle')?.click()`); await wait(900);
  await evaluate(`document.querySelector('.trail-battle')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); await wait(500);
  let battle = await evaluate(`JSON.stringify({arena:Math.round(document.querySelector('.battle-viewport')?.getBoundingClientRect().height || 0), nav:document.querySelectorAll('.mobile-nav').length, controls:!!document.querySelector('.tutorial-vector-panel,.command-rack')})`); battle = JSON.parse(battle);
  assert.ok(battle.arena >= 240, 'battle arena should remain large on mobile'); assert.equal(battle.nav, 0, 'game should not show bottom navigation'); assert.equal(battle.controls, true, 'battle controls should render');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true }); await wait(500);
  const landscape = await evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2`); assert.equal(landscape, true, 'landscape view must not overflow horizontally');
  console.log('Vectoria mobile smoke passed: home, battle, landscape, navigation, overflow.');
} finally { socket.close(); browser.kill('SIGTERM'); }
