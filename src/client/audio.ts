// src/client/audio.ts — all sound is synthesized with the Web Audio API. No audio files.

const MUTE_KEY = 'clackwork:muted';
// C-major pentatonic, MIDI note numbers across 3 octaves (C4 … A6).
const PENTATONIC: readonly number[] = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    /* storage unavailable: ignore */
  }
  if (master) master.gain.value = value ? 0 : 0.9;
}

/** Must be called from inside a user gesture (pointerdown/click) before the first sound. */
export function unlockAudio(): void {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** One enveloped oscillator. Times in seconds relative to now. */
function tone(opts: {
  type: OscillatorType;
  freq: number;
  freqEnd?: number;
  start?: number;
  attack?: number;
  decay: number;
  gain: number;
}): void {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + (opts.start ?? 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freq, t0);
  if (opts.freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(opts.freqEnd, t0 + opts.decay);
  const attack = opts.attack ?? 0.003;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + opts.decay);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + attack + opts.decay + 0.05);
}

/** Short filtered noise burst (the "clack" transient). */
function noise(opts: { start?: number; decay: number; gain: number; highpass: number }): void {
  if (!ctx || !master || !noiseBuffer) return;
  const t0 = ctx.currentTime + (opts.start ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = opts.highpass;
  const g = ctx.createGain();
  g.gain.setValueAtTime(opts.gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.decay);
  src.connect(hp).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + opts.decay + 0.02);
}

export const sfx = {
  /** Rotating a domino. */
  tap(): void {
    tone({ type: 'triangle', freq: 1200, freqEnd: 900, decay: 0.04, gain: 0.15 });
    noise({ decay: 0.02, gain: 0.08, highpass: 4000 });
  },
  /** Tapping a locked domino or the gong. */
  denied(): void {
    tone({ type: 'square', freq: 140, decay: 0.08, gain: 0.06 });
  },
  /** UI buttons (share, flair, mute toggle-on). */
  ui(): void {
    tone({ type: 'sine', freq: 660, decay: 0.03, gain: 0.12 });
  },
  /** The PUSH button. */
  push(): void {
    tone({ type: 'sine', freq: 220, freqEnd: 110, decay: 0.12, gain: 0.25 });
    noise({ decay: 0.08, gain: 0.06, highpass: 800 });
  },
  /** Domino number `index` (0-based) in the chain hits the table. Pitch climbs the pentatonic scale. */
  clack(index: number): void {
    const midi = PENTATONIC[Math.min(index, PENTATONIC.length - 1)]!;
    const f = midiToHz(midi);
    tone({ type: 'triangle', freq: f, decay: 0.12, gain: 0.22 });
    tone({ type: 'sine', freq: f * 2, decay: 0.06, gain: 0.06 });
    noise({ decay: 0.015, gain: 0.12, highpass: 2500 });
  },
  /** Gong (win). Inharmonic partials over G3 plus a rising C-major arpeggio. */
  gong(): void {
    const base = 196;
    const partials: readonly [number, number][] = [
      [1, 0.5],
      [2.76, 0.25],
      [5.4, 0.12],
      [8.93, 0.06],
    ];
    for (const [ratio, gain] of partials) tone({ type: 'sine', freq: base * ratio, attack: 0.005, decay: 2.5, gain });
    [72, 76, 79, 84].forEach((m, i) => tone({ type: 'triangle', freq: midiToHz(m), start: 0.15 + i * 0.09, decay: 0.35, gain: 0.14 }));
  },
  /** Gong rang but dominoes are still standing: muted, dissonant gong. */
  gongEarly(): void {
    tone({ type: 'sine', freq: 196, attack: 0.005, decay: 1.2, gain: 0.3 });
    tone({ type: 'sine', freq: 207.65, attack: 0.005, decay: 1.2, gain: 0.2 });
  },
  /** Chain stopped before the gong. */
  chainBroke(): void {
    tone({ type: 'sine', freq: 330, freqEnd: 110, decay: 0.3, gain: 0.2 });
    tone({ type: 'square', freq: 82, decay: 0.15, gain: 0.05, start: 0.05 });
  },
  /** Out of pushes. */
  gameOver(): void {
    [67, 64, 60].forEach((m, i) => tone({ type: 'triangle', freq: midiToHz(m), start: i * 0.2, decay: 0.3, gain: 0.16 }));
  },
};
