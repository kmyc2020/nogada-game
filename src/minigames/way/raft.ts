/** 장마 물길: 물살이 뗏목을 밀어 준다. 좌우로 몸을 실어 바위 사이로 빠져나가고, 연잎의 개구리를 태운다. 뒤로 당기면 삿대로 버틴다 */
import { cue } from '../../audio/cue';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import { person, write, type Ctx } from '../fair/frame';
import { pull, WIDE, type Point, type Trail, type TrailTools } from './frame';

const BANK = 44;
const LEFT = BANK + 18;
const RIGHT = WIDE - LEFT;
export const RAFT = { r: 19, flow: 82, hold: 26, side: 150, gapY: 176, rows: 14, gap: 124 };
const END = -(RAFT.rows + 1) * RAFT.gapY;

export interface Rock extends Point {
  r: number;
}
interface Frog extends Point {
  on: boolean;
}
interface Swirl {
  y: number;
  h: number;
  /** 물살이 미는 쪽 */
  push: number;
}
export interface River {
  rocks: Rock[];
  frogs: Frog[];
  swirls: Swirl[];
  /** 줄마다 빠져나갈 틈의 가운데 */
  gaps: number[];
}

/** 줄마다 틈을 하나 남기고 바위를 놓는다. 틈은 앞줄에서 넉넉히 건너갈 만큼만 옮겨 간다 */
export function makeRiver(rng: TrailTools['rng']): River {
  const river: River = { rocks: [], frogs: [], swirls: [], gaps: [] };
  let gap = WIDE / 2;
  const half = RAFT.gap / 2;
  for (let i = 1; i <= RAFT.rows; i++) {
    const y = -i * RAFT.gapY;
    const go = rng.range(60, 120) * (rng.next() < 0.5 ? -1 : 1);
    const next = gap + go;
    gap = next < LEFT + half || next > RIGHT - half ? gap - go : next;
    gap = Math.max(LEFT + half, Math.min(RIGHT - half, gap));
    river.gaps.push(gap);
    for (const side of [-1, 1]) {
      const edge = gap + side * half;
      const room = side < 0 ? edge - BANK : WIDE - BANK - edge;
      // 둑 쪽으로 가며 띄엄띄엄 채운다
      for (let far = 0; far < room - 8; far += 46) {
        const r = rng.range(15, 23);
        river.rocks.push({ x: edge + side * (far + r), y: y + rng.range(-16, 16), r });
      }
    }
    if (i % 3 === 2)
      river.swirls.push({ y: y - RAFT.gapY / 2, h: 78, push: rng.next() < 0.5 ? -52 : 52 });
    if (i % 3 === 0 && i < RAFT.rows)
      river.frogs.push({
        x: Math.max(LEFT + 14, Math.min(RIGHT - 14, gap + rng.range(-90, 90))),
        y: y - RAFT.gapY / 2,
        on: false,
      });
  }
  return river;
}

