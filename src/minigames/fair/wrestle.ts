/** 가을 씨름판: 상대의 몸짓을 보고 맞는 기술로 받는다. 어깨를 들썩이면 눈속임일 때가 많고, 버릇은 상대마다 정해져 있다 */
import {
  BOUTS,
  grapple,
  startWrestle,
  TIP_OVER,
  wrestleWon,
  type Answer,
  type FairSetup,
} from '../../core/fairPlay';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import type { Look } from '../../data/schema';
import {
  box,
  crowd,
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

const MOVE_MS = 650;
const ARROW = ['⬅️', '⬆️', '➡️'];

export function wrestleBoard(setup: FairSetup, rival: Look, say: Say): Board {
  let game = startWrestle(setup);
  let before = game;
  let moved = -Infinity;
  let clock = 0;
  /** 이 상대에게서 본 눈속임 */
  let learned: { shown: number; real: number } | null = null;

  const act = (answer: Answer) => {
    before = game;
    game = grapple(game, answer);
    moved = clock;
    const real = game.last?.real;
    if (before.show.twitch && real != null && real !== before.show.hold)
      learned = { shown: before.show.hold, real };
  };

  return {
    won: () => wrestleWon(game),
    busy: (now) => now < moved + MOVE_MS,
    inspect: () => ({ game, learned }),
    buttons: () => [
      ...([0, 1, 2] as const).map((i): Btn => ({
        id: `hold-${i}`,
        x: 10 + i * 115,
        y: 478,
        w: 110,
        h: 74,
        label: say(`answer.${i}`),
        sub: say(`answer.when.${i}`),
        off: game.power < 1,
        press: () => act(i),
      })),
      {
        id: 'brace',
        x: 10,
        y: 562,
        w: 340,
        h: 62,
        label: say('answer.brace'),
        sub: say('answer.braceSub'),
        press: () => act('brace'),
      },
    ],
    draw(g, _view, now) {
      clock = now;
      const t = (now - moved) / MOVE_MS;
      const moving = t < 1;
      g.fillStyle = '#e9c98f';
      g.fillRect(0, 0, 360, 640);
      g.fillStyle = '#f2b36b';
      g.fillRect(0, 0, 360, 150);
      g.fillStyle = '#c9743a';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(i * 76 - 6, 156, 52, Math.PI, 0);
        g.fill();
      }
      lanternRow(g, 40, now);
      crowd(g, 142, now, moving && !!game.last?.hit);
      g.fillStyle = '#f7e3b5';
      g.beginPath();
      g.ellipse(180, 326, 168, 84, 0, 0, 7);
      g.fill();
      g.strokeStyle = '#b5834a';
      g.lineWidth = 9;
      g.stroke();
      balance(g, ease(t));
      fighters(g, t, now);
      const l = game.last;
      if (moving && l) {
        const text = l.answer === 'brace' ? 'w.braced' : l.hit ? 'w.hit' : 'w.miss';
        ribbon(
          g,
          say(text, { real: l.real === null ? '' : say(`hold.${l.real}`) }),
          398,
          l.hit ? 'good' : l.answer === 'brace' ? 'plain' : 'bad',
        );
      } else {
        const { hold, tired, twitch } = game.show;
        ribbon(
          g,
          tired
            ? say('w.tired')
            : say(twitch ? 'w.twitch' : 'w.show', { hold: say(`hold.${hold}`) }),
          398,
          tired ? 'good' : twitch ? 'bad' : 'plain',
        );
      }
      write(
        g,
        learned
          ? say('w.learned', {
              shown: say(`hold.${learned.shown}`),
              real: say(`hold.${learned.real}`),
            })
          : say('w.unknown'),
        180,
        446,
        13,
        '#5a3d1e',
        'center',
        true,
        340,
      );
      write(g, say('w.power'), 14, 465, 13, '#33261a', 'left');
      for (let i = 0; i < game.maxPower; i++) {
        g.fillStyle = i < game.power ? '#d8622b' : '#cdbb98';
        g.fillRect(48 + i * 20, 460, 16, 10);
      }
    },
  };

  function balance(g: Ctx, k: number) {
    const lean = before.lean + (game.last?.move ?? 0) * k;
    const show = game.last ? (k < 1 ? lean : game.lean) : game.lean;
    box(g, 30, 168, 300, 30, 'rgba(255,250,238,0.95)', '#a07a4a');
    g.fillStyle = '#c9b48e';
    for (let i = -TIP_OVER; i <= TIP_OVER; i++) g.fillRect(180 + i * 27 - 1, 174, 2, 18);
    const w = Math.max(-TIP_OVER, Math.min(TIP_OVER, show)) * 27;
    g.fillStyle = w >= 0 ? '#5fae63' : '#d8622b';
    g.fillRect(180 + Math.min(0, w), 177, Math.abs(w), 12);
    write(g, '🔵', 18, 183, 16);
    write(g, '🔴', 342, 183, 16);
    for (let i = 0; i < BOUTS; i++) {
      write(g, i < game.won ? '🏅' : '○', 42 + i * 24, 212, 15, '#7a5a30');
      write(g, i < game.lost ? '🏅' : '○', 318 - i * 24, 212, 15, '#7a5a30');
    }
  }

  function fighters(g: Ctx, t: number, now: number) {
    const moving = t < 1;
    const l = game.last;
    const swing = moving && l ? Math.sin(Math.min(1, t) * Math.PI) * Math.sign(l.move) : 0;
    const breath = isCalm() ? 0 : Math.sin(now / 420) * 1.2;
    const { hold, twitch, tired } = game.show;
    // 상대의 몸짓: 밀기는 앞으로 숙이고, 들기는 낮추고, 당기기는 뒤로 젖힌다
    const turn = moving ? 0 : tired ? 0.05 : [-0.34, 0, 0.32][hold]!;
    const low = !moving && !tired && hold === 1 ? 14 : 0;
    const twitching = twitch && !moving && !isCalm() ? Math.abs(Math.sin(now / 90)) * 5 : 0;
    const shift = swing * 26 + (game.lean - (moving ? (l?.move ?? 0) * (1 - t) : 0)) * 5;
    person(g, HERO, 138 + shift, 300 + breath, 3, { look: 1, turn: 0.16 + swing * 0.3 });
    person(
      g,
      rival,
      226 + shift + (hold === 0 && !moving ? -8 : 0),
      300 - breath + low - twitching,
      3,
      {
        look: -1,
        turn: turn + (moving ? swing * 0.4 : 0),
      },
    );
    // 샅바
    g.fillStyle = '#d8452b';
    g.fillRect(166 + shift, 318, 34, 7);
    if (moving) return;
    if (tired) write(g, '💨', 280 + shift, 246, 30);
    else {
      write(g, ARROW[hold]!, 284 + shift, 250, 30);
      if (twitch) write(g, '❗', 312 + shift, 246, 28);
    }
  }
}
