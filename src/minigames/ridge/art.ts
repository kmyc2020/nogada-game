/** 눈보라 능선의 그림: 벼랑 위의 눈밭, 놈들이 박혀 도는 눈덩이, 세 덩이 눈거인 */
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc, textAt } from '../duel/draw';
import { drawPine } from '../sled/art';
import type { Stamps } from '../horde/art';
import { blowing, GATE_HALF, GUST, KINDS, ROOMS, type Foe, type Kind, type Ridge } from './ball';
import { ACT, BACK_MS, PIECES, type Giant, type PieceId } from './giant';

const TAU = Math.PI * 2;
const INK = '#2b3350';
const SHADE = 'rgba(70,105,160,0.3)';
const speck = (a: number, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU);
  g.fill();
};
const DEEP = 130;
/** 땅의 모양 */
function outline(g: Ctx, s: Ridge, grow = 0) {
  const { w, h, round } = ROOMS[s.room];
  g.beginPath();
  if (round) g.arc(w / 2, h / 2, w / 2 + grow, 0, TAU);
  else {
    // 옆이 들쭉날쭉한 등성이
    g.moveTo(-grow, -60);
    for (let y = 0; y <= h; y += 60) g.lineTo(-grow - speck(y, 1) * 9, y);
    g.lineTo(-grow, h + 60);
    g.lineTo(w + grow, h + 60);
    for (let y = h; y >= 0; y -= 60) g.lineTo(w + grow + speck(y, 2) * 9, y);
    g.lineTo(w + grow, -60);
    g.closePath();
  }
}
/** 아래의 구름 바다. 화면 좌표 */
export function drawSky(g: Ctx, w: number, h: number, now: number, at: Point) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#6f8fbb');
  sky.addColorStop(1, '#a9c0dc');
  g.fillStyle = sky;
  g.fillRect(-30, -30, w + 60, h + 60);
  for (let i = 0; i < 14; i++) {
    const span = w + 260;
    const x = (((i * 173 - at.x * 0.25 + now * 0.008) % span) + span) % span;
    const y = (((i * 97 - at.y * 0.25) % (h + 120)) + h + 120) % (h + 120);
    oval(g, x - 130, y - 60, 70 + (i % 4) * 22, 16 + (i % 3) * 7, 'rgba(255,255,255,0.3)');
  }
}
export function drawGround(g: Ctx, s: Ridge, trail: readonly (Point & { r: number })[]) {
  const { w, h, round } = ROOMS[s.room];
  // 벼랑의 옆면
  g.save();
  g.translate(0, DEEP);
  outline(g, s, -6);
  g.fillStyle = '#5b76a3';
  g.fill();
  g.translate(0, -DEEP * 0.45);
  outline(g, s, -2);
  g.fillStyle = '#7d99c4';
  g.fill();
  g.restore();
  outline(g, s);
  g.fillStyle = '#eef5fc';
  g.fill();
  g.save();
  outline(g, s);
  g.clip();
  // 구르고 지나간 자리
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = '#d9e7f6';
  for (let i = 1; i < trail.length; i++) {
    const [a, b] = [trail[i - 1]!, trail[i]!];
    if (Math.hypot(a.x - b.x, a.y - b.y) > 60) continue;
    g.lineWidth = b.r * 1.1;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const [x, y] = [speck(i, 3) * w, speck(i, 4) * h];
    oval(g, x, y, 12 + speck(i, 5) * 20, 4, i % 2 ? '#ffffff' : 'rgba(170,198,230,0.4)');
  }
  // 벼랑 끝: 붉은 말뚝으로 어디까지인지 보인다
  g.restore();
  outline(g, s, -5);
  g.strokeStyle = 'rgba(120,155,205,0.75)';
  g.lineWidth = 7;
  g.stroke();
  const stake = (x: number, y: number) => {
    g.fillStyle = '#c0392b';
    g.fillRect(x - 2.5, y - 17, 5, 18);
    g.fillStyle = '#ffffff';
    g.fillRect(x - 2.5, y - 12, 5, 4);
  };
  if (round)
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      stake(w / 2 + Math.cos(a) * (w / 2 - 6), h / 2 + Math.sin(a) * (w / 2 - 6));
    }
  else for (let y = 20; y < h; y += 88) (stake(5, y), stake(w - 5, y));
}
/** 위의 울타리: 뚫어야 할 크기의 둥근 자국이 있다 */
export function drawGate(g: Ctx, s: Ridge, now: number) {
  const { w, h, gate, round } = ROOMS[s.room];
  if (round) return;
  // 뒤쪽의 바위 턱
  for (let x = -10; x <= w + 10; x += 46)
    oval(g, x, h + 26, 40, 26, x % 92 ? '#93a9cb' : '#a7bbd8');
  for (let x = -10; x <= w + 10; x += 46)
    if (Math.abs(x - w / 2) > GATE_HALF - 6)
      oval(g, x, -22, 38, 34, x % 92 ? '#93a9cb' : '#a7bbd8');
  const ready = s.r >= gate;
  if (s.over) return;
  const c = { x: w / 2, y: -26 };
  g.fillStyle = '#8a5a34';
  g.strokeStyle = '#4e301a';
  g.lineWidth = 3;
  for (let i = -5; i <= 5; i++) {
    g.beginPath();
    g.roundRect(c.x + i * 16 - 8, c.y - 48 - (i % 2 ? 5 : 0), 16, 80, 6);
    g.fill();
    g.stroke();
  }
  g.fillStyle = '#6d4425';
  g.fillRect(c.x - 88, c.y - 26, 176, 8);
  g.fillRect(c.x - 88, c.y + 8, 176, 8);
  // 이만한 덩이면 뚫린다
  const beat = ready ? 1 + Math.sin(now / 110) * 0.05 : 1;
  g.setLineDash([9, 7]);
  g.strokeStyle = ready ? '#ffd43b' : '#ffffff';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(c.x, c.y - 4, gate * beat, 0, TAU);
  g.stroke();
  g.setLineDash([]);
}

