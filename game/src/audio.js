// Tumbleworks sound: tiny synthesised blips through WebAudio, no audio files.
// The context starts on the first user gesture, so the page stays silent until played.
let ctx = null;
let muted = false;

function ensureCtx() {
  if (!ctx) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ensureCtx();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function blip(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

export function soundPlace() { blip(220, 0.09, 'triangle', 0.12, 160); }
export function soundSnap() {
  blip(140, 0.16, 'sawtooth', 0.14, 60);
  blip(90, 0.2, 'square', 0.08, 45);
}
export function soundScore() {
  blip(523, 0.12, 'sine', 0.16);
  setTimeout(() => blip(659, 0.12, 'sine', 0.16), 90);
  setTimeout(() => blip(784, 0.22, 'sine', 0.18), 180);
}
export function soundPop() { blip(420, 0.07, 'sine', 0.1, 640); }
export function soundThud() { blip(70, 0.12, 'sine', 0.16, 40); }
