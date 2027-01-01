/** 소금 붓기의 규칙(M9-76b, jobs/salt.md). 소금은 칸마다 쌓이고 비탈이 가파르면 무너진다. 숫자는 손으로 정한 목표 */
export const SALT = {
  greens: 3,
  /** 솥 아가리의 반지름과 칸 수 */
  rim: 80,
  cols: 40,
  /** 이보다 가파르면 흘러내린다 */
  steep: 1.7,
  /** 마지막에 소금산이 닿아야 하는 높이 */
  line: 86,
  /** 손이 움직이는 끝과 빠르기 */
  reach: 104,
  speed: 300,
  /** 달래가 맛보고 손님이 까무러치기까지 */
  taste: 4300,
  /** 이때 "싱겁네"가 나온다 */
  verdict: 1500,
  guest: 2700,
  warn: 900,
  tug: 2300,
  pull: 86,
  /** 마지막 한 톨이 떨어지는 시간 */
  fall: 1300,
} as const;

/** 그릇. rate: 초당 쏟아지는 양, need: 이만큼 들어가면 다 부음, melt: 국에 녹는 빠르기 */
export const VESSELS = [
  { id: 'pinch', rate: 300, need: 330, melt: 5, sway: 0 },
  { id: 'gourd', rate: 560, need: 1350, melt: 2.4, sway: 8 },
  { id: 'jar', rate: 760, need: 3000, melt: 0.7, sway: 18 },
  { id: 'sack', rate: 700, need: Infinity, melt: 0, sway: 26 },
] as const;
/** 못 참은 손님이 매달려 그릇을 당기는 때. at: 그 그릇의 진행 */
export const TUGS = [
  { stage: 2, at: 0.4, dir: 1 },
  { stage: 3, at: 0.35, dir: 1 },
  { stage: 3, at: 0.68, dir: -1 },
] as const;

export interface Salt {
  t: number;
  phase: 'greens' | 'pour' | 'taste' | 'last' | 'end';
  greens: number;
  stage: number;
  /** 손이 가려는 곳과 있는 곳 */
  x: number;
  poured: number;
  lost: number;
  heap: number[];
  pouring: boolean;
  tasteAt: number;
  tugs: number;
  tug: { dir: 1 | -1; at: number } | null;
  grainAt: number;
}
export type SaltEvent =
  | { type: 'green'; n: number }
  | { type: 'warn' | 'grab' | 'drop'; dir: 1 | -1 }
  | { type: 'full' | 'taste' | 'verdict' | 'guest'; stage: number }
  | { type: 'vessel'; stage: number }
  | { type: 'summit' | 'grain' | 'end' };

export const startSalt = (): Salt => ({
  t: 0,
  phase: 'greens',
  greens: 0,
  stage: 0,
  x: 0,
  poured: 0,
  lost: 0,
  heap: Array.from({ length: SALT.cols }, () => 0),
  pouring: false,
  tasteAt: -1,
  tugs: 0,
  tug: null,
  grainAt: -1,
});
const WIDE = (SALT.rim * 2) / SALT.cols;
export const colX = (i: number): number => -SALT.rim + (i + 0.5) * WIDE;
export const peak = (s: Salt): number => Math.max(...s.heap);
/** 그 그릇을 얼마나 부었나(0~1) */
export const progress = (s: Salt): number =>
  Math.min(1, s.stage === 3 ? peak(s) / SALT.line : s.poured / VESSELS[s.stage]!.need);
/** 손님이 당기는 힘. 반대쪽으로 그만큼 가면 가운데로 떨어진다 */
export const pulled = (s: Salt): number => {
  if (!s.tug) return 0;
  const age = s.t - s.tug.at - SALT.warn;
  return age <= 0 ? 0 : s.tug.dir * SALT.pull * Math.min(1, age / 400);
};
/** 소금이 실제로 떨어지는 곳 */
export const spout = (s: Salt): number => {
  const sway = s.tug ? 0 : VESSELS[s.stage]!.sway;
  return s.x + Math.sin(s.t / 620) * sway + pulled(s);
};