export function raftTrail(tools: TrailTools): Trail {
  const { say, rng, shout } = tools;
  const river = makeRiver(rng);
  const me = { x: WIDE / 2, y: 0 };
  let vx = 0;
  let vy = 0;
  let bumps = 0;
  let safe = 0;
  let poling = false;
  let shake = -1e9;
  let now = 0;
  const riders = () => river.frogs.filter((f) => f.on).length;

  function bump(rock: Rock) {
    const a = Math.atan2(me.y - rock.y, me.x - rock.x);
    vy = 150;
    vx = Math.cos(a) * 130;
    // 바위와 겹친 채로 남지 않게 떼어 놓는다
    me.x = rock.x + Math.cos(a) * (rock.r + RAFT.r + 1);
    me.y = rock.y + Math.sin(a) * (rock.r + RAFT.r + 1);
    if (now < safe) return;
    safe = now + 600;
    shake = now;
    cue('hit');
    shout(say(`bump${bumps % 3}`), { x: me.x, y: me.y - 44 }, '#a33b1e');
    bumps += 1;
  }

  return {
    at: 0.7,
    me: () => me,
    done: () => me.y < END,
    found: riders,
    update(dt, input, t) {
      now = t;
      const to = pull(input, tools, me);
      poling = to.y > 0.55;
      const swirl = river.swirls.find((s) => Math.abs(s.y - me.y) < s.h / 2);
      // 물 위라 몸을 실은 쪽으로 천천히 밀리고 천천히 멎는다
      vx += (to.x * RAFT.side + (swirl?.push ?? 0) - vx) * Math.min(1, dt * 3.2);
      vy += (-(poling ? RAFT.hold : RAFT.flow) - vy) * Math.min(1, dt * 2.4);
      me.x += vx * dt;
      me.y = Math.min(20, me.y + vy * dt);
      if (me.x < LEFT || me.x > RIGHT) {
        me.x = Math.max(LEFT, Math.min(RIGHT, me.x));
        vx *= -0.3;
      }
      for (const r of river.rocks) if (Math.hypot(r.x - me.x, r.y - me.y) < r.r + RAFT.r) bump(r);
      for (const f of river.frogs)
        if (!f.on && Math.hypot(f.x - me.x, f.y - me.y) < 46) {
          f.on = true;
          cue('pick');
          shout(say(`frog${riders() % 3}`), { x: f.x, y: f.y - 30 }, '#1e6b3a');
        }
    },
    draw(g, rect) {
      const t = isCalm() ? 0 : now;
      g.fillStyle = '#6f8f4c';
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
      const from = Math.floor(rect.y / 40) * 40;
      // 물: 흐르는 결과 물거품
      g.fillStyle = '#7a6a45';
      g.fillRect(BANK - 12, rect.y, WIDE - (BANK - 12) * 2, rect.h);
      g.fillStyle = '#5f9aa6';
      g.fillRect(BANK, rect.y, WIDE - BANK * 2, rect.h);
      g.strokeStyle = 'rgba(255,255,255,0.32)';
      g.lineWidth = 2;
      for (let y = from - 40; y < rect.y + rect.h + 80; y += 40)
        for (let i = 0; i < 4; i++) {
          const n = Math.abs(Math.sin(y * 12.9 + i * 78.2)) * 280;
          const flow = (t * 0.06) % 40;
          g.beginPath();
          g.moveTo(BANK + 12 + n, y + flow);
          g.quadraticCurveTo(BANK + 16 + n, y + flow + 9, BANK + 11 + n, y + flow + 18);
          g.stroke();
        }
      for (const s of river.swirls) drawSwirl(g, s, t);
      drawBanks(g, rect, from, t);
      for (const f of river.frogs) if (!f.on) drawLily(g, f, t);
      const rest = river.rocks.filter((r) => r.y > rect.y - 40 && r.y < rect.y + rect.h + 40);
      for (const r of rest) drawRock(g, r, t);
      drawGate(g, t);
      drawRaft(g, t);
      if (!isCalm()) drawRain(g, rect, t);
    },
    inspect: () => ({ bumps, rocks: river.rocks, gaps: river.gaps, gapY: RAFT.gapY, vx }),
  };

  function drawRaft(g: Ctx, t: number) {
    const hit = now - shake < 300 ? Math.sin(now / 22) * 0.12 : 0;
    g.save();
    g.translate(me.x, me.y);
    g.rotate(vx / 700 + hit + Math.sin(t / 420) * 0.03);
    // 뒤로 흐르는 물살
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.lineWidth = 3;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 20, 18);
      g.quadraticCurveTo(side * 26, 32, side * (30 + Math.sin(t / 130) * 3), 50);
      g.stroke();
    }
    for (let i = -2; i <= 2; i++) {
      g.fillStyle = i % 2 ? '#a9753d' : '#bb8748';
      g.beginPath();
      g.roundRect(i * 9 - 5, -26 + Math.abs(i) * 2, 10, 54 - Math.abs(i) * 4, 5);
      g.fill();
    }
    g.fillStyle = '#e8d3a0';
    g.fillRect(-23, -14, 46, 4);
    g.fillRect(-23, 14, 46, 4);
    person(g, HERO, 0, -10, 1.15, { look: vx / 90, back: !poling });
    // 삿대
    g.strokeStyle = '#7d5a2c';
    g.lineWidth = 3.5;
    g.beginPath();
    const lean = Math.max(-1, Math.min(1, vx / 110));
    g.moveTo(12, -26);
    g.lineTo(poling ? 26 : -lean * 34 + 6, poling ? 44 : 24);
    g.stroke();
    const spots = [
      [-16, 14],
      [16, 12],
      [-18, -6],
      [18, -10],
    ] as const;
    river.frogs
      .filter((f) => f.on)
      .forEach((_, i) => {
        const [x, y] = spots[i % spots.length]!;
        write(g, '🐸', x, y - Math.abs(Math.sin(t / 240 + i)) * 4, 17);
      });
    g.restore();
    if (poling) write(g, say('pole'), me.x, me.y + 56, 13, '#ffffff');
  }
}

