/** 달을 찧는 토끼의 그림(M9-80b): 푸른 달밤과 이지러지는 달, 공이를 든 토끼, 멈춘 불덩이, 달 자국, 한꺼번에 터짐 */
import { cue } from '../../audio/cue';
import type { DuelEvent, DuelState, Spot } from '../../core/duel';
import { catching, HOLD, type Hold } from '../../core/hold';
import { shadow, type Ctx } from '../../gfx/figure';
import { disc, type SerpentSkin } from '../duel/draw';

const TAU = Math.PI * 2;
const MOON = { x: 180, y: 184, r: 90 } as const;
/** 멈춘 불덩이가 떠 있는 높이 */
const HANG = 26;
const WAVE_MS = 620;
const TURN_MS = 260;
const POP_MS = 320;

/** 멈춘 용: 푸른 빛 한 겹에 가는 흰 테 */
export const FROZEN_SKIN: SerpentSkin = {
  ink: '#eef3ff',
  dark: '#2f4a9e',
  scale: '#4666c4',
  light: '#a9bcf5',
  fin: '#8fa6ea',
  finHot: '#8fa6ea',
  mane: '#5b78d3',
  maneHot: '#5b78d3',
  horn: '#d5dfff',
  beard: '#d5dfff',
  aura: 'rgba(143,166,234,0.35)',
  weary: '#4666c4',
  wearyLight: '#a9bcf5',
  legs: true,
};

/** 소리를 냈으면 true. 멈춘 동안에는 내가 내는 소리만 난다 */
export function hearHold(e: DuelEvent, on: boolean): boolean {
  switch (e.type) {
    case 'holdLeap':
      cue('dash', 3);
      return true;
    case 'holdOn':
      cue('bell', -12);
      cue('thud', -5);
      return true;
    case 'holdMark':
      cue('tap', e.by === 'me' ? 3 : -2);
      return true;
    case 'holdTurn':
      cue('bell', Math.min(14, e.n - 1));
      return true;
    case 'holdTick':
      cue('tap', 9);
      return true;
    case 'holdPop':
      cue('crack', Math.min(12, e.n - 1));
      return true;
    case 'holdFly':
      cue('dash', -4);
      return true;
    case 'holdEnd':
      cue('blast');
      cue('great');
      return true;
    default:
      return on && !['swing', 'dash', 'eat', 'throw'].includes(e.type);
  }
}
export function feelHold(e: DuelEvent): { stop: number; shake: number } | null {
  if (e.type === 'holdOn') return { stop: 200, shake: 6 };
  if (e.type === 'holdTurn') return { stop: 30, shake: 2 };
  if (e.type === 'holdPop') return { stop: 0, shake: 3 };
  if (e.type === 'holdEnd') return { stop: 300, shake: 18 };
  return null;
}

/** 초승달. a: 볼록한 쪽이 보는 곳 */
function crescent(g: Ctx, x: number, y: number, r: number, a: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = color;
  g.beginPath();
  g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  g.quadraticCurveTo(r * 0.55, 0, 0, -r);
  g.fill();
  g.restore();
}

/** 이지러지는 달. full 1(보름) → 0(그믐) */
function drawMoon(g: Ctx, full: number, glow: number): void {
  const { x, y, r } = MOON;
  g.save();
  g.translate(x, y);
  disc(g, 0, 0, r, 'rgba(120,145,215,0.22)');
  const lit = () => {
    g.beginPath();
    g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    // 보름이면 왼쪽 끝까지, 반달이면 곧게, 그믐이면 오른쪽 끝에 붙는다
    g.ellipse(0, 0, Math.abs(full * 2 - 1) * r, r, 0, Math.PI / 2, -Math.PI / 2, full < 0.5);
    g.closePath();
  };
  g.fillStyle = `rgba(222,231,255,${0.62 + 0.3 * glow})`;
  lit();
  g.fill();
  g.clip();
  // 얼룩
  for (const [dx, dy, k] of [
    [-34, -22, 17],
    [22, 30, 22],
    [40, -30, 11],
    [-20, 42, 12],
  ] as const)
    disc(g, dx, dy, k, 'rgba(140,160,215,0.35)');
  g.restore();
}

