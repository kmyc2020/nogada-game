/** 장에 닿아 돈이 쏟아지는 장면(M9-84). 8초, 누르면 끝으로 */
import { cue } from '../../audio/cue';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { drawBubble } from '../../world/art';
import { textAt } from '../duel/draw';
import type { InputFrame, StageView } from '../engine/types';
import { drawBell, drawBundle, drawSideCart } from './art';

const EACH_MS = 350;
const START_MS = 700;
const COIN_MS = 480;
const BELL_WAIT = 1000;
const BELL_CRY = 900;
const HOLD_MS = 3000;
const CART = { x: 92, y: 408 } as const;
const JAR = { x: 180, y: 590, w: 150, h: 104 } as const;
/** 동전 한 줄의 값(많이 벌면 늘어난다)과 한 줄에 놓이는 수 */
const ROW_WORTH = 60;
const MOST_ROWS = 16.5;
const PER_ROW = 9;
const CROWD = [
  { x: 176, y: 262, shirt: '#8c5a8a', hat: 'none' },
  { x: 214, y: 286, shirt: '#3f7fb0', hat: 'gat' },
  { x: 250, y: 258, shirt: '#b0643f', hat: 'scarf' },
  { x: 286, y: 288, shirt: '#5c8a4a', hat: 'straw' },
  { x: 322, y: 262, shirt: '#a8433a', hat: 'none' },
  { x: 206, y: 338, shirt: '#c98a3a', hat: 'scarf' },
  { x: 262, y: 346, shirt: '#4b6a8a', hat: 'gat' },
  { x: 318, y: 336, shirt: '#7a6a4a', hat: 'none' },
] as const;

export interface Good {
  id: number;
  worth: number;
  big: boolean;
  mark?: string | undefined;
}
export interface Arrival {
  update(input: InputFrame, now: number): void;
  render(g: Ctx, view: StageView, now: number): void;
}

