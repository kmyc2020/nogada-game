/**
 * 무리 싸움에서 넋의 짓을 쓴다(M9-104·105, docs/design/jobs/soul.md §2.4·§12). 넋의 규칙은 core/souls.ts.
 * 여기는 졸개 판의 `SoulWorld`와, 무기에 걸린 힘(메아리·번개·터지는 불꽃)을 넋의 짓에도 듣게 하는 일을 맡는다.
 */
import { silverSwing } from '../horde/silver';
import type { SoulKit } from '../../core/duelSoul';
import {
  carried,
  flow,
  HANDS,
  isFree,
  onStream,
  paceOf,
  pour,
  rideOn,
  startDeed,
  stepDeed,
  wayOf,
  type Deed,
  type HandId,
  type SoulBody,
  type SoulId,
  type SoulWorld,
  type Stream,
} from '../../core/souls';
import type { Point } from '../../world/walk';
import { kick, ROCK } from '../horde/dens';
import {
  clampX,
  clampY,
  fling,
  gap,
  KINDS,
  POP,
  smite,
  toward,
  weigh,
  type Horde,
  type Mob,
} from '../horde/horde';
import { bolt, echo, halt, launchClump, primed, type HordeInput } from '../horde/me';

export interface SoulArm {
  id: SoulId;
  hand: HandId;
  /** 두드린 길이·갈래·버릇이 바꾼 닿는 거리와 모으는 시간의 배율 */
  far: number;
  quick: number;
  deed: Deed | null;
  streams: Stream[];
  ride: { s: Stream; hit: Set<number> } | null;
  /** 물길이 이번에 휘는 쪽 */
  bends: number;
  /** 이번 짓 한 대의 배율 */
  k: number;
  /** 이번 짓에 메아리·번개가 나왔나. 한 번 뗄 때 한 번 */
  rung: boolean;
  /** 피를 채워 준 수와 심지가 붙은 수 */
  fed: number;
  lit: number;
}
export const wield = ({ id, hand, far = 1, quick = 1 }: SoulKit): SoulArm => ({
  id,
  hand,
  far,
  quick,
  deed: null,
  streams: [],
  ride: null,
  bends: 1,
  k: 1,
  rung: false,
  fed: 0,
  lit: 0,
});

/** 진화한 무기는 조금 더 멀리 */
const GROWN = 1.2;
/** 보통의 꾹 치기가 두 대다. 뒷마당의 너구리는 한 대에 하나씩 */
const BLOWS = 2;
export const farMul = (h: Horde): number => h.soul!.far * (h.me.grown ? GROWN : 1);
/** 모으는 시간 */
export const chargeMs = (h: Horde): number => HANDS[h.soul!.hand].chargeMs * h.soul!.quick;
/** 걸음의 배율: 물길 위에서는 1.6배, 혀에 물었으면 0.8배 */
export const soulPace = (h: Horde): number =>
  paceOf(h.soul!.deed) * (h.soul!.streams.some((s) => onStream(s, h.me) !== null) ? 1.6 : 1);

/** 졸개가 아닌 것의 번호: 짚단·바위·통나무는 yard.ts가 -1~-99를 쓴다 */
const [ROCKS, CLUMP, PROPS] = [-100, -200, -300];
/** 무거워 붙지도 끌려오지도 않는 것 */
const isBig = (m: Mob) => m.kind === 'boss' || m.kind === 'tote' || (m.rooted && m.kind === 'drum');

/** 이 짓이 처음 제대로 맞은 순간: 무기에 걸린 힘이 한 번 나온다 */
function ring(h: Horde, at: Point, hit: readonly Mob[]): void {
  const s = h.soul!;
  if (s.rung) return;
  s.rung = true;
  if (h.powers.has('echo')) echo(h, at);
  if (h.powers.has('bolt') && hit.length > 0) bolt(h, hit);
  halt(h, at);
}
const mobsOf = (h: Horde, ids: Iterable<number>): Mob[] => {
  const want = new Set(ids);
  return h.mobs.filter((m) => want.has(m.id));
};

