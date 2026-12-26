/** 큰 재주 연출(M9-05): 아홉 가지가 저마다 다르다. 싸움터를 통째로 쓴다. 적이 굳은 동안이라 가릴 위험이 없다 */
import { ARENA, BURST_MS, BURST_RISE } from '../../core/duel';
import type { DuelPet } from '../../core/pets';
import type { PetBurst } from '../../data/schema';
import { textAt } from './draw';

type G = CanvasRenderingContext2D;
interface At {
  x: number;
  y: number;
}
export interface BurstShot {
  pet: DuelPet;
  big: PetBurst;
  /** 시작한 뒤의 시간과 때린 횟수, 마지막으로 때린 뒤의 시간 */
  age: number;
  done: number;
  since: number;
  me: At;
  foe: At;
  calm: boolean;
}
const TAU = Math.PI * 2;
const W = ARENA.right - ARENA.left;
const H = ARENA.bottom - ARENA.top;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** 태우고 나는 높이: 올랐다가 첫 타에 내리꽂힌다 */
export function carryLift({ big, age }: Pick<BurstShot, 'big' | 'age'>): number {
  if (!big.carry || age > BURST_RISE) return 0;
  const k = age / BURST_RISE;
  return k < 0.7 ? Math.sin((k / 0.7) * Math.PI * 0.5) * 190 : 190 * (1 - (k - 0.7) / 0.3);
}

/** 싸우는 둘의 뒤: 싸움터가 어두워지고 펫의 빛깔이 돈다 */
export function drawBurstBack(g: G, { big, age, pet, foe }: BurstShot): void {
  const dim = Math.min(clamp(age / 200), clamp((BURST_MS - age) / 260));
  g.save();
  g.beginPath();
  g.roundRect(ARENA.left, ARENA.top, W, H, 14);
  g.clip();
  g.fillStyle = `rgba(12,10,34,${0.62 * dim})`;
  g.fillRect(ARENA.left, ARENA.top, W, H);
  g.globalAlpha = 0.5 * dim;
  const glow = g.createRadialGradient(foe.x, foe.y, 10, foe.x, foe.y, 190);
  glow.addColorStop(0, TINT[big.look] ?? pet.glow ?? '#ffd43b');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.fillRect(ARENA.left, ARENA.top, W, H);
  g.restore();
}
const TINT: Record<PetBurst['look'], string> = {
  quake: '#ff6b1a',
  cocoon: '#c9d6ff',
  flood: '#22b8cf',
  claws: '#ffe066',
  sunset: '#ff5e3a',
  moon: '#ffe9a8',
  pillars: '#4dabf7',
  gallop: '#b197fc',
  breath: '#f06595',
};

export function drawBurst(g: G, shot: BurstShot): void {
  g.save();
  g.beginPath();
  g.rect(ARENA.left - 8, ARENA.top - 60, W + 16, H + 68);
  g.clip();
  g.lineCap = g.lineJoin = 'round';
  LOOKS[shot.big.look](g, shot);
  // 때릴 때마다 번쩍
  if (shot.done > 0 && shot.since < 130 && !shot.calm) {
    g.fillStyle = `rgba(255,255,255,${0.32 * (1 - shot.since / 130)})`;
    g.fillRect(ARENA.left, ARENA.top, W, H);
  }
  // 이름
  g.globalAlpha = Math.min(clamp(shot.age / 160), clamp((BURST_MS - shot.age) / 300));
  g.fillStyle = 'rgba(16,10,30,0.72)';
  g.fillRect(ARENA.left, ARENA.top + 14, W, 40);
  textAt(g, shot.big.name, 180, ARENA.top + 35, 23, '#fff3bf', false);
  g.restore();
}

/** 그림만: 이름도 번쩍임도 없이 0.6초로 줄여 꽂는다(M9-70b 한꺼번에!). since: 꽂힌 뒤(앞이면 음수) */
export const QUICK_MS = 600;
export function drawQuick(
  g: G,
  look: 'quake' | 'cocoon' | 'flood' | 'claws',
  since: number,
  at: { me: At; foe: At; calm: boolean },
): void {
  const age = BURST_RISE + (since * BURST_MS) / QUICK_MS;
  if (age < 0 || age >= BURST_MS) return;
  const hits = since < 0 ? 0 : look === 'claws' ? 3 : 1;
  g.save();
  g.beginPath();
  g.rect(ARENA.left - 8, ARENA.top - 60, W + 16, H + 68);
  g.clip();
  g.lineCap = g.lineJoin = 'round';
  LOOKS[look](g, {
    ...at,
    big: { look, hits: 2 } as unknown as PetBurst,
    pet: null as unknown as DuelPet,
    age,
    done: hits,
    since: Math.max(0, since),
  });
  g.restore();
}

