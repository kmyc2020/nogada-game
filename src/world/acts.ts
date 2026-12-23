/**
 * 마을에서의 몸짓: 막대기 휘두르기·돌 던지기와 그 반응(나뭇잎, 물수제비, 놀란 주민).
 * 그림일 뿐이라 게임 상태와 경제에는 영향을 주지 않는다.
 */
import type { RegionMap } from '../data';
import { shadow, type Ctx } from '../gfx/figure';
import { noise } from './art';
import { groundAt, type Point } from './walk';

const SWING_MS = 260;
const SWING_REACH = 40;
/** 휘두르는 폭의 절반(rad) */
const SWING_HALF = 1.15;
const THROW = { speed: 250, up: 135, gravity: 430, from: 14 };
const SHAKE_MS = 420;
const HOP_MS = 320;

type Prop = RegionMap['props'][number];
/** 맞으면 놀라는 사람. key는 같은 사람을 알아보는 값 */
export interface Body extends Point {
  key: unknown;
}

export interface ActsHost {
  map(): RegionMap;
  season(): string;
  bodies(): Body[];
  /** 사람이 맞았다 */
  onOuch(who: Body): void;
  /** 막대를 휘둘렀다. within은 그 자리가 닿는지 */
  onStrike(within: (p: Point) => boolean, now: number): void;
}

interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  at: number;
  life: number;
}
interface Stone extends Point {
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hops: number;
  restAt: number | null;
  /** 겨눠 던진 돌: 닿는 시각과 그때 할 일. 닿기 전에는 부딪히지 않는다 */
  aim?: { at: number; land(): void };
}

/** 돌이 부딪히는 건물 그림(밭·낚시 자리·길은 지나간다) */
const SOFT_ART = new Set(['farm', 'yard', 'spot', 'gate', 'trail']);

