/** 싣는 자리(M9-84): 보따리를 눌러 쌓는다. 위로 갈수록 비싸다. 여기서 욕심이 난다 */
import { cue } from '../../audio/cue';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { drawBubble } from '../../world/art';
import { textAt } from '../duel/draw';
import type { InputFrame, StageView } from '../engine/types';
import { drawBundle, drawSideCart } from './art';
import type { Trip } from './trip';

const CART = { x: 196, y: 456 } as const;
const PILE = { x: 62, y: 448 } as const;
const GO = { x: 180, y: 590, w: 200, h: 56 } as const;
const PORTER = { x: 318, y: 446 } as const;
const HOP_MS = 300;
/** 한 층의 높이. 많이 쌓는 수레에서는 낮아진다 */
const ROW = 34;
const TALL = 280;

export interface Loading {
  update(input: InputFrame, now: number): void;
  render(g: Ctx, view: StageView, now: number): void;
  readonly layers: number;
}

export function createLoading(
  trip: Trip,
  label: (key: string) => string,
  go: (layers: number) => void,
): Loading {
  const { goods } = trip;
  const row = Math.min(ROW, TALL / goods.length);
  const size = Math.max(1.15, (1.75 * row) / ROW);
  let { start } = trip;
  let layers = 0;
  let at = -1e9;
  let shown = 0;
  let from: number | null = null;
  /** 내려놓는 중인 것 */
  let off: { id: number; at: number } | null = null;
  const sum = () => goods.slice(0, layers).reduce((a, b) => a + b.worth, 0);
  const rowY = (i: number) => CART.y - 26 - i * row;

  function add(now: number) {
    if (layers >= goods.length) return cue('no');
    layers += 1;
    at = now;
    cue('pick', layers * 2);
  }
  function take(now: number) {
    if (layers === 0) return;
    layers -= 1;
    off = { id: layers, at: now };
    cue('tap');
  }

  return {
    get layers() {
      return layers;
    },
    update(input, now) {
      from ??= now;
      // 지난번만큼은 알아서 올라가 있다. 그 위부터 고른다
      if (layers < start && now - from > 350 + layers * 130 && at < from + layers * 130 + 351) {
        layers += 1;
        at = now;
        cue('pick', layers * 2);
        if (layers === start) start = 0;
        return;
      }
      const target = sum();
      shown +=
        Math.sign(target - shown) * Math.min(Math.abs(target - shown), Math.max(5, target / 40));
      const { pad } = input;
      if (!pad) return;
      const leave = () => {
        if (layers >= trip.least) {
          cue('good');
          go(layers);
        } else cue('no');
      };
      for (const k of pad.keyPressed) {
        if (k === 'attack' || k === 'up') add(now);
        else if (k === 'down') take(now);
        else if (k === 'item') return leave();
      }
      for (const p of pad.pressed) {
        if (Math.abs(p.x - GO.x) <= GO.w / 2 && Math.abs(p.y - GO.y) <= GO.h / 2) return leave();
        const top =
          layers > 0 &&
          Math.abs(p.x - CART.x) < 40 &&
          Math.abs(p.y - rowY(layers - 1)) < row * 0.53;
        if (top) take(now);
        else if (p.y > 120 && p.y < 540 && p.x < 280) add(now);
      }
    },
    render(g, view, now) {
      g.fillStyle = '#cfe3b4';
      g.fillRect(0, 0, view.width, view.height);
      g.fillStyle = '#dcc393';
      g.fillRect(0, 430, view.width, 120);
      g.fillStyle = 'rgba(255,255,255,0.28)';
      for (const [x, y, r] of [
        [60, 196, 38],
        [104, 184, 50],
        [286, 236, 42],
      ] as const) {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      textAt(g, trip.title, 180, 44, 26, '#3b2a1e');
      textAt(g, trip.sub, 180, 70, 15, '#6b4520');
      textAt(g, `${label('total')} ${trip.money(Math.round(shown))}`, 180, 108, 22, '#c26a00');

      // 더미: 아직 안 실은 것
      for (let i = goods.length - 1; i >= layers; i--) {
        const n = goods.length - 1 - i;
        g.save();
        g.translate(PILE.x + ((n % 3) - 1) * 30, PILE.y - Math.floor(n / 3) * 25);
        drawBundle(g, i, 1.25, goods[i]!.mark);
        g.restore();
      }
      drawSideCart(g, CART.x, CART.y);
      // 펫이 끄는 수레는 높이 쌓아도 덜 흔들린다
      const wild = Math.max(0, layers - 4) * (trip.wagon ? 0.12 : 1.1);
      for (let i = 0; i < layers; i++) {
        const k = i === layers - 1 ? Math.min(1, (now - at) / HOP_MS) : 1;
        const sway = Math.sin(now / 300) * wild * (i / 6) ** 1.5 * 2.6;
        const [x, y] = [CART.x + sway, rowY(i)];
        g.save();
        g.translate(
          PILE.x + (x - PILE.x) * k,
          PILE.y + (y - PILE.y) * k - Math.sin(k * Math.PI) * 60,
        );
        g.rotate((sway * Math.PI) / 260);
        drawBundle(g, i, size, goods[i]!.mark);
        g.restore();
      }
      if (off && now - off.at < HOP_MS) {
        const k = (now - off.at) / HOP_MS;
        const y = rowY(off.id);
        g.save();
        g.translate(
          CART.x + (PILE.x - CART.x) * k,
          y + (PILE.y - y) * k - Math.sin(k * Math.PI) * 40,
        );
        drawBundle(g, off.id, size * 0.92, goods[off.id]!.mark);
        g.restore();
      }
      // 방금 올린 것의 값
      const age = (now - at) / 800;
      if (layers > 0 && age < 1) {
        g.globalAlpha = Math.min(1, (1 - age) * 2);
        const big = 24 + Math.min(7, layers) * 2;
        textAt(
          g,
          `+${trip.money(goods[layers - 1]!.worth)}`,
          CART.x + 64,
          rowY(layers - 1) - age * 26,
          big,
          '#e59a00',
        );
        g.globalAlpha = 1;
      }
      shadow(g, PORTER.x, PORTER.y + 24, 20);
      g.save();
      g.translate(PORTER.x, PORTER.y);
      g.scale(1.7, 1.7);
      drawFigure(g, { shirt: '#7a6a4a', hat: 'straw', beard: true }, { look: -1 });
      g.restore();
      const word = trip.wagon ? null : layers >= 7 ? 'porter.7' : layers >= 5 ? 'porter.5' : null;
      if (word)
        drawBubble(g, label(word), PORTER.x - 8, PORTER.y - 50, {
          x: 0,
          y: 0,
          w: view.width,
          h: view.height,
        });
      for (const [i, pet] of trip.guards.slice(0, 3).entries()) {
        const k = 1 + (pet.size - 24) * 0.06;
        // 다 자란 펫도 수레꾼과 단추를 덮지 않는다
        const size = Math.min(30 * k, 52 / (1 + (pet.form ?? 0) * 0.08));
        drawPet(g, pet.emoji, 292 - i * 46, 500 + i * 6, now, { ...pet, size, face: -1 });
      }
      if (layers < trip.least || trip.hint) textAt(g, label('load'), 180, 530, 15, '#3b2a1e');
      g.globalAlpha = layers >= trip.least ? 1 : 0.4;
      g.fillStyle = '#f08c1a';
      g.beginPath();
      g.roundRect(GO.x - GO.w / 2, GO.y - GO.h / 2, GO.w, GO.h, 16);
      g.fill();
      textAt(g, label('go'), GO.x, GO.y, 22, '#fff', false);
      g.globalAlpha = 1;
    },
  };
}