function drawPiece(
  g: Ctx,
  id: PieceId,
  turn: number,
  o: { dizzy?: boolean; look?: number; now: number },
) {
  const { r } = PIECES[id];
  g.save();
  g.rotate(turn);
  disc(g, 0, 0, r + 2.5, INK);
  disc(g, 0, 0, r, '#ffffff');
  oval(g, r * 0.12, r * 0.42, r * 0.72, r * 0.42, 'rgba(160,190,228,0.45)');
  const look = (o.look ?? 0) * r * 0.12;
  if (id === 'head') {
    // 숯 눈, 고드름 눈썹, 당근 코
    for (const q of [-1, 1]) {
      if (o.dizzy) {
        g.strokeStyle = INK;
        g.lineWidth = 2.4;
        g.beginPath();
        for (let i = 0; i <= 14; i++) {
          const a = i * 0.75 + o.now / 200;
          g.lineTo(q * r * 0.36 + Math.cos(a) * i * 0.42, -r * 0.12 + Math.sin(a) * i * 0.42);
        }
        g.stroke();
      } else {
        disc(g, q * r * 0.36 + look, -r * 0.12, r * 0.15, INK);
        disc(g, q * r * 0.36 + look + 1.5, -r * 0.17, r * 0.05, '#ffffff');
      }
      g.strokeStyle = INK;
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(q * r * 0.58, -r * 0.46);
      g.lineTo(q * r * 0.2, -r * (o.dizzy ? 0.48 : 0.34));
      g.stroke();
    }
    g.fillStyle = '#f0852d';
    g.beginPath();
    g.moveTo(look - 5, r * 0.06);
    g.lineTo(look + 5, r * 0.06);
    g.lineTo(look * 2, r * 0.42);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(
      0,
      r * (o.dizzy ? 0.72 : 0.78),
      r * 0.2,
      o.dizzy ? 0 : Math.PI * 1.1,
      o.dizzy ? TAU : TAU * 0.95,
    );
    g.stroke();
    // 솥뚜껑 모자
    oval(g, 0, -r * 0.78, r * 0.72, r * 0.2, INK);
    oval(g, 0, -r * 0.82, r * 0.64, r * 0.15, '#6b7280');
    disc(g, 0, -r * 0.98, r * 0.12, '#4b5563');
  } else if (id === 'chest') {
    for (const y of [-0.42, 0, 0.42]) disc(g, look, r * y, r * 0.11, INK);
    g.strokeStyle = '#d9480f';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-r * 0.7, -r * 0.62);
    g.quadraticCurveTo(0, -r * 0.4, r * 0.7, -r * 0.62);
    g.stroke();
  } else
    for (const q of [-1, 1]) {
      oval(g, q * r * 0.42, r * 0.72, r * 0.34, r * 0.24, INK);
      oval(g, q * r * 0.42, r * 0.7, r * 0.28, r * 0.18, '#8a5a34');
    }
  g.restore();
}
/** 서 있는 거인의 덩이들의 높이. 아래부터 쌓는다 */
export function stackOf(on: readonly PieceId[]): { id: PieceId; up: number; high: number }[] {
  let up = 0;
  return [...on].reverse().map((id) => {
    const { r } = PIECES[id];
    const at = up + r * 0.85;
    up += r * 1.45;
    return { id, up: at, high: up };
  });
}
export function drawGiant(g: Ctx, s: Ridge, b: Giant, now: number) {
  if (b.on.length === 0) return;
  const base = PIECES[b.on.at(-1)!].r;
  const dizzy = b.act === 'dizzy';
  const run = b.on.length === 1;
  oval(g, b.x, b.y + base * 0.55, base * 1.15, base * 0.5, SHADE);
  g.save();
  g.translate(b.x, b.y + base * 0.5);
  if (dizzy) g.rotate(Math.sin(now / 90) * 0.09);
  if (run) g.translate(0, -Math.abs(Math.sin(now / 70)) * 9);
  // 맞으면 납작해졌다 돌아온다
  const hit = Math.max(0, 1 - (s.t - b.hurtAt) / 260);
  g.scale(1 + hit * 0.2, 1 - hit * 0.22);
  const look = Math.cos(b.dir);
  const wound =
    b.act === 'throw' || b.act === 'sweep' ? Math.max(0, 1 - (b.until - s.t) / ACT[b.act]) : 0;
  for (const { id, up } of stackOf(b.on)) {
    if (id === 'chest' || (id === 'legs' && !b.on.includes('chest') && !run)) {
      // 나뭇가지 팔
      g.strokeStyle = '#6d4425';
      g.lineWidth = 7;
      g.lineCap = 'round';
      const r = PIECES[id].r;
      for (const q of [-1, 1]) {
        const lift =
          b.act === 'throw' && q === (look < 0 ? -1 : 1)
            ? -0.5 - wound * 0.9
            : b.act === 'sweep'
              ? 0.3 - wound * 0.6
              : Math.sin(now / 300 + q) * 0.14;
        const [x, y] = [q * (r + Math.cos(lift) * 36), -up + Math.sin(lift) * 40];
        g.beginPath();
        g.moveTo(q * r * 0.85, -up);
        g.lineTo(x, y);
        g.lineTo(x + q * 10, y - 9);
        g.moveTo(x, y);
        g.lineTo(x + q * 12, y + 4);
        g.stroke();
        if (b.act === 'throw' && q === (look < 0 ? -1 : 1)) {
          disc(g, x, y - 12, ACT.ball * wound + 3, INK);
          disc(g, x, y - 12, ACT.ball * wound + 1, '#ffffff');
        }
      }
    }
    g.save();
    g.translate(0, -up);
    drawPiece(g, id, 0, { dizzy, look, now });
    g.restore();
  }
  g.restore();
}
/** 거인이 하려는 짓의 자리 */
export function drawGiantWarn(g: Ctx, s: Ridge, b: Giant) {
  if (b.act !== 'throw' && b.act !== 'sweep') return;
  const q = Math.max(0, 1 - Math.max(0, b.until - s.t) / ACT[b.act]);
  g.save();
  g.fillStyle = 'rgba(230,60,60,0.22)';
  g.strokeStyle = '#e03131';
  g.lineWidth = 3;
  g.translate(b.x, b.y);
  if (b.act === 'sweep') {
    disc(g, 0, 0, ACT.reach, 'rgba(230,60,60,0.2)');
    disc(g, 0, 0, ACT.reach * q, 'rgba(230,60,60,0.28)');
    g.beginPath();
    g.arc(0, 0, ACT.reach, 0, TAU);
    g.stroke();
  } else {
    g.rotate(Math.atan2(b.aim.y - b.y, b.aim.x - b.x));
    g.fillRect(40, -ACT.ball, 420, ACT.ball * 2);
    g.fillStyle = 'rgba(230,60,60,0.3)';
    g.fillRect(40, -ACT.ball, 420 * q, ACT.ball * 2);
  }
  g.restore();
}
export function drawLoose(g: Ctx, s: Ridge, b: Giant, now: number) {
  for (const p of b.loose) {
    const { r } = PIECES[p.id];
    oval(g, p.x, p.y + r * 0.6, r, r * 0.42, SHADE);
    const hop = Math.max(0, 1 - (s.t - p.since) / 420) * 40;
    // 도로 얹히기까지 남은 시간
    const left = Math.max(0, (p.backAt - s.t) / BACK_MS);
    if (b.on.length) {
      g.strokeStyle = left < 0.3 ? '#e03131' : '#f59f00';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(p.x, p.y, r + 9, -Math.PI / 2, -Math.PI / 2 + left * TAU);
      g.stroke();
    }
    g.save();
    g.translate(p.x, p.y - hop);
    drawPiece(g, p.id, p.turn, { dizzy: true, now });
    g.restore();
  }
  for (const p of b.shots) {
    oval(g, p.x, p.y + 12, ACT.ball, 6, SHADE);
    disc(g, p.x, p.y - 6, ACT.ball + 2, INK);
    disc(g, p.x, p.y - 6, ACT.ball, '#ffffff');
  }
}

