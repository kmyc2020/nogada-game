/** 하늘 나루(M8-11b): 구름섬·무지개다리와 다섯 단계의 그림. 상태를 바꾸지 않는다 */
import { shadow, type Ctx } from '../gfx/figure';
import type { Rect } from './art';
import type { WorkArt } from './works';

const BOW = ['#ff8787', '#ffb26b', '#ffe066', '#8ce99a', '#74c0fc', '#b197fc'];

const dot = (g: Ctx, color: string, x: number, y: number, rx: number, ry = rx) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, 7);
  g.fill();
};
const slab = (g: Ctx, color: string, x: number, y: number, w: number, h: number, r = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
/** 자리마다 늘 같은 0~1 */
const wobble = (n: number) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;

export function drawSky(g: Ctx, a: Rect) {
  const sky = g.createLinearGradient(0, a.y, 0, a.y + a.h);
  sky.addColorStop(0, '#8ecbf0');
  sky.addColorStop(0.5, '#b9e1f8');
  sky.addColorStop(1, '#f6dff0');
  g.fillStyle = sky;
  g.fillRect(a.x, a.y, a.w, a.h);
  // 바다가 끝나는 곳에 깔린 구름
  for (let x = a.x; x < a.x + a.w + 30; x += 34) {
    const r = 20 + wobble(x) * 16;
    dot(g, 'rgba(255,255,255,0.55)', x, a.y + 14, r + 10, r);
    dot(g, 'rgba(255,255,255,0.8)', x + 12, a.y + 4, r, r * 0.6);
  }
  for (let i = 0; i < 16; i++) {
    const x = a.x + wobble(i + 1) * a.w;
    const y = a.y + 90 + wobble(i + 40) * (a.h - 120);
    dot(g, 'rgba(255,255,255,0.4)', x, y, 46, 9);
    dot(g, 'rgba(255,255,255,0.4)', x + 16, y - 7, 22, 10);
  }
}

/** 이어진 구름들을 한 덩이로: 그늘을 먼저 다 깔고 그 위에 흰 구름을 얹는다 */
export function drawClouds(g: Ctx, list: readonly Rect[]) {
  const puffs = (dy: number, color: string, grow: number) => {
    for (const a of list) {
      const inset = 10 - grow;
      const put = (x: number, y: number) =>
        dot(g, color, x, y + dy, 17 + wobble(x + y * 3) * 9 + grow);
      const nx = Math.max(2, Math.round(a.w / 26));
      const ny = Math.max(2, Math.round(a.h / 26));
      for (let i = 0; i <= nx; i++) {
        const x = a.x + inset + ((a.w - inset * 2) * i) / nx;
        put(x, a.y + inset);
        put(x, a.y + a.h - inset);
      }
      for (let i = 1; i < ny; i++) {
        const y = a.y + inset + ((a.h - inset * 2) * i) / ny;
        put(a.x + inset, y);
        put(a.x + a.w - inset, y);
      }
      slab(g, color, a.x, a.y + dy, a.w, a.h, 14);
    }
  };
  puffs(20, 'rgba(112,140,196,0.35)', 0);
  puffs(9, '#d3e0f5', 0);
  puffs(0, '#ffffff', 0);
  for (const a of list) {
    slab(g, '#f3f8ff', a.x + 6, a.y + 6, a.w - 12, a.h - 12, 18);
    g.strokeStyle = 'rgba(170,196,232,0.55)';
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < (a.w * a.h) / 2600; i++) {
      const x = a.x + 20 + wobble(i + a.x) * (a.w - 50);
      const y = a.y + 18 + wobble(i * 7 + a.y) * (a.h - 32);
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 6, y - 6, x + 12, y);
    }
    g.stroke();
  }
}

/** 세로로 놓인 무지개다리 */
export function drawRainbow(g: Ctx, a: Rect) {
  const w = a.w / BOW.length;
  slab(g, 'rgba(60,80,140,0.22)', a.x + 5, a.y, a.w + 4, a.h, 4);
  BOW.forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect(a.x + i * w, a.y, w + 0.5, a.h);
  });
  g.fillStyle = 'rgba(255,255,255,0.28)';
  for (let y = a.y + 6; y < a.y + a.h; y += 16) g.fillRect(a.x, y, a.w, 3);
  for (const x of [a.x - 4, a.x + a.w]) slab(g, '#fffdf4', x, a.y, 4, a.h, 2);
  for (let y = a.y + 14; y < a.y + a.h; y += 44)
    for (const x of [a.x - 2, a.x + a.w + 2]) dot(g, '#ffd43b', x, y, 4.5);
}

