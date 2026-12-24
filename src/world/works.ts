/** 설비와 마을 사업 그림 (M6-01·M6-02): 터 → 공사장 → 완공. 상태를 바꾸지 않는다 */
import type { RegionMap } from '../data';
import { shadow, type Ctx } from '../gfx/figure';
import { emoji, shade } from './art';
import { drawSkyWork } from './skyIsle';

export type WorkArt = RegionMap['works'][number];
/** none = 아직, building = 공사 중, done = 다 됨, rest = 쉬는 설비, party = 잔치가 한창 */
export type WorkLook = 'none' | 'building' | 'done' | 'rest' | 'party';

const poly = (g: Ctx, color: string, ...pts: [number, number][]) => {
  g.fillStyle = color;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.fill();
};
const rect = (g: Ctx, color: string, x: number, y: number, w: number, h: number, r = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};

/** 비계와 자재 더미: 공사 중이면 어디나 같은 모습 */
export function drawScaffold(
  g: Ctx,
  w: { x: number; y: number; w: number; h: number },
  now: number,
) {
  const { x, y, h } = w;
  g.strokeStyle = '#8d6b45';
  g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i <= 4; i++) {
    const px = x + (w.w * i) / 4;
    g.moveTo(px, y);
    g.lineTo(px, y + h);
  }
  for (let i = 0; i < 3; i++) {
    const py = y + (h * (i + 0.4)) / 3;
    g.moveTo(x - 4, py);
    g.lineTo(x + w.w + 4, py);
  }
  g.stroke();
  g.strokeStyle = 'rgba(141,107,69,0.7)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x + w.w / 2, y);
  g.lineTo(x + w.w, y + h);
  g.stroke();
  // 망치질
  g.save();
  g.translate(x + w.w / 2, y + h - 8);
  g.rotate(-0.4 + Math.abs(Math.sin(now / 160)) * 0.7);
  emoji(g, '🔨', 0, 0, 17);
  g.restore();
  emoji(g, '🧱', x + 8, y + h - 4, 13);
  emoji(g, '🪵', x + w.w - 9, y + h - 4, 14);
}