function drawSwirl(g: Ctx, s: Swirl, t: number) {
  const dir = Math.sign(s.push);
  g.fillStyle = 'rgba(210,240,244,0.24)';
  g.fillRect(BANK, s.y - s.h / 2, WIDE - BANK * 2, s.h);
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 3.5;
  g.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const x = ((i * 64 + dir * t * 0.05) % 320) + (dir < 0 ? 320 : 0);
    const at = BANK + (x % 312);
    const y = s.y - 20 + (i % 3) * 20;
    g.beginPath();
    g.moveTo(at - dir * 8, y - 7);
    g.lineTo(at, y);
    g.lineTo(at - dir * 8, y + 7);
    g.stroke();
  }
}

function drawRock(g: Ctx, { x, y, r }: Rock, t: number) {
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath();
  g.ellipse(x, y + r * 0.45, r + 5 + Math.sin(t / 300 + x) * 1.5, r * 0.75, 0, 0, 7);
  g.fill();
  g.fillStyle = '#6d6a66';
  g.beginPath();
  g.ellipse(x, y, r, r * 0.88, 0, 0, 7);
  g.fill();
  g.fillStyle = '#8e8a83';
  g.beginPath();
  g.ellipse(x - r * 0.15, y - r * 0.28, r * 0.72, r * 0.5, -0.2, 0, 7);
  g.fill();
  g.fillStyle = '#7f9a58';
  g.beginPath();
  g.ellipse(x + r * 0.2, y - r * 0.5, r * 0.34, r * 0.17, 0.2, 0, 7);
  g.fill();
}

function drawLily(g: Ctx, f: Point, t: number) {
  const bob = Math.sin(t / 500 + f.y) * 2;
  g.fillStyle = '#3f7f45';
  g.beginPath();
  g.moveTo(f.x, f.y + bob);
  g.arc(f.x, f.y + bob, 21, 0.25, Math.PI * 2 - 0.25);
  g.fill();
  write(g, '🐸', f.x, f.y - 7 + bob - Math.abs(Math.sin(t / 330)) * 5, 24);
}

function drawBanks(
  g: Ctx,
  rect: { x: number; y: number; w: number; h: number },
  from: number,
  t: number,
) {
  for (let y = from - 40; y < rect.y + rect.h + 120; y += 40)
    for (let i = 0; i < Math.ceil(Math.max(1, -rect.x / 46)) + 1; i++)
      for (const side of [-1, 1]) {
        const n = Math.sin(y * 7.3 + i * 31.7 + side * 11);
        const x = side < 0 ? 12 - i * 46 + n * 10 : WIDE - 12 + i * 46 + n * 10;
        if (i === 0 && n > 0.1) {
          // 물가의 부들
          g.strokeStyle = '#4c7a38';
          g.lineWidth = 2.5;
          for (const d of [-6, 0, 6]) {
            g.beginPath();
            g.moveTo(x + d, y);
            g.lineTo(x + d * 1.6 + Math.sin(t / 600 + y) * 2, y - 24);
            g.stroke();
          }
          g.fillStyle = '#7a4f2a';
          g.fillRect(x - 2, y - 32, 5, 12);
        } else if (i > 0 && n > -0.5) {
          g.fillStyle = '#5a4128';
          g.fillRect(x - 3, y - 12, 6, 14);
          g.fillStyle = n > 0.3 ? '#4e7d3a' : '#3f6e36';
          g.beginPath();
          g.arc(x, y - 26, 20 + n * 5, 0, 7);
          g.fill();
        }
      }
}

/** 물길 끝: 연못으로 드는 버들 문 */
function drawGate(g: Ctx, t: number) {
  g.fillStyle = '#4e7d3a';
  for (const side of [-1, 1]) {
    const x = side < 0 ? BANK - 8 : WIDE - BANK + 8;
    g.fillStyle = '#6a4a2c';
    g.fillRect(x - 6, END - 60, 12, 70);
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = i % 2 ? '#7fae4e' : '#5f9440';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x - side * i * 11, END - 74 + i * 2);
      g.quadraticCurveTo(
        x - side * i * 13,
        END - 40,
        x - side * i * 12 + Math.sin(t / 500 + i) * 5,
        END - 14,
      );
      g.stroke();
    }
  }
}

function drawRain(g: Ctx, rect: { x: number; y: number; w: number; h: number }, t: number) {
  g.strokeStyle = 'rgba(235,246,250,0.38)';
  g.lineWidth = 1.5;
  g.beginPath();
  for (let i = 0; i < 46; i++) {
    const x = rect.x + ((i * 97.3 + 40) % rect.w);
    const y = rect.y + ((i * 61.7 + t * (0.42 + (i % 5) * 0.03)) % rect.h);
    g.moveTo(x, y);
    g.lineTo(x - 3, y + 13);
  }
  g.stroke();
}