/** 첫 타까지 0 → 1 / 첫 타부터 끝까지 0 → 1 */
const rise = (age: number) => clamp(age / BURST_RISE);
const fall = (age: number) => clamp((age - BURST_RISE) / (BURST_MS - BURST_RISE));

function star(g: G, at: At, r: number, points: number, color: string, turn = 0) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU + turn;
    const d = i % 2 ? r * 0.42 : r;
    g.lineTo(at.x + Math.cos(a) * d, at.y + Math.sin(a) * d);
  }
  g.fill();
}
function hoop(g: G, at: At, r: number, width: number, color: string, flat = 0.5) {
  if (r <= 0 || width <= 0) return;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.ellipse(at.x, at.y, r, r * flat, 0, 0, TAU);
  g.stroke();
}
/** 맞은 자리에서 퍼지는 빛살 */
function boom(g: G, at: At, since: number, size: number, colors: readonly string[]) {
  const k = since / 300;
  if (k >= 1) return;
  g.globalAlpha = 1 - k;
  star(g, at, size * (0.5 + k), 9, colors[0]!, since / 200);
  star(g, at, size * (0.32 + k * 0.6), 9, colors[1]!, -since / 200);
  star(g, at, size * 0.24, 9, '#ffffff');
  hoop(g, at, size * (0.6 + k * 1.6), 9 * (1 - k), colors[0]!, 0.6);
  g.globalAlpha = 1;
}
/** 아래에서 솟는 기둥 하나 */
function pillar(g: G, x: number, y: number, w: number, h: number, stops: readonly string[]) {
  const paint = g.createLinearGradient(0, y, 0, y - h);
  stops.forEach((c, i) => paint.addColorStop(i / (stops.length - 1), c));
  g.fillStyle = paint;
  g.beginPath();
  g.roundRect(x - w / 2, y - h, w, h + 6, w / 2);
  g.fill();
}