/** 공이를 든 토끼. (x, y)는 발밑. slam: 0 들고 섬 → 1 땅을 찧음 */
export function drawMoonRabbit(
  g: Ctx,
  x: number,
  y: number,
  now: number,
  o: {
    face?: number;
    moving?: boolean;
    slam?: number;
    lift?: number;
    k?: number;
    bare?: boolean;
    empty?: boolean;
  },
): void {
  const { face = 1, moving = false, slam = 0, lift = 0, k = 1, bare = false, empty = false } = o;
  const hop = moving ? Math.abs(Math.sin(now / 90)) * 7 : 0;
  if (!bare) {
    shadow(g, x, y, 15 * k * (1 - Math.min(0.5, lift / 200)));
    if (moving) {
      // 딛는 땅마다 푸른 잔물결
      const age = (now % 283) / 283;
      g.strokeStyle = `rgba(142,162,255,${0.8 * (1 - age)})`;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(x, y, 8 + age * 20, 3 + age * 8, 0, 0, TAU);
      g.stroke();
    }
  }
  g.save();
  g.translate(x, y - hop - lift);
  g.scale(face > 0 ? k : -k, k);
  const breath = moving ? 0 : Math.sin(now / 420) * 0.6;
  const blob = (px: number, py: number, rx: number, ry: number, color: string, a = 0) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(px, py, rx, ry, a, 0, TAU);
    g.fill();
  };
  // 귀: 끝이 초승달로 휜다
  const ear = (ex: number, lean: number, back: boolean) => {
    for (const [w, color] of [
      [9, '#5b6cb8'],
      [6.4, back ? '#cfd8fb' : '#f6f8ff'],
      [2.4, '#b9c6ff'],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(ex, -28 + breath);
      g.quadraticCurveTo(ex + lean, -44 + breath, ex + lean - 9, -48 + breath);
      g.stroke();
    }
    crescent(g, ex + lean - 9, -48 + breath, 4.4, -2.4, '#ffe9a8');
  };
  ear(1, 2, true);
  // 몸과 발
  const rim = '#5b6cb8';
  blob(0, -11 + breath, 12.5, 12.2, rim);
  blob(-11.5, -9, 5, 5, rim);
  blob(-11.5, -9, 3.6, 3.6, '#ffffff');
  blob(0, -11 + breath, 11, 10.8, '#f6f8ff');
  blob(2, -8 + breath, 6.5, 7, '#ffffff');
  blob(-4, -1.5, 6, 3, rim);
  blob(-4, -1.8, 4.8, 2.1, '#ffffff');
  blob(6, -1.5, 5.5, 3, rim);
  blob(6, -1.8, 4.3, 2.1, '#ffffff');
  // 얼굴
  blob(4, -24 + breath, 10.6, 9.6, rim);
  blob(4, -24 + breath, 9.2, 8.2, '#f6f8ff');
  ear(6, 5, false);
  blob(8, -25 + breath, 1.8, 2.4, '#27337a');
  blob(8.6, -25.8 + breath, 0.7, 0.8, '#ffffff');
  blob(12.6, -22 + breath, 1.3, 1, '#ff9fb5');
  blob(5, -21 + breath, 2.4, 1.4, 'rgba(255,160,185,0.55)');
  // 제 키만 한 공이. 찧으면 앞으로 넘어간다
  g.save();
  if (empty) g.globalAlpha = 0;
  g.translate(10, -13 + breath);
  g.rotate(0.18 + slam * 1.35);
  g.strokeStyle = '#4b3524';
  g.lineCap = 'round';
  for (const [w, color] of [
    [7, '#4b3524'],
    [4.6, '#8a6a49'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(0, 14);
    g.lineTo(0, -26);
    g.stroke();
  }
  for (const [ry, w] of [
    [-24, 12],
    [11, 10],
  ] as const) {
    g.fillStyle = '#4b3524';
    g.beginPath();
    g.roundRect(-w / 2 - 1.2, ry - 8.2, w + 2.4, 16.4, 5);
    g.fill();
    g.fillStyle = '#a5825b';
    g.beginPath();
    g.roundRect(-w / 2, ry - 7, w, 14, 4);
    g.fill();
  }
  // 끝의 달빛
  disc(g, 0, -32, 7, 'rgba(197,209,255,0.55)');
  disc(g, 0, -32, 3.4, '#f4f7ff');
  g.restore();
  blob(10, -14 + breath, 4, 3.6, rim);
  blob(10, -14 + breath, 2.8, 2.5, '#ffffff');
  g.restore();
}

/** 떨어지던 불덩이가 굳어 떠 있다. near: 손이 닿을 만큼 가깝다 */
function drawEmber(g: Ctx, v: Spot, near: boolean, now: number): void {
  const beat = near ? 1 + Math.max(0, Math.sin(now / 90)) * 0.14 : 1;
  const [x, y] = [v.x, v.y - HANG];
  const r = 11 * beat;
  // 위로 뻗은 꼬리도 그대로 굳었다
  g.fillStyle = 'rgba(255,146,43,0.75)';
  g.beginPath();
  g.moveTo(x - r * 0.8, y - 3);
  g.quadraticCurveTo(x - 3, y - 20, x + 3, y - 34);
  g.quadraticCurveTo(x + 6, y - 18, x + r * 0.8, y - 3);
  g.fill();
  disc(g, x, y, r + 1.8, '#ffffff');
  disc(g, x, y, r, '#f76707');
  disc(g, x + 1, y + 1.5, r * 0.62, '#ffc078');
  disc(g, x + 1.5, y + 2.5, r * 0.3, '#fff3bf');
}

/** 돌려세운 불덩이: 푸르게, 꼬리는 용의 반대쪽(이제 용에게 날아갈 것이다) */
function drawTurned(g: Ctx, x: number, y: number, a: number, fresh: number, tail: number): void {
  g.save();
  g.translate(x, y);
  if (fresh > 0) {
    g.strokeStyle = `rgba(255,255,255,${fresh})`;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 14 + (1 - fresh) * 24, 0, TAU);
    g.stroke();
  }
  g.rotate(a + fresh * 5);
  g.fillStyle = 'rgba(116,163,255,0.8)';
  g.beginPath();
  g.moveTo(2, -10);
  g.quadraticCurveTo(-16, -5, -tail, 0);
  g.quadraticCurveTo(-16, 5, 2, 10);
  g.fill();
  disc(g, 0, 0, 12.8, '#ffffff');
  disc(g, 0, 0, 11, '#4c7dff');
  disc(g, 2, 0, 6.6, '#a5c3ff');
  disc(g, 3.5, 0, 3, '#ffffff');
  g.restore();
}

export function createHoldShow(s: DuelState, r: number, calm: boolean) {
  let now = 0;
  /** 밤이 깔린 정도 */
  let dark = 0;
  let wave = { at: -1e9, x: 0, y: 0 };
  let tickAt = -1e9;
  let biteAt = -1e9;
  let turnedAt: number[] = [];
  let pops: { x: number; y: number; at: number }[] = [];
  let boom = { at: -1e9, x: 0, y: 0 };

  /** 자국이 한 점에 겹치지 않게 조금씩 흩는다 */
  const markSpot = (h: Hold, i: number): Spot => {
    const v = h.marks[i]!;
    const a = i * 2.4;
    const off = 4 + (i % 5) * 4;
    return {
      x: s.foe.x + v.x * 0.72 + Math.cos(a) * off,
      y: s.foe.y + v.y * 0.72 + Math.sin(a) * off,
    };
  };

  function see(e: DuelEvent): void {
    if (e.type === 'holdLeap') {
      turnedAt = [];
      pops = [];
    } else if (e.type === 'holdOn') {
      const m = s.pack!.mates[s.hold!.i]!;
      wave = { at: now, x: m.x, y: m.y };
    } else if (e.type === 'holdMark' && e.by === 'mate') biteAt = now;
    else if (e.type === 'holdTurn') turnedAt.push(now);
    else if (e.type === 'holdTick') tickAt = now;
    else if (e.type === 'holdPop' && s.hold) pops.push({ ...markSpot(s.hold, e.n - 1), at: now });
    else if (e.type === 'holdEnd') boom = { at: now, x: e.x, y: e.y };
  }

  function tick(at: number): void {
    const night = s.hold && s.hold.phase !== 'leap' ? 1 : 0;
    dark = Math.max(0, Math.min(1, dark + ((night ? 1 : -1) * (at - now)) / (night ? 260 : 420)));
    now = at;
    pops = pops.filter((p) => now - p.at < POP_MS);
  }

  /** 온 화면의 푸른 달밤. 판이 화면보다 좁아도 바깥까지 덮는다 */
  function drawSky(g: Ctx): void {
    const h = s.hold;
    if (dark > 0) {
      const spread = (now - wave.at) / WAVE_MS;
      g.save();
      if (h && spread < 1 && !calm) {
        // 푸른 물결이 찧은 자리에서 퍼지며 밤이 된다
        g.beginPath();
        g.arc(wave.x, wave.y, 20 + spread * 620, 0, TAU);
        g.clip();
      }
      g.fillStyle = `rgba(13,28,86,${0.76 * (h && spread < 1 && !calm ? 1 : dark)})`;
      g.fillRect(-900, -300, 2160, 1300);
      if (h) {
        g.globalAlpha = dark;
        for (let i = 0; i < 26; i++) {
          const [x, y] = [(i * 83.7) % 350, 66 + ((i * 57.3) % 400)];
          disc(g, x, y, 0.8 + (i % 3) * 0.5, 'rgba(222,231,255,0.7)');
        }
        const flash = Math.max(0, 1 - (now - tickAt) / 200);
        drawMoon(g, h.left / h.full, flash);
      }
      g.restore();
      if (spread < 1 && !calm)
        for (const lag of [0, 0.12, 0.24]) {
          const k = spread - lag;
          if (k <= 0) continue;
          g.strokeStyle = `rgba(165,190,255,${0.9 * (1 - k)})`;
          g.lineWidth = 8 * (1 - k) + 1;
          g.beginPath();
          g.arc(wave.x, wave.y, 20 + k * 620, 0, TAU);
          g.stroke();
        }
    }
  }

  /** 떠 있는 것과 자국. 나와 용보다 위에 */
  function drawOver(g: Ctx): void {
    const { foe, me, hold: h } = s;
    if (h) {
      if (h.phase !== 'leap')
        for (const v of s.hazards)
          if (v.kind === 'mark' && s.t >= v.born)
            drawEmber(g, v, catching(h) && Math.hypot(v.x - me.x, v.y - me.y) < 58, now);
      for (const i of h.marks.keys()) {
        if (i < h.popped) continue;
        const p = markSpot(h, i);
        const a = Math.atan2(h.marks[i]!.y, h.marks[i]!.x);
        const big = h.marks[i]!.by === 'mate' || h.marks[i]!.hit > 200 ? 12 : 9;
        crescent(g, p.x, p.y, big + 2, a, '#27337a');
        crescent(g, p.x, p.y, big, a, '#fff3bf');
      }
      const fly = h.phase === 'fly' ? Math.min(1, (s.t - h.at) / HOLD.flyMs) ** 2 : 0;
      for (const [i, v] of h.turned.entries()) {
        const [x, y] = [v.x, v.y - HANG];
        const a = Math.atan2(foe.y - y, foe.x - x);
        const fresh = Math.max(0, 1 - (now - (turnedAt[i] ?? -1e9)) / TURN_MS);
        drawTurned(g, x + (foe.x - x) * fly, y + (foe.y - y) * fly, a, fresh, fly > 0 ? 52 : 26);
      }
    }
    for (const p of pops) {
      const k = (now - p.at) / POP_MS;
      disc(g, p.x, p.y, 7 + k * 20, `rgba(255,243,191,${0.85 * (1 - k)})`);
      g.strokeStyle = `rgba(255,255,255,${1 - k})`;
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + p.x;
        g.moveTo(p.x + Math.cos(a) * (8 + k * 14), p.y + Math.sin(a) * (8 + k * 14));
        g.lineTo(p.x + Math.cos(a) * (14 + k * 30), p.y + Math.sin(a) * (14 + k * 30));
      }
      g.stroke();
    }
    const k = (now - boom.at) / 520;
    if (k < 1) {
      disc(g, boom.x, boom.y, r + 90 * k, `rgba(190,208,255,${0.6 * (1 - k)})`);
      for (const more of [0, 34]) {
        g.strokeStyle = `rgba(255,255,255,${1 - k})`;
        g.lineWidth = 8 * (1 - k) + 1;
        g.beginPath();
        g.arc(boom.x, boom.y, r + more + 190 * k, 0, TAU);
        g.stroke();
      }
    }
  }

  /** 멈추는 동안의 토끼: 뛰어올라 내리찧고, 용의 앞에서 찧는다 */
  function drawRabbit(g: Ctx, x: number, y: number, going: boolean): void {
    const h = s.hold!;
    const face = s.foe.x - x;
    if (h.phase === 'leap') {
      const k = Math.min(1, (s.t - h.at) / HOLD.leapMs);
      const up =
        k < 0.78 ? Math.sin((k / 0.78) * Math.PI * 0.62) : Math.max(0, (1 - k) / 0.22) * 0.93;
      drawMoonRabbit(g, x, y, now, {
        face,
        lift: up * 120,
        slam: k < 0.78 ? -0.9 * k : 1,
        k: 1.25,
      });
      return;
    }
    const k = (now - biteAt) / 260;
    const land = Math.max(0, 1 - (now - wave.at) / 500);
    const slam = land > 0 ? 1 : k < 1 ? Math.sin(k * Math.PI) : 0;
    disc(g, x, y - 18, 27, 'rgba(222,231,255,0.28)');
    drawMoonRabbit(g, x, y, now, { face, moving: going, slam, k: 1.25 });
  }

  return { see, tick, drawSky, drawOver, drawRabbit };
}

/** 그림자 못(여느 때의 재주): 달빛 못 넷이 적의 그림자를 박아 둔다 */
export function drawPinned(g: Ctx, x: number, y: number, r: number, k: number): void {
  const down = Math.min(1, k);
  g.save();
  g.translate(x, y + r * 0.7);
  g.fillStyle = 'rgba(39,51,122,0.4)';
  g.beginPath();
  g.ellipse(0, 0, r * 1.35, r * 0.6, 0, 0, TAU);
  g.fill();
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const [px, py] = [Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.55 - (1 - down) * 46];
    g.strokeStyle = '#27337a';
    g.lineWidth = 6.5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px, py - 17);
    g.stroke();
    g.strokeStyle = '#dbe4ff';
    g.lineWidth = 3.6;
    g.stroke();
    crescent(g, px, py - 19, 7, -Math.PI / 2, '#fff3bf');
  }
  g.restore();
}

/** 단추의 얼굴 */
export const drawMoonFace = (g: Ctx, now: number): void =>
  drawMoonRabbit(g, -2, 15, now, { k: 0.62, bare: true });