export function drawWork(g: Ctx, w: WorkArt, look: WorkLook, now: number): void {
  const { x, y, h } = w;
  const width = w.w;
  const cx = x + width / 2;
  const bottom = y + h;
  const asset = ['ship', 'cart', 'greenhouse', 'racks'].includes(w.kind);
  if (asset && look === 'none') return;
  if (look === 'building' && w.kind !== 'pier' && w.kind !== 'lanterns') {
    drawScaffold(g, w, now);
    return;
  }
  const ready = look !== 'none' && look !== 'building';
  if (ready) drawSkyWork(g, w, now);
  switch (w.kind) {
    case 'ship': {
      const by = bottom - 16 + Math.sin(now / 900) * 2.5;
      g.save();
      g.translate(cx, by);
      g.rotate(Math.sin(now / 1300) * 0.02);
      g.fillStyle = '#7a4a2c';
      g.beginPath();
      g.moveTo(-60, -16);
      g.lineTo(60, -16);
      g.quadraticCurveTo(48, 16, 30, 16);
      g.lineTo(-34, 16);
      g.quadraticCurveTo(-52, 14, -60, -16);
      g.fill();
      rect(g, '#b57c4a', -61, -20, 122, 7, 2);
      rect(g, '#e9d9b4', 14, -38, 30, 19, 3);
      rect(g, '#5a7f95', 20, -33, 8, 7);
      rect(g, '#5a7f95', 31, -33, 8, 7);
      rect(g, '#6d5135', -12, -76, 4, 58);
      if (look === 'rest') rect(g, '#efe4cc', -34, -72, 48, 7, 3);
      else {
        g.fillStyle = '#f4ead2';
        g.beginPath();
        g.moveTo(-7, -75);
        g.quadraticCurveTo(34, -54, -7, -26);
        g.fill();
        g.strokeStyle = '#c94f4f';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(-6, -58);
        g.quadraticCurveTo(12, -54, 15, -50);
        g.stroke();
      }
      emoji(g, '🐟', -32, -23, 13);
      emoji(g, '🐟', -44, -22, 12);
      g.restore();
      return;
    }
    case 'cart': {
      g.strokeStyle = '#6d5b46';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, bottom);
      g.lineTo(x + width, bottom);
      g.stroke();
      const run = look === 'rest' ? 0.5 : 0.5 + Math.sin(now / 2600) * 0.32;
      const px = x + 20 + run * (width - 40);
      poly(
        g,
        '#5a5f68',
        [px - 18, bottom - 24],
        [px + 18, bottom - 24],
        [px + 13, bottom - 7],
        [px - 13, bottom - 7],
      );
      emoji(g, '🪨', px - 6, bottom - 26, 13);
      emoji(g, '💎', px + 8, bottom - 27, 10);
      g.fillStyle = '#2f333a';
      for (const dx of [-8, 8]) {
        g.beginPath();
        g.arc(px + dx, bottom - 5, 4.5, 0, 7);
        g.fill();
      }
      return;
    }
    case 'greenhouse': {
      shadow(g, cx, bottom, width * 0.5);
      g.fillStyle = 'rgba(214,240,238,0.88)';
      g.beginPath();
      g.moveTo(x, bottom);
      g.lineTo(x, y + 16);
      g.quadraticCurveTo(cx, y - 14, x + width, y + 16);
      g.lineTo(x + width, bottom);
      g.fill();
      for (let i = 0; i < 5; i++)
        emoji(
          g,
          look === 'rest' ? '🪴' : i % 2 ? '🍅' : '🥬',
          x + 11 + (i * (width - 22)) / 4,
          bottom - 8,
          12,
        );
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i <= 4; i++) {
        const px = x + (width * i) / 4;
        g.moveTo(px, bottom);
        g.lineTo(px, y + 14 - Math.sin((i / 4) * Math.PI) * 13);
      }
      g.moveTo(x, y + 16);
      g.quadraticCurveTo(cx, y - 14, x + width, y + 16);
      g.stroke();
      rect(g, '#8d6b45', x - 1, bottom - 3, width + 2, 4);
      return;
    }
    case 'racks':
      for (const row of [0, 1]) {
        const ry = y + row * 18;
        g.strokeStyle = '#8d6b45';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x + row * 8, ry + 26);
        g.lineTo(x + row * 8 + 5, ry);
        g.lineTo(x + width - 14 + row * 8, ry);
        g.lineTo(x + width - 9 + row * 8, ry + 26);
        g.stroke();
        for (let i = 0; i < 5; i++) {
          g.save();
          g.translate(x + 17 + row * 8 + i * ((width - 38) / 4), ry + 2);
          g.rotate(Math.PI / 2 + Math.sin(now / 700 + i + row) * 0.1);
          if (look !== 'rest') emoji(g, '🐟', 9, 0, 14);
          g.restore();
        }
      }
      return;
    case 'pier': {
      if (!ready) {
        // 낡은 부두: 빠진 널과 삐걱대는 말뚝
        g.fillStyle = '#3f86a8';
        for (const [dx, dy] of [
          [10, 60],
          [26, 98],
          [8, 124],
        ] as const)
          g.fillRect(x + dx, y + dy, 15, 8);
        if (look === 'building') {
          emoji(g, '🚧', x + 10, y + 40, 18);
          emoji(g, '🚧', x + width - 10, y + 40, 18);
          emoji(g, '🔨', cx, y + 78 + Math.abs(Math.sin(now / 160)) * 6, 17);
        }
        return;
      }
      rect(g, '#8f8a7e', x, y, width, h + 6, 3);
      rect(g, '#c9c3b4', x + 5, y, width - 10, h, 2);
      g.strokeStyle = '#a8a294';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let i = 0; i < h / 15; i++) {
        const py = y + i * 15;
        g.moveTo(x + 5, py);
        g.lineTo(x + width - 5, py);
        g.moveTo(cx + (i % 2 ? 8 : -8), py);
        g.lineTo(cx + (i % 2 ? 8 : -8), py + 15);
      }
      g.stroke();
      for (let py = y + 12; py < bottom; py += 38)
        for (const px of [x + 1, x + width - 1]) {
          rect(g, '#7d7869', px - 3, py - 15, 6, 17, 2);
          rect(g, '#ffd98a', px - 3.5, py - 21, 7, 7, 2);
        }
      return;
    }
    case 'roof': {
      if (!ready) return;
      g.fillStyle = '#7a5a3a';
      for (let i = 0; i <= 4; i++) g.fillRect(x + 8 + (i * (width - 21)) / 4, y + 22, 5, h - 20);
      g.fillStyle = '#7e3a34';
      g.beginPath();
      g.moveTo(x - 12, y + 30);
      g.quadraticCurveTo(cx, y + 20, x + width + 12, y + 30);
      g.lineTo(x + width - 22, y - 6);
      g.lineTo(x + 22, y - 6);
      g.fill();
      g.strokeStyle = '#a35249';
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 1; i < 16; i++) {
        const t = i / 16;
        g.moveTo(x + 22 + (width - 44) * t, y - 5);
        g.lineTo(x - 12 + (width + 24) * t, y + 26);
      }
      g.stroke();
      rect(g, '#b9645a', x + 18, y - 10, width - 36, 7, 3);
      for (let i = 0; i < 5; i++) emoji(g, '🏮', x + 34 + (i * (width - 68)) / 4, y + 36, 13);
      return;
    }
    case 'icehouse': {
      if (!ready) return sign(g, cx, bottom, '🧊');
      shadow(g, cx, bottom, width * 0.5);
      g.fillStyle = '#9fb3bd';
      g.beginPath();
      g.ellipse(cx, bottom, width / 2, h - 6, 0, Math.PI, 0);
      g.fill();
      g.strokeStyle = '#c9d8de';
      g.lineWidth = 2;
      g.beginPath();
      for (const k of [0.75, 0.5]) {
        g.moveTo(cx - (width / 2) * k, bottom - (1 - k) * 8);
        g.ellipse(cx, bottom, (width / 2) * k, (h - 6) * k, 0, Math.PI, 0);
      }
      g.stroke();
      rect(g, '#4a5a66', cx - 10, bottom - 25, 20, 25, 9);
      emoji(g, '🧊', cx, bottom - 9, 14);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 3; i++) {
        const t = (now / 2600 + i / 3) % 1;
        g.beginPath();
        g.arc(cx + Math.sin(t * 5 + i) * 7, bottom - 28 - t * 24, 3 + t * 4, 0, 7);
        g.fill();
      }
      return;
    }
    case 'beacon': {
      poly(
        g,
        '#7f7a6e',
        [x - 8, bottom],
        [x + 4, bottom - 20],
        [x + width - 6, bottom - 22],
        [x + width + 8, bottom],
      );
      if (!ready) return sign(g, cx, bottom - 18, '🗼');
      poly(
        g,
        '#f4efe4',
        [cx - 15, bottom - 16],
        [cx - 10, y + 24],
        [cx + 10, y + 24],
        [cx + 15, bottom - 16],
      );
      for (const k of [0.25, 0.65]) {
        const by = y + 24 + (h - 40) * k;
        poly(
          g,
          '#c94f4f',
          [cx - 11.5 - k * 3, by],
          [cx + 11.5 + k * 3, by],
          [cx + 12.5 + k * 3, by + 12],
          [cx - 12.5 - k * 3, by + 12],
        );
      }
      rect(g, '#4a4640', cx - 13, y + 20, 26, 5, 2);
      rect(g, '#ffe28a', cx - 8, y + 7, 16, 14, 2);
      poly(g, '#c94f4f', [cx - 13, y + 8], [cx, y - 6], [cx + 13, y + 8]);
      // 천천히 도는 불빛
      const a = now / 1500;
      g.save();
      g.globalAlpha = 0.28;
      poly(
        g,
        '#fff1a8',
        [cx, y + 14],
        [cx + Math.cos(a) * 120, y + 14 + Math.sin(a) * 34 - 9],
        [cx + Math.cos(a) * 120, y + 14 + Math.sin(a) * 34 + 9],
      );
      g.restore();
      return;
    }
    case 'lanterns': {
      if (!ready) return;
      const colors = ['#e4574f', '#f0a63c', '#5aa469', '#4f8fc0', '#c86fb0'];
      const rows = look === 'party' ? 3 : 1;
      for (let r = 0; r < rows; r++) {
        const ry = y - 14 + r * 66;
        g.strokeStyle = '#6d5b46';
        g.lineWidth = 1.5;
        g.beginPath();
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          const py = ry + Math.sin(t * Math.PI * 4) ** 2 * 13;
          if (i) g.lineTo(x + t * width, py);
          else g.moveTo(x, py);
        }
        g.stroke();
        for (let i = 0; i < 12; i++) {
          const t = (i + 0.5) / 12;
          const py = ry + Math.sin(t * Math.PI * 4) ** 2 * 13 + 7;
          const px = x + t * width + Math.sin(now / 700 + i) * 1.5;
          const c = colors[(i + r) % colors.length]!;
          rect(g, c, px - 5, py - 5, 10, 11, 4);
          rect(g, shade(c, 45), px - 2, py - 3, 4, 7, 2);
        }
      }
      if (look === 'party')
        for (let i = 0; i < 26; i++) {
          const t = (now / 3200 + i * 0.137) % 1;
          g.fillStyle = colors[i % colors.length]!;
          g.fillRect(
            x + ((i * 97) % width) + Math.sin(t * 9 + i) * 10,
            y - 40 + t * (h + 40),
            4,
            4,
          );
        }
      return;
    }
  }
}

