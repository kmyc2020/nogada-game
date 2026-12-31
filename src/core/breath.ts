/**
 * 용의 숨결(M9-80b): 차면 용이 스스로 쏜다. 인정한 동료가 곧 묶어 줄 것 같으면 참았다가 거기에 맞춘다.
 * 나는 숨결을 누르지 않는다. 숫자는 손으로 정한 목표(docs/design/jobs/max.md §4).
 */
import type { DuelEvent, DuelState, Spot } from './duel';
import type { PackHands } from './duelMate';
import { wakeFloor } from './duelEvo';

/** 펫마다 다른 숨결의 힘 */
export interface BreathPower {
  /** 여덟을 다 맞을 때의 한 방 */
  hit: number;
  /** 함께 쏠 때의 배수 */
  together: number;
  /** 최종진화한 용: 줄기가 두 배로 넓어 움직이는 적도 여덟을 다 맞는다 */
  wide?: true;
  /** 덜 자란 용은 짧게 뿜어서 이만큼만 물러선다. 없으면 `BREATH.back` */
  back?: number;
}

export const BREATH = {
  hits: 8,
  /** 들이마심 → 뿜음 → 고요 */
  inhaleMs: 700,
  blowMs: 1600,
  hushMs: 400,
  /** 참는 동안 1초마다 이만큼씩 세진다 */
  patience: 0.03,
  most: 0.3,
  link: 0.5,
  /** 묶인 시간이 이만큼은 남아야 맞춰 쏜다 */
  boundMs: 1000,
  /** 단추에 눈을 뜨고 기다리는 시간 */
  eyeMs: 5000,
  thinkMs: 100,
  /** 뿜기 전에 적에게서 물러서는 거리(적의 반지름에 더한다). 줄기가 싸움터를 가로지르게 멀리 */
  back: 215,
  backSpeed: 460,
} as const;
/** 혼자 쏘면 움직이는 적은 여덟 가운데 이 셋을 비킨다 */
const MISSED: readonly number[] = [2, 5, 7];
/** 비킨 때 줄기가 빗나가는 각 */
const WIDE = 0.42;
const TURN = 5;
const ALL_MS = BREATH.inhaleMs + BREATH.blowMs + BREATH.hushMs;
/** 숫자가 뜨고도 잠깐 더 묶여 있다 */
const LINGER_MS = 400;
const missed = (p: BreathPower) => (p.wide ? [] : MISSED);
/** 묶이지 않은 적이 숨결 하나에 받는 피해 */
export const aloneOf = (p: BreathPower): number =>
  (p.hit * (BREATH.hits - missed(p).length)) / BREATH.hits;

export interface Friend {
  i: number;
  out: boolean;
  down: boolean;
  /** 재주가 찰 때까지(ms) */
  left: number;
}
export type Say = { do: 'fire'; with: number | null } | { do: 'hold'; look: number; eye: boolean };

/** 숨결이 찬 용의 마음. 차례를 바꾸지 않는다 */
export function decide(
  /** full: 숨결이 다시 차는 시간, eyeMs: 단추의 눈이 뜬 지, alone: 혼자 쏘면 들어가는 피해 */
  b: { full: number; eyeMs: number; alone: number },
  /** bound: 인정한 동료가 묶은 틈의 남은 시간, by: 그 동료 */
  foe: { hp: number; bound: number; by: number | null },
  friends: readonly Friend[],
): Say {
  if (foe.bound > BREATH.boundMs) return { do: 'fire', with: foe.by };
  if (foe.hp <= b.alone) return { do: 'fire', with: null };
  const up = friends.filter((f) => !f.down);
  if (up.length === 0) return { do: 'fire', with: null };
  const next = up.reduce((a, c) => (c.left < a.left ? c : a));
  if (next.left >= b.full || b.eyeMs >= BREATH.eyeMs) return { do: 'fire', with: null };
  return { do: 'hold', look: next.i, eye: !next.out && next.left <= 0 };
}

