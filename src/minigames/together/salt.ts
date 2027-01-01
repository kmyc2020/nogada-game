/**
 * 소금 붓기의 규칙(M9-76b, jobs/salt.md): 달래가 등을 돌린 사이에 소금을 퍼내 손님 둘을 살린다.
 * 가만히 있으면 붓는 척이라 소금이 쌓이고, 꾹 누르면 퍼낸다. 숫자는 손으로 정한 목표
 */
export const SALT = {
  greens: 3,
  guests: 2,
  start: 0.3,
  /** 손님이 쓰러진 뒤 남는 소금 */
  after: 0.45,
  low: 0.04,
  /** 몸을 숙이고 펴는 데 걸리는 시간 */
  lean: 130,
  /** 퍼내는 빠르기. 오래 누를수록 빨라진다(욕심) */
  scoop: [0.09, 0.26],
  rush: 1500,
  /** 들켰을 때 달래가 들이붓는 양 */
  scold: 0.5,
  /** 돌아본 뒤 이만큼은 봐준다 */
  grace: 170,
  /** 지켜볼 때는 더 부어야 한다 */
  eyed: 1.6,
  taste: 2400,
  verdict: 1000,
  stare: 3400,
  chase: 4200,
} as const;

/** 그릇. ms: 다 붓는 시간, rate: 초당 쌓이는 양, hush: 돌아보기 전에 조용해지는 시간, fake·mirror: 속임수의 몫 */
export const VESSELS = [
  { id: 'pinch', ms: 10_000, rate: 0.055, back: [2400, 3600], hush: 850, fake: 0, mirror: 0 },
  { id: 'gourd', ms: 12_000, rate: 0.085, back: [2000, 3400], hush: 760, fake: 0.35, mirror: 0 },
  { id: 'jar', ms: 14_000, rate: 0.11, back: [1800, 3200], hush: 700, fake: 0.2, mirror: 0.4 },
  { id: 'sack', ms: 18_000, rate: 0.135, back: [1500, 2900], hush: 640, fake: 0.25, mirror: 0.3 },
] as const;

/**
 * back: 등을 돌리고 썬다 / hush: 도마 소리가 멎었다 / watch: 돌아봤다 /
 * shine: 국자를 든다 / mirror: 국자에 비춰 본다 / stare: 앉아서 지켜본다 / chase: 강아지를 쫓아 나갔다
 */
export type Mode = 'back' | 'hush' | 'watch' | 'shine' | 'mirror' | 'stare' | 'chase';
export interface Salt {
  t: number;
  phase: 'greens' | 'pour' | 'taste' | 'end';
  greens: number;
  stage: number;
  /** 이 그릇에 남은 시간 */
  left: number;
  mode: Mode;
  modeAt: number;
  modeMs: number;
  /** 조용해졌지만 안 돌아볼 참인가 */
  fake: boolean;
  /** 솥에 쌓인 소금. 1이면 손님이 쓰러진다 */
  level: number;
  /** 퍼내려고 숙인 정도(0~1)와 이어서 퍼낸 시간 */
  lean: number;
  streak: number;
  scooped: number;
  caught: number;
  /** 이번에 이미 들켰나 */
  sorry: boolean;
  /** 손등을 맞았다. 뗐다가 다시 눌러야 퍼낸다 */
  slapped: boolean;
  fallen: number;
  stared: boolean;
  tasteAt: number;
  won: boolean;
}
export type SaltEvent =
  | { type: 'green'; n: number }
  | { type: 'vessel' | 'taste' | 'verdict'; stage: number }
  | { type: 'mode'; mode: Mode }
  | { type: 'caught' | 'phew' | 'end' }
  | { type: 'faint'; n: number };

export const startSalt = (stage = 0): Salt => ({
  t: 0,
  phase: 'greens',
  greens: 0,
  stage,
  left: VESSELS[stage]!.ms,
  mode: 'back',
  modeAt: 0,
  modeMs: 0,
  fake: false,
  level: SALT.start,
  lean: 0,
  streak: 0,
  scooped: 0,
  caught: 0,
  sorry: false,
  slapped: false,
  fallen: 0,
  stared: false,
  tasteAt: -1,
  won: false,
});
export const eyed = (s: Salt): boolean =>
  s.mode === 'watch' || s.mode === 'mirror' || s.mode === 'stare';