/** 아직 아무것도 없는 터에 꽂힌 팻말 */
function sign(g: Ctx, x: number, bottom: number, mark: string) {
  shadow(g, x, bottom, 12);
  rect(g, '#7a5a3a', x - 2, bottom - 24, 4, 24);
  rect(g, '#caa36b', x - 14, bottom - 40, 28, 20, 3);
  emoji(g, mark, x, bottom - 30, 14, 0.75);
}

/** 큰장 터: 울타리 친 빈터 → 공사장 → 3층 큰장 */
export function drawGrand(
  g: Ctx,
  w: { x: number; y: number; w: number; h: number },
  look: WorkLook,
  now: number,
): void {
  const { x, y, h } = w;
  const width = w.w;
  const cx = x + width / 2;
  const bottom = y + h;
  if (look === 'none' || look === 'building') {
    rect(g, '#cbb58a', x, bottom - 40, width, 40, 5);
    g.strokeStyle = '#8d6b45';
    g.lineWidth = 3;
    g.beginPath();
    for (let px = x; px <= x + width; px += 18) {
      g.moveTo(px, bottom - 50);
      g.lineTo(px, bottom - 34);
    }
    g.moveTo(x, bottom - 44);
    g.lineTo(x + width, bottom - 44);
    g.stroke();
    if (look === 'building')
      drawScaffold(g, { x: x + 20, y: y + 10, w: width - 40, h: h - 14 }, now);
    else sign(g, cx, bottom - 8, '🏯');
    return;
  }
  g.fillStyle = 'rgba(70, 50, 30, 0.2)';
  g.beginPath();
  g.ellipse(cx, bottom, width * 0.5, 9, 0, 0, Math.PI * 2);
  g.fill();
  const tier = (inset: number, top: number, high: number, body: number) => {
    const l = x + inset;
    const r = x + width - inset;
    rect(g, '#f0e2c2', l + 8, top + high - 4, r - l - 16, body + 4);
    g.fillStyle = '#8d3f35';
    for (let px = l + 8; px <= r - 12; px += (r - l - 20) / 6)
      g.fillRect(px, top + high - 4, 4, body + 4);
    g.fillStyle = '#2f5f5a';
    g.beginPath();
    g.moveTo(l - 8, top + high + 3);
    g.quadraticCurveTo(cx, top + high - 7, r + 8, top + high + 3);
    g.lineTo(r - 14, top);
    g.lineTo(l + 14, top);
    g.fill();
    rect(g, '#e8b84a', l + 12, top - 3, r - l - 24, 5, 2);
  };
  tier(0, y + 56, 22, bottom - y - 78);
  tier(26, y + 26, 18, 16);
  tier(52, y, 16, 12);
  rect(g, '#6d4f31', cx - 15, bottom - 28, 30, 28, 3);
  rect(g, '#ffdf9a', cx - 12, bottom - 25, 24, 25, 2);
  rect(g, '#7a2f2a', cx - 26, y + 82, 52, 14, 3);
  g.fillStyle = '#ffe9b0';
  g.font = '700 10px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('큰 장', cx, y + 89.5);
  for (const dx of [-0.4, -0.24, 0.24, 0.4])
    emoji(g, '🏮', cx + dx * width, bottom - 22 + Math.sin(now / 600 + dx * 9) * 1.2, 13);
}

