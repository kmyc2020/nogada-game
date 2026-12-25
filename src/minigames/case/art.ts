/** 수상한 사건의 현장 그림(M9-40f). 360×400 논리 크기. 돋보기 속에는 같은 그림을 키워 그린다 */
import type { Clue, Mark, SceneKind } from '../../ui/caseText';
import { box, write, type Ctx } from '../fair/frame';

export const SCENE_W = 360;
export const SCENE_H = 400;

const rect = (g: Ctx, x: number, y: number, w: number, h: number, c: string) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
const oval = (g: Ctx, x: number, y: number, a: number, b: number, c: string) => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, a, b, 0, 0, 7);
  g.fill();
};
const poly = (g: Ctx, c: string, ...p: number[]) => {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
  g.closePath();
  g.fill();
};
const line = (g: Ctx, c: string, w: number, ...p: number[]) => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
  g.stroke();
};
/** 풀포기나 잔돌을 흩뿌린다. 늘 같은 자리 */
const scatter = (
  n: number,
  y0: number,
  y1: number,
  put: (x: number, y: number, i: number) => void,
) => {
  for (let i = 0; i < n; i++) put((i * 83.7) % 360, y0 + ((i * 47.3) % (y1 - y0)), i);
};
const grass = (g: Ctx, y0: number, y1: number, c = '#7fa653', n = 40) =>
  scatter(n, y0, y1, (x, y) => {
    line(g, c, 2, x - 4, y - 7, x, y);
    line(g, c, 2, x + 4, y - 8, x, y);
  });

