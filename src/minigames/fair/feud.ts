/**
 * 넉살과 장사 겨루기(M9-30c): 두 좌판이 나란히 서서 같은 물건을 판다. 손님을 보고 값표 셋을 붙인 뒤 함께 연다.
 * 넉살의 지난 값표와 낌새를 보여 주고, 이번 값은 열어야 드러난다. 규칙은 core/feudPlay
 */
import { cue } from '../../audio/cue';
import { GOODS, TURNS } from '../../core/feud';
import {
  feudWon,
  habitNow,
  openStalls,
  PRICES,
  startFeud,
  TURN_OVER,
  type FeudSetup,
} from '../../core/feudPlay';
import type { Look } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import {
  box,
  ease,
  lanternRow,
  person,
  ribbon,
  write,
  type Board,
  type Btn,
  type Ctx,
  type Say,
} from './frame';

const LOOKS: Look[] = [
  { shirt: '#c25f5f', hat: 'scarf' },
  { shirt: '#6d8a4a', hat: 'straw' },
  { shirt: '#d8cfb4', hat: 'gat', beard: true },
  { shirt: '#4a6fa0', hat: 'none' },
  { shirt: '#a0689a', hat: 'scarf' },
  { shirt: '#8a6a3c', hat: 'none', beard: true },
];
const MOVE_MS = 1700;
const ROW_Y = (i: number) => 408 + i * 51;
const MINE = '#3f7fb0';
const HIS = '#8a3f7a';

