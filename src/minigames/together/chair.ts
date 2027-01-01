/**
 * 의자 고치기의 규칙(M9-76b, jobs/chair.md): 엉덩이가 내려오기 전에 못을 다 박는다.
 * 꾹 눌러 힘을 모으고 초록 칸에서 떼면 한 방에 쑥. 숫자는 손으로 정한 목표
 */
export const CHAIR = {
  cuts: 5,
  /** 이만큼 구르면 진다 */
  falls: 3,
  /** 힘이 다 차는 시간 */
  charge: 1150,
  /** 이보다 세면 못이 휜다 */
  bend: 0.94,
  /** 이보다 약하면 헛방 */
  tap: 0.1,
  /** 약하게 친 못과 조금 빗나간 못이 들어가는 깊이 */
  weak: 0.13,
  near: 0.5,
  nearBy: 0.1,
  swing: 260,
  bent: 750,
  enter: 1150,
  /** 다 박으면 그제야 털썩 */
  plop: 260,
  show: 1300,
  /** 쿵쿵 걸음에 못이 도로 튀어나오는 깊이 */
  thud: 0.25,
  /** 이보다 낮을 때 끝내면 아슬아슬 */
  close: 0.22,
} as const;

/** 엉덩이의 높이. [때(0~1), 높이(0~1)]를 이은 길 */
type Path = readonly (readonly [number, number])[];
export const SITTERS: readonly {
  id: 'old' | 'hasty' | 'fussy' | 'heavy' | 'dallae';
  ms: number;
  nails: number;
  zone: number;
  path: Path;
}[] = [
  // 아이고 허리야. 천천히 고르게
  {
    id: 'old',
    ms: 8600,
    nails: 3,
    zone: 0.25,
    path: [
      [0, 1],
      [1, 0],
    ],
  },
  // 서서 두리번대다가 냅다
  {
    id: 'hasty',
    ms: 6400,
    nails: 3,
    zone: 0.23,
    path: [
      [0, 1],
      [0.5, 0.94],
      [0.66, 0.5],
      [0.8, 0.46],
      [1, 0],
    ],
  },
  // 앉으려다 갓을 고쳐 쓰느라 도로 선다
  {
    id: 'fussy',
    ms: 6600,
    nails: 3,
    zone: 0.21,
    path: [
      [0, 1],
      [0.24, 0.3],
      [0.42, 0.85],
      [0.64, 0.14],
      [0.8, 0.6],
      [1, 0],
    ],
  },
  // 쿵, 쿵. 디딜 때마다 못이 튄다
  {
    id: 'heavy',
    ms: 8300,
    nails: 4,
    zone: 0.21,
    path: [
      [0, 1],
      [0.18, 1],
      [0.21, 0.78],
      [0.4, 0.78],
      [0.43, 0.54],
      [0.62, 0.54],
      [0.65, 0.3],
      [0.86, 0.3],
      [1, 0],
    ],
  },
  // 셋, 둘, … 하나는 안 센다
  {
    id: 'dallae',
    ms: 7900,
    nails: 4,
    zone: 0.2,
    path: [
      [0, 1],
      [0.24, 0.92],
      [0.28, 0.7],
      [0.5, 0.66],
      [0.54, 0.4],
      [0.8, 0.36],
      [1, 0],
    ],
  },
];
/** 무거운 손님이 발을 구르는 때와, 달래가 세는 때 */
export const STOMPS = [0.21, 0.43, 0.65] as const;
export const COUNTS = [0.26, 0.52] as const;

export interface Chair {
  t: number;
  phase: 'saw' | 'enter' | 'fix' | 'plop' | 'show' | 'end';
  at: number;
  cuts: number;
  who: number;
  /** 지금 박는 못과 그 깊이(0~1) */
  nail: number;
  depth: number;
  /** 모은 힘. 안 모으면 -1 */
  power: number;
  /** 초록 칸의 가운데 */
  aim: number;
  /** 이때까지는 손이 비지 않는다 */
  busy: number;
  bentTill: number;
  high: number;
  fell: boolean;
  falls: number;
  closes: number;
  perfect: number;
  hits: number;
  seated: boolean[];
  won: boolean;
}
export type Hit = 'miss' | 'weak' | 'near' | 'great' | 'bent';
export type ChairEvent =
  | { type: 'cut'; n: number }
  | { type: 'enter'; who: number }
  | { type: 'hit'; how: Hit; nail: number; done: boolean }
  | { type: 'stomp' | 'fixed' | 'close' | 'sit' | 'fall' | 'end' }
  | { type: 'count'; n: number };