/** 졸개 판을 넋이 아는 꼴로 */
export function worldOf(h: Horde): SoulWorld {
  const s = h.soul!;
  const mob = (id: number): Mob | undefined =>
    id > 0 ? h.mobs.find((m) => m.id === id) : undefined;
  const bale = (id: number) => h.yard?.bales.find((b) => b.id === id);
  const rock = (id: number) => (id <= ROCKS && id > CLUMP ? h.den?.rocks[ROCKS - id] : undefined);
  const roll = (id: number) => {
    const r = rock(id)!;
    kick(h, h.me, toward(h.me, r), gap(h.me, r), (p) => p === r);
  };
  const hurt = (id: number, mul: number): void => {
    if (id === CLUMP && h.clump) return launchClump(h, h.me, toward(h.me, h.clump), true);
    if (id <= PROPS) return void h.events.push({ type: 'prop', id: h.props[PROPS - id]!.id });
    if (rock(id)) return roll(id);
    const m = mob(id);
    if (!m) return;
    const blow = mul * (h.yard ? 1 : BLOWS);
    // 흐릿한 것도 세게 치면 맞는다
    m.misty = false;
    if (m.mode === 'held' && !m.rooted) {
      m.hp -= weigh(h, m, Math.max(1, Math.round(blow)), { by: 'me', k: s.k });
      m.hitAt = h.t;
      h.events.push({ type: 'hit', x: m.x, y: m.y, dir: toward(h.me, m) });
    } else {
      const shove = m.kind === 'tote' ? { dir: () => toward(h.me, m), speed: 0 } : null;
      smite(h, [id], blow, shove, { by: 'me', from: h.me, k: s.k });
    }
    if (s.fed++ < 5) h.me.hp = Math.min(100, h.me.hp + h.gifts.leech);
    if (s.id === 'scale') ring(h, m, [m]);
  };
  return {
    me: Object.defineProperties({ r: 13 } as Point & { r: number }, {
      x: { get: () => h.me.x, set: (v: number) => void (h.me.x = v) },
      y: { get: () => h.me.y, set: (v: number) => void (h.me.y = v) },
    }),
    bodies: () => {
      const out: SoulBody[] = [];
      for (const m of h.mobs) {
        if (m.mode === 'flat' || m.mode === 'fly' || m.mode === 'tied' || m.aloft > h.t) continue;
        const big = isBig(m);
        const [x, y, r] = [m.x, m.y, KINDS[m.kind].r];
        out.push({ id: m.id, x, y, r, big, still: false, pass: m.rooted && !big });
      }
      for (const b of h.yard?.bales ?? [])
        out.push({ id: b.id, x: b.x, y: b.y, r: 20, big: false, still: false });
      for (const b of h.yard?.blocks ?? [])
        out.push({ id: b.id, x: b.x, y: b.y, r: b.r, big: false, still: true });
      for (const [i, r] of (h.den?.rocks ?? []).entries())
        if (r.plug === null)
          out.push({ id: ROCKS - i, x: r.x, y: r.y, r: ROCK.r, big: true, still: false });
      const loose = { big: false, still: false, pass: true };
      if (h.clump && h.clump.rolling <= h.t)
        out.push({ id: CLUMP, x: h.clump.x, y: h.clump.y, r: 30, ...loose });
      for (const [i, p] of h.props.entries())
        out.push({ id: PROPS - i, x: p.x, y: p.y, r: p.r, ...loose });
      return out;
    },
    open: (x, y, r) => x === clampX(x, r) && y === clampY(y, r),
    hurt,
    grip: (id) => {
      const b = bale(id);
      if (b) b.gripped = true;
      const m = mob(id);
      if (!m) return;
      h.turns.delete(id);
      Object.assign(m, { mode: 'held', until: 1e9, kx: 0, ky: 0, ball: null });
    },
    move: (id, x, y) => {
      const b = bale(id);
      if (b) return void ([b.x, b.y] = [clampX(x, 12), clampY(y, 12)]);
      const m = mob(id);
      // 그 사이 펫이 채 간 것은 놓아 준다
      if (!m || m.mode !== 'held' || m.rooted) return;
      const { r } = KINDS[m.kind];
      [m.x, m.y] = [clampX(x, r), clampY(y, r)];
    },
    fling: (id, dir, speed, late = 0) => {
      const run = () => {
        const b = bale(id);
        if (b) {
          const [vx, vy] = [Math.cos(dir) * speed, Math.sin(dir) * speed];
          return void Object.assign(b, { gripped: false, vx, vy });
        }
        const m = mob(id);
        if (!m || m.mode === 'flat' || isBig(m) || m.rooted) return;
        if (m.kind === 'pop' && m.fuse === 0) m.fuse = h.t + POP.fuse;
        if (h.gifts.burst && m.fuse === 0 && s.lit < 4) {
          s.lit++;
          m.fuse = h.t + 400;
          m.mine = true;
        }
        fling(h, m, dir, speed);
      };
      if (late > 0) h.later.push({ at: h.t + late, run });
      else run();
    },
    stagger: (id, _kind, ms) => {
      const m = mob(id);
      if (rock(id)) return roll(id);
      if (!m || m.mode === 'flat' || m.mode === 'fly') return;
      // 큰 놈은 떠내려가지 않고 물살에 한 번 맞는다
      if (isBig(m)) return hurt(id, 1);
      if (m.mode === 'held' && m.until > h.t + ms) return;
      h.turns.delete(id);
      m.mode = 'held';
      m.until = h.t + ms;
    },
    tell: (e) => {
      h.events.push({ type: 'soul', e });
      if (e.type === 'slam' && e.still !== null) hitBlock(h, e.still);
      const d = s.deed;
      if (!d) return;
      if (e.type === 'slam' && e.n > 0) ring(h, e.at, mobsOf(h, d.stuck));
      if (e.type === 'big') ring(h, h.me, mobsOf(h, [e.id]));
      if (e.type === 'spit') ring(h, h.me, mobsOf(h, d.stuck));
    },
  };
}
/** 짚단은 터져 날리고, 바위는 두 번에 깨진다 */
function hitBlock(h: Horde, id: number): void {
  const b = h.yard?.blocks.find((o) => o.id === id);
  if (!b || --b.hp > 0) return;
  h.yard!.blocks = h.yard!.blocks.filter((o) => o !== b);
  h.events.push({ type: 'break', x: b.x, y: b.y });
}