export function createActs(host: ActsHost) {
  let bits: Bit[] = [];
  let rings: (Point & { at: number; big: boolean })[] = [];
  let stones: Stone[] = [];
  const shakes = new Map<Prop, number>();
  const hops = new Map<unknown, number>();
  let swing: { at: number; dir: number; done: boolean } | null = null;

  const bitColor = (p: Prop): string => {
    const s = host.season();
    if (p.kind === 'flower') return '#ffb3c7';
    if (p.kind === 'rock') return '#cfcabd';
    if (p.kind === 'lamp') return '#ffd98a';
    if (p.kind === 'well') return '#9fd0e8';
    if (p.kind === 'boat') return '#a56f40';
    if (s === 'season.winter') return '#ffffff';
    if (p.kind === 'pine') return '#3f7a4a';
    return s === 'season.autumn' ? '#d9772f' : s === 'season.spring' ? '#ffc4d6' : '#6fa04a';
  };

  function burst(x: number, y: number, z: number, color: string, n: number, now: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + noise(i, now);
      const v = 30 + noise(now, i) * 55;
      bits.push({
        x,
        y,
        z: z + noise(i, 9) * 10,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.5,
        vz: 40 + noise(i, now + 1) * 70,
        size: 2 + noise(i, 4) * 2,
        color,
        at: now,
        life: 700,
      });
    }
  }

  function hitProp(p: Prop, now: number) {
    shakes.set(p, now);
    const tall = p.kind === 'tree' || p.kind === 'pine';
    burst(p.x, p.y, tall ? 34 : p.kind === 'lamp' ? 40 : 8, bitColor(p), tall ? 12 : 7, now);
  }

  function hitBody(b: Body, now: number) {
    hops.set(b.key, now);
    host.onOuch(b);
  }

  function strike(me: Point, dir: number, now: number) {
    const within = (p: Point, extra: number) => {
      const dx = p.x - me.x;
      const dy = p.y - me.y;
      const d = Math.hypot(dx, dy);
      if (d > SWING_REACH + extra) return false;
      const off = Math.atan2(dy, dx) - dir;
      return d < 14 || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < SWING_HALF + 0.3;
    };
    for (const p of host.map().props) if (within(p, 6)) hitProp(p, now);
    host.onStrike((p) => within(p, 10), now);
    const who = host.bodies().find((b) => within(b, 4));
    if (who) hitBody(who, now);
  }

  /** 막힌 것에 부딪히면 튕긴다 */
  function bounceOff(s: Stone, now: number): boolean {
    if (s.z > 42 || s.restAt !== null) return false;
    const map = host.map();
    const back = () => {
      s.vx *= -0.3;
      s.vy *= -0.3;
      s.vz = 30;
    };
    const who = host.bodies().find((b) => Math.hypot(b.x - s.x, (b.y - s.y) * 1.3) < 13);
    if (who && s.hops === 0) {
      hitBody(who, now);
      back();
      s.hops = 1;
      return true;
    }
    for (const p of map.props) {
      if (p.kind === 'flower' || Math.hypot(p.x - s.x, (p.y - s.y) * 1.3) > 12) continue;
      if (now - (shakes.get(p) ?? -1e9) < 150) continue;
      hitProp(p, now);
      back();
      return true;
    }
    for (const p of map.places) {
      if (SOFT_ART.has(p.art.kind)) continue;
      const { x, y, w, h } = p.art;
      if (s.x < x || s.x > x + w || s.y < y || s.y > y + h - 4) continue;
      burst(s.x, s.y, s.z, '#e8dcc0', 6, now);
      s.x -= s.vx * 0.03;
      s.y -= s.vy * 0.03;
      back();
      return true;
    }
    return false;
  }

  function fly(s: Stone, dt: number, now: number): boolean {
    if (s.restAt !== null) return now - s.restAt < 900;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vz -= THROW.gravity * dt;
    s.z += s.vz * dt;
    if (s.aim) {
      if (now < s.aim.at) return true;
      s.aim.land();
      delete s.aim;
      burst(s.x, s.y, s.z, '#e8dcc0', 5, now);
      s.vx *= -0.2;
      s.vy = 40;
      s.vz = 20;
      return true;
    }
    bounceOff(s, now);
    if (s.z > 0) return true;
    s.z = 0;
    const map = host.map();
    if (s.x < 0 || s.y < 0 || s.x > map.width || s.y > map.height) return false;
    const ground = groundAt(map, s.x, s.y);
    if (ground === 'sea') {
      // 물수제비: 통통 튀다 퐁당
      const last = s.hops >= 3;
      rings.push({ x: s.x, y: s.y, at: now, big: last });
      burst(s.x, s.y, 2, '#d7f0ff', last ? 10 : 5, now);
      if (last) return false;
      s.hops += 1;
      s.vz = 74 * 0.8 ** s.hops;
      s.vx *= 0.88;
      s.vy *= 0.88;
      return true;
    }
    burst(s.x, s.y, 1, '#d8c7a3', 4, now);
    if (ground === 'hill') return false;
    s.hops += 1;
    if (s.hops >= 3) {
      s.restAt = now;
      return true;
    }
    s.vz = 52 / s.hops;
    s.vx *= 0.45;
    s.vy *= 0.45;
    return true;
  }

  return {
    swing(dir: number, now: number): boolean {
      if (swing && now - swing.at < SWING_MS) return false;
      swing = { at: now, dir, done: false };
      return true;
    },
    throwStone(me: Point, dir: number, now: number): boolean {
      if (stones.length >= 6) return false;
      stones.push({
        x: me.x + Math.cos(dir) * 8,
        y: me.y + Math.sin(dir) * 6,
        z: THROW.from,
        vx: Math.cos(dir) * THROW.speed,
        vy: Math.sin(dir) * THROW.speed,
        vz: THROW.up,
        hops: 0,
        restAt: null,
      });
      burst(me.x, me.y, 0, 'rgba(255,255,255,0.7)', 3, now);
      return true;
    },
    /** 화면의 그 자리(지붕 위)에 닿게 포물선으로 던진다 */
    throwAt(me: Point, to: Point, now: number, land: () => void) {
      const sec = 0.5;
      const lift = 60;
      const from = { x: me.x, y: me.y, z: THROW.from };
      stones.push({
        ...from,
        vx: (to.x - from.x) / sec,
        vy: (to.y + lift - from.y) / sec,
        vz: (lift - from.z + (THROW.gravity * sec * sec) / 2) / sec,
        hops: 0,
        restAt: null,
        aim: { at: now + sec * 1000, land },
      });
      burst(me.x, me.y, 0, 'rgba(255,255,255,0.7)', 3, now);
    },
    burst,
    clear() {
      bits = [];
      rings = [];
      stones = [];
      swing = null;
      shakes.clear();
      hops.clear();
    },
    update(me: Point, dt: number, now: number) {
      if (swing && !swing.done && now - swing.at >= SWING_MS * 0.35) {
        swing.done = true;
        strike(me, swing.dir, now);
      }
      if (swing && now - swing.at >= SWING_MS) swing = null;
      stones = stones.filter((s) => fly(s, dt, now));
      rings = rings.filter((r) => now - r.at < 700);
      bits = bits.filter((b) => now - b.at < b.life);
      for (const b of bits) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vz -= 210 * dt;
        b.z = Math.max(0, b.z + b.vz * dt);
      }
    },
    swinging: () => swing !== null,
    stones: () => stones.length,
    /** 흔들리는 각도(rad) */
    shake(p: Prop, now: number): number {
      const k = (now - (shakes.get(p) ?? -1e9)) / SHAKE_MS;
      return k < 1 ? Math.sin(k * 22) * 0.09 * (1 - k) : 0;
    },
    /** 놀라 뛰어오른 높이 */
    hop(key: unknown, now: number): number {
      const k = (now - (hops.get(key) ?? -1e9)) / HOP_MS;
      return k < 1 ? Math.sin(k * Math.PI) * 11 : 0;
    },
    drawRings(g: Ctx, now: number) {
      for (const r of rings) {
        const k = (now - r.at) / 700;
        g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`;
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(r.x, r.y, 4 + k * (r.big ? 24 : 14), 2 + k * (r.big ? 11 : 6), 0, 0, 7);
        g.stroke();
      }
    },
    items(g: Ctx): { y: number; draw(): void }[] {
      return stones.map((s) => ({
        y: s.y + 6,
        draw() {
          shadow(g, s.x, s.y + 3, 4.5);
          g.fillStyle = '#8d8a7c';
          g.beginPath();
          g.arc(s.x, s.y - s.z, 4, 0, 7);
          g.fill();
          g.fillStyle = '#c4c0b2';
          g.beginPath();
          g.arc(s.x - 1.2, s.y - s.z - 1.2, 1.8, 0, 7);
          g.fill();
        },
      }));
    },
    drawBits(g: Ctx, now: number) {
      for (const b of bits) {
        g.globalAlpha = 1 - (now - b.at) / b.life;
        g.fillStyle = b.color;
        g.fillRect(b.x - b.size / 2, b.y - b.z - b.size / 2, b.size, b.size);
      }
      g.globalAlpha = 1;
    },
    /** 휘두르는 막대기와 흰 자국 */
    drawSwing(g: Ctx, me: Point, now: number) {
      if (!swing) return;
      const k = Math.min(1, (now - swing.at) / (SWING_MS * 0.7));
      const from = swing.dir - SWING_HALF;
      const angle = from + SWING_HALF * 2 * k;
      g.fillStyle = `rgba(255,255,255,${0.55 * (1 - (now - swing.at) / SWING_MS)})`;
      g.beginPath();
      g.moveTo(me.x, me.y);
      g.arc(me.x, me.y, SWING_REACH, from, angle);
      g.fill();
      g.save();
      g.translate(me.x, me.y);
      g.rotate(angle);
      g.strokeStyle = '#8a5a2b';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(7, 0);
      g.lineTo(36, 0);
      g.stroke();
      g.restore();
    },
  };
}

export type Acts = ReturnType<typeof createActs>;