export const startChair = (who = 0): Chair => ({
  t: 0,
  phase: 'saw',
  at: 0,
  // 진 의자부터 다시 할 때는 톱질을 한 번만
  cuts: who > 0 ? CHAIR.cuts - 1 : 0,
  who,
  nail: 0,
  depth: 0,
  power: -1,
  aim: 0.7,
  busy: 0,
  bentTill: 0,
  high: 1,
  fell: false,
  falls: 0,
  closes: 0,
  perfect: 0,
  hits: 0,
  seated: [],
  won: false,
});
export function heightAt(path: Path, k: number): number {
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!];
    if (k > b[0]) continue;
    return a[1] + ((b[1] - a[1]) * (k - a[0])) / (b[0] - a[0]);
  }
  return 0;
}
/** 초록 칸의 가운데. 달래 차례에는 강아지가 다리를 물어 흔들린다 */
export const aimOf = (s: Chair): number =>
  SITTERS[s.who]!.id === 'dallae' ? s.aim + Math.sin(s.t / 520) * 0.07 : s.aim;
export function judge(s: Chair, power: number): Hit {
  if (power < CHAIR.tap) return 'miss';
  if (power >= CHAIR.bend) return 'bent';
  const off = Math.abs(power - aimOf(s)) - SITTERS[s.who]!.zone / 2;
  return off <= 0 ? 'great' : off <= CHAIR.nearBy ? 'near' : 'weak';
}

export function stepChair(
  s: Chair,
  input: { hold: boolean; pressed: boolean },
  dt: number,
  roll: () => number,
): ChairEvent[] {
  const out: ChairEvent[] = [];
  s.t += dt;
  const aim = () => (s.aim = 0.4 + roll() * 0.42);
  const go = (phase: Chair['phase']) => {
    s.phase = phase;
    s.at = s.t;
  };
  const enter = () => {
    Object.assign(s, { nail: 0, depth: 0, power: -1, high: 1, fell: false, busy: 0, bentTill: 0 });
    aim();
    go('enter');
    out.push({ type: 'enter', who: s.who });
  };
  const age = s.t - s.at;
  const w = SITTERS[s.who]!;
  switch (s.phase) {
    case 'end':
      return out;
    case 'saw':
      if (!input.pressed) return out;
      s.cuts++;
      out.push({ type: 'cut', n: s.cuts });
      if (s.cuts >= CHAIR.cuts) enter();
      return out;
    case 'enter':
      if (age >= CHAIR.enter) go('fix');
      return out;
    case 'plop':
      if (age < CHAIR.plop) return out;
      s.seated.push(true);
      out.push({ type: 'sit' });
      go('show');
      return out;
    case 'show':
      if (age < CHAIR.show + (s.fell ? 500 : 0)) return out;
      if (s.falls >= CHAIR.falls || s.who === SITTERS.length - 1) {
        s.won = s.falls < CHAIR.falls;
        go('end');
        out.push({ type: 'end' });
        return out;
      }
      s.who++;
      enter();
      return out;
    default:
  }

  const k = Math.min(1, age / w.ms);
  const before = Math.max(0, age - dt) / w.ms;
  s.high = heightAt(w.path, k);
  if (w.id === 'heavy' && STOMPS.some((at) => before < at && k >= at)) {
    s.depth = Math.max(0, s.depth - CHAIR.thud);
    out.push({ type: 'stomp' });
  }
  if (w.id === 'dallae')
    for (const [i, at] of COUNTS.entries())
      if (before < at && k >= at) out.push({ type: 'count', n: 3 - i });

  if (s.t >= s.busy) {
    if (input.hold) s.power = Math.min(1, Math.max(0, s.power) + dt / CHAIR.charge);
    else if (s.power >= 0) {
      const how = judge(s, s.power);
      s.power = -1;
      s.busy = s.t + CHAIR.swing;
      s.hits++;
      if (how === 'bent') {
        s.depth = 0;
        s.bentTill = s.busy = s.t + CHAIR.bent;
      } else if (how !== 'miss')
        s.depth += how === 'great' ? 1 : how === 'near' ? CHAIR.near : CHAIR.weak;
      if (how === 'great') s.perfect++;
      const done = s.depth >= 0.999;
      out.push({ type: 'hit', how, nail: s.nail, done });
      if (done) {
        s.nail++;
        s.depth = 0;
        aim();
        if (s.nail >= w.nails) {
          out.push({ type: 'fixed' });
          if (s.high < CHAIR.close) {
            s.closes++;
            out.push({ type: 'close' });
          }
          go('plop');
          return out;
        }
      }
    }
  }
  if (k < 1) return out;
  s.fell = true;
  s.falls++;
  s.power = -1;
  s.seated.push(false);
  out.push({ type: 'fall' });
  go('show');
  return out;
}
