let context;
let master;
let ambient;
let musicTimer;
let muted = false;

const BPM = 116;
const STEP = 60 / BPM / 4;
const chords = [[60,64,67,69],[60,62,65,69],[59,62,64,67],[60,62,65,69],[59,62,64,67],[60,64,67,69],[59,60,64,67],[60,64,65,69],[60,62,64,67],[60,62,67,72],[59,62,65,67]];
const degrees = [0,1,2,3,4,5,0,3,0,4,4];
const transitions = [[1,2,2,5,1,5],[3,0,1,3,4,2],[3,1,0,4,1,5],[5,3,1,0,3,4],[7,1,1,2,0,3],[5,3,2,4,2,0]];
const patterns = [
  [0x4141,0x4444,0x8888,0x0101,0x1010,0x5555],
  [0x9191,0x2424,0x0808,0x0501,0x1010,0x5555],
  [0x4101,0x4444,0x8080,0x0101,0x1010,0x4444],
];

function ensureContext() {
  if (typeof window === 'undefined') return null;
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCtor) return null;
  context ||= new AudioContextCtor();
  master ||= context.createGain();
  master.gain.value = muted ? 0 : .16;
  if (!master._connected) { master.connect(context.destination); master._connected = true; }
  if (context.state === 'suspended') context.resume().then(() => { if (ambient && !musicTimer && !muted) scheduleBeat(); }).catch(() => {});
  return context;
}

function tone(frequency, duration, type = 'sine', volume = .18, delay = 0) {
  const ctx = ensureContext(); if (!ctx || muted) return;
  const oscillator = ctx.createOscillator(), gain = ctx.createGain(), start = ctx.currentTime + delay;
  oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(.0001, start); gain.gain.exponentialRampToValueAtTime(volume, start + .015); gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
  oscillator.connect(gain); gain.connect(master); oscillator.start(start); oscillator.stop(start + duration + .03);
}

function musicNote(midi, duration, volume, type, when, detune = 0) {
  if (!context || muted) return;
  const oscillator = context.createOscillator(), gain = context.createGain();
  oscillator.type = type; oscillator.detune.value = detune; oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  gain.gain.setValueAtTime(.0001, when); gain.gain.exponentialRampToValueAtTime(volume, when + (type === 'sine' ? .25 : .02)); gain.gain.exponentialRampToValueAtTime(.0001, when + duration);
  oscillator.connect(gain); gain.connect(master); oscillator.start(when); oscillator.stop(when + duration + .04);
}

function noiseBurst(when, duration, volume, highpass = false) {
  if (!context || muted) return;
  const length = Math.max(1, Math.floor(context.sampleRate * duration));
  const buffer = context.createBuffer(1, length, context.sampleRate), data = buffer.getChannelData(0);
  for (let index = 0; index < length; index++) data[index] = Math.random() * 2 - 1;
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  filter.type = highpass ? 'highpass' : 'bandpass'; filter.frequency.value = highpass ? 5000 : 1800; filter.Q.value = .7;
  gain.gain.setValueAtTime(volume, when); gain.gain.exponentialRampToValueAtTime(.0001, when + duration);
  source.buffer = buffer; source.connect(filter); filter.connect(gain); gain.connect(master); source.start(when); source.stop(when + duration);
}

function kick(when) {
  if (!context || muted) return;
  const oscillator = context.createOscillator(), gain = context.createGain();
  oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(120, when); oscillator.frequency.exponentialRampToValueAtTime(45, when + .12);
  gain.gain.setValueAtTime(.15, when); gain.gain.exponentialRampToValueAtTime(.0001, when + .13);
  oscillator.connect(gain); gain.connect(master); oscillator.start(when); oscillator.stop(when + .15);
}