/** 장터의 꺼지지 않는 모닥불(M8-06b). 비가 와도 타고, 밤에는 둘레를 넓게 밝힌다 */
export function drawBonfire(g: Ctx, x: number, y: number, now: number, lit: boolean): void {
  const beat = 1 + Math.sin(now / 140) * 0.05;
  const glow = g.createRadialGradient(x, y - 8, 6, x, y - 8, (lit ? 120 : 62) * beat);
  glow.addColorStop(0, `rgba(255,170,60,${lit ? 0.55 : 0.3})`);
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = glow;
  g.fillRect(x - 130, y - 138, 260, 260);
  shadow(g, x, y + 8, 30);
  // 둘러놓은 돌
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.fillStyle = i % 2 ? '#8d8580' : '#a39b95';
    g.beginPath();
    g.ellipse(x + Math.cos(a) * 25, y + 4 + Math.sin(a) * 11, 6.5, 5, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#2b211d';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  for (const [a, b] of [
    [-15, 13],
    [15, -13],
    [-3, 4],
  ] as const) {
    g.moveTo(x + a, y + 6);
    g.lineTo(x + b, y - 5);
  }
  g.stroke();
  for (const [wide, tall, color] of [
    [17, 46, '#e8590c'],
    [11.5, 33, '#ff922b'],
    [6.5, 20, '#ffe066'],
  ] as const) {
    g.fillStyle = color;
    for (let i = -1; i <= 1; i++) {
      const h = tall * (i ? 0.66 : 1) + Math.sin(now / 95 + i * 2.1 + wide) * 4;
      const fx = x + i * wide * 0.72;
      const tip = fx + Math.sin(now / 170 + i) * 4;
      g.beginPath();
      g.moveTo(fx - wide * 0.6, y - 1);
      g.quadraticCurveTo(fx - wide * 0.7, y - h * 0.5, tip, y - h);
      g.quadraticCurveTo(fx + wide * 0.7, y - h * 0.5, fx + wide * 0.6, y - 1);
      g.fill();
    }
  }
  for (let i = 0; i < 4; i++) {
    const t = (now / 1500 + i / 4) % 1;
    g.fillStyle = `rgba(255,212,59,${0.9 * (1 - t)})`;
    g.fillRect(x + Math.sin(i * 5 + t * 5) * 13, y - 24 - t * 46, 2.5, 2.5);
  }
}

