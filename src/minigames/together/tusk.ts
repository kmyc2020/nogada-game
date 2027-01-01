/**
 * 엄니 거는 날의 규칙(M9-76e, jobs/tusk.md): 솥뚜껑을 쓴 달래가 멧돼지가 되어 들이받는다.
 * 아슬아슬하게 비키고 솥뚜껑을 땅! 치면 손님이 환호한다. 숫자는 손으로 정한 목표
 */
export const TUSK = {
  acts: 3,
  guests: 6,
  walk: 165,
  me: 13,
  roll: 270,
  rollSpeed: 430,
  rollRest: 600,
  swing: 230,
  reach: 84,
  fall: 950,
  /** 넘어진 뒤 이만큼은 안 받힌다 */
  safe: 1700,
  boar: 24,
  stroll: 850,
  strollSpeed: 78,
  /** 발을 구르는 시간. 앞의 얼마 동안은 나를 따라 돈다 */
  wind: 1050,
  lock: 0.55,
  /** 벽에 튕겨 다시 들이받기 전 */
  turn: 720,
  rush: 440,
  hit: 33,
  near: 72,
  /** 뛰어오르기 전과 떠 있는 동안 */
  crouch: 600,
  air: 1150,
  airLock: 0.5,
  slam: 50,
  slamNear: 96,
  dizzy: 2300,
  taps: 3,
  /** 환호. 백이 차면 한 대목이 끝난다 */
  cheer: { bonk: 13, near: 12, tap: 9, last: 14 },
} as const;

export interface Pt {
  x: number;
  y: number;
}
export type BoarMode = 'stroll' | 'wind' | 'rush' | 'crouch' | 'air' | 'dizzy' | 'flat';
export interface Tusk {
  w: number;
  h: number;
  t: number;
  /** play: 싸우는 중, tell: 대목 사이에 이야기하는 중 */
  phase: 'play' | 'tell' | 'end';
  act: number;
  cheer: number;
  guests: number;
  me: Pt & {
    face: number;
    moving: boolean;
    rollAt: number;
    rollDir: Pt;
    swingAt: number;
    downAt: number;
  };
  boar: Pt & {
    mode: BoarMode;
    at: number;
    dir: number;
    face: number;
    /** 이번에 몇 번 더 들이받나 */
    more: number;
    taps: number;
    /** 이번에 나와 가장 가까웠던 거리 */
    close: number;
    from: Pt;
    to: Pt;
  };
  hurts: number;
  nears: number;
  bangs: number;
  won: boolean;
}
export interface TuskInput {
  move: Pt;
  cursor: Pt | null;
  hit: boolean;
  roll: boolean;
}
export type TuskEvent =
  | { type: 'wind' | 'turn' | 'rush' | 'crouch' | 'leap' | 'swing' | 'roll' | 'clank'; at: Pt }
  | { type: 'near' | 'bonk' | 'slam'; at: Pt }
  | { type: 'tap'; at: Pt; n: number; last: boolean }
  | { type: 'hurt'; at: Pt; left: number }
  | { type: 'act'; n: number }
  | { type: 'over'; won: boolean };

const far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export const startTusk = (w: number, h: number, act = 0): Tusk => ({
  w,
  h,
  t: 0,
  phase: 'play',
  act,
  cheer: 0,
  guests: TUSK.guests,
  me: {
    x: w / 2,
    y: h * 0.72,
    face: 1,
    moving: false,
    rollAt: -1e9,
    rollDir: { x: 1, y: 0 },
    swingAt: -1e9,
    downAt: -1e9,
  },
  boar: {
    x: w / 2,
    y: h * 0.25,
    mode: 'stroll',
    at: 0,
    dir: Math.PI / 2,
    face: 1,
    more: 0,
    taps: 0,
    close: 1e9,
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
  },
  hurts: 0,
  nears: 0,
  bangs: 0,
  won: false,
});

/** 들이받는 길이 벽에 닿는 곳까지의 거리 */
export function rushLong(s: Tusk, from: Pt = s.boar, dir = s.boar.dir): number {
  const [c, d] = [Math.cos(dir), Math.sin(dir)];
  const r = TUSK.boar;
  const tx = c > 1e-6 ? (s.w - r - from.x) / c : c < -1e-6 ? (r - from.x) / c : 1e9;
  const ty = d > 1e-6 ? (s.h - r - from.y) / d : d < -1e-6 ? (r - from.y) / d : 1e9;
  return Math.max(0, Math.min(tx, ty));
}

