/**
 * 소리를 만드는 곳(M9-03). 음원 파일 없이 WebAudio로 그 자리에서 만든다.
 * 브라우저는 사람이 한 번 누른 뒤에만 소리를 내게 하므로 첫 누름에 켠다. 화면을 떠나면 멈춘다.
 */
import { comfort, SOUND_VOLUME } from '../gfx/comfort';
import { plugSpeaker, type Cue, type Place, type Sky } from './cue';
import { natureOf, type Bed, type Call, type Nature } from './nature';

/** 같은 소리가 한꺼번에 겹치지 않게 두는 틈(ms) */
const GAP: Partial<Record<Cue, number>> = { reel: 110, hit: 40, tap: 50, coin: 200 };
const TICK_MS = 250;
/** 자연 소리는 효과음 뒤에 낮게 깔린다 */
const NATURE_VOLUME = 0.8;

interface Out {
  ctx: AudioContext;
  effects: GainNode;
  nature: GainNode;
  noise: AudioBuffer;
}

function noiseOf(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** 지금 내는 소리의 높낮이(배) */
let bend = 1;

/** 음 하나. to까지 미끄러지고, 짧게 올랐다가 사라진다 */
function tone(
  o: Out,
  into: AudioNode,
  hz: number,
  sec: number,
  vol: number,
  more: { to?: number; type?: OscillatorType; at?: number; rise?: number } = {},
): void {
  const { ctx } = o;
  const t = ctx.currentTime + (more.at ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = more.type ?? 'sine';
  osc.frequency.setValueAtTime(hz * bend, t);
  if (more.to) osc.frequency.exponentialRampToValueAtTime(more.to * bend, t + sec);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + (more.rise ?? 0.006));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + sec);
  osc.connect(gain).connect(into);
  osc.start(t);
  osc.stop(t + sec + 0.02);
}

/** 바람 새는 소리 한 번. 거르는 높이가 to까지 옮겨 간다 */
function puff(
  o: Out,
  into: AudioNode,
  hz: number,
  sec: number,
  vol: number,
  more: { to?: number; type?: BiquadFilterType; q?: number; at?: number; rise?: number } = {},
): void {
  const { ctx } = o;
  const t = ctx.currentTime + (more.at ?? 0);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = o.noise;
  filter.type = more.type ?? 'bandpass';
  filter.Q.value = more.q ?? 1;
  filter.frequency.setValueAtTime(hz * bend, t);
  if (more.to) filter.frequency.exponentialRampToValueAtTime(more.to * bend, t + sec);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + (more.rise ?? 0.006));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + sec);
  src.connect(filter).connect(gain).connect(into);
  src.start(t, Math.random() * 2);
  src.stop(t + sec + 0.02);
}

/** 다섯 음(궁상각치우)만 써서 어느 소리끼리 겹쳐도 어울린다 */
const NOTE = { do: 523, re: 587, mi: 659, sol: 784, la: 880, high: 1047 } as const;
const run = (o: Out, notes: readonly number[], step: number, vol: number, sec = 0.35) =>
  notes.forEach((hz, i) => tone(o, o.effects, hz, sec, vol, { at: i * step, type: 'triangle' }));

/** 얼음을 두드린 맑은 소리 */
const chime = (o: Out, hz: number) => {
  tone(o, o.effects, hz, 0.9, 0.16);
  tone(o, o.effects, hz * 2.76, 0.4, 0.04);
};