const LOOKS: Record<PetBurst['look'], (g: G, shot: BurstShot) => void> = {
  /** 땅이 갈라지고 숯불이 줄줄이 적에게로 솟는다 */
  quake(g, { age, me, foe, since, big, done }) {
    const reach = rise(age);
    const crack = (color: string, width: number) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(me.x, me.y + 14);
      for (let i = 1; i <= 9; i++) {
        const k = (i / 9) * reach;
        const off = (i % 2 ? 11 : -11) * (i < 9 ? 1 : 0);
        g.lineTo(me.x + (foe.x - me.x) * k + off, me.y + 14 + (foe.y - me.y) * k + off * 0.5);
      }
      g.stroke();
    };
    g.globalAlpha = 1 - fall(age) * 0.8;
    crack('#3b0d02', 15);
    crack('#ff7a1a', 8);
    crack('#ffe066', 3);
    g.globalAlpha = 1;
    for (let i = 0; i < big.hits * 3; i++) {
      const k = clamp((age - BURST_RISE * 0.3 - i * 95) / 420);
      if (k <= 0 || k >= 1) continue;
      const a = i * 2.4;
      const d = i % 3 ? 26 + (i % 4) * 22 : 0;
      const h = Math.sin(k * Math.PI) * (90 + (i % 3) * 40);
      pillar(g, foe.x + Math.cos(a) * d, foe.y + 18 + Math.sin(a) * d * 0.5, 26, h, [
        '#a61e0a',
        '#ff6b1a',
        '#ffd43b',
        'rgba(255,240,180,0)',
      ]);
    }
    if (done) boom(g, foe, since, 58, ['#ff6b1a', '#ffd43b']);
  },
  /** 여덟 귀퉁이에서 실이 날아와 적을 고치로 감는다 */
  cocoon(g, { age, foe, since, done }) {
    const k = rise(age);
    const out = fall(age);
    g.globalAlpha = 1 - out * out;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.2;
      const far = { x: foe.x + Math.cos(a) * 330, y: foe.y + Math.sin(a) * 330 };
      g.strokeStyle = i % 2 ? '#ffffff' : '#b8c7ff';
      g.lineWidth = i % 2 ? 2 : 3.4;
      g.beginPath();
      g.moveTo(far.x, far.y);
      g.lineTo(far.x + (foe.x - far.x) * k, far.y + (foe.y - far.y) * k);
      g.stroke();
    }
    for (let r = 1; r <= 4; r++) {
      g.strokeStyle = `rgba(225,232,255,${0.75 * k})`;
      g.lineWidth = 1.8;
      g.beginPath();
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * TAU + 0.2;
        const d = r * 34 * k * (i % 2 ? 0.93 : 1);
        g.lineTo(foe.x + Math.cos(a) * d, foe.y + Math.sin(a) * d);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    if (!done) return;
    // 감을수록 두꺼워지는 고치
    const wrap = Math.min(1, out * 2.2);
    g.fillStyle = `rgba(236,240,255,${0.72 * wrap})`;
    g.beginPath();
    g.ellipse(foe.x, foe.y, 40, 50, 0, 0, TAU);
    g.fill();
    for (let i = 0; i < 11; i++) {
      g.strokeStyle = i % 2 ? '#ffffff' : '#9db0f5';
      g.lineWidth = 2.4;
      g.beginPath();
      g.ellipse(
        foe.x,
        foe.y - 44 + i * 9,
        38 * Math.sin(((i + 1) / 12) * Math.PI) * wrap,
        7,
        i % 2 ? 0.25 : -0.25,
        0,
        TAU,
      );
      g.stroke();
    }
    boom(g, foe, since, 46, ['#b8c7ff', '#eef1ff']);
  },
  /** 싸움터 한쪽 끝에서 다른 쪽 끝까지 물결이 쓸고 간다 */
  flood(g, { age, since, foe, done, big }) {
    const k = clamp((age - 120) / (BURST_MS - 320));
    for (let n = 0; n < big.hits; n++) {
      const x = ARENA.left - 120 + (W + 260) * clamp(k * 1.6 - n * 0.28);
      if (x <= ARENA.left - 119) continue;
      const wave = g.createLinearGradient(x - 110, 0, x + 30, 0);
      wave.addColorStop(0, 'rgba(34,139,230,0)');
      wave.addColorStop(0.55, 'rgba(34,184,207,0.62)');
      wave.addColorStop(1, 'rgba(197,246,250,0.95)');
      g.fillStyle = wave;
      g.beginPath();
      g.moveTo(x - 120, ARENA.top);
      for (let y = ARENA.top; y <= ARENA.bottom + 10; y += 14)
        g.lineTo(
          x + Math.sin(y / 26 + age / 90 + n) * 16 + Math.sin(((y - ARENA.top) / H) * Math.PI) * 34,
          y,
        );
      g.lineTo(x - 120, ARENA.bottom);
      g.fill();
      g.fillStyle = '#ffffff';
      for (let y = ARENA.top + 8; y < ARENA.bottom; y += 21) {
        const cx =
          x + Math.sin(y / 26 + age / 90 + n) * 16 + Math.sin(((y - ARENA.top) / H) * Math.PI) * 34;
        g.beginPath();
        g.arc(cx, y, 6 + ((y * 7) % 5), 0, TAU);
        g.fill();
      }
    }
    if (done) boom(g, foe, since, 52, ['#22b8cf', '#c5f6fa']);
  },
  /** 하늘에서 내려와 세 줄기 발톱 자국을 엇갈려 긋는다 */
  claws(g, { foe, since, done, age }) {
    if (!done) return;
    for (let n = 0; n < done; n++) {
      const old = n === done - 1 ? since : 400;
      const grow = clamp(old / 90);
      const turn = [-0.7, 0.75, -0.05][n % 3]!;
      g.save();
      g.globalAlpha = 1 - fall(age) * 0.85;
      g.translate(foe.x, foe.y);
      g.rotate(turn);
      for (let i = -1; i <= 1; i++)
        for (const [w, c] of [
          [15, '#e8590c'],
          [9, '#ffd43b'],
          [4, '#ffffff'],
        ] as const) {
          g.fillStyle = c;
          g.beginPath();
          const top = -92 + Math.abs(i) * 14;
          const end = top + 184 * grow;
          g.moveTo(i * 30, top);
          g.quadraticCurveTo(i * 30 + w, (top + end) / 2, i * 30, end);
          g.quadraticCurveTo(i * 30 - w, (top + end) / 2, i * 30, top);
          g.fill();
        }
      g.restore();
    }
    boom(g, foe, since, 44, ['#ffd43b', '#fff3bf']);
  },
  /** 노을 날개를 펴고 내리꽂힌 자리에서 불꽃이 비처럼 쏟아진다 */
  sunset(g, { age, foe, me, since, done, big }) {
    if (!done) {
      // 오르는 동안 등 뒤로 날개가 펴진다
      const k = rise(age);
      const at = { x: me.x, y: me.y - carryLift({ big, age }) };
      for (const side of [-1, 1])
        for (let i = 0; i < 6; i++) {
          g.strokeStyle = ['#ffd43b', '#ff922b', '#ff6b35', '#f03e3e', '#c2255c', '#862e9c'][i]!;
          g.lineWidth = 11 - i;
          g.globalAlpha = 0.85 * k;
          g.beginPath();
          g.moveTo(at.x, at.y);
          g.quadraticCurveTo(
            at.x + side * (50 + i * 9) * k,
            at.y - (74 - i * 20) * k,
            at.x + side * (112 - i * 6) * k,
            at.y + (i * 17 - 34) * k,
          );
          g.stroke();
        }
      g.globalAlpha = 1;
      return;
    }
    const out = fall(age);
    for (let i = 0; i < 26; i++) {
      const k = (age / 430 + i * 0.37) % 1;
      const x = ARENA.left + ((i * 67) % W);
      const y = ARENA.top - 30 + k * (H + 30);
      g.globalAlpha = (1 - out) * 0.95;
      g.strokeStyle = i % 3 ? '#ff922b' : '#ffd43b';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x + 16, y - 46);
      g.lineTo(x, y);
      g.stroke();
      g.fillStyle = '#fff3bf';
      g.beginPath();
      g.arc(x, y, 4.5, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 3; i++)
      hoop(
        g,
        foe,
        out * (120 + i * 60),
        13 * (1 - out),
        ['#ffd43b', '#ff6b35', '#c2255c'][i]!,
        0.7,
      );
    boom(g, foe, since, 76, ['#ff5e3a', '#ffd43b']);
  },
  /** 큰 달이 떠올라 절구처럼 쿵쿵 내리찧는다 */
  moon(g, { age, foe, since, done }) {
    const up = rise(age);
    const press = done ? Math.exp(-since / 90) : 0;
    const out = clamp((age - BURST_MS + 260) / 260);
    const y = foe.y - 150 + press * 104 - (1 - up) * 160;
    const r = 58 * up;
    g.globalAlpha = 1 - out;
    const beam = g.createLinearGradient(0, y, 0, foe.y + 26);
    beam.addColorStop(0, 'rgba(255,240,180,0.75)');
    beam.addColorStop(1, 'rgba(255,240,180,0.05)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(foe.x - r * 0.8, y);
    g.lineTo(foe.x + r * 0.8, y);
    g.lineTo(foe.x + 84, foe.y + 26);
    g.lineTo(foe.x - 84, foe.y + 26);
    g.fill();
    g.fillStyle = 'rgba(255,236,160,0.35)';
    g.beginPath();
    g.arc(foe.x, y, r * 1.28, 0, TAU);
    g.fill();
    g.fillStyle = '#ffeeb0';
    g.beginPath();
    g.arc(foe.x, y, r, 0, TAU);
    g.fill();
    g.fillStyle = '#ecd488';
    for (const [dx, dy, s] of [
      [-0.4, -0.2, 0.2],
      [0.32, 0.3, 0.26],
      [0.18, -0.5, 0.13],
      [-0.2, 0.52, 0.14],
    ] as const) {
      g.beginPath();
      g.arc(foe.x + dx * r, y + dy * r, s * r, 0, TAU);
      g.fill();
    }
    if (done) {
      const k = clamp(since / 280);
      for (let i = 0; i < 3; i++)
        hoop(g, { x: foe.x, y: foe.y + 22 }, 30 + k * (80 + i * 46), 8 * (1 - k), '#fff3bf', 0.36);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        star(
          g,
          { x: foe.x + Math.cos(a) * (40 + k * 96), y: foe.y + 16 + Math.sin(a) * (20 + k * 50) },
          8 * (1 - k),
          4,
          '#fff9db',
        );
      }
    }
    g.globalAlpha = 1;
  },
  /** 온 싸움터에 물기둥이 솟는다 */
  pillars(g, { age, foe, since, done }) {
    for (let i = 0; i < 17; i++) {
      const k = clamp((age - 260 - i * 62) / 620);
      if (k <= 0 || k >= 1) continue;
      const x = i % 4 === 0 ? foe.x : ARENA.left + 18 + ((i * 97) % (W - 36));
      const y = i % 4 === 0 ? foe.y + 26 : ARENA.top + 90 + ((i * 53) % (H - 100));
      const h = Math.sin(k * Math.PI) * (i % 4 === 0 ? 210 : 140);
      const w = i % 4 === 0 ? 50 : 30;
      pillar(g, x, y, w, h, ['#1864ab', '#339af0', '#a5d8ff', '#ffffff']);
      pillar(g, x - w * 0.18, y, w * 0.24, h * 0.9, [
        'rgba(255,255,255,0.1)',
        'rgba(255,255,255,0.8)',
      ]);
      hoop(g, { x, y }, w * (0.7 + k), 5 * (1 - k), '#d0ebff', 0.35);
      g.fillStyle = '#ffffff';
      for (let n = 0; n < 5; n++) {
        g.beginPath();
        g.arc(x + Math.cos(n * 1.4) * w * (0.5 + k), y - h + Math.sin(n * 2) * 9, 4.5, 0, TAU);
        g.fill();
      }
    }
    if (done) boom(g, foe, since, 50, ['#339af0', '#d0ebff']);
  },
  /** 별똥이 되어 적을 가로지르고 또 가로지른다 */
  gallop(g, { foe, since, done, age }) {
    if (!done) return;
    const colors = ['#ff8787', '#ffd43b', '#69db7c', '#4dabf7', '#b197fc'];
    for (let n = Math.max(0, done - 4); n < done; n++) {
      const last = n === done - 1;
      const go = last ? clamp(since / 110) : 1;
      const a = n * 2.3 + 0.5;
      const from = { x: foe.x - Math.cos(a) * 190, y: foe.y - Math.sin(a) * 190 };
      const to = { x: from.x + Math.cos(a) * 380 * go, y: from.y + Math.sin(a) * 380 * go };
      g.globalAlpha = (last ? 1 : 0.22 * (n - done + 5)) * (1 - fall(age) * 0.5);
      colors.forEach((c, i) => {
        g.strokeStyle = c;
        g.lineWidth = 5;
        g.beginPath();
        const [ox, oy] = [Math.cos(a + 1.57) * (i - 2) * 5, Math.sin(a + 1.57) * (i - 2) * 5];
        g.moveTo(from.x + ox, from.y + oy);
        g.lineTo(to.x + ox, to.y + oy);
        g.stroke();
      });
      if (last && go < 1) star(g, to, 24, 5, '#ffffff', a);
    }
    g.globalAlpha = 1;
    boom(g, foe, since, 48, ['#b197fc', '#fff3bf']);
  },
  /** 하늘에서 네 빛깔 숨결이 차례로 쏟아진다 */
  breath(g, { age, foe, since, done }) {
    const mouth = { x: ARENA.left + 46, y: ARENA.top - 24 };
    const colors = ['#ff6b35', '#339af0', '#51cf66', '#ffd43b'];
    // 구름 사이로 용의 몸이 지나간다
    const k = rise(age);
    g.globalAlpha = Math.min(k, clamp((BURST_MS - age) / 260));
    for (let i = 26; i >= 0; i--) {
      const t = i / 26;
      const x = mouth.x + t * (W + 90) * k;
      const y = mouth.y + 18 + Math.sin(t * 9 + age / 170) * 17;
      g.fillStyle = i % 2 ? '#2b8a3e' : '#40c057';
      g.beginPath();
      g.arc(x, y, 21 * (1 - t * 0.7), 0, TAU);
      g.fill();
      g.fillStyle = '#ffd43b';
      g.fillRect(x - 2, y - 21 * (1 - t * 0.7) - 5, 4, 7);
    }
    g.fillStyle = '#000';
    g.font = '58px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🐲', mouth.x, mouth.y + 16);
    if (done) {
      const fade = clamp(1 - since / 420);
      const color = colors[(done - 1) % 4]!;
      const a = Math.atan2(foe.y - mouth.y - 30, foe.x - mouth.x);
      const far = Math.hypot(foe.x - mouth.x, foe.y - mouth.y - 30) + 60;
      for (const [w, c, o] of [
        [0.26, color, 0.55],
        [0.16, color, 0.9],
        [0.07, '#ffffff', 0.95],
      ] as const) {
        g.globalAlpha = o * fade;
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(mouth.x, mouth.y + 30);
        g.lineTo(mouth.x + Math.cos(a - w) * far, mouth.y + 30 + Math.sin(a - w) * far);
        g.lineTo(mouth.x + Math.cos(a + w) * far, mouth.y + 30 + Math.sin(a + w) * far);
        g.fill();
      }
      g.globalAlpha = 1;
      boom(g, foe, since, 66, [color, '#ffffff']);
    }
    g.globalAlpha = 1;
  },
};