/** 이야기가 끝났다. 다음 대목으로 */
export function nextAct(s: Tusk): void {
  s.act++;
  s.cheer = 0;
  // 이야기가 재미있어 보여 나가던 손님이 하나 돌아온다
  s.guests = Math.min(TUSK.guests, s.guests + 1);
  s.phase = 'play';
  Object.assign(s.boar, { mode: 'stroll', at: s.t, taps: 0 });
}

export function stepTusk(s: Tusk, input: TuskInput, dt: number): TuskEvent[] {
  const out: TuskEvent[] = [];
  s.t += dt;
  if (s.phase !== 'play') return out;
  const { me, boar: b } = s;
  const sec = dt / 1000;
  const age = s.t - b.at;
  const set = (mode: BoarMode) => {
    b.mode = mode;
    b.at = s.t;
  };
  const cheer = (n: number) => (s.cheer = Math.min(100, s.cheer + n));
  const face = () => (b.face = Math.cos(b.dir) < 0 ? -1 : 1);
  const aimAt = () => {
    b.dir = Math.atan2(me.y - b.y, me.x - b.x);
    face();
  };

  // ── 나 ──
  const down = s.t - me.downAt < TUSK.fall;
  const rolling = s.t - me.rollAt < TUSK.roll;
  me.moving = false;
  if (!down) {
    const n = Math.hypot(input.move.x, input.move.y);
    const go = n > 0.15 ? { x: input.move.x / n, y: input.move.y / n } : null;
    if (input.roll && s.t - me.rollAt > TUSK.rollRest) {
      me.rollAt = s.t;
      // 안 밀고 있으면 달려오는 길에서 옆으로 구른다
      const side = { x: -Math.sin(b.dir), y: Math.cos(b.dir) };
      const sign = (me.x - b.x) * side.x + (me.y - b.y) * side.y < 0 ? -1 : 1;
      me.rollDir = go ?? { x: side.x * sign, y: side.y * sign };
      out.push({ type: 'roll', at: { x: me.x, y: me.y } });
    }
    const roll = rolling || me.rollAt === s.t;
    const v = roll ? me.rollDir : go;
    if (v) {
      const speed = roll ? TUSK.rollSpeed : TUSK.walk * Math.min(1, roll ? 1 : n);
      me.x += v.x * speed * sec;
      me.y += v.y * speed * sec;
      me.moving = !roll;
      if (Math.abs(v.x) > 0.2) me.face = v.x < 0 ? -1 : 1;
    } else if (input.cursor) me.face = input.cursor.x < me.x ? -1 : 1;
    me.x = clamp(me.x, TUSK.me, s.w - TUSK.me);
    me.y = clamp(me.y, TUSK.me + 8, s.h - TUSK.me);
    if (input.hit && s.t - me.swingAt > TUSK.swing && !roll) {
      me.swingAt = s.t;
      out.push({ type: 'swing', at: { x: me.x, y: me.y } });
      if (b.mode !== 'air' && far(me, b) < TUSK.reach) {
        me.face = b.x < me.x ? -1 : 1;
        if (b.mode === 'dizzy') {
          b.taps++;
          s.bangs++;
          const last = b.taps >= TUSK.taps;
          cheer(last ? TUSK.cheer.last : TUSK.cheer.tap);
          out.push({ type: 'tap', at: { x: b.x, y: b.y }, n: b.taps, last });
          if (last) set('stroll');
        } else out.push({ type: 'clank', at: { x: b.x, y: b.y } });
      }
    }
  }

  // ── 멧돼지가 된 달래 ──
  const hurt = () => {
    me.downAt = s.t;
    s.hurts++;
    s.guests--;
    out.push({ type: 'hurt', at: { x: me.x, y: me.y }, left: s.guests });
  };
  const open = s.t - me.downAt > TUSK.safe;
  switch (b.mode) {
    case 'stroll': {
      const d = far(me, b);
      aimAt();
      // 너무 붙어 있으면 물러나 달릴 자리를 만든다
      const k = d > 190 ? 1 : d < 140 ? -1 : 0;
      b.x = clamp(b.x + Math.cos(b.dir) * k * TUSK.strollSpeed * sec, TUSK.boar, s.w - TUSK.boar);
      b.y = clamp(b.y + Math.sin(b.dir) * k * TUSK.strollSpeed * sec, TUSK.boar, s.h - TUSK.boar);
      if (age < TUSK.stroll || !open) break;
      b.taps = 0;
      // 첫 대목은 한 번, 둘째는 두 번, 셋째는 날기와 두 번을 번갈아
      b.more = s.act === 0 ? 0 : 1;
      if (s.act === 2 && (s.hurts + s.nears + s.bangs + Math.floor(s.t / 1000)) % 3 !== 0) {
        set('crouch');
        out.push({ type: 'crouch', at: { x: b.x, y: b.y } });
      } else {
        set('wind');
        out.push({ type: 'wind', at: { x: b.x, y: b.y } });
      }
      break;
    }
    case 'wind': {
      // 되받아 도는 것은 짧은 대신 처음부터 길이 정해져 있다
      const turning = b.close === -1;
      if (!turning && age < TUSK.wind * TUSK.lock) aimAt();
      if (age < (turning ? TUSK.turn : TUSK.wind)) break;
      b.close = 1e9;
      set('rush');
      out.push({ type: 'rush', at: { x: b.x, y: b.y } });
      break;
    }
    case 'rush': {
      const left = rushLong(s);
      const go = Math.min(left, TUSK.rush * sec);
      b.x += Math.cos(b.dir) * go;
      b.y += Math.sin(b.dir) * go;
      const d = far(me, b);
      if (d < TUSK.hit && !rolling && open) {
        hurt();
        b.close = -2;
      } else if (b.close >= 0) {
        // 가장 가까웠던 때를 지나면 셈한다
        if (d > b.close + 2 && b.close < TUSK.near) {
          s.nears++;
          cheer(TUSK.cheer.near);
          out.push({ type: 'near', at: { x: me.x, y: me.y } });
          b.close = -2;
        } else b.close = Math.min(b.close, d);
      }
      if (left > go + 0.01) break;
      cheer(TUSK.cheer.bonk);
      out.push({ type: 'bonk', at: { x: b.x, y: b.y } });
      if (b.more > 0 && s.t - me.downAt > TUSK.fall) {
        b.more--;
        b.close = -1;
        aimAt();
        set('wind');
        out.push({ type: 'turn', at: { x: b.x, y: b.y } });
      } else set('dizzy');
      break;
    }
    case 'crouch':
      if (age < TUSK.crouch) break;
      b.from = { x: b.x, y: b.y };
      b.to = { x: me.x, y: me.y };
      set('air');
      out.push({ type: 'leap', at: b.from });
      break;
    case 'air': {
      const k = Math.min(1, age / TUSK.air);
      if (k < TUSK.airLock)
        b.to = {
          x: clamp(me.x, TUSK.boar, s.w - TUSK.boar),
          y: clamp(me.y, TUSK.boar, s.h - TUSK.boar),
        };
      b.x = b.from.x + (b.to.x - b.from.x) * k;
      b.y = b.from.y + (b.to.y - b.from.y) * k;
      if (b.to.x !== b.from.x) b.face = b.to.x < b.from.x ? -1 : 1;
      if (k < 1) break;
      const d = far(me, b);
      cheer(TUSK.cheer.bonk);
      out.push({ type: 'slam', at: { x: b.x, y: b.y } });
      if (d < TUSK.slam && !rolling && open) hurt();
      else if (d < TUSK.slamNear) {
        s.nears++;
        cheer(TUSK.cheer.near);
        out.push({ type: 'near', at: { x: me.x, y: me.y } });
      }
      set('dizzy');
      break;
    }
    case 'dizzy':
      if (age >= TUSK.dizzy) set('stroll');
      break;
    default:
  }

  if (s.guests <= 0) {
    s.phase = 'end';
    out.push({ type: 'over', won: false });
  } else if (s.cheer >= 100 && b.mode !== 'rush' && b.mode !== 'wind' && b.mode !== 'air') {
    if (s.act === TUSK.acts - 1) {
      s.won = true;
      s.phase = 'end';
      set('flat');
      out.push({ type: 'over', won: true });
    } else {
      s.phase = 'tell';
      out.push({ type: 'act', n: s.act + 1 });
    }
  }
  return out;
}