/** 안개 걷힌 고갯길의 돌등과 은빛 거미줄(M8-06b) */
export function drawLamps(g: Ctx, x: number, y: number, now: number, lit: boolean): void {
  const glow = g.createRadialGradient(x, y - 40, 3, x, y - 40, lit ? 90 : 34);
  glow.addColorStop(0, `rgba(255,224,140,${lit ? 0.6 : 0.35})`);
  glow.addColorStop(1, 'rgba(255,224,140,0)');
  g.fillStyle = glow;
  g.fillRect(x - 92, y - 132, 184, 184);
  shadow(g, x, y + 2, 17);
  const block = (w: number, h: number, bottom: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x - w / 2, y - bottom - h, w, h, 2);
    g.fill();
  };
  block(30, 8, 0, '#8d8a83');
  block(12, 22, 8, '#a8a49b');
  block(28, 5, 30, '#8d8a83');
  block(22, 17, 35, '#a8a49b');
  const beat = Math.sin(now / 260) * 0.12;
  block(12, 12, 37, `rgba(255,212,90,${0.85 + beat})`);
  g.fillStyle = '#76736c';
  g.beginPath();
  g.moveTo(x - 23, y - 51);
  g.lineTo(x, y - 65);
  g.lineTo(x + 23, y - 51);
  g.closePath();
  g.fill();
  // 처마 끝에 걸린 은빛 거미줄
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 1.1;
  g.beginPath();
  for (const k of [0, 0.5, 1]) {
    g.moveTo(x - 20, y - 50);
    g.lineTo(x - 20 + 8 * k, y - 32 - 4 * k);
  }
  for (const k of [0.45, 0.85]) {
    g.moveTo(x - 20, y - 50 + 18 * k);
    g.lineTo(x - 20 + 8 * k, y - 50 + 14 * k);
  }
  g.stroke();
}