const SCENES: Record<SceneKind, (g: Ctx) => void> = {
  belfry(g) {
    rect(g, 0, 0, 360, 140, '#bfe0ee');
    rect(g, 0, 120, 360, 70, '#5aa3c4');
    scatter(14, 128, 184, (x, y) => line(g, '#a9d9ea', 2, x, y, x + 18, y));
    poly(g, '#8bb36b', 0, 122, 60, 84, 130, 122);
    poly(g, '#7aa65f', 230, 122, 310, 76, 360, 110, 360, 122);
    rect(g, 0, 186, 360, 214, '#d9c08c');
    scatter(36, 194, 396, (x, y) => oval(g, x, y, 5, 2, '#c7ab74'));
    grass(g, 190, 214);
    // 종틀
    oval(g, 200, 300, 116, 34, '#c4a86f');
    rect(g, 100, 96, 16, 200, '#8a5a34');
    rect(g, 254, 96, 16, 200, '#7c4f2c');
    rect(g, 84, 88, 204, 16, '#9a683f');
    poly(g, '#4f6a72', 66, 88, 186, 34, 306, 88);
    poly(g, '#63828b', 80, 80, 186, 40, 292, 80);
    line(g, '#d8c79c', 5, 186, 104, 186, 146);
    line(g, '#d8c79c', 5, 186, 146, 180, 154);
    // 종이 있던 자리
    g.setLineDash([7, 7]);
    g.strokeStyle = 'rgba(80,60,40,0.45)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(152, 240);
    g.quadraticCurveTo(158, 156, 186, 154);
    g.quadraticCurveTo(214, 156, 220, 240);
    g.closePath();
    g.stroke();
    g.setLineDash([]);
    // 통나무 당목
    rect(g, 296, 206, 58, 14, '#a9764a');
    oval(g, 296, 213, 5, 7, '#d8ab78');
  },
  stall(g) {
    rect(g, 0, 0, 360, 400, '#e7cf9f');
    scatter(40, 330, 396, (x, y) => oval(g, x, y, 5, 2, '#d3b67f'));
    rect(g, 0, 60, 360, 150, '#c9a56e');
    for (let x = 0; x < 360; x += 40) rect(g, x, 60, 2, 150, '#b48f58');
    for (let i = 0; i < 6; i++)
      poly(
        g,
        i % 2 ? '#fff4dd' : '#c94f4f',
        i * 60,
        0,
        i * 60 + 60,
        0,
        i * 60 + 60,
        58,
        i * 60 + 30,
        74,
        i * 60,
        58,
      );
    // 걸린 자루와 바구니
    for (const [x, c] of [
      [34, '#a9764a'],
      [326, '#8a9a5a'],
    ] as const) {
      line(g, '#6b4a2e', 2, x, 74, x, 104);
      oval(g, x, 122, 18, 20, c);
    }
    // 상
    rect(g, 14, 220, 332, 22, '#9a683f');
    rect(g, 14, 242, 332, 84, '#7c4f2c');
    // 저울
    rect(g, 104, 262, 140, 62, '#5d6b74');
    rect(g, 104, 262, 140, 8, '#7b8b95');
    poly(g, '#8a99a3', 160, 262, 188, 262, 182, 196, 166, 196);
    oval(g, 174, 218, 24, 24, '#f7efd9');
    line(g, '#33261a', 2, 174, 218, 188, 232);
    line(g, '#b23b2b', 3, 174, 218, 168, 236);
    oval(g, 174, 186, 74, 12, '#b9c4ca');
    oval(g, 174, 183, 64, 8, '#dfe6e9');
    // 저울추
    for (const [x, s] of [
      [264, 0.8],
      [288, 1],
      [316, 1.25],
    ] as const) {
      poly(
        g,
        '#4b4f55',
        x - 9 * s,
        242,
        x + 9 * s,
        242,
        x + 6 * s,
        242 - 18 * s,
        x - 6 * s,
        242 - 18 * s,
      );
      oval(g, x, 242 - 20 * s, 4 * s, 4 * s, '#6b7078');
    }
    oval(g, 60, 232, 34, 12, '#c98a3a');
    for (const x of [44, 58, 74]) oval(g, x, 224, 9, 9, '#d9533b');
  },
  well(g) {
    rect(g, 0, 0, 360, 170, '#2c3a63');
    oval(g, 300, 48, 24, 24, '#ffe9a8');
    oval(g, 291, 43, 20, 20, '#2c3a63');
    scatter(22, 8, 120, (x, y, i) => oval(g, x, y, 1 + (i % 2), 1 + (i % 2), '#e8ecff'));
    poly(g, '#1f2b4c', 0, 170, 0, 120, 70, 92, 150, 140, 220, 110, 360, 150, 360, 170);
    rect(g, 0, 166, 360, 234, '#5f7a5a');
    grass(g, 176, 396, '#4d6849', 56);
    // 덤불
    for (const [x, y, r] of [
      [300, 206, 30],
      [332, 196, 34],
      [348, 222, 28],
    ] as const)
      oval(g, x, y, r, r * 0.8, '#3f5f45');
    // 우물
    oval(g, 180, 322, 104, 30, 'rgba(20,30,30,0.3)');
    rect(g, 104, 236, 152, 80, '#8b8f97');
    oval(g, 180, 316, 76, 20, '#8b8f97');
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 5; i++)
        box(g, 106 + i * 30 + (r % 2 ? 8 : 0), 246 + r * 19, 26, 15, '#a3a7ae', '#7b7f87', 4);
    oval(g, 180, 236, 78, 21, '#b4b8be');
    oval(g, 180, 236, 60, 14, '#1d2430');
    rect(g, 100, 96, 11, 144, '#7a5434');
    rect(g, 249, 96, 11, 144, '#6b4a2e');
    poly(g, '#8a6a3f', 76, 100, 180, 48, 284, 100);
    poly(g, '#a5834f', 92, 93, 180, 54, 268, 93);
    rect(g, 100, 116, 160, 8, '#8a5a34');
    line(g, '#d8c79c', 4, 212, 124, 212, 232);
    poly(g, '#9a683f', 250, 288, 284, 288, 279, 320, 255, 320);
    oval(g, 267, 288, 17, 5, '#5a3a20');
  },
  porch(g) {
    rect(g, 0, 0, 360, 210, '#ead9b4');
    rect(g, 0, 0, 360, 26, '#6b4a2e');
    for (const x of [0, 116, 236, 346]) rect(g, x, 0, 14, 230, '#8a5a34');
    for (const x of [24, 254]) {
      rect(g, x, 40, 82, 150, '#fdf6e3');
      for (let i = 0; i <= 4; i++) line(g, '#a9764a', 2.5, x + i * 20.5, 40, x + i * 20.5, 190);
      for (let i = 0; i <= 6; i++) line(g, '#a9764a', 2.5, x, 40 + i * 25, x + 82, 40 + i * 25);
    }
    write(g, '국밥', 183, 100, 34, '#8a3f2a');
    rect(g, 0, 190, 360, 26, '#b07a4a');
    for (let x = 0; x < 360; x += 45) rect(g, x, 190, 2, 26, '#8f5e35');
    // 마루 밑
    rect(g, 0, 216, 360, 22, '#3a2a1c');
    rect(g, 0, 238, 360, 162, '#d5b883');
    scatter(40, 260, 396, (x, y) => oval(g, x, y, 5, 2, '#c2a26c'));
    // 댓돌과 신발
    box(g, 92, 222, 178, 36, '#a3a7ae', '#7f838b', 8);
    const shoe = (x: number, y: number, c: string, d = 1) => {
      oval(g, x, y, 13, 6, c);
      oval(g, x + 3 * d, y - 2, 7, 3, '#4b3a28');
    };
    shoe(134, 238, '#d8b86a');
    shoe(162, 240, '#c9a553');
    shoe(238, 240, '#d8b86a', -1);
    // 개 밥그릇
    oval(g, 58, 312, 22, 8, '#8f6a45');
  },
  field(g) {
    rect(g, 0, 0, 360, 130, '#cfe8f2');
    oval(g, 64, 44, 34, 13, '#ffffff');
    oval(g, 92, 38, 26, 12, '#ffffff');
    poly(g, '#9cc07a', 0, 130, 90, 84, 210, 130);
    poly(g, '#8ab26a', 170, 130, 280, 74, 360, 112, 360, 130);
    rect(g, 0, 126, 360, 274, '#a87c4d');
    for (let y = 150; y < 400; y += 30) {
      rect(g, 0, y, 360, 10, '#956a3e');
      for (let x = 6; x < 360; x += 17) {
        if (Math.abs(x - 240) < 40 && y > 230) continue;
        const h = y < 260 ? 24 : 12;
        line(g, '#d9b84a', 2, x, y, x + 2, y - h);
        oval(g, x + 3, y - h, 2.4, 5, '#e8cc62');
      }
    }
    // 허수아비
    oval(g, 240, 314, 26, 8, 'rgba(60,40,20,0.35)');
    rect(g, 236, 190, 8, 124, '#7a5434');
    rect(g, 186, 176, 108, 8, '#7a5434');
    line(g, '#7a5434', 5, 222, 312, 238, 262);
    poly(
      g,
      '#5f7fae',
      194,
      166,
      286,
      166,
      292,
      194,
      266,
      194,
      266,
      250,
      214,
      250,
      214,
      194,
      188,
      194,
    );
    oval(g, 240, 144, 21, 22, '#f0dcae');
    oval(g, 233, 141, 2.6, 3.4, '#33261a');
    oval(g, 247, 141, 2.6, 3.4, '#33261a');
    line(g, '#b23b2b', 2.5, 232, 152, 240, 156, 248, 152);
    oval(g, 240, 126, 36, 7, '#c99a3a');
    poly(g, '#d8ab4a', 218, 126, 240, 96, 262, 126);
  },
  hall(g) {
    rect(g, 0, 0, 360, 262, '#efe3c6');
    rect(g, 0, 0, 360, 20, '#7a3f2e');
    rect(g, 0, 250, 360, 12, '#8a5a34');
    rect(g, 0, 262, 360, 138, '#c99a63');
    for (let y = 290; y < 400; y += 28) rect(g, 0, y, 360, 2, '#b1824c');
    // 병풍
    for (let i = 0; i < 3; i++) {
      const x = 8 + i * 26;
      poly(g, i % 2 ? '#dcebe0' : '#cfe2d6', x, 104, x + 26, 112, x + 26, 272, x, 264);
      line(g, '#6a8f7c', 3, x + 6, 200, x + 16, 150, x + 12, 128);
    }
    // 초상화
    rect(g, 116, 44, 126, 170, '#8a5a2b');
    rect(g, 124, 52, 110, 154, '#fbf3dc');
    poly(g, '#6a4f9a', 136, 206, 150, 160, 208, 160, 222, 206);
    oval(g, 179, 120, 26, 31, '#f2cfa4');
    rect(g, 162, 74, 34, 22, '#2b2b2b');
    oval(g, 179, 97, 42, 6, '#2b2b2b');
    for (const x of [169, 189]) oval(g, x, 116, 2.4, 3, '#33261a');
    // 하룻밤 새 난 수염
    poly(g, '#1f1a16', 158, 130, 176, 126, 182, 126, 200, 130, 196, 150, 179, 180, 162, 150);
    line(g, '#1f1a16', 4, 170, 128, 150, 122);
    line(g, '#1f1a16', 4, 188, 128, 208, 122);
    line(g, '#c25b4a', 2.5, 174, 136, 184, 136);
    // 문
    rect(g, 282, 78, 70, 180, '#7c4f2c');
    rect(g, 288, 84, 58, 170, '#a9764a');
    line(g, '#7c4f2c', 3, 317, 84, 317, 254);
    oval(g, 320, 206, 6, 6, '#d8ab4a');
    // 촛대
    rect(g, 258, 214, 6, 44, '#d8ab4a');
    rect(g, 256, 196, 10, 20, '#fff8e8');
  },
};
export const drawScene = (g: Ctx, kind: SceneKind): void => SCENES[kind](g);

