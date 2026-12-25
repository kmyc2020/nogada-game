/** 큰장 골목의 그림(M9-30f). 누르는 곳은 grand.tsx가 같은 좌표에 올린다 */
import { guestsOf, merchantOf, touches } from '../../core/trade';
import type { GameData } from '../../data';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';

export const W = 360;
export const H = 300;
/** 자리의 가운데와 크기 */
export const stallBox = (i: number, cols: number) => ({
  x: 47 + (i % cols) * 89,
  y: i < cols ? 74 : 234,
  w: 84,
  h: 116,
});

const CLOTHES = ['#c98a3a', '#5f8f7a', '#a3567a', '#6a7fb0', '#8a7a3a', '#b5533c', '#4f8a5a'];
const HATS = ['none', 'straw', 'scarf', 'none', 'gat'] as const;
const pic = (g: Ctx, emoji: string, x: number, y: number, size: number) => {
  g.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emoji, x, y);
};

export function drawGrandStreet(
  g: Ctx,
  data: GameData,
  stalls: readonly (string | null)[],
  stars: number,
  now: number,
): void {
  const { cols } = data.trade.grand;
  g.fillStyle = '#e4cf9f';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#d5bb84';
  g.fillRect(0, 136, W, 38);
  g.fillStyle = 'rgba(120,90,40,0.18)';
  for (let i = 0; i < 26; i++) g.fillRect((i * 61) % W, 138 + ((i * 17) % 34), 7, 3);

  // 별이 오를수록 골목 위에 등이 늘어난다
  g.strokeStyle = '#7a5a36';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, 8);
  g.quadraticCurveTo(W / 2, 22, W, 8);
  g.stroke();
  for (let i = 0; i < 4 + stars * 4; i++) {
    const k = (i + 0.5) / (4 + stars * 4);
    const y = 8 + 28 * k * (1 - k) + 6 + Math.sin(now / 500 + i) * 1;
    g.fillStyle = i % 2 ? '#e8574a' : '#f2b441';
    g.beginPath();
    g.ellipse(k * W, y, 5, 6.5, 0, 0, 7);
    g.fill();
  }

  const people: { y: number; draw(): void }[] = [];
  stalls.forEach((id, i) => {
    const b = stallBox(i, cols);
    const m = merchantOf(data, id);
    const top = b.y - 38;
    if (!m) {
      g.strokeStyle = 'rgba(110,80,40,0.55)';
      g.setLineDash([6, 5]);
      g.lineWidth = 2;
      g.strokeRect(b.x - 34, b.y - 24, 68, 66);
      g.setLineDash([]);
      g.fillStyle = 'rgba(110,80,40,0.7)';
      g.font = '800 24px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('+', b.x, b.y + 8);
      return;
    }
    const cloth = m.look.shirt;
    // 기둥, 뒤쪽 그늘, 줄무늬 차양
    g.fillStyle = 'rgba(70,45,20,0.25)';
    g.fillRect(b.x - 33, top + 12, 66, 52);
    g.fillStyle = '#7a5a36';
    g.fillRect(b.x - 36, top + 6, 4, 76);
    g.fillRect(b.x + 32, top + 6, 4, 76);
    g.save();
    g.translate(b.x, top + 47 + Math.sin(now / 420 + i * 1.3) * 0.8);
    drawFigure(g, m.look, { look: Math.sin(now / 1300 + i) * 0.7 });
    g.restore();
    for (let k = 0; k < 6; k++) {
      g.fillStyle = k % 2 ? '#fff6e3' : cloth;
      g.beginPath();
      g.rect(b.x - 39 + k * 13, top, 13, 12);
      g.arc(b.x - 32.5 + k * 13, top + 12, 6.5, 0, Math.PI);
      g.fill();
    }
    g.fillStyle = '#a9794a';
    g.fillRect(b.x - 37, b.y + 21, 74, 18);
    g.fillStyle = '#c49660';
    g.fillRect(b.x - 37, b.y + 21, 74, 4);
    for (const k of [-1, 0, 1]) pic(g, m.emoji, b.x + k * 21, b.y + 19, 17);
  });

  // 골목을 오가는 손님
  const n = Math.min(18, Math.round(guestsOf(data, stalls) / 11));
  for (let i = 0; i < n; i++) {
    const speed = 11 + ((i * 7) % 9);
    const way = i % 2 ? 1 : -1;
    const span = W + 60;
    const x = ((((i * 97 + (way * now * speed) / 1000) % span) + span) % span) - 30;
    const y = 143 + ((i * 11) % 24);
    people.push({
      y,
      draw() {
        g.save();
        g.translate(x, y);
        g.scale(0.72, 0.72);
        shadow(g, 0, 14, 10);
        drawFigure(
          g,
          { shirt: CLOTHES[i % CLOTHES.length]!, hat: HATS[i % HATS.length]! },
          { look: way, step: now ? Math.sin(now / 130 + i) * 0.8 : 0 },
        );
        g.restore();
      },
    });
  }
  for (const p of people.sort((a, b) => a.y - b.y)) p.draw();

  // 맞닿은 사이: 어울리면 하트, 나쁘면 성
  for (const { at, good } of touches(data, stalls)) {
    const [a, b] = [stallBox(at[0], cols), stallBox(at[1], cols)];
    const beat = 1 + Math.sin(now / 300) * 0.08;
    const [x, y] = [(a.x + b.x) / 2, a.y === b.y ? a.y + 2 : 154];
    g.fillStyle = 'rgba(255,253,246,0.9)';
    g.beginPath();
    g.arc(x, y, 12, 0, 7);
    g.fill();
    pic(g, good ? '💗' : '💢', x, y + 1, 16 * beat);
  }
}