export function drawSkyWork(g: Ctx, w: WorkArt, now: number) {
  const { x, y, h } = w;
  const width = w.w;
  const cx = x + width / 2;
  const bottom = y + h;
  switch (w.kind) {
    case 'skygate': {
      BOW.forEach((c, i) => {
        g.strokeStyle = c;
        g.lineWidth = 5;
        g.beginPath();
        g.arc(cx, y + 48, 48 - i * 4.6, Math.PI, 0);
        g.stroke();
      });
      for (const px of [x + 2, x + width - 26]) {
        slab(g, '#fff7e0', px, y + 44, 24, h - 46, 4);
        slab(g, '#e8c36a', px - 3, y + 40, 30, 7, 3);
        dot(g, '#ffffff', px + 4, bottom - 2, 13, 8);
        dot(g, '#ffffff', px + 20, bottom - 2, 13, 8);
      }
      break;
    }
    case 'airship': {
      const by = Math.sin(now / 1100) * 5;
      dot(g, 'rgba(90,120,180,0.25)', cx, bottom + 14, width * 0.4, 9);
      g.save();
      g.translate(cx, y + by);
      // 주머니
      const bag = g.createLinearGradient(0, 0, 0, h * 0.55);
      bag.addColorStop(0, '#ffd8a8');
      bag.addColorStop(1, '#e8590c');
      g.fillStyle = bag;
      g.beginPath();
      g.ellipse(0, h * 0.28, width * 0.48, h * 0.28, 0, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.lineWidth = 2;
      for (const k of [0.16, 0.34]) {
        g.beginPath();
        g.ellipse(0, h * 0.28, width * k, h * 0.28, 0, 0, 7);
        g.stroke();
      }
      g.strokeStyle = '#7a5836';
      g.beginPath();
      for (const k of [-0.32, -0.12, 0.12, 0.32]) {
        g.moveTo(width * k, h * 0.48);
        g.lineTo(width * k * 0.9, h * 0.74);
      }
      g.stroke();
      // 배
      g.fillStyle = '#9a6b3f';
      g.beginPath();
      g.moveTo(-width * 0.42, h * 0.7);
      g.lineTo(width * 0.46, h * 0.7);
      g.quadraticCurveTo(width * 0.34, h * 0.96, width * 0.16, h * 0.96);
      g.lineTo(-width * 0.2, h * 0.96);
      g.quadraticCurveTo(-width * 0.36, h * 0.94, -width * 0.42, h * 0.7);
      g.fill();
      slab(g, '#c8935a', -width * 0.44, h * 0.68, width * 0.92, 6, 3);
      for (const k of [-0.2, 0, 0.2]) dot(g, '#ffe9a8', width * k, h * 0.82, 5);
      // 꼬리 날개
      g.fillStyle = '#4f8fc0';
      const f = Math.sin(now / 260) * 5;
      g.beginPath();
      g.moveTo(-width * 0.44, h * 0.2);
      g.lineTo(-width * 0.58, h * 0.08 + f);
      g.lineTo(-width * 0.58, h * 0.44 + f);
      g.lineTo(-width * 0.44, h * 0.36);
      g.fill();
      g.restore();
      break;
    }
    case 'nest': {
      shadow(g, cx, bottom, width * 0.45);
      const cy = y + h * 0.62;
      dot(g, '#8a6238', cx, cy + 6, width * 0.5, h * 0.36);
      dot(g, '#5b3f24', cx, cy - 8, width * 0.4, h * 0.2);
      for (const [dx, c] of [
        [-24, '#ffd8e8'],
        [2, '#c3f0ff'],
        [27, '#e5dbff'],
      ] as const) {
        dot(g, c, cx + dx, cy - 18 + Math.sin(now / 700 + dx) * 1.5, 12, 16);
        dot(g, 'rgba(255,255,255,0.8)', cx + dx - 4, cy - 25, 3, 5);
      }
      g.lineWidth = 3;
      g.lineCap = 'round';
      for (let i = 0; i < 34; i++) {
        const t = (i / 33) * Math.PI;
        const px = cx + Math.cos(t) * width * 0.47;
        const py = cy + 2 + Math.sin(t) * h * 0.27;
        g.strokeStyle = i % 3 ? '#a67a48' : '#d1a56c';
        g.beginPath();
        g.moveTo(px - 11, py + wobble(i) * 12 - 6);
        g.lineTo(px + 11, py + wobble(i + 50) * 12 - 6);
        g.stroke();
      }
      // 바람개비 깃발
      g.fillStyle = '#7a5836';
      g.fillRect(x + width - 10, y - 8, 3, h * 0.6);
      g.fillStyle = '#f06595';
      const f = Math.sin(now / 280) * 4;
      g.beginPath();
      g.moveTo(x + width - 7, y - 8);
      g.lineTo(x + width + 18, y - 1 + f);
      g.lineTo(x + width - 7, y + 8);
      g.fill();
      break;
    }
    case 'cloudfarm': {
      for (let row = 0; row < 2; row++)
        for (let col = 0; col < 5; col++) {
          const pw = width / 5;
          const px = x + col * pw + 3;
          const py = y + row * (h / 2) + 4;
          slab(g, '#c9d8ef', px, py + 5, pw - 6, h / 2 - 10, 12);
          slab(g, '#a98a6b', px + 3, py + 3, pw - 12, h / 2 - 13, 10);
          const color = ['#ff6b6b', '#ffd43b', '#69db7c', '#9775fa', '#ffa94d'][col]!;
          for (let k = 0; k < 3; k++) {
            const sx = px + 10 + k * ((pw - 26) / 2);
            const sway = Math.sin(now / 800 + sx) * 2;
            const base = py + h / 2 - 16;
            g.strokeStyle = '#40a05a';
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(sx, base);
            g.quadraticCurveTo(sx, base - 12, sx + sway, base - 20);
            g.stroke();
            dot(g, '#69c779', sx - 4, base - 9, 5, 3);
            dot(g, '#69c779', sx + 4, base - 12, 5, 3);
            dot(g, color, sx + sway, base - 23, 5.5);
          }
        }
      break;
    }
    case 'skymarket': {
      const n = 3;
      const tw = width / n;
      for (let i = 0; i < n; i++) {
        const px = x + i * tw + 5;
        const py = y + (i === 1 ? 6 : 26);
        const c = ['#e64980', '#7048e8', '#1c7ed6'][i]!;
        dot(g, 'rgba(110,130,190,0.3)', px + tw / 2 - 5, bottom, tw / 2, 8);
        g.fillStyle = '#8a6238';
        for (const lx of [px + 4, px + tw - 18]) g.fillRect(lx, py + 24, 4, bottom - py - 24);
        slab(g, '#fff3d6', px, bottom - 32, tw - 10, 30, 4);
        slab(g, '#d9a75f', px - 2, bottom - 36, tw - 6, 7, 3);
        for (let k = 0; k < 4; k++)
          dot(
            g,
            ['#ffd43b', '#74c0fc', '#ff8787', '#8ce99a'][(k + i) % 4]!,
            px + 11 + k * ((tw - 32) / 3),
            bottom - 41,
            7,
          );
        // 두 겹 차양
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(px - 6, py + 34);
        g.quadraticCurveTo(px + tw / 2 - 5, py + 6, px + tw / 2 - 5, py - 8);
        g.quadraticCurveTo(px + tw / 2 - 5, py + 6, px + tw - 4, py + 34);
        g.fill();
        for (let k = 0; k < 6; k++)
          dot(g, k % 2 ? '#fff' : c, px + 1 + (k * (tw - 12)) / 5, py + 34, 8, 6);
        dot(g, '#ffe066', px + tw / 2 - 5, py - 10, 5);
      }
      // 줄에 매단 등불
      for (let i = 0; i <= 8; i++) {
        const lx = x + (width * i) / 8;
        const ly = y - 14 + Math.sin((i / 8) * Math.PI) * 16 + Math.sin(now / 700 + i) * 1.5;
        dot(g, 'rgba(255,212,59,0.3)', lx, ly, 11);
        dot(g, i % 2 ? '#ff922b' : '#ffd43b', lx, ly, 5, 6.5);
      }
      break;
    }
  }
}