const MARKS: Record<Mark, (g: Ctx) => void> = {
  steps(g) {
    for (const [x, y] of [
      [-14, 12],
      [0, -2],
      [12, -18],
    ] as const) {
      oval(g, x, y, 6, 9, 'rgba(110,78,40,0.75)');
      oval(g, x, y + 7, 5, 4.5, '#5a3a1c');
    }
  },
  drag(g) {
    for (const d of [-6, 0, 6])
      line(g, 'rgba(110,78,40,0.8)', 3, -24, 10 + d, -8, 4 + d, 8, 6 + d, 24, -4 + d);
  },
  hand(g) {
    g.fillStyle = HAND.ink;
    g.beginPath();
    g.roundRect(-7, -1, 14, 14, 5);
    g.fill();
    // 짐승 발이 아니라 사람 손으로 보이게 손가락을 길게
    line(g, HAND.ink, 3.6, -5, 0, -8, -11);
    line(g, HAND.ink, 3.6, -1.6, 0, -2.4, -15);
    line(g, HAND.ink, 3.6, 2, 0, 3, -14);
    line(g, HAND.ink, 3.4, 5.4, 1, 8, -9);
    line(g, HAND.ink, 4, 6, 8, 13, 2);
  },
  hair(g) {
    for (let i = 0; i < 9; i++) line(g, '#d9a93a', 2, i * 3 - 12, 8, i * 4 - 16, -9 + (i % 3) * 4);
  },
  plank(g) {
    for (const [x, y] of [
      [-22, 10],
      [4, -4],
      [30, -18],
    ] as const) {
      g.save();
      g.translate(x, y);
      g.rotate(-0.5);
      rect(g, -13, -5, 26, 10, 'rgba(70,44,20,0.75)');
      g.restore();
    }
  },
  scrape(g) {
    for (const y of [-6, 0, 6]) line(g, 'rgba(120,96,60,0.75)', 3, -24, y, 0, y - 3, 24, y + 1);
  },
  curl(g) {
    g.strokeStyle = '#f0cf94';
    g.lineWidth = 3;
    for (const [x, y] of [
      [-10, 2],
      [2, -5],
      [11, 5],
    ] as const) {
      g.beginPath();
      g.arc(x, y, 5, 0.6, 6);
      g.stroke();
    }
  },
};
const HAND = { ink: '#2b2623' };

/** 자국 하나. 가운데가 원점 */
export function drawClue(g: Ctx, clue: Clue): void {
  if (!clue.mark) return write(g, clue.emoji, 0, 0, 19);
  HAND.ink = clue.id === 'print' ? '#b5402e' : '#2b2623';
  MARKS[clue.mark](g);
}