export interface Fire {
  /** 들이마시기 시작한 때 */
  at: number;
  /** 함께 쏘는 동료 */
  with: number | null;
  /** 여덟을 다 맞을 때의 피해 */
  full: number;
  done: number;
  sum: number;
  /** 체력이 1에서 멈춰 아직 못 준 것. 끝에 한꺼번에 준다 */
  owed: number;
  dir: number;
}
export interface BreathState {
  /** 쏘는 펫과, 용이 인정한 동료들 */
  i: number;
  nod: readonly number[];
  waited: number;
  look: number | null;
  /** 단추의 눈이 뜬 때 */
  eyeAt: number | null;
  thinkAt: number;
  fire: Fire | null;
}
export type BreathEvent =
  | { type: 'breathIn'; i: number; with: number | null }
  | { type: 'breathOut'; i: number }
  | { type: 'breathHit'; n: number; x: number; y: number; miss: boolean }
  | { type: 'breathEnd'; x: number; y: number; amount: number; with: number | null }
  | { type: 'breathEye'; i: number };

export const startBreath = (i: number, nod: readonly number[]): BreathState => {
  return { i, nod, waited: 0, look: null, eyeAt: null, thinkAt: 0, fire: null };
};
/** 숨결이 도는 동안 적의 체력은 1 아래로 내려가지 않는다. 끝의 숫자 하나가 쓰러뜨린다 */
export const lifeOf = (s: DuelState): number =>
  Math.max(s.pack?.breath?.fire ? 1 : 0, wakeFloor(s));
export const firePhase = (f: Fire, t: number): 'in' | 'out' | 'hush' =>
  t - f.at < BREATH.inhaleMs ? 'in' : t - f.at < BREATH.inhaleMs + BREATH.blowMs ? 'out' : 'hush';

const tell = (s: DuelState, e: DuelEvent) => s.events.push(e);
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** 재주가 찰 때까지. 쉬는 중이면 나갈 수 있을 때까지. 곁에 있으면 빨리 찬다 */
const leftOf = (s: DuelState, i: number, homeFast: number): number => {
  const m = s.pack!.mates[i]!;
  const home = m.mode === 'home' || m.mode === 'back';
  return home ? Math.max(m.trickLeft / homeFast, m.readyAt - s.t) : m.trickLeft;
};

/** 숨을 뿜을 자리: 적에게서 물러서되 싸움터 안에서 가장 멀리 설 수 있는 쪽 */
function backSpot(
  { x, y }: Spot,
  foe: Spot,
  { r, arena }: PackHands,
  back: number = BREATH.back,
): Spot {
  const a = Math.atan2(y - foe.y, x - foe.x);
  let best = { x, y, score: -1e9 };
  for (let k = -3; k <= 4; k++) {
    const b = a + (k * Math.PI) / 4;
    const far = r + back;
    const bx = Math.max(arena.left + 34, Math.min(arena.right - 34, foe.x + Math.cos(b) * far));
    const by = Math.max(arena.top + 40, Math.min(arena.bottom - 30, foe.y + Math.sin(b) * far));
    const score = Math.min(far, Math.hypot(bx - foe.x, by - foe.y)) - Math.abs(k) * 12;
    if (score > best.score) best = { x: bx, y: by, score };
  }
  return best;
}

function begin(s: DuelState, hands: PackHands, b: BreathState, mate: number | null): void {
  const pack = s.pack!;
  const m = pack.mates[b.i]!;
  const { opening } = pack;
  const patient = Math.min(BREATH.most, (BREATH.patience * b.waited) / 1000);
  const power = m.def.breath!;
  const mul = mate === null ? 1 : power.together + BREATH.link * (opening?.links ?? 0);
  if (mate !== null && opening) {
    // 함께 쏘는 숨결이 끝날 때까지 틈이 이어진다
    opening.until = Math.max(opening.until, s.t + ALL_MS + LINGER_MS);
    hands.floor(opening.until - s.t);
  }
  b.fire = {
    at: s.t,
    with: mate,
    full: power.hit * (1 + patient) * mul,
    done: 0,
    sum: 0,
    owed: 0,
    dir: Math.atan2(s.foe.y - m.y, s.foe.x - m.x),
  };
  b.waited = 0;
  b.look = b.eyeAt = null;
  m.trickLeft = m.def.trickMs;
  pack.tally.breaths += 1;
  if (mate !== null) pack.tally.joint += 1;
  tell(s, { type: 'breathIn', i: b.i, with: mate });
}

