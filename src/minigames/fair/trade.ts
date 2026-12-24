/**
 * 겨울 장사 겨루기: 옆 좌판의 맞수가 외치는 값을 듣고 손님마다 값을 부른다. 물건은 여섯 개, 손님은 아홉.
 * 맞수가 헛기침을 하면 외친 값은 허풍일 때가 많고, 버릇은 맞수마다 정해져 있다
 */
import {
  offer,
  PRICES,
  startTrade,
  tradeWon,
  type Buyer,
  type FairSetup,
  type Offer,
} from '../../core/fairPlay';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import type { Look } from '../../data/schema';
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

const GOODS = ['🧤', '🍠', '🪔'];
const LOOKS: Look[] = [
  { shirt: '#c25f5f', hat: 'scarf' },
  { shirt: '#6d8a4a', hat: 'straw' },
  { shirt: '#d8cfb4', hat: 'gat', beard: true },
  { shirt: '#4a6fa0', hat: 'none' },
  { shirt: '#a0689a', hat: 'scarf' },
  { shirt: '#8a6a3c', hat: 'none', beard: true },
];
const MOVE_MS = 900;

export function tradeBoard(setup: FairSetup, rival: Look, say: Say): Board {
  let game = startTrade(setup);
  let extra = false;
  let moved = -Infinity;
  let clock = 0;
  /** 이 맞수에게서 본 허풍 */
  let learned = 0;
  const buyer = () => game.buyers[game.turn];
  const act = (choice: Offer) => {
    const b = buyer();
    game = offer(game, choice);
    if (b && b.rival !== b.call) learned = b.rival - b.call;
    extra = false;
    moved = clock;
  };

  return {
    won: () => tradeWon(game),
    busy: (now) => now < moved + MOVE_MS,
    inspect: () => ({ game, extra, learned }),
    buttons() {
      const b = buyer();
      if (!b) return [];
      const out = !game.stock[b.want];
      return [
        ...PRICES.map((price, i): Btn => ({
          id: `price-${i}`,
          x: 10 + i * 115,
          y: 476,
          w: 110,
          h: 70,
          label: say(`price.${i}`, { n: price }),
          sub: out
            ? say('t.out')
            : say(
                i - +extra < b.call
                  ? 't.cheaper'
                  : i - +extra > b.call
                    ? 't.dearer'
                    : b.regular
                      ? 't.sameHis'
                      : 't.sameMine',
              ),
          off: out,
          press: () => act({ price: i, extra }),
        })),
        {
          id: 'extra',
          x: 10,
          y: 558,
          w: 168,
          h: 66,
          label: say('t.extra', { n: game.extras }),
          sub: say('t.extraSub'),
          on: extra,
          off: out || (!extra && game.extras < 1),
          press: () => {
            extra = !extra;
          },
        },
        {
          id: 'pass',
          x: 186,
          y: 558,
          w: 164,
          h: 66,
          label: say('t.pass'),
          sub: say('t.passSub'),
          press: () => act('pass'),
        },
      ];
    },
    draw(g, _view, now) {
      clock = now;
      const t = (now - moved) / MOVE_MS;
      const moving = t < 1;
      g.fillStyle = '#eaf1f6';
      g.fillRect(0, 0, 360, 640);
      g.fillStyle = '#b9cbdc';
      g.fillRect(0, 0, 360, 150);
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.arc(i * 92, 168, 62, Math.PI, 0);
        g.fill();
      }
      lanternRow(g, 40, now);
      stall(g, 6, '#3f7fb0', say('t.mine'), game.mine, HERO);
      stall(g, 204, '#a8433a', say('t.his'), game.rival, rival);
      game.stock.forEach((n, i) => {
        write(g, GOODS[i]!, 32 + i * 50, 226, 24);
        write(g, `×${n}`, 50 + i * 50, 238, 13, n ? '#33261a' : '#b3402a');
      });
      const b = buyer();
      if (b && !moving) {
        const hot = game.known > game.turn;
        tag(g, b.want, b.call, b.cough);
        // 헛기침하는 맞수
        if (b.cough) write(g, '💨❗', 326, 146, 20);
        visitor(g, b, 120, 330, 2.5, now);
        box(g, 176, 276, 176, 108, '#fffdf4', '#cbb48d');
        write(
          g,
          `${GOODS[b.want]} ${say('t.wants')}`,
          264,
          294,
          15,
          '#33261a',
          'center',
          true,
          166,
        );
        write(g, say(b.rich ? 't.rich' : 't.thin'), 264, 316, 14, '#33261a', 'center', true, 166);
        write(
          g,
          hot ? say('t.known', { n: PRICES[b.purse]! }) : say(b.rich ? 't.richSub' : 't.thinSub'),
          264,
          335,
          12.5,
          '#6b5a45',
          'center',
          false,
          166,
        );
        write(
          g,
          say(b.regular ? 't.regular' : 't.passing'),
          264,
          360,
          14,
          b.regular ? '#b3402a' : '#2f7a45',
          'center',
          true,
          166,
        );
      }
      if (moving) {
        const was = game.buyers[game.turn - 1]!;
        const to = game.last!.to;
        // 맞수가 정말로 받는 값이 드러난다
        tag(g, was.want, was.rival, false);
        const goal = to === 'me' ? 70 : to === 'rival' ? 280 : -60;
        const k = ease(t * 1.4);
        visitor(
          g,
          was,
          120 + (goal - 120) * k,
          330 - (to === 'none' ? 0 : 60 * k),
          2.5 - 0.9 * k,
          now,
        );
        if (to !== 'none' && t > 0.45)
          write(
            g,
            `+${game.last!.paid}`,
            goal,
            180 - t * 18,
            24,
            to === 'me' ? '#1f7a3f' : '#b3402a',
          );
      }
      write(
        g,
        say(learned ? (learned < 0 ? 't.habitLow' : 't.habitHigh') : 't.habit'),
        180,
        418,
        13,
        '#5a3d1e',
        'center',
        true,
        340,
      );
      // 다음 손님
      write(
        g,
        say('t.left', { n: game.buyers.length - game.turn }),
        12,
        400,
        13,
        '#33261a',
        'left',
      );
      const next = moving ? undefined : game.buyers[game.turn + 1];
      if (next) {
        write(g, say('t.next'), 214, 400, 13, '#33261a', 'left');
        write(g, `${GOODS[next.want]} ${next.rich ? '💰' : '👛'}`, 300, 400, 18);
      }
      const l = game.last;
      ribbon(
        g,
        moving && l
          ? say(bluff() ? `t.lied.${l.to}` : `t.to.${l.to}`)
          : say(buyer()?.cough ? 't.cough' : game.turn ? 't.ask' : 't.how'),
        430,
        !moving
          ? buyer()?.cough
            ? 'bad'
            : 'plain'
          : l?.to === 'me'
            ? 'good'
            : l?.to === 'rival'
              ? 'bad'
              : 'plain',
      );
    },
  };

  /** 방금 손님에게 외친 값이 허풍이었나 */
  function bluff() {
    const was = game.buyers[game.turn - 1];
    return !!was && was.rival !== was.call;
  }

  /** 맞수의 값표 */
  function tag(g: Ctx, want: number, price: number, cough: boolean) {
    box(g, 226, 208, 108, 36, cough ? '#fbdcd0' : '#fff8e8', '#a8433a');
    const text = `${GOODS[want]} ${say(`price.${price}`, { n: PRICES[price]! })}${cough ? '?' : ''}`;
    write(g, text, 280, 226, 14, '#33261a', 'center', true, 102);
  }

  function stall(g: Ctx, x: number, color: string, name: string, sum: number, look: Look) {
    person(g, look, x + 75, 176, 1.6);
    g.fillStyle = '#b07a45';
    g.fillRect(x, 198, 150, 54);
    g.fillStyle = '#8a5a30';
    g.fillRect(x, 198, 150, 6);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = i % 2 ? '#fff6e2' : color;
      g.fillRect(x + i * 25, 112, 25, 20);
      g.beginPath();
      g.arc(x + i * 25 + 12.5, 132, 12.5, 0, Math.PI);
      g.fill();
    }
    g.fillStyle = '#8a5a30';
    g.fillRect(x + 1, 130, 5, 70);
    g.fillRect(x + 144, 130, 5, 70);
    box(g, x + 18, 80, 114, 28, '#fffdf4', color);
    write(g, `${name} ${sum}`, x + 75, 94, 15, '#33261a', 'center', true, 106);
  }
}

function visitor(g: Ctx, b: Buyer, x: number, y: number, size: number, now: number) {
  const hop = isCalm() ? 0 : Math.abs(Math.sin(now / 300)) * 2;
  person(g, LOOKS[b.look]!, x, y, size, { hop });
  write(g, b.rich ? '💰' : '👛', x + 13 * size, y + 6 * size, 9 * size);
}
