// audio.js — synthetic WebAudio only: no audio files, no network.
// Short oscillator/noise blips: punch thud, block clink, parry ring,
// special whoosh, round bell, K.O. boom. Created lazily on first user
// gesture so browsers allow it; every call is safe when audio is off.
export function createAudio() {
  return { ctx: null, enabled: true, master: null };
}

export function ensureAudio(audio) {
  if (audio.ctx || !audio.enabled) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { audio.enabled = false; return; }
    audio.ctx = new AC();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.22;
    audio.master.connect(audio.ctx.destination);
  } catch { audio.enabled = false; }
}

function tone(audio, freq, dur, type, vol, slideTo) {
  if (!audio.ctx || !audio.master) return;
  const t0 = audio.ctx.currentTime;
  const o = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol || 0.5, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(audio.master);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function noise(audio, dur, vol, freq) {
  if (!audio.ctx || !audio.master) return;
  const t0 = audio.ctx.currentTime;
  const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
  const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audio.ctx.createBufferSource();
  src.buffer = buf;
  const f = audio.ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = freq || 900;
  const g = audio.ctx.createGain();
  g.gain.setValueAtTime(vol || 0.4, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(audio.master);
  src.start(t0);
}

export const sfx = {
  hit(audio, heavy) { noise(audio, heavy ? 0.16 : 0.1, heavy ? 0.7 : 0.5, heavy ? 500 : 800); tone(audio, heavy ? 90 : 140, 0.12, 'triangle', 0.6, 55); },
  block(audio) { tone(audio, 1180, 0.09, 'square', 0.25, 900); noise(audio, 0.06, 0.25, 3200); },
  parry(audio) { tone(audio, 1560, 0.28, 'sine', 0.4, 2340); tone(audio, 780, 0.2, 'sine', 0.3, 1170); },
  whoosh(audio) { noise(audio, 0.22, 0.3, 1800); },
  jump(audio) { tone(audio, 300, 0.12, 'sine', 0.2, 620); },
  bell(audio) { tone(audio, 880, 0.5, 'sine', 0.5); tone(audio, 1320, 0.4, 'sine', 0.3); },
  ko(audio) { noise(audio, 0.5, 0.8, 300); tone(audio, 70, 0.5, 'sine', 0.8, 32); },
  win(audio) { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(audio, f, 0.3, 'triangle', 0.4), i * 130)); },
};