const CUES: Record<Cue, (o: Out) => void> = {
  tap: (o) => tone(o, o.effects, 620, 0.05, 0.07, { to: 480, type: 'triangle' }),
  no: (o) => tone(o, o.effects, 210, 0.16, 0.12, { to: 150, type: 'triangle' }),
  coin: (o) => {
    tone(o, o.effects, 1320, 0.12, 0.09, { type: 'triangle' });
    tone(o, o.effects, 1760, 0.28, 0.09, { at: 0.07, type: 'triangle' });
  },
  item: (o) => run(o, [NOTE.mi, NOTE.la], 0.07, 0.11, 0.2),
  good: (o) => run(o, [NOTE.do, NOTE.mi, NOTE.sol], 0.09, 0.13),
  great: (o) =>
    run(o, [NOTE.do, NOTE.mi, NOTE.sol, NOTE.la, NOTE.high, NOTE.high * 1.5], 0.1, 0.14, 0.6),
  bell: (o) => {
    for (const [k, v] of [
      [1, 0.14],
      [2.4, 0.06],
      [3.9, 0.03],
    ] as const)
      tone(o, o.effects, 220 * k, 1.8, v);
  },
  ice0: (o) => chime(o, NOTE.do),
  ice1: (o) => chime(o, NOTE.re),
  ice2: (o) => chime(o, NOTE.mi),
  ice3: (o) => chime(o, NOTE.sol),
  ice4: (o) => chime(o, NOTE.la),
  swing: (o) => puff(o, o.effects, 900, 0.14, 0.14, { to: 2600, q: 1.5, rise: 0.04 }),
  bow: (o) => {
    tone(o, o.effects, 210, 0.22, 0.2, { to: 120, type: 'triangle' });
    puff(o, o.effects, 2200, 0.18, 0.1, { to: 900, q: 2 });
  },
  hit: (o) => {
    tone(o, o.effects, 190, 0.11, 0.28, { to: 80, type: 'triangle' });
    puff(o, o.effects, 1500, 0.06, 0.16);
  },
  heavy: (o) => {
    tone(o, o.effects, 150, 0.26, 0.42, { to: 45, type: 'triangle' });
    puff(o, o.effects, 900, 0.14, 0.28, { to: 250 });
  },
  block: (o) => {
    tone(o, o.effects, 1500, 0.12, 0.07, { type: 'square', to: 1300 });
    puff(o, o.effects, 3500, 0.05, 0.14);
  },
  crack: (o) => {
    puff(o, o.effects, 2500, 0.2, 0.34, { to: 500 });
    tone(o, o.effects, 320, 0.18, 0.16, { to: 90, type: 'square' });
  },
  hurt: (o) => {
    tone(o, o.effects, 260, 0.2, 0.24, { to: 95, type: 'sawtooth' });
    puff(o, o.effects, 500, 0.12, 0.2);
  },
  dash: (o) => puff(o, o.effects, 500, 0.22, 0.17, { to: 1600, rise: 0.03 }),
  throw: (o) => puff(o, o.effects, 1300, 0.12, 0.12, { to: 700, q: 2 }),
  blast: (o) => {
    puff(o, o.effects, 900, 0.7, 0.55, { to: 60, type: 'lowpass' });
    tone(o, o.effects, 95, 0.5, 0.4, { to: 32 });
  },
  zap: (o) => {
    tone(o, o.effects, 1900, 0.16, 0.08, { to: 260, type: 'sawtooth' });
    puff(o, o.effects, 5000, 0.12, 0.16, { type: 'highpass' });
  },
  roar: (o) => {
    tone(o, o.effects, 120, 0.8, 0.24, { to: 58, type: 'sawtooth', rise: 0.09 });
    puff(o, o.effects, 380, 0.8, 0.34, { to: 150, rise: 0.09 });
  },
  magic: (o) => run(o, [NOTE.la, NOTE.high, NOTE.high * 1.25], 0.05, 0.08, 0.4),
  eat: (o) => {
    for (const at of [0, 0.12]) puff(o, o.effects, 1100, 0.07, 0.18, { at, q: 2 });
    tone(o, o.effects, NOTE.do, 0.3, 0.08, { at: 0.24, type: 'triangle' });
  },
  won: (o) => run(o, [NOTE.sol, NOTE.sol, NOTE.la, NOTE.high], 0.13, 0.15, 0.5),
  lost: (o) => run(o, [NOTE.mi / 2, NOTE.re / 2, NOTE.do / 2], 0.22, 0.14, 0.6),
  splash: (o) => {
    puff(o, o.effects, 1800, 0.35, 0.22, { to: 500 });
    tone(o, o.effects, 420, 0.12, 0.1, { to: 900 });
  },
  nibble: (o) => tone(o, o.effects, 700, 0.07, 0.08, { to: 950 }),
  bite: (o) => {
    for (const at of [0, 0.09]) tone(o, o.effects, 980, 0.1, 0.18, { at, type: 'triangle' });
    puff(o, o.effects, 1500, 0.2, 0.2, { to: 600 });
  },
  reel: (o) => puff(o, o.effects, 2600, 0.03, 0.09, { q: 5 }),
  snap: (o) => {
    puff(o, o.effects, 3200, 0.05, 0.26);
    tone(o, o.effects, 480, 0.3, 0.1, { to: 140 });
  },
  pick: (o) => {
    tone(o, o.effects, 1150, 0.14, 0.09, { type: 'triangle', to: 980 });
    puff(o, o.effects, 2300, 0.07, 0.24);
  },
  dig: (o) => puff(o, o.effects, 700, 0.12, 0.26, { to: 300 }),
  knock: (o) => {
    tone(o, o.effects, 330, 0.08, 0.24, { to: 230, type: 'triangle' });
    puff(o, o.effects, 1300, 0.04, 0.12);
  },
  sizzle: (o) => puff(o, o.effects, 4500, 0.5, 0.1, { type: 'highpass', rise: 0.05 }),
  bubble: (o) => tone(o, o.effects, 360, 0.1, 0.1, { to: 820 }),
  thud: (o) => {
    tone(o, o.effects, 110, 0.32, 0.45, { to: 38 });
    puff(o, o.effects, 320, 0.2, 0.3, { type: 'lowpass' });
  },
  grab: (o) => puff(o, o.effects, 480, 0.14, 0.3, { to: 800, q: 0.8, rise: 0.02 }),
  woof: (o) => {
    tone(o, o.effects, 430, 0.12, 0.13, { to: 210, type: 'triangle', rise: 0.012 });
    puff(o, o.effects, 700, 0.09, 0.08, { to: 400, rise: 0.012 });
  },
};