const SCALE: Readonly<Record<Exclude<Kind, 'pine'>, number>> = { wrig: 1, belly: 1.15, thud: 1.4 };
export function drawFoe(g: Ctx, st: Stamps, s: Ridge, f: Foe, now: number) {
  const { size, need } = KINDS[f.kind];
  const big = s.r < need;
  if (f.kind === 'pine') {
    drawPine(g, f.x, f.y, 1.1);
    if (big) ring(g, f.x, f.y + 2, size + 4);
    return;
  }
  const born = Math.min(1, (s.t - f.bornAt) / 350);
  const fly =
    f.kind === 'thud' && f.mode === 'go' ? Math.sin(((f.until - s.t) / 260) * Math.PI) * 70 : 0;
  const squat = f.mode === 'wind' ? 1 + Math.sin(now / 40) * 0.06 : 1;
  oval(g, f.x, f.y + 9, size, size * 0.45, SHADE);
  if (big) ring(g, f.x, f.y + 5, size + 6);
  g.save();
  g.translate(f.x, f.y - Math.max(0, fly) + (1 - born) * 14);
  const k = SCALE[f.kind] * (0.4 + born * 0.6);
  g.scale(k * squat, k / squat);
  const scared = f.mode === 'idle' && !big && Math.hypot(f.x - s.x, f.y - s.y) < s.r + 95;
  if (scared) g.translate(0, -Math.abs(Math.sin(now / 60 + f.id)) * 5);
  st.draw(
    g,
    f.kind,
    f.dir,
    (Math.floor((now + f.id * 77) / (scared ? 80 : 200)) % 2) as 0 | 1,
    false,
  );
  g.restore();
}
/** 나보다 크다: 붉은 테 */
function ring(g: Ctx, x: number, y: number, r: number) {
  g.strokeStyle = '#e03131';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(x, y, r, r * 0.55, 0, 0, TAU);
  g.stroke();
}
export function drawFoeWarn(g: Ctx, s: Ridge, f: Foe) {
  if (f.mode !== 'wind') return;
  if (f.kind === 'belly') {
    const q = Math.max(0, 1 - (f.until - s.t) / 900);
    g.save();
    g.translate(f.x, f.y);
    g.rotate(f.dir);
    g.fillStyle = 'rgba(230,60,60,0.2)';
    g.fillRect(0, -14, 323, 28);
    g.fillStyle = 'rgba(230,60,60,0.28)';
    g.fillRect(0, -14, 323 * q, 28);
    g.restore();
  } else {
    const q = Math.max(0, 1 - (f.until - s.t) / 1000);
    disc(g, f.aim.x, f.aim.y, 58, 'rgba(230,60,60,0.2)');
    disc(g, f.aim.x, f.aim.y, 58 * q, 'rgba(230,60,60,0.3)');
  }
}