export function stepSalt(
  s: Salt,
  input: { hold: boolean; pressed: boolean },
  dt: number,
  roll: () => number,
): SaltEvent[] {
  const out: SaltEvent[] = [];
  s.t += dt;
  const sec = dt / 1000;
  const between = ([a, b]: readonly [number, number]) => a + (b - a) * roll();
  const turn = (mode: Mode, ms: number) => {
    Object.assign(s, { mode, modeAt: s.t, modeMs: ms, sorry: false });
    out.push({ type: 'mode', mode });
  };
  const begin = (stage: number) => {
    s.stage = stage;
    s.phase = 'pour';
    s.left = VESSELS[stage]!.ms;
    out.push({ type: 'vessel', stage });
    turn('back', between(VESSELS[stage]!.back));
  };
  if (s.phase === 'end') return out;
  if (s.phase === 'greens') {
    if (!input.pressed) return out;
    s.greens++;
    out.push({ type: 'green', n: s.greens });
    if (s.greens >= SALT.greens) begin(s.stage);
    return out;
  }
  if (s.phase === 'taste') {
    s.lean = Math.max(0, s.lean - dt / SALT.lean);
    const age = s.t - s.tasteAt;
    if (age >= SALT.verdict && age - dt < SALT.verdict)
      out.push({ type: 'verdict', stage: s.stage });
    if (age >= SALT.taste) begin(s.stage + 1);
    return out;
  }

  const v = VESSELS[s.stage]!;
  const age = s.t - s.modeAt;
  if (age >= s.modeMs) {
    const back = () => turn('back', between(v.back));
    switch (s.mode) {
      case 'back': {
        const k = roll();
        if (s.stage === 3 && !s.stared && s.left < v.ms * 0.62) {
          // 늘 그렇듯 먼저 조용해지고, 이번에는 아예 앉아 버린다
          s.fake = false;
          turn('hush', v.hush);
        } else if (k < v.mirror) turn('shine', v.hush + 120);
        else {
          s.fake = k < v.mirror + v.fake;
          turn('hush', v.hush);
        }
        break;
      }
      case 'hush':
        if (s.fake) back();
        else if (s.stage === 3 && !s.stared && s.left < v.ms * 0.62) {
          s.stared = true;
          turn('stare', SALT.stare);
        } else turn('watch', between([1100, 1900]));
        break;
      case 'shine':
        turn('mirror', between([1100, 1600]));
        break;
      case 'stare':
        turn('chase', SALT.chase);
        break;
      default:
        if (s.lean === 0 && s.level > 0.6) out.push({ type: 'phew' });
        back();
    }
  }

  if (!input.hold) s.slapped = false;
  const hold = input.hold && !s.slapped;
  s.lean = hold ? Math.min(1, s.lean + dt / SALT.lean) : Math.max(0, s.lean - dt / SALT.lean);
  if (eyed(s) && !s.sorry && s.lean > 0.5 && s.t - s.modeAt > SALT.grace) {
    s.sorry = true;
    s.slapped = true;
    s.caught++;
    s.level += SALT.scold;
    s.modeMs = s.t - s.modeAt + 1300;
    out.push({ type: 'caught' });
  }
  if (s.lean >= 1 && !eyed(s)) {
    s.streak += dt;
    const [slow, fast] = SALT.scoop;
    const take = Math.min(
      s.level - SALT.low,
      (slow + (fast - slow) * Math.min(1, s.streak / SALT.rush)) * sec,
    );
    if (take > 0) {
      s.level -= take;
      s.scooped += take;
    }
  } else if (s.lean < 1) s.streak = 0;
  if (!hold && s.mode !== 'chase') s.level += v.rate * sec * (eyed(s) ? SALT.eyed : 1);
  // 앉아서 지켜보는 동안은 아슬아슬하게만
  if (s.mode === 'stare' && !s.sorry) s.level = Math.min(0.96, s.level);
  if (s.level >= 1) {
    s.fallen++;
    s.level = SALT.after;
    out.push({ type: 'faint', n: s.fallen });
    if (s.fallen >= SALT.guests) {
      s.phase = 'end';
      out.push({ type: 'end' });
      return out;
    }
  }
  s.left -= dt;
  if (s.left > 0 || s.mode === 'stare' || s.mode === 'chase') return out;
  if (s.stage === VESSELS.length - 1) {
    s.won = true;
    s.phase = 'end';
    out.push({ type: 'end' });
  } else {
    s.phase = 'taste';
    s.tasteAt = s.t;
    out.push({ type: 'taste', stage: s.stage });
  }
  return out;
}