/** 숨결 하나: 물러서며 들이마시고, 여덟 번 뿜고, 고요 뒤에 숫자 하나 */
function blow(s: DuelState, hands: PackHands, b: BreathState, dtMs: number): void {
  const pack = s.pack!;
  const f = b.fire!;
  const m = pack.mates[b.i]!;
  const { foe } = s;
  const age = s.t - f.at;
  const toFoe = Math.atan2(foe.y - m.y, foe.x - m.x);
  // 묶인 적은 여덟을 다 맞는다
  const held = pack.opening !== null || foe.phase === 'stunned';
  const gone = held ? [] : missed(m.def.breath!);
  if (age < BREATH.inhaleMs) {
    const to = backSpot(m, foe, hands, m.def.breath!.back);
    const d = Math.hypot(to.x - m.x, to.y - m.y);
    const go = Math.min(1, (BREATH.backSpeed * dtMs) / 1000 / Math.max(1, d));
    m.x += (to.x - m.x) * go;
    m.y += (to.y - m.y) * go;
    f.dir = Math.atan2(foe.y - m.y, foe.x - m.x);
    return;
  }
  const beat = BREATH.blowMs / BREATH.hits;
  const n = Math.floor((age - BREATH.inhaleMs) / beat);
  const slips = gone.includes(Math.min(n, BREATH.hits - 1));
  if (n < BREATH.hits) {
    const want = toFoe + (slips ? (n % 2 ? WIDE : -WIDE) : 0);
    const most = (TURN * dtMs) / 1000;
    f.dir = turn(f.dir + Math.max(-most, Math.min(most, turn(want - f.dir))));
  }
  if (f.done === 0) tell(s, { type: 'breathOut', i: b.i });
  while (f.done < BREATH.hits && f.done <= n) {
    const miss = gone.includes(f.done);
    f.done += 1;
    if (!miss) {
      const part = Math.round(f.full / BREATH.hits);
      // 숫자가 뜨기 전에 끝나지 않게 마지막 하나는 남겨 둔다
      const now = Math.max(0, Math.min(part, foe.hp - 1));
      f.sum += part;
      f.owed += part - now;
      foe.hp -= now;
    }
    tell(s, { type: 'breathHit', n: f.done, x: foe.x, y: foe.y, miss });
  }
  if (age < ALL_MS) return;
  b.fire = null;
  m.going = true;
  m.biteAt = s.t + m.def.biteMs;
  pack.tally.most = Math.max(pack.tally.most, f.sum);
  tell(s, { type: 'breathEnd', x: foe.x, y: foe.y, amount: f.sum, with: f.with });
  // 뿜는 동안 남이 끝냈어도 숫자가 뜰 때 쓰러진다(`lifeOf`)
  if (f.owed > 0 || foe.hp <= 1) hands.hurtFoe(Math.max(1, f.owed));
}

/** 한 간격. 참는 동안에도 용은 문다(움직임은 `stepPack`이 맡는다) */
export function stepBreath(s: DuelState, hands: PackHands, dtMs: number, homeFast: number): void {
  const pack = s.pack!;
  const b = pack.breath!;
  if (b.fire) return blow(s, hands, b, dtMs);
  const m = pack.mates[b.i]!;
  if (m.mode !== 'stand' || m.trickLeft > 0) {
    b.look = b.eyeAt = null;
    b.waited = 0;
    return;
  }
  b.waited += dtMs;
  if (s.t < b.thinkAt) return;
  b.thinkAt = s.t + BREATH.thinkMs;
  const { opening } = pack;
  const by = opening && b.nod.includes(opening.by) ? opening.by : null;
  const say = decide(
    {
      full: m.def.trickMs,
      eyeMs: b.eyeAt === null ? 0 : s.t - b.eyeAt,
      alone: aloneOf(m.def.breath!),
    },
    { hp: s.foe.hp, bound: by === null ? 0 : opening!.until - s.t, by },
    b.nod.map((i) => {
      const { mode } = pack.mates[i]!;
      const out = mode === 'rush' || mode === 'stand';
      return { i, out, down: mode === 'down', left: leftOf(s, i, homeFast) };
    }),
  );
  if (say.do === 'fire') return begin(s, hands, b, say.with);
  b.look = say.look;
  if (!say.eye) b.eyeAt = null;
  else if (b.eyeAt === null) {
    b.eyeAt = s.t;
    tell(s, { type: 'breathEye', i: say.look });
  }
}