/** 비탈을 무너뜨린다. 솥 밖으로 넘친 양을 돌려준다 */
function settle(h: number[]): number {
  let out = 0;
  const most = SALT.steep * WIDE;
  for (let turn = 0; turn < 14; turn++) {
    let moved = false;
    for (let i = -1; i < h.length; i++) {
      const [a, b] = [h[i] ?? 0, h[i + 1] ?? 0];
      const over = Math.abs(a - b) - most;
      if (over <= 0.01) continue;
      moved = true;
      const q = over / 2;
      const [from, to] = a > b ? [i, i + 1] : [i + 1, i];
      h[from]! -= q;
      if (to < 0 || to >= h.length) out += q * WIDE;
      else h[to]! += q;
    }
    if (!moved) break;
  }
  return out;
}

export function stepSalt(
  s: Salt,
  input: { hold: boolean; pressed: boolean; x: number },
  dt: number,
): SaltEvent[] {
  const out: SaltEvent[] = [];
  s.t += dt;
  const sec = dt / 1000;
  s.pouring = false;
  if (s.phase === 'end') return out;
  if (s.phase === 'greens') {
    if (!input.pressed) return out;
    s.greens++;
    out.push({ type: 'green', n: s.greens });
    if (s.greens >= SALT.greens) {
      s.phase = 'pour';
      out.push({ type: 'vessel', stage: 0 });
    }
    return out;
  }
  const want = Math.max(-SALT.reach, Math.min(SALT.reach, input.x));
  s.x += Math.max(-SALT.speed * sec, Math.min(SALT.speed * sec, want - s.x));
  const v = VESSELS[s.stage]!;
  if (v.melt > 0) for (let i = 0; i < s.heap.length; i++) s.heap[i]! *= Math.exp(-v.melt * sec);

  if (s.phase === 'last') {
    if (s.grainAt < 0) {
      if (input.pressed) s.grainAt = s.t;
      return out;
    }
    if (s.t - s.grainAt < SALT.fall) return out;
    s.phase = 'end';
    out.push({ type: 'grain' }, { type: 'end' });
    return out;
  }
  if (s.phase === 'taste') {
    const age = s.t - s.tasteAt;
    for (const [type, at] of [
      ['verdict', SALT.verdict],
      ['guest', SALT.guest],
    ] as const)
      if (age >= at && age - dt < at) out.push({ type, stage: s.stage });
    if (age < SALT.taste) return out;
    s.stage++;
    s.phase = 'pour';
    s.poured = 0;
    out.push({ type: 'vessel', stage: s.stage });
    return out;
  }

  if (s.tug) {
    const { at, dir } = s.tug;
    const age = s.t - at;
    if (age >= SALT.warn && age - dt < SALT.warn) out.push({ type: 'grab', dir });
    if (age >= SALT.warn + SALT.tug) {
      s.tug = null;
      out.push({ type: 'drop', dir });
    }
  }
  if (input.hold) {
    s.pouring = true;
    const x = spout(s);
    const add = v.rate * sec;
    const i = Math.floor((x + SALT.rim) / WIDE);
    if (i < 0 || i >= s.heap.length) s.lost += add;
    else {
      // 세 칸에 나누어 떨어진다
      for (const [k, part] of [
        [-1, 0.25],
        [0, 0.5],
        [1, 0.25],
      ] as const) {
        const j = Math.max(0, Math.min(s.heap.length - 1, i + k));
        s.heap[j]! += (add * part) / WIDE;
      }
      s.poured += add;
    }
  }
  const spilt = settle(s.heap);
  s.lost += spilt;
  const k = progress(s);
  const next = TUGS[s.tugs];
  if (next && !s.tug && next.stage === s.stage && k >= next.at) {
    s.tug = { dir: next.dir, at: s.t };
    s.tugs++;
    out.push({ type: 'warn', dir: next.dir });
  }
  if (k < 1) return out;
  if (s.tug) out.push({ type: 'drop', dir: s.tug.dir });
  s.tug = null;
  if (s.stage === 3) {
    s.phase = 'last';
    out.push({ type: 'summit' });
  } else {
    s.phase = 'taste';
    s.tasteAt = s.t;
    out.push({ type: 'full', stage: s.stage }, { type: 'taste', stage: s.stage });
  }
  return out;
}