/** 카메라가 내려다보는 기울기 */
const [TC, TS] = [Math.cos(0.9), Math.sin(0.9)];
export interface BallPose {
  now: number;
  /** 덩이 위에서 구르는 쪽 -1~1 */
  look: number;
  running: boolean;
  scare: boolean;
  /** 떨어지는 중 0~1 */
  drop?: number;
  dizzy?: boolean;
}
export function drawBall(g: Ctx, st: Stamps, s: Ridge, o: BallPose) {
  const { r } = s;
  g.save();
  g.translate(s.x, s.y);
  if (o.drop) {
    g.translate(0, o.drop * o.drop * 240);
    g.scale(1 - o.drop * 0.6, 1 - o.drop * 0.6);
    g.globalAlpha = Math.max(0, 1 - o.drop);
  } else oval(g, r * 0.12, r * 0.5, r * 1.08, r * 0.6, SHADE);
  g.translate(0, -r * 0.45);
  const items = s.stuck
    .map((k) => {
      const [x, y, z] = k.n;
      return { k, x, y: y * TC - z * TS, deep: y * TS + z * TC };
    })
    .sort((a, b) => a.deep - b.deep);
  const put = ({ k, x, y, deep }: (typeof items)[number]) => {
    const tall = k.what === 'head' || k.what === 'chest' || k.what === 'legs';
    // 옆에 붙은 것은 서 있고 앞에 온 것은 납작해 보인다
    const out = r + (tall ? k.size * 0.25 : k.size * 0.35);
    g.save();
    g.translate(x * out, y * out);
    g.rotate(Math.atan2(y, x) + Math.PI / 2);
    g.scale(1, 1 - Math.max(0, deep) * 0.35);
    if (tall) drawPiece(g, k.what as PieceId, 0, { dizzy: true, now: o.now });
    else if (k.what === 'pine') {
      g.scale(0.7, 0.7);
      drawPine(g, 0, 14, 1);
    } else {
      const kind = k.what as Exclude<Kind, 'pine'>;
      g.rotate(Math.sin(o.now / 70 + k.size + x * 9) * 0.24);
      g.scale(SCALE[kind] * 0.95, SCALE[kind] * 0.95);
      st.draw(g, kind, Math.PI / 2, (Math.floor(o.now / 90 + x * 7) & 1) as 0 | 1, false);
    }
    g.restore();
  };
  for (const i of items) if (i.deep < 0) put(i);
  disc(g, 0, 0, r + 2.5, '#8fb0dc');
  const snow = g.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.05);
  snow.addColorStop(0, '#ffffff');
  snow.addColorStop(0.65, '#eaf2fb');
  snow.addColorStop(1, '#b4cdea');
  g.fillStyle = snow;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  for (const i of items) if (i.deep >= 0) put(i);
  // 위에 올라탄 나
  g.translate(0, -r * TS - 13);
  g.scale(1.15, 1.15);
  const step = o.running ? Math.sin(o.now / 55) : 0;
  g.rotate(-o.look * 0.16 + (o.running ? 0 : Math.sin(o.now / 170) * 0.1));
  drawFigure(g, HERO, { look: o.look, step, blink: o.dizzy ?? false });
  g.strokeStyle = '#2f6f8f';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  const arm = o.scare ? -18 : -3 + Math.sin(o.now / 90) * 5;
  for (const q of [-1, 1]) {
    g.moveTo(q * 8, -3);
    g.lineTo(q * 18, arm * (q > 0 ? 1 : 0.7));
  }
  g.stroke();
  g.restore();
}
/** 눈발. 화면 좌표. 바람이 오기 전에 눕는다 */
export function drawFlakes(g: Ctx, s: Ridge, w: number, h: number, now: number, calm: boolean) {
  const since = s.t - s.gust.at;
  const lean = s.room === 0 || since < 0 ? 0 : Math.min(1, since / GUST.warn);
  const hard = blowing(s) ? 1 : 0;
  const speed = calm ? 0.03 : 0.045 + lean * 0.12 + hard * 0.5;
  const [cx, cy] = [Math.cos(s.gust.dir) * lean, 1 - lean + Math.sin(s.gust.dir) * lean];
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.lineCap = 'round';
  g.lineWidth = 2.6;
  const n = hard ? 90 : 46;
  const [W, H] = [w + 60, h + 60];
  for (let i = 0; i < n; i++) {
    const v = speed * (0.7 + (i % 5) * 0.15);
    const x = ((((i * 211 + now * cx * v) % W) + W) % W) - 30;
    const y = ((((i * 137 + now * cy * v) % H) + H) % H) - 30;
    const long = 1 + lean * 12 + hard * 26;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - cx * long, y - cy * long - 0.1);
    g.stroke();
  }
}
/** 바람이 불어올 쪽을 화면에 크게 */
export function drawWindSign(g: Ctx, s: Ridge, w: number, y: number, label: string, now: number) {
  g.save();
  g.translate(w / 2, y);
  const tall = Math.abs(Math.sin(s.gust.dir)) > 0.5;
  textAt(g, label, 0, -24, 17, '#1c5d99');
  if (tall) g.translate(0, 28);
  g.translate(
    Math.cos(s.gust.dir) * Math.sin(now / 90) * 6,
    Math.sin(s.gust.dir) * Math.sin(now / 90) * 6,
  );
  g.rotate(s.gust.dir);
  g.fillStyle = '#1c7ed6';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.beginPath();
  for (const [x, v] of [
    [-34, -7],
    [8, -7],
    [8, -18],
    [36, 0],
    [8, 18],
    [8, 7],
    [-34, 7],
  ] as const)
    g.lineTo(x, v);
  g.closePath();
  g.stroke();
  g.fill();
  g.restore();
}
/** 위의 크기 막대: 지금과 다음에 필요한 크기 */
export function drawSize(g: Ctx, w: number, r: number, need: number, label: string, hot: boolean) {
  const [x, y, wide] = [w / 2 - 105, 58, 210];
  g.fillStyle = 'rgba(255,255,255,0.88)';
  g.beginPath();
  g.roundRect(x - 8, y - 26, wide + 16, 48, 14);
  g.fill();
  textAt(g, label, w / 2, y - 12, 14, hot ? '#b45309' : '#3b2a1e');
  g.fillStyle = '#c3d3e8';
  g.beginPath();
  g.roundRect(x, y + 1, wide, 12, 6);
  g.fill();
  const q = Math.min(1, Math.max(0, (r - 20) / Math.max(1, need - 20)));
  g.fillStyle = hot ? '#f59f00' : '#339af0';
  g.beginPath();
  g.roundRect(x, y + 1, Math.max(12, wide * q), 12, 6);
  g.fill();
}
/** 끝 장면: 거꾸로 쌓인 거인과 그 머리 위의 나 */
export function drawMixed(g: Ctx, at: Point, q: number, now: number) {
  const on: PieceId[] = ['chest', 'legs', 'head'];
  g.save();
  g.translate(at.x, at.y + 20);
  oval(g, 0, 6, 52, 22, SHADE);
  let top = 0;
  stackOf(on).forEach(({ id, up, high }, i) => {
    const mine = Math.min(1, Math.max(0, q * 3 - i));
    if (mine <= 0) return;
    top = high;
    g.save();
    g.translate(Math.sin(now / 300 + i) * 3, -up - (1 - mine) * 150);
    drawPiece(g, id, 0, { dizzy: false, look: Math.sin(now / 500), now });
    g.restore();
  });
  const drop = Math.max(0, 1 - Math.max(0, q * 3 - 3) * 2);
  g.translate(Math.sin(now / 300 + 2) * 3, -top - 12 - drop * 130);
  g.scale(1.2, 1.2);
  drawFigure(g, HERO, { look: Math.sin(now / 700) });
  g.restore();
}
