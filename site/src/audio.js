let context;
let master;
let ambient;
let muted = false;

function ensureContext() {
  if (typeof window === 'undefined') return null;
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCtor) return null;
  context ||= new AudioContextCtor();
  master ||= context.createGain();
  master.gain.value = muted ? 0 : .16;
  if (!master.connect) return null;
  if (!master._connected) { master.connect(context.destination); master._connected = true; }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(frequency, duration, type = 'sine', volume = .18, delay = 0) {
  const ctx = ensureContext(); if (!ctx || muted) return;
  const oscillator = ctx.createOscillator(), gain = ctx.createGain(), start = ctx.currentTime + delay;
  oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(.0001, start); gain.gain.exponentialRampToValueAtTime(volume, start + .015); gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
  oscillator.connect(gain); gain.connect(master); oscillator.start(start); oscillator.stop(start + duration + .03);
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
  const ctx = ensureContext(); if (!ctx || muted) return;
  if (ambient) { ambient.stop(); ambient = null; return; }
  ambient = ctx.createOscillator(); const gain = ctx.createGain(); ambient.type = 'sine'; ambient.frequency.value = 92; gain.gain.value = .018; ambient.connect(gain); gain.connect(master); ambient.start();
}