const CALLS: Record<Call, (o: Out) => void> = {
  bird: (o) => {
    const hz = 2300 + Math.random() * 1300;
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++)
      tone(o, o.nature, hz, 0.09, 0.06, { at: i * 0.13, to: hz * (0.8 + Math.random() * 0.5) });
  },
  gull: (o) => {
    for (let i = 0; i < 3; i++)
      tone(o, o.nature, 1500, 0.32, 0.035, { at: i * 0.38, to: 880, type: 'sawtooth', rise: 0.05 });
  },
  cricket: (o) => {
    const hz = 4100 + Math.random() * 500;
    for (let i = 0; i < 9; i++) tone(o, o.nature, hz, 0.035, 0.035, { at: i * 0.055 });
  },
  cicada: (o) => {
    for (let i = 0; i < 40; i++)
      puff(o, o.nature, 5200, 0.03, 0.05 * Math.sin((Math.PI * (i + 1)) / 41), {
        at: i * 0.05,
        q: 9,
      });
  },
  owl: (o) => {
    for (const [at, sec] of [
      [0, 0.25],
      [0.42, 0.6],
    ] as const)
      tone(o, o.nature, 390, sec, 0.1, { at, to: 340, rise: 0.06 });
  },
  drip: (o) => {
    const hz = 900 + Math.random() * 700;
    tone(o, o.nature, hz, 0.09, 0.13, { to: hz * 1.7 });
    // 굴에 울린다
    tone(o, o.nature, hz, 0.12, 0.04, { at: 0.24, to: hz * 1.7 });
  },
  thunder: (o) => {
    puff(o, o.nature, 420, 2.6, 0.9, { to: 45, type: 'lowpass', rise: 0.12 });
    puff(o, o.nature, 200, 2, 0.5, { at: 0.5, to: 40, type: 'lowpass', rise: 0.3 });
  },
  bubble: (o) => {
    for (let i = 0; i < 4; i++)
      tone(o, o.nature, 300 + Math.random() * 300, 0.12, 0.08, { at: i * 0.11, to: 950 });
  },
};

/** 늘 깔리는 소리: 거른 잡음 하나를 천천히 부풀렸다 줄인다 */
const BEDS: Record<
  Bed,
  { type: BiquadFilterType; hz: number; q: number; vol: number; sway: number; sec: number }
> = {
  rain: { type: 'highpass', hz: 1600, q: 0.3, vol: 0.1, sway: 0.1, sec: 5 },
  sea: { type: 'lowpass', hz: 520, q: 0.4, vol: 0.6, sway: 0.75, sec: 7.5 },
  wind: { type: 'bandpass', hz: 420, q: 1.6, vol: 0.6, sway: 0.6, sec: 9 },
  stream: { type: 'bandpass', hz: 1400, q: 0.8, vol: 0.12, sway: 0.2, sec: 3 },
  slide: { type: 'lowpass', hz: 260, q: 0.3, vol: 0.28, sway: 0.25, sec: 6.5 },
};

