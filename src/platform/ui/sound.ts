import { useSyncExternalStore } from 'react';

/**
 * Sons da mesa, sintetizados na hora com Web Audio (nenhum arquivo de áudio).
 * São originais do jogo: ruído filtrado para as cartas, parciais agudos para
 * as fichas e notas de "marimba" para as declarações e vinhetas.
 * Direção em docs/GDD.md, seção 7.
 */
export type SoundName =
  | 'tap'
  | 'deal'
  | 'slide'
  | 'flip'
  | 'chip'
  | 'tick'
  | 'shout'
  | 'fold'
  | 'victory'
  | 'defeat';

export const SOUND_NAMES: SoundName[] = ['tap', 'deal', 'slide', 'flip', 'chip', 'tick', 'shout', 'fold', 'victory', 'defeat'];

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Meio segundo de ruído branco, gerado uma vez por contexto. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseCache.get(ctx);
  if (cached) return cached;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Gerador simples e fixo: o som é sempre igual, sem depender de Math.random.
  let seed = 22222;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  noiseCache.set(ctx, buffer);
  return buffer;
}

interface NoiseOptions {
  at: number;
  duration: number;
  gain: number;
  type: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
  attack?: number;
}

/** Ruído filtrado com envelope: a base dos sons de carta. */
function noise(ctx: BaseAudioContext, out: AudioNode, o: NoiseOptions): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = o.type;
  filter.Q.value = o.q ?? 0.8;
  filter.frequency.setValueAtTime(o.from, o.at);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, o.at + o.duration);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, o.at);
  env.gain.exponentialRampToValueAtTime(o.gain, o.at + (o.attack ?? 0.004));
  env.gain.exponentialRampToValueAtTime(0.0001, o.at + o.duration);
  src.connect(filter).connect(env).connect(out);
  src.start(o.at);
  src.stop(o.at + o.duration + 0.05);
}

/** Uma parcial senoidal que decai: a base das fichas e das notas. */
function ping(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, decay: number, gain: number, type: OscillatorType = 'sine'): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.003);
  env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + decay + 0.02);
}

/** Nota de timbre amadeirado: fundamental + harmônico agudo que some rápido. */
function note(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, decay = 0.32, gain = 0.2): void {
  ping(ctx, out, at, freq, decay, gain);
  ping(ctx, out, at, freq * 4, decay / 4, gain * 0.28);
  ping(ctx, out, at, freq * 2, decay / 2, gain * 0.12, 'triangle');
}

function clack(ctx: BaseAudioContext, out: AudioNode, at: number, gain: number): void {
  for (const [f, d] of [[2140, 0.09], [3210, 0.07], [4730, 0.05]] as const) ping(ctx, out, at, f, d, gain);
  noise(ctx, out, { at, duration: 0.012, gain: gain * 1.6, type: 'highpass', from: 5000, attack: 0.001 });
}

/** Monta o som `name` começando em `at`. Devolve a duração em segundos. */
export function renderSound(ctx: BaseAudioContext, out: AudioNode, name: SoundName, at: number): number {
  switch (name) {
    case 'tap':
      ping(ctx, out, at, 430, 0.05, 0.1);
      noise(ctx, out, { at, duration: 0.03, gain: 0.08, type: 'bandpass', from: 1800 });
      return 0.08;
    case 'deal':
      noise(ctx, out, { at, duration: 0.13, gain: 0.22, type: 'bandpass', from: 3200, to: 1100, q: 1.1 });
      noise(ctx, out, { at: at + 0.1, duration: 0.04, gain: 0.1, type: 'lowpass', from: 500 });
      return 0.18;
    case 'slide':
      noise(ctx, out, { at, duration: 0.22, gain: 0.2, type: 'bandpass', from: 1500, to: 3400, q: 0.9, attack: 0.03 });
      noise(ctx, out, { at: at + 0.2, duration: 0.05, gain: 0.14, type: 'lowpass', from: 420 });
      return 0.3;
    case 'flip':
      noise(ctx, out, { at, duration: 0.05, gain: 0.2, type: 'highpass', from: 2600, attack: 0.002 });
      noise(ctx, out, { at: at + 0.045, duration: 0.07, gain: 0.3, type: 'lowpass', from: 650, to: 240 });
      ping(ctx, out, at + 0.045, 190, 0.06, 0.12);
      return 0.14;
    case 'chip':
      clack(ctx, out, at, 0.1);
      clack(ctx, out, at + 0.075, 0.055);
      clack(ctx, out, at + 0.13, 0.03);
      return 0.25;
    case 'tick':
      ping(ctx, out, at, 1180, 0.045, 0.13);
      ping(ctx, out, at, 590, 0.06, 0.08, 'triangle');
      return 0.08;
    case 'shout':
      note(ctx, out, at, 523.25);
      note(ctx, out, at + 0.13, 783.99, 0.45);
      return 0.6;
    case 'fold':
      note(ctx, out, at, 587.33);
      note(ctx, out, at + 0.13, 392.0, 0.45);
      return 0.6;
    case 'victory': {
      const steps = [523.25, 659.25, 783.99, 1046.5];
      steps.forEach((f, i) => note(ctx, out, at + i * 0.11, f, 0.4, 0.18));
      for (const f of [523.25, 659.25, 783.99, 1046.5]) note(ctx, out, at + 0.5, f, 1.1, 0.11);
      clack(ctx, out, at + 0.52, 0.07);
      clack(ctx, out, at + 0.66, 0.05);
      clack(ctx, out, at + 0.78, 0.04);
      return 1.7;
    }
    case 'defeat':
      note(ctx, out, at, 392.0, 0.5, 0.16);
      note(ctx, out, at + 0.22, 311.13, 0.5, 0.16);
      note(ctx, out, at + 0.44, 261.63, 0.9, 0.16);
      return 1.4;
  }
}

/* ------------------------------------------------------------------ */
/* Tocador com mudo                                                    */
/* ------------------------------------------------------------------ */

const MUTE_KEY = 'pedemesa.mudo';
let muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
let context: AudioContext | null = null;
let master: GainNode | null = null;
const listeners = new Set<() => void>();

function ensureContext(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.8;
    master.connect(context.destination);
  }
  if (context.state === 'suspended') void context.resume();
  return context;
}

/** Toca um som (opcionalmente com atraso em segundos). Silencioso se estiver no mudo. */
export function play(name: SoundName, delay = 0): void {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx || !master) return;
  renderSound(ctx, master, name, ctx.currentTime + 0.01 + delay);
}

/** Vibração curta no celular (ignorada onde não existe). Respeita o mudo. */
export function buzz(pattern: number | number[]): void {
  if (muted || typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  navigator.vibrate(pattern);
}

/** Está no mudo? (para sons de um jogo, feitos fora daqui). */
export const isMuted = () => muted;

export function setMuted(value: boolean): void {
  muted = value;
  localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  listeners.forEach((fn) => fn());
  if (!value) play('tap');
}

export function useMuted(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => muted,
  );
}