function nextChord(state) {
  const currentDegree = degrees[state.chord], weights = transitions[currentDegree].map((value, index) => {
    const count = degrees.filter(item => item === index).length;
    return count ? value / count : 0;
  });
  if (state.resolve) {
    weights.forEach((value, index) => { if (index === 10 || degrees[index] === 0 || degrees[index] === 4 || degrees[index] === currentDegree) weights[index] = 0; });
    if (state.phrasePos === state.phraseLength - 1) {
      state.phrasePos = 0; state.phraseLength = 2 + Math.floor(Math.random() * 3); return 0;
    }
    if (state.phrasePos === state.phraseLength - 2) { state.phrasePos++; return 10; }
  }
  let pick = Math.random() * weights.reduce((sum, value) => sum + value, 0);
  const selectedDegree = weights.findIndex(value => (pick -= value) < 0);
  const candidates = degrees.map((item, index) => item === selectedDegree ? index : -1).filter(index => index >= 0);
  if (state.resolve) state.phrasePos++;
  return candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
}

function scheduleBeat() {
  if (!ambient || !context || muted) return;
  const state = ambient, when = context.currentTime + .04, bit = 1 << state.step;
  if (state.step === 0) {
    if (state.bar && --state.hold <= 0) { const chord = nextChord(state); state.repeats = degrees[chord] === degrees[state.chord] ? state.repeats + 1 : 1; state.chord = chord; state.hold = Math.random() < .65 ? 1 : 2; }
    if (state.bar % 8 === 0) { state.pattern = Math.floor(Math.random() * 3); state.masks = patterns[state.pattern].slice(); state.energy = .45 + Math.random() * .4; }
    else if (state.bar % 4 === 0) state.masks = patterns[state.pattern].slice();
    chords[state.chord].slice(0, 3).forEach((midi, index) => musicNote(midi, state.hold * 16 * STEP, .024, index === 1 ? 'square' : 'triangle', when, index === 1 ? 4 : -3));
  }
  const chord = chords[state.chord], root = chord[0] - 24;
  if (state.masks[0] & bit) musicNote(root + (state.step === 8 ? 12 : 0), STEP * 1.55, .11, 'triangle', when);
  if (state.masks[1] & bit) chord.slice(0, 3).forEach((midi, index) => musicNote(midi, STEP * 1.45, .032, 'square', when, (index - 1) * 7));
  if ((state.masks[2] & bit) && Math.random() < state.energy) { const index = Math.floor(Math.random() * 2); musicNote(chord[index], STEP * .85, .025, 'square', when, -5); musicNote(chord[index + 1] + 12, STEP * .85, .025, 'triangle', when, 5); }
  if (state.masks[3] & bit) kick(when);
  if (state.masks[4] & bit) noiseBurst(when, .095, .055);
  if (state.masks[5] & bit) noiseBurst(when, .035, .024, true);
  state.step = (state.step + 1) % 16; if (state.step === 0) state.bar++;
  musicTimer = window.setTimeout(scheduleBeat, STEP * 1000);
}

export function playSound(name) {
  if (muted) return;
  if (name === 'select') tone(420, .08, 'triangle', .12);
  if (name === 'success') { tone(520, .12, 'sine', .14); tone(780, .18, 'sine', .12, .08); }
  if (name === 'hit') { tone(110, .12, 'square', .16); tone(220, .1, 'triangle', .1, .05); }
  if (name === 'miss') tone(180, .16, 'sawtooth', .08);
  if (name === 'complete') { tone(440, .12, 'sine', .14); tone(660, .12, 'sine', .14, .1); tone(880, .2, 'sine', .14, .2); }
}

export function setMuted(value) {
  muted = Boolean(value);
  if (master) master.gain.value = muted ? 0 : .16;
  if (!muted) ensureContext();
  return muted;
}

export function isMuted() { return muted; }

export function toggleAmbient() {
  if (ambient) stopAmbient(); else startAmbient();
}

export function stopAmbient() {
  if (musicTimer) window.clearTimeout(musicTimer);
  musicTimer = null;
  ambient = null;
}

export function startAmbient() {
  const ctx = ensureContext(); if (!ctx || muted) return;
  if (ambient) { if (ctx.state === 'running' && !musicTimer) scheduleBeat(); return; }
  ambient = { chord: 0, repeats: 1, step: 0, bar: 0, hold: 2, pattern: 0, masks: patterns[0].slice(), energy: .65, resolve: true, phrasePos: 0, phraseLength: 2 + Math.floor(Math.random() * 3) };
  if (ctx.state === 'running') scheduleBeat();
}
