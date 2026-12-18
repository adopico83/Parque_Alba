// Sonidos sintetizados con Web Audio (no se descarga ningún archivo de audio).
let ac = null, master = null, noiseBuf = null;
export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ac = null; }
}
function tone(f, t0, dur, type = 'sine', vol = 0.25, f2 = null) {
  if (!ac) return;
  const t = ac.currentTime + t0, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function whoosh(t0, dur, vol, f1, f2) {
  if (!ac) return;
  const t = ac.currentTime + t0, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; fl.type = 'bandpass'; fl.Q.value = 1.2; fl.frequency.setValueAtTime(f1, t); fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
}
export const SFX = {
  star() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.3, 'triangle', 0.22)); tone(2093, 0.3, 0.4, 'sine', 0.08); tone(2637, 0.36, 0.4, 'sine', 0.06); },
  greet(p = 1) { tone(620 * p, 0, 0.16, 'sine', 0.22, 760 * p); tone(930 * p, 0.14, 0.24, 'sine', 0.2, 1180 * p); tone(1860 * p, 0.14, 0.15, 'sine', 0.03); },
  scooterOn() { tone(330, 0, 0.25, 'triangle', 0.18, 880); whoosh(0, 0.3, 0.12, 600, 2400); },
  scooterOff() { tone(700, 0, 0.22, 'triangle', 0.15, 300); },
  swingOn() { tone(440, 0, 0.5, 'sine', 0.2, 1100); tone(880, 0.05, 0.5, 'sine', 0.06, 2000); },
  swingPass() { whoosh(0, 0.45, 0.05, 400, 900); },
  bump() { tone(210, 0, 0.14, 'sine', 0.16, 130); },
  boing() { tone(180, 0, 0.35, 'sine', 0.22, 520); tone(520, 0.12, 0.25, 'sine', 0.08, 260); },
  pop() { tone(900, 0, 0.08, 'sine', 0.15, 1400); },
  bird() { const b = 2400 + Math.random() * 1000; for (let i = 0; i < 3; i++) tone(b, i * 0.11, 0.08, 'sine', 0.035, b * 1.3); },
  cricket() { for (let i = 0; i < 4; i++) tone(4200, i * 0.06, 0.04, 'sine', 0.012); },
  train() { tone(392, 0, 0.5, 'triangle', 0.05); tone(330, 0.55, 0.7, 'triangle', 0.05); },
  time(i) { const b = [523, 440, 349][i]; tone(b, 0, 0.3, 'sine', 0.15); tone(b * 1.5, 0.12, 0.4, 'sine', 0.1); },
};

export function suspendAudio(hidden) { if (!ac) return; hidden ? ac.suspend() : ac.resume(); }
