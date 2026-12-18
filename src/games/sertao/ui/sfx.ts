/**
 * Sons do Sertão Fértil, todos sintetizados aqui com Web Audio (nenhum arquivo de áudio):
 * um para cada ação na roça e uma musiquinha de baião, opcional. Respeitam o mudo do site.
 */
import { isMuted } from '../../../platform/ui/sound';

export type FarmSound = 'plant' | 'water' | 'hoe' | 'pick' | 'harvest' | 'coin' | 'level' | 'pinch' | 'nope' | 'tool' | 'buy' | 'help' | 'bounty' | 'rare';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof AudioContext === 'undefined') return null;
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.7;
    out.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, out: out! };
}

let noise: AudioBuffer | null = null;
/** Ruído fixo (sem Math.random): o som sai sempre igual. */
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 4242;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  return noise;
}

function tone(c: AudioContext, dest: AudioNode, at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'triangle', slideTo?: number) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(dest);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

function hiss(c: AudioContext, dest: AudioNode, at: number, dur: number, gain: number, type: BiquadFilterType, from: number, to?: number, offset = 0) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(from, at);
  if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.02, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(at, offset);
  src.stop(at + dur + 0.02);
}

/** Toca o som de uma ação. */
export function sfx(name: FarmSound): void {
  if (isMuted()) return;
  const a = audio();
  if (!a) return;
  const { ctx: c, out: o } = a;
  const t = c.currentTime + 0.01;
  switch (name) {
    case 'plant': // terra fofa e a semente caindo
      hiss(c, o, t, 0.12, 0.35, 'lowpass', 900, 300);
      tone(c, o, t + 0.05, 520, 0.06, 0.12, 'sine', 380);
      tone(c, o, t + 0.11, 600, 0.05, 0.1, 'sine', 420);
      break;
    case 'water': // água escorrendo
      hiss(c, o, t, 0.45, 0.22, 'bandpass', 2600, 900, 0.3);
      for (let i = 0; i < 4; i++) tone(c, o, t + 0.05 + i * 0.08, 900 + i * 140, 0.05, 0.05, 'sine', 1500);
      break;
    case 'hoe': // duas enxadadas
      for (const d of [0, 0.16]) {
        hiss(c, o, t + d, 0.09, 0.45, 'bandpass', 1800, 700);
        tone(c, o, t + d, 150, 0.08, 0.2, 'square', 90);
      }
      break;
    case 'pick': // a lagarta sai e cai no pote
      tone(c, o, t, 700, 0.08, 0.15, 'sine', 1300);
      tone(c, o, t + 0.12, 1100, 0.12, 0.1, 'triangle', 700);
      break;
    case 'harvest': // arpejo subindo
      [392, 494, 587, 784].forEach((f, i) => tone(c, o, t + i * 0.06, f, 0.22, 0.14, 'triangle'));
      hiss(c, o, t, 0.1, 0.15, 'highpass', 3000);
      break;
    case 'coin':
      tone(c, o, t, 1568, 0.12, 0.1, 'square');
      tone(c, o, t + 0.07, 2093, 0.25, 0.1, 'square');
      break;
    case 'level': // vinheta de sanfona: G B D G e o acorde
      [392, 494, 587, 784].forEach((f, i) => {
        tone(c, o, t + i * 0.12, f, 0.3, 0.12, 'sawtooth');
        tone(c, o, t + i * 0.12, f * 2, 0.3, 0.04, 'triangle');
      });
      for (const f of [392, 494, 587, 698]) tone(c, o, t + 0.5, f, 0.9, 0.07, 'sawtooth');
      break;
    case 'pinch': // de mansinho
      tone(c, o, t, 880, 0.07, 0.1, 'triangle');
      tone(c, o, t + 0.1, 660, 0.07, 0.1, 'triangle');
      tone(c, o, t + 0.2, 990, 0.12, 0.1, 'triangle');
      break;
    case 'help':
      tone(c, o, t, 523, 0.12, 0.12, 'triangle');
      tone(c, o, t + 0.1, 784, 0.25, 0.12, 'triangle');
      break;
    case 'buy':
      hiss(c, o, t, 0.2, 0.3, 'lowpass', 600, 200);
      [523, 659, 784].forEach((f, i) => tone(c, o, t + 0.1 + i * 0.08, f, 0.2, 0.12, 'square'));
      break;
    case 'nope':
      tone(c, o, t, 220, 0.12, 0.12, 'square', 180);
      tone(c, o, t + 0.13, 180, 0.16, 0.12, 'square', 150);
      break;
    case 'bounty': // colheita farta: o arpejo duas vezes, a segunda uma oitava acima, e moedinhas
      [392, 494, 587, 784, 988, 1175, 1568].forEach((f, i) => tone(c, o, t + i * 0.05, f, 0.22, 0.12, 'triangle'));
      [2093, 2637].forEach((f, i) => tone(c, o, t + 0.4 + i * 0.07, f, 0.2, 0.06, 'square'));
      break;
    case 'rare': // achado raro: brilhinhos subindo e um acorde aberto
      for (let i = 0; i < 8; i++) tone(c, o, t + i * 0.06, 1046 + i * 190, 0.18, 0.06, 'sine');
      for (const f of [523, 659, 784, 1046]) tone(c, o, t + 0.5, f, 1.1, 0.06, 'triangle');
      hiss(c, o, t + 0.5, 0.5, 0.05, 'highpass', 6000);
      break;
    case 'tool':
      hiss(c, o, t, 0.04, 0.2, 'highpass', 2500);
      tone(c, o, t, 1200, 0.04, 0.06, 'sine');
      break;
  }
}