/** 전설 장부의 비석(M8-06e): 거북 받침 위의 검은 돌에 금 글씨가 반짝인다 */
export function drawStele(g: Ctx, x: number, y: number, now: number): void {
  shadow(g, x, y + 2, 20);
  g.fillStyle = '#7d8590';
  g.beginPath();
  g.ellipse(x, y - 4, 19, 8, 0, 0, Math.PI * 2);
  g.ellipse(x - 20, y - 6, 5, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2b3240';
  g.strokeStyle = '#e0a526';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x - 12, y - 58, 24, 50, [10, 10, 2, 2]);
  g.fill();
  g.stroke();
  g.fillStyle = '#ffd43b';
  g.font = '700 11px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ['전', '설'].forEach((c, i) => g.fillText(c, x, y - 43 + i * 14));
  const k = (now / 1600) % 1;
  g.globalAlpha = Math.sin(k * Math.PI);
  g.fillStyle = '#fff3bf';
  g.beginPath();
  g.arc(x - 8 + k * 16, y - 54 + k * 30, 2.4, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
}

/** 솔재 굴 앞의 번개 등불(M8-06b): 유리 단지 안에서 번개가 튄다 */
export function drawBeacon(g: Ctx, x: number, y: number, now: number, lit: boolean): void {
  const flick = 0.8 + Math.sin(now / 90) * 0.12 + Math.sin(now / 37) * 0.08;
  const glow = g.createRadialGradient(x, y - 48, 3, x, y - 48, lit ? 120 : 46);
  glow.addColorStop(0, `rgba(255,236,153,${(lit ? 0.7 : 0.45) * flick})`);
  glow.addColorStop(1, 'rgba(255,236,153,0)');
  g.fillStyle = glow;
  g.fillRect(x - 122, y - 170, 244, 244);
  shadow(g, x, y + 1, 13);
  g.fillStyle = '#5a4632';
  g.fillRect(x - 3, y - 34, 6, 35);
  g.fillStyle = '#7a5f42';
  g.fillRect(x - 9, y - 3, 18, 5);
  g.fillStyle = '#c98a3a';
  g.fillRect(x - 10, y - 37, 20, 5);
  g.fillStyle = 'rgba(214,236,255,0.75)';
  g.strokeStyle = '#4a5a6b';
  g.lineWidth = 1.6;
  g.beginPath();
  g.roundRect(x - 9, y - 60, 18, 23, 6);
  g.fill();
  g.stroke();
  g.strokeStyle = '#f59f00';
  g.lineWidth = 2.4;
  g.lineJoin = 'round';
  g.beginPath();
  const jolt = Math.round(now / 110) % 2 ? 2 : -2;
  g.moveTo(x + jolt, y - 58);
  g.lineTo(x - 4, y - 49);
  g.lineTo(x + 3, y - 48);
  g.lineTo(x - jolt, y - 39);
  g.stroke();
  g.fillStyle = '#c98a3a';
  g.beginPath();
  g.roundRect(x - 7, y - 65, 14, 6, 2);
  g.fill();
}

/** 가게 앞을 지키는 흰 범과 밤 장터의 등(M8-06b). 낮에는 자고 밤에는 눈을 뜬다 */
export function drawGuard(g: Ctx, x: number, y: number, now: number, lit: boolean): void {
  // 등을 건 장대
  g.fillStyle = '#6b4a2f';
  g.fillRect(x + 17, y - 52, 4, 54);
  g.fillRect(x + 4, y - 52, 17, 3);
  const glow = g.createRadialGradient(x + 7, y - 40, 2, x + 7, y - 40, lit ? 84 : 26);
  glow.addColorStop(0, `rgba(255,214,120,${(lit ? 0.6 : 0.35) + Math.sin(now / 240) * 0.05})`);
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  g.fillStyle = glow;
  g.fillRect(x - 80, y - 126, 172, 172);
  g.fillStyle = '#e8590c';
  g.beginPath();
  g.ellipse(x + 7, y - 40, 7, 8.5, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffe8a1';
  g.beginPath();
  g.ellipse(x + 7, y - 40, 3.6, 5.6, 0, 0, Math.PI * 2);
  g.fill();
  shadow(g, x - 6, y + 2, 21);
  const breath = Math.sin(now / 620) * 0.8;
  const blob = (cx: number, cy: number, rx: number, ry: number) => {
    for (const [grow, color] of [
      [1.6, '#2b2342'],
      [0, '#ffffff'],
    ] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(cx, cy, rx + grow, ry + grow, 0, 0, Math.PI * 2);
      g.fill();
    }
  };
  g.strokeStyle = '#2b2342';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x + 10, y - 3);
  g.quadraticCurveTo(x + 22, y + 3, x + 8, y + 3);
  g.stroke();
  blob(x - 2, y - 7, 16, 8 + breath * 0.5);
  g.lineWidth = 2;
  g.beginPath();
  for (const k of [0, 5, 10]) {
    g.moveTo(x - 3 + k, y - 14 - breath * 0.4);
    g.lineTo(x - 1 + k, y - 7);
  }
  g.stroke();
  blob(x - 21, y - 14, 2.6, 2.8);
  blob(x - 10, y - 14, 2.6, 2.8);
  blob(x - 16, y - 7, 8.4, 7);
  for (const side of [-1, 1]) {
    const ex = x - 16 + side * 3.4;
    if (lit) {
      g.fillStyle = '#339af0';
      g.fillRect(ex - 1.3, y - 9, 2.6, 2.8);
    } else {
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(ex - 1.8, y - 7.6);
      g.lineTo(ex + 1.8, y - 7.6);
      g.stroke();
    }
  }
  g.fillStyle = '#e8799a';
  g.fillRect(x - 17, y - 4.8, 2.4, 1.8);
}

/** 부뚜막 곁 짚둥지에서 품는 알(M8-06c). 가끔 흔들린다 */
export function drawEgg(g: Ctx, x: number, y: number, color: string, now: number): void {
  shadow(g, x, y + 2, 11);
  g.fillStyle = '#d9a94e';
  g.beginPath();
  g.ellipse(x, y, 11, 5, 0, 0, Math.PI * 2);
  g.fill();
  const wake = Math.max(0, Math.sin(now / 900));
  g.save();
  g.translate(x, y);
  g.rotate(Math.sin(now / 60) * 0.12 * wake ** 6);
  g.fillStyle = color;
  g.strokeStyle = '#fffdf5';
  g.lineWidth = 1.5;
  g.beginPath();
  g.ellipse(0, -9, 7.5, 10, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (const [dx, dy] of [
    [-3, -13],
    [3, -9],
    [-1, -5],
  ] as const) {
    g.beginPath();
    g.arc(dx, dy, 1.4, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