export function createArrival(
  goods: readonly Good[],
  /** 잃은 수, 덤으로 주운 돈 */
  lost: number,
  bonus: number,
  pig: boolean,
  money: (n: number) => string,
  label: (key: string) => string,
  end: () => void,
): Arrival {
  const calm = isCalm();
  const small = goods.filter((o) => !o.big);
  const bell = goods.find((o) => o.big);
  const total = goods.reduce((sum, o) => sum + o.worth, 0) + bonus;
  const each = Math.min(EACH_MS, 2800 / Math.max(1, small.length));
  const gap = Math.min(26, 230 / Math.max(1, small.length));
  const rowWorth = Math.max(ROW_WORTH, total / MOST_ROWS);
  const bellAt = START_MS + small.length * each + BELL_WAIT;
  const doneAt = bell ? bellAt + BELL_CRY + 1300 : START_MS + small.length * each + 900;
  let from: number | null = null;
  /** 건너뛴 만큼 */
  let skip = 0;
  let sold = 0;
  let cried = false;
  let burst = false;
  let rang = false;
  let ended = false;

  const at = (now: number) => (from === null ? 0 : now - from + skip);

  return {
    update(input, now) {
      from ??= now;
      const t = at(now);
      const press =
        (input.pad?.pressed.length ?? 0) > 0 || input.pad?.keyPressed.includes('attack');
      while (sold < small.length && t >= START_MS + sold * each) {
        cue('coin', sold);
        sold += 1;
      }
      if (bell && !cried && t >= bellAt) {
        cried = true;
        cue('bell');
      }
      if (bell && !burst && t >= bellAt + BELL_CRY) {
        burst = true;
        cue('blast');
        cue('coin', 12);
      }
      if (!rang && t >= doneAt) {
        rang = true;
        cue('great');
      }
      if (ended) return;
      if (t >= doneAt + HOLD_MS || (press && t >= doneAt + 400)) {
        ended = true;
        end();
      } else if (press && t < doneAt) skip += doneAt - t;
    },
    render(g, view, now) {
      const t = at(now);
      const shake = burst && !calm ? 8 * Math.max(0, 1 - (t - bellAt - BELL_CRY) / 420) : 0;
      g.save();
      g.translate(Math.sin(now * 0.9) * shake, Math.cos(now * 1.1) * shake);
      g.fillStyle = '#cfe3b4';
      g.fillRect(-10, -10, view.width + 20, view.height + 20);
      g.fillStyle = '#e2cda0';
      g.fillRect(-10, 190, view.width + 20, 270);
      // 좌판 셋
      for (const [i, x] of [26, 142, 258].entries()) {
        g.fillStyle = '#8a5f35';
        g.fillRect(x + 4, 150, 4, 54);
        g.fillRect(x + 68, 150, 4, 54);
        g.fillStyle = '#b98a55';
        g.fillRect(x, 186, 76, 22);
        for (let s = 0; s < 6; s++) {
          g.fillStyle = s % 2 ? '#fff6e0' : ['#c94f4f', '#3f7fb0', '#5c8a4a'][i]!;
          g.fillRect(x - 4 + s * 14, 132, 14, 22);
        }
        for (let s = 0; s < 4; s++) {
          g.fillStyle = ['#e59a00', '#c94f4f', '#5c8a4a', '#7a4f8a'][(s + i) % 4]!;
          g.beginPath();
          g.arc(x + 13 + s * 17, 183, 6, 0, Math.PI * 2);
          g.fill();
        }
      }
      const glad = t > START_MS && t < doneAt;
      for (const [i, p] of CROWD.entries()) {
        const hop = glad && !calm ? Math.abs(Math.sin(now / 150 + i * 1.7)) * 7 : 0;
        shadow(g, p.x, p.y + 16, 12);
        g.save();
        g.translate(p.x, p.y - hop);
        g.scale(1.15, 1.15);
        drawFigure(g, { shirt: p.shirt, hat: p.hat }, { look: -1, step: hop / 7 });
        g.restore();
      }
      drawSideCart(g, CART.x, CART.y);
      if (bell && !burst) {
        g.save();
        g.translate(CART.x, CART.y - 30);
        const ring = cried && !calm ? Math.sin(now / 40) * 0.12 : 0;
        g.rotate(ring);
        drawBell(g, 1.7);
        g.restore();
      }
      const base = bell && !burst ? 62 : 22;
      for (const [i, o] of small.entries()) {
        if (i < sold) continue;
        g.save();
        g.translate(CART.x, CART.y - base - (small.length - 1 - i) * gap);
        drawBundle(g, o.id, 1.45, o.mark);
        g.restore();
      }
      // 튀어 올라 손님에게 가는 것과, 돈통으로 오는 동전
      let earned = Math.min(bonus, bonus * (t / START_MS));
      for (const [i, o] of small.entries()) {
        const age = t - START_MS - i * each;
        if (age < 0) continue;
        const who = CROWD[(i * 3 + 1) % CROWD.length]!;
        const y0 = CART.y - base - (small.length - 1 - i) * gap;
        if (age < 300) {
          const k = age / 300;
          g.save();
          g.translate(
            CART.x + (who.x - CART.x) * k,
            y0 + (who.y - 20 - y0) * k - Math.sin(k * Math.PI) * 90,
          );
          g.rotate(k * Math.PI * 2);
          drawBundle(g, o.id, 1.3, o.mark);
          g.restore();
        }
        earned += o.worth * Math.min(1, Math.max(0, (age - 200) / COIN_MS));
        coins(g, who, 6, age - 180, i);
      }
      if (bell) {
        const age = t - bellAt - BELL_CRY;
        earned += bell.worth * Math.min(1, Math.max(0, age / 700));
        if (age > 0) for (let w = 0; w < 4; w++) coins(g, CROWD[w * 2]!, 10, age - w * 90, w + 20);
      }
      jar(g, Math.round(earned));
      if (pig) {
        const sunk = burst;
        const jump = burst ? Math.min(1, (t - bellAt - BELL_CRY) / 500) : 0;
        const [x, y] = [
          46 + (JAR.x + 96 - 46) * jump,
          478 + (JAR.y - 4 - 478) * jump - Math.sin(jump * Math.PI) * 70,
        ];
        drawPet(g, '🐖', x, y, now, { size: 44, face: 1, glow: '#ff6b1a', rank: 3 });
        if (sunk && jump >= 1) heap(g, x, y + 18);
      }
      for (let i = 0; i < lost && t > doneAt - 500; i++) {
        g.save();
        g.translate(CART.x - 40 + i * 30, CART.y + 58);
        g.globalAlpha = 0.3;
        g.setLineDash([4, 3]);
        g.strokeStyle = '#3b2a1e';
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(-14, -10, 28, 20, 7);
        g.stroke();
        g.restore();
      }
      const all = { x: 0, y: 0, w: view.width, h: view.height };
      if (cried && !burst)
        for (const [i, w] of [0, 3, 7].entries())
          if (t > bellAt + i * 170)
            drawBubble(g, label('buy'), CROWD[w]!.x, CROWD[w]!.y - 24 - i * 6, all);
      if (lost > 0 && t > doneAt - 300) drawBubble(g, label('missing'), CART.x, CART.y - 40, all);
      g.restore();
      const pop = t >= doneAt ? 1 + 0.25 * Math.max(0, 1 - (t - doneAt) / 260) : 1;
      const shown = t >= doneAt ? total : Math.round(earned);
      textAt(g, money(shown), 180, 74, 40 * pop, '#e59a00');
    },
  };

  /** 포물선으로 돈통에 꽂히는 동전 */
  function coins(g: Ctx, p: { x: number; y: number }, count: number, age: number, seed: number) {
    for (let c = 0; c < count; c++) {
      const k = (age - c * 26) / COIN_MS;
      if (k <= 0 || k >= 1) continue;
      const to = JAR.x + (((seed * 7 + c * 5) % 11) - 5) * 9;
      const x = p.x + (to - p.x) * k;
      const y = p.y - 10 + (JAR.y - 36 - p.y + 10) * k - Math.sin(k * Math.PI) * 70;
      coin(g, x, y, Math.abs(Math.cos(k * 12 + c)));
    }
  }
  function coin(g: Ctx, x: number, y: number, open = 1) {
    g.fillStyle = '#f5b301';
    g.strokeStyle = '#a86f00';
    g.lineWidth = 1.5;
    g.beginPath();
    g.ellipse(x, y, 7 * Math.max(0.25, open), 7, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  function heap(g: Ctx, x: number, y: number) {
    for (let i = 0; i < 16; i++)
      coin(g, x + (((i * 13) % 17) - 8) * 4, y + ((i * 7) % 5) * 3 - 4, 1);
  }
  function jar(g: Ctx, n: number) {
    const { x, y, w, h } = JAR;
    const rows = n / rowWorth;
    g.fillStyle = '#6b4520';
    g.beginPath();
    g.roundRect(x - w / 2, y - h / 2, w, h, 12);
    g.fill();
    g.fillStyle = '#3b2412';
    g.beginPath();
    g.roundRect(x - w / 2 + 8, y - h / 2 + 6, w - 16, h - 14, 8);
    g.fill();
    // 한 줄씩 정말로 쌓인다
    for (let r = 0; r < Math.ceil(rows); r++) {
      const full = r < Math.floor(rows) ? PER_ROW : Math.floor((rows % 1) * PER_ROW);
      for (let i = 0; i < full; i++)
        coin(g, x - 56 + i * 14 + (r % 2) * 4, y + h / 2 - 17 - r * 9.4, 1);
    }
    g.fillStyle = '#8a5f35';
    g.fillRect(x - w / 2, y + h / 2 - 12, w, 12);
  }
}