export function feudBoard(setup: FeudSetup, rival: Look, say: Say): Board {
  let game = startFeud(setup);
  let tags = Array.from({ length: GOODS }, () => 4);
  let moved = -Infinity;
  let clock = 0;
  const moving = (now: number) => now < moved + MOVE_MS;
  const open = () => {
    const before = game.mine - game.his;
    game = openStalls(game, tags);
    moved = clock;
    cue(game.mine - game.his > before ? 'good' : 'tap');
  };

  return {
    won: () => (moving(clock) ? null : feudWon(game)),
    busy: moving,
    // 도중에 접으면 넉살이 이긴 것으로 친다
    score: () => [game.mine, feudWon(game) === null ? Math.max(game.mine, game.his) : game.his],
    inspect: () => ({ turn: game.turn, mine: game.mine, his: game.his, tags }),
    buttons() {
      if (game.turn >= TURNS) return [];
      const list: Btn[] = [];
      for (let g = 0; g < GOODS; g++)
        PRICES.forEach((price, i) =>
          list.push({
            id: `tag-${g}-${price}`,
            x: 76 + i * 70,
            y: ROW_Y(g),
            w: 66,
            h: 45,
            label: say('f.price', { n: price }),
            on: tags[g] === price,
            off: game.stock[g] === 0,
            press: () => (tags = tags.map((t, k) => (k === g ? price : t))),
          }),
        );
      list.push({
        id: 'open',
        x: 8,
        y: 582,
        w: 344,
        h: 50,
        label: say('f.open', { n: game.turn + 1, all: TURNS }),
        tone: 'main',
        press: open,
      });
      return list;
    },
    draw(g, _view, now) {
      clock = now;
      const run = moving(now);
      const t = (now - moved) / MOVE_MS;
      g.fillStyle = '#f3e3c0';
      g.fillRect(0, 0, 360, 640);
      g.fillStyle = '#bfe0ea';
      g.fillRect(0, 0, 360, 128);
      g.fillStyle = '#9cbf84';
      g.fillRect(0, 118, 360, 14);
      lanternRow(g, 38, now);
      stall(g, 6, MINE, say('f.mine'), game.mine, game.stock, HERO, run ? game.lastMine : null);
      stall(g, 184, HIS, say('f.his'), game.his, game.rival, rival, game.lastHis);
      shoppers(g, now, run, t);
      const talk = !run && game.turn === TURN_OVER && setup.habits.length > 1;
      ribbon(
        g,
        run
          ? say(gained() > 0 ? 'f.up' : gained() < 0 ? 'f.down' : 'f.even')
          : `${talk ? say('f.change') : ''}${say(`f.${habitNow(game)}`)}`,
        366,
        run ? (gained() > 0 ? 'good' : gained() < 0 ? 'bad' : 'plain') : talk ? 'bad' : 'plain',
      );
      for (let i = 0; i < GOODS; i++) {
        write(g, setup.goods[i]!, 24, ROW_Y(i) + 23, 25);
        write(g, `×${game.stock[i]}`, 55, ROW_Y(i) + 24, 15, game.stock[i] ? '#33261a' : '#b3402a');
      }
      const next = game.crowds[game.turn + 1];
      if (next)
        write(
          g,
          say('f.next', {
            list: setup.goods
              .map((e, i) => `${e}${next.filter((s) => s.want === i).length}`)
              .join('  '),
          }),
          180,
          570,
          13,
          '#6b4a30',
        );
    },
  };

  /** 이번 차례에 넉살보다 더 남긴 만큼 */
  function gained(): number {
    return game.sales.reduce(
      (n, s) => n + (s.to === 'me' ? s.paid - 2 : s.to === 'him' ? 2 - s.paid : 0),
      0,
    );
  }

  function shoppers(g: Ctx, now: number, run: boolean, t: number) {
    const crowd = game.crowds[run ? game.turn - 1 : game.turn];
    if (!crowd) return;
    crowd.forEach((s, i) => {
      const x0 = 32 + i * 59;
      const sale = run ? game.sales[i]! : null;
      // 앞에서부터 하나씩 걸어간다
      const k = sale ? ease(Math.min(1, Math.max(0, t * 2.4 - i * 0.22))) : 0;
      const goal = sale?.to === 'me' ? 81 : sale?.to === 'him' ? 279 : x0;
      const x = x0 + (goal - x0) * k;
      const y = 322 - (sale?.to ? 84 * k : 0);
      const hop = isCalm() ? 0 : Math.abs(Math.sin(now / 320 + i)) * 2;
      g.globalAlpha = sale && k >= 1 ? 0 : 1;
      person(g, LOOKS[s.look]!, x, y, 1.45 - 0.4 * k, { hop, look: s.lean === 'me' ? -0.6 : 0.6 });
      if (!run) {
        box(g, x - 25, 264, 50, 26, '#fffdf4', s.lean === 'me' ? MINE : HIS, 9);
        write(g, `${setup.goods[s.want]}${s.purse}`, x, 278, 15, '#33261a', 'center', true, 46);
        write(g, s.lean === 'me' ? '◀' : '▶', x, 353, 13, s.lean === 'me' ? MINE : HIS);
      } else if (!sale!.to) write(g, '💨', x, 278, 18);
      g.globalAlpha = 1;
      if (sale?.to && k >= 1 && t < 0.97)
        write(
          g,
          `+${sale.paid - 2}`,
          goal + (i % 3) * 26 - 26,
          216 - t * 22,
          19,
          sale.to === 'me' ? '#1f7a3f' : '#b3402a',
        );
    });
  }

  function stall(
    g: Ctx,
    x: number,
    color: string,
    name: string,
    sum: number,
    stock: readonly number[],
    look: Look,
    shown: readonly number[] | null,
  ) {
    const w = 170;
    person(g, look, x + w / 2, 164, 1.5);
    g.fillStyle = '#b07a45';
    g.fillRect(x, 186, w, 66);
    g.fillStyle = '#8a5a30';
    g.fillRect(x, 186, w, 5);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = i % 2 ? '#fff6e2' : color;
      g.fillRect(x + (i * w) / 7, 104, w / 7, 18);
      g.beginPath();
      g.arc(x + ((i + 0.5) * w) / 7, 122, w / 14, 0, Math.PI);
      g.fill();
    }
    box(g, x + 22, 74, w - 44, 28, '#fffdf4', color);
    write(g, `${name} ${sum}`, x + w / 2, 88, 16, '#33261a', 'center', true, w - 52);
    stock.forEach((n, i) => {
      const cx = x + 30 + i * 55;
      g.globalAlpha = n ? 1 : 0.4;
      write(g, setup.goods[i]!, cx - 9, 206, 19);
      write(g, `×${n}`, cx + 13, 208, 12.5, '#fff3d8');
      g.globalAlpha = 1;
      if (!shown) return;
      box(g, cx - 21, 222, 42, 23, '#fff8e8', color, 6);
      write(g, say('f.price', { n: shown[i]! }), cx, 234, 13, '#33261a', 'center', true, 38);
    });
  }
}