/** Sequência de colheitas: um "plim" que sobe um tom a cada canteiro. */
export function sfxCombo(n: number): void {
  if (isMuted()) return;
  const a = audio();
  if (!a) return;
  const f = 523 * 2 ** (Math.min(n, 12) / 12 * 1.5);
  tone(a.ctx, a.out, a.ctx.currentTime + 0.12, f, 0.14, 0.08, 'sine');
}

// Música: um baião bem simples, em sol mixolídio, com zabumba, triângulo e um pífano.

const BPM = 96;
const STEP = 60 / BPM / 4; // semicolcheia
/** Notas da melodia por semicolcheia (0 = pausa), em Hz. Ciclo de 4 compassos de 2/4. */
const G = 392, A = 440, B = 494, C = 523, D = 587, E = 659, F = 698, G2 = 784;
const MELODY = [
  D, 0, 0, B, 0, 0, D, 0, E, 0, D, 0, B, 0, A, 0,
  G, 0, 0, A, 0, 0, B, 0, C, 0, B, 0, A, 0, 0, 0,
  D, 0, 0, E, 0, 0, F, 0, G2, 0, F, 0, E, 0, D, 0,
  C, 0, B, 0, A, 0, F, 0, G, 0, 0, 0, 0, 0, 0, 0,
];

let timer: ReturnType<typeof setInterval> | null = null;
let musicGain: GainNode | null = null;
let nextAt = 0;
let step = 0;

function scheduleMusic() {
  if (!ctx || !musicGain) return;
  while (nextAt < ctx.currentTime + 0.2) {
    const inBar = step % 8;
    // Zabumba: 1, o "e" depois do 1 pontuado, e o bacalhau leve no 2.
    if (inBar === 0 || inBar === 3) tone(ctx, musicGain, nextAt, 110, 0.25, 0.5, 'sine', 55);
    if (inBar === 4) hiss(ctx, musicGain, nextAt, 0.05, 0.12, 'highpass', 1500);
    // Triângulo: toda semicolcheia, aberto nos contratempos.
    hiss(ctx, musicGain, nextAt, inBar % 2 ? 0.12 : 0.03, inBar % 2 ? 0.08 : 0.04, 'highpass', 7000);
    const note = MELODY[step % MELODY.length]!;
    if (note) tone(ctx, musicGain, nextAt, note, STEP * 2.2, 0.08, 'triangle');
    nextAt += STEP;
    step++;
  }
}

/** Liga ou desliga a música. */
export function setMusic(on: boolean): void {
  if (!on || isMuted()) {
    if (timer) clearInterval(timer);
    timer = null;
    if (musicGain && ctx) musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    musicGain = null;
    return;
  }
  if (timer) return;
  const a = audio();
  if (!a) return;
  musicGain = a.ctx.createGain();
  musicGain.gain.value = 0.35;
  musicGain.connect(a.out);
  nextAt = a.ctx.currentTime + 0.1;
  step = 0;
  timer = setInterval(scheduleMusic, 60);
  scheduleMusic();
}

const MUSIC_KEY = 'sertao-musica';
export const musicSaved = () => typeof localStorage !== 'undefined' && localStorage.getItem(MUSIC_KEY) === '1';
export const saveMusic = (on: boolean) => localStorage.setItem(MUSIC_KEY, on ? '1' : '0');