function layBed(o: Out, bed: Bed): GainNode {
  const { ctx } = o;
  const { type, hz, q, sway, sec } = BEDS[bed];
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hz;
  filter.Q.value = q;
  const breath = ctx.createGain();
  breath.gain.value = 1 - sway / 2;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 1 / sec;
  const depth = ctx.createGain();
  depth.gain.value = sway / 2;
  lfo.connect(depth).connect(breath.gain);
  const level = ctx.createGain();
  level.gain.value = 0;
  // 눈사태는 놀이의 신호라 자연 소리를 꺼도 들린다. 빠르기가 다른 둘을 겹쳐 되풀이가 안 들리게 한다
  const slide = bed === 'slide';
  filter
    .connect(breath)
    .connect(level)
    .connect(slide ? o.effects : o.nature);
  for (const rate of slide ? [0.61, 0.83] : [1]) {
    const src = ctx.createBufferSource();
    src.buffer = o.noise;
    src.loop = true;
    src.playbackRate.value = rate;
    src.connect(filter);
    src.start(0, Math.random() * 2);
  }
  lfo.start();
  return level;
}

let started = false;

export function startSpeaker(): void {
  if (started || typeof AudioContext === 'undefined') return;
  started = true;
  let out: Out | null = null;
  const levels: Partial<Record<Bed, GainNode>> = {};
  let nature: Nature | null = null;
  const last: Partial<Record<Cue, number>> = {};

  let hushed = false;
  const live = () => (out && out.ctx.state === 'running' ? out : null);

  const mix = () => {
    // 쉬는 동안에는 시계가 멈춰 맞춘 것이 쌓이기만 한다. 다시 돌 때 한 번 맞춘다
    const o = live();
    if (!o) return;
    const { ctx } = o;
    const volume = SOUND_VOLUME[comfort().sound];
    o.effects.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
    o.nature.gain.setTargetAtTime(
      comfort().nature && !hushed ? volume * NATURE_VOLUME : 0,
      ctx.currentTime,
      hushed ? 0.03 : 0.3,
    );
    for (const bed of Object.keys(BEDS) as Bed[]) {
      const want = nature?.beds[bed] ?? 0;
      if (want === 0 && !levels[bed]) continue;
      const level = (levels[bed] ??= layBed(o, bed));
      // 곳이 바뀌면 천천히 옮겨 간다
      level.gain.setTargetAtTime(want * BEDS[bed].vol, ctx.currentTime, 0.8);
    }
  };

  /** 소리를 꺼 두었거나 화면을 떠났으면 통째로 쉰다 */
  const wake = () => {
    if (comfort().sound === 'off' || document.visibilityState === 'hidden') {
      void out?.ctx.suspend();
      return;
    }
    if (!out) {
      const ctx = new AudioContext();
      const effects = ctx.createGain();
      const natureGain = ctx.createGain();
      // 여러 소리가 겹쳐도 찢어지지 않게
      const limit = ctx.createDynamicsCompressor();
      effects.connect(limit);
      natureGain.connect(limit);
      limit.connect(ctx.destination);
      effects.gain.value = 0;
      natureGain.gain.value = 0;
      out = { ctx, effects, nature: natureGain, noise: noiseOf(ctx) };
      ctx.onstatechange = mix;
    }
    if (out.ctx.state !== 'running') void out.ctx.resume();
  };

  const play = (name: Cue, up = 0) => {
    const o = live();
    const now = performance.now();
    if (!o || now - (last[name] ?? -1e9) < (GAP[name] ?? 30)) return;
    last[name] = now;
    bend = 2 ** (up / 12);
    CUES[name](o);
    bend = 1;
  };

  setInterval(() => {
    const o = live();
    if (!o || !nature || !comfort().nature || hushed) return;
    for (const [name, every] of Object.entries(nature.calls) as [Call, number][])
      if (Math.random() < TICK_MS / 1000 / every) CALLS[name](o);
  }, TICK_MS);

  // 단추는 어디에 있든 같은 소리가 난다
  document.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button, a, summary')) play('tap');
  });
  for (const type of ['pointerdown', 'pointerup', 'keydown'] as const)
    document.addEventListener(
      type,
      () => {
        if (!live()) wake();
      },
      { capture: true, passive: true },
    );
  document.addEventListener('visibilitychange', () => {
    if (out) wake();
  });

  plugSpeaker({
    cue: play,
    tune(place: Place, sky: Sky) {
      nature = natureOf(place, sky);
      mix();
    },
    hush(on: boolean) {
      hushed = on;
      mix();
    },
    refresh() {
      wake();
      mix();
    },
  });
}