/** 꾹 눌렀다 뗐다: 넋의 짓을 시작한다 */
export function letGo(h: Horde, input: HordeInput): void {
  const s = h.soul!;
  const w = worldOf(h);
  const dir = wayOf(w, input, input.aim, h.me.dir);
  h.me.dir = dir;
  h.me.ready = h.t + 260;
  h.me.combo = 0;
  if (h.yard) h.yard.uses[s.id]++;
  Object.assign(s, { k: primed(h, h.gifts.heavy).k, rung: false, fed: 0, lit: 0 });
  s.deed = startDeed(w, s.id, s.hand, dir, h.t, farMul(h));
  if (s.id !== 'scale') return;
  s.bends = -s.bends;
  s.streams.push(pour(w, s.hand, dir, s.bends, h.t, farMul(h)));
  if (s.streams.length > 3) s.streams.shift();
}

/** 바닥이 끊긴 데서는 날아가도 못 닿는다 */
const ZIP_MS = 700;
/** 넋이 나를 움직이는 동안이면 참. 그동안은 걷지도 치지도 않는다 */
export function stepSoul(h: Horde, input: HordeInput, dt: number): boolean {
  const s = h.soul!;
  const { me } = h;
  const w = worldOf(h);
  s.streams = flow(w, s.streams, h.t, dt);
  if (s.ride) {
    me.safe = h.t + 1;
    if (h.t < s.ride.s.until && rideOn(w, s.ride.s, s.ride.hit, dt)) return true;
    s.ride = null;
    me.dashReady = h.t + 250;
  }
  const d = s.deed;
  if (d) {
    // 붙든 것 가운데 펫이 채 가거나 터진 것은 놓는다. 뻥버섯의 심지는 놓은 뒤부터 탄다
    d.stuck = d.stuck.filter(
      (id) => id < 0 || h.mobs.some((m) => m.id === id && m.mode === 'held'),
    );
    for (const m of mobsOf(h, carried(d)))
      if (m.fuse > 0 && !m.mine && m.mode === 'held') m.fuse = h.t + POP.fuse;
    if (d.stage === 'hold' && d.stuck.length === 0) d.stage = 'done';
    const used = stepDeed(
      w,
      d,
      { tap: input.attack, dash: input.dash, mx: input.x, my: input.y, aim: input.aim },
      h.t,
      dt,
    );
    if (d.line?.stage === 'zip' && h.t - d.line.at > ZIP_MS) d.stage = 'done';
    // 벽까지 못 가고 쏟았을 때
    if (s.id === 'tusk' && d.stage !== 'go' && d.hit.size > 0) ring(h, me, mobsOf(h, d.hit));
    if (d.safe) me.safe = h.t + 1;
    if (d.stage === 'hold') me.dir = d.dir;
    // 넋의 짓이 끝난 자리에서 둥근 달이 이어 터진다(M9-89)
    if (d.stage === 'done') silverSwing(h, true, me.dir);
    if (d.stage === 'done') s.deed = null;
    if (!isFree(d)) {
      me.moving = false;
      me.charge = null;
      return true;
    }
    if (used) [input.attack, me.wants, me.charge] = [false, -1e9, null];
    // 물고 있는 동안은 칠 수 없다: 누르면 뱉는다
    if (d.stage === 'flop') me.charge = null;
  }
  if (input.dash) {
    const on = s.streams.find((q) => {
      const i = onStream(q, me);
      return i !== null && i < q.path.length - 6;
    });
    if (on) {
      s.ride = { s: on, hit: new Set() };
      input.dash = false;
      h.events.push({ type: 'soul', e: { type: 'ride', at: { x: me.x, y: me.y }, dir: me.dir } });
      return true;
    }
  }
  return false;
}
