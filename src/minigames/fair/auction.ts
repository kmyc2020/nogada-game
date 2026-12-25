/**
 * 궤짝 경매(M9-30d): 안에 몇 개 들었는지 모르는 궤짝을 두고 맞수 셋과 값을 부른다. 값은 '몇 개 값'.
 * 맞수의 주머니와 손을 떼는 때, 허풍쟁이의 땀이 귀띔이다. 규칙은 core/auctionPlay
 */
import { cue } from '../../audio/cue';
import {
  call,
  fold,
  isSweating,
  LEAP,
  makeLots,
  rivalsTurn,
  startLot,
  type AuctionGame,
  type AuctionSetup,
} from '../../core/auctionPlay';
import { MAX_IN } from '../../core/feud';
import { isCalm } from '../../gfx/comfort';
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

const CALL_MS = 650;
const OPEN_MS = 900;
/** 개수를 재는 자: 1에서 이만큼까지 */
const TOP = MAX_IN + 2;
const RULE_X = (n: number) => 24 + ((n - 1) * 312) / (TOP - 1);

export function auctionBoard(setup: AuctionSetup, say: Say): Board {
  const lots = makeLots(setup.seed);
  const bids: (number | null)[] = [];
  let money = setup.money;
  let peeks = setup.peeks;
  let peeked = false;
  let clock = 0;
  let acted = -Infinity;
  let done = false;
  /** 내가 부른 직후의 모습. 잠깐 이대로 보여 주고 맞수의 대답을 보인다 */
  let mid: AuctionGame | null = null;
  let game = rivalsTurn(startLot(lots[0]!));
  const no = () => bids.length;
  const item = () => setup.lots[Math.min(no(), lots.length - 1)]!;
  const budget = () => Math.floor(money / item().unit);
  const waiting = (now: number) => now < acted + (mid ? CALL_MS : 0);
  const gain = () =>
    bids.reduce<number>(
      (n, p, i) => n + (p === null ? 0 : (lots[i]!.inside - p) * setup.lots[i]!.unit),
      0,
    );
  const settle = () => {
    if (game.over) cue(game.sold === 'me' && game.price <= game.lot.inside ? 'good' : 'tap');
  };
  const shout = (leap: boolean) => {
    mid = call(game, leap);
    game = rivalsTurn(mid);
    acted = clock;
    settle();
  };
  const next = () => {
    const mine = game.sold === 'me';
    if (mine) money -= game.price * item().unit;
    bids.push(mine ? game.price : null);
    if (bids.length === lots.length) {
      done = true;
      return;
    }
    game = rivalsTurn(startLot(lots[bids.length]!));
    mid = null;
    peeked = false;
  };

  return {
    won: () => (done ? gain() > 0 : null),
    busy: waiting,
    aside: () => say('a.money', { n: Math.max(0, budget()) }),
    // 속을 본 궤짝은 넘기지 않고 나가도 산 것이다
    bids: () =>
      lots.map((_, i) => bids[i] ?? (i === no() && game.sold === 'me' ? game.price : null)),
    inspect: () => ({
      no: no(),
      price: game.price,
      holder: game.holder,
      sold: game.sold,
      open: game.over,
      peeked,
      bids,
    }),
    buttons() {
      if (done) return [];
      if (game.over)
        return [
          {
            id: 'next',
            x: 8,
            y: 560,
            w: 344,
            h: 60,
            label: say(no() + 1 < lots.length ? 'a.next' : 'a.end'),
            tone: 'main',
            press: next,
          },
        ];
      const up = (n: number) => game.price + n > budget();
      const list: Btn[] = [
        {
          id: 'call',
          x: 8,
          y: 470,
          w: 168,
          h: 66,
          label: say('a.call', { n: game.price + 1 }),
          sub: say(up(1) ? 'a.poor' : 'a.callSub'),
          tone: 'main',
          off: up(1),
          press: () => shout(false),
        },
        {
          id: 'leap',
          x: 184,
          y: 470,
          w: 168,
          h: 66,
          label: say('a.leap', { n: game.price + LEAP }),
          sub: say(up(LEAP) ? 'a.poor' : 'a.leapSub'),
          off: up(LEAP),
          press: () => shout(true),
        },
        {
          id: 'peek',
          x: 8,
          y: 546,
          w: 168,
          h: 66,
          label: say('a.peek', { n: peeks }),
          sub: say('a.peekSub'),
          off: peeks < 1 || peeked,
          press: () => {
            peeks--;
            peeked = true;
          },
        },
        {
          id: 'fold',
          x: 184,
          y: 546,
          w: 168,
          h: 66,
          label: say('a.fold'),
          sub: say('a.foldSub'),
          press: () => {
            mid = null;
            game = fold(game);
            acted = clock;
          },
        },
      ];
      return list;
    },
    draw(g, _view, now) {
      clock = now;
      const see = mid && now < acted + CALL_MS ? mid : game;
      g.fillStyle = '#6b4a35';
      g.fillRect(0, 0, 360, 640);
      g.fillStyle = '#8a6246';
      for (let x = 0; x < 360; x += 40) g.fillRect(x, 36, 38, 420);
      lanternRow(g, 40, now);
      chest(g, now, see);
      ruler(g, see);
      setup.people.forEach((p, i) => bidder(g, p, i, see, now));
      ribbon(g, line(see), 424, see.over ? (see.sold === 'me' ? tone() : 'plain') : 'plain');
    },
  };

  function tone(): 'good' | 'bad' {
    return game.price <= game.lot.inside ? 'good' : 'bad';
  }

  function line(see: AuctionGame): string {
    if (see.over) {
      if (see.sold === null) return say('a.none');
      if (see.sold !== 'me')
        return say(see.price > see.lot.inside ? 'a.lucky' : 'a.lost', {
          name: setup.people[see.sold]!.name,
          n: see.price,
        });
      const d = see.lot.inside - see.price;
      return say(d > 0 ? 'a.gain' : d < 0 ? 'a.loss' : 'a.flat', { n: Math.abs(d) });
    }
    if (see.holder === 'me') return say('a.wait');
    if (see.holder === null) return say('a.quiet');
    return say('a.his', { name: setup.people[see.holder]!.name, n: see.price });
  }

  function chest(g: Ctx, now: number, see: AuctionGame) {
    const it = item();
    box(g, 40, 84, 280, 128, '#fff3da', '#c9a06a', 14);
    write(
      g,
      say('a.lot', { no: Math.min(no() + 1, lots.length), all: lots.length, name: it.name }),
      180,
      102,
      15,
      '#33261a',
      'center',
      true,
      264,
    );
    if (!see.over) {
      write(g, '🧰', 130, 160, 58);
      write(g, it.emoji, 226, 148, 36);
      write(g, say('a.unit', { n: it.unit }), 226, 184, 13, '#6b4a30', 'center', true, 120);
      return;
    }
    const k = isCalm() ? 1 : ease((now - acted - (mid ? CALL_MS : 0)) / OPEN_MS);
    const n = see.lot.inside;
    const row = Math.min(n, 5);
    for (let i = 0; i < Math.ceil(n * k); i++) {
      const line = Math.floor(i / 5);
      const inRow = line ? n - 5 : row;
      write(g, it.emoji, 180 + ((i % 5) - (inRow - 1) / 2) * 46, 138 + line * 34, 28);
    }
    write(g, say('a.inside', { n }), 180, 200, 14, '#b3402a');
  }

  /** 1에서 12까지의 자. 내 어림을 칠하고 지금 값을 꽂는다 */
  function ruler(g: Ctx, see: AuctionGame) {
    const { lot } = see;
    const low = peeked ? lot.peekLow : lot.low;
    const high = peeked ? lot.peekHigh : lot.high;
    box(g, 8, 220, 344, 62, 'rgba(255,250,238,0.95)', '#c9a06a');
    g.fillStyle = peeked ? '#8fd0a0' : '#ffe08a';
    g.fillRect(RULE_X(low) - 12, 244, RULE_X(high) - RULE_X(low) + 24, 20);
    for (let n = 1; n <= TOP; n++)
      write(g, `${n}`, RULE_X(n), 255, 14, n >= low && n <= high ? '#33261a' : '#a89a86');
    write(
      g,
      say(peeked ? 'a.sure' : 'a.guess', { n: low === high ? low : `${low}~${high}` }),
      180,
      232,
      12.5,
      '#6b4a30',
    );
    if (see.price > 0) {
      const x = RULE_X(Math.min(see.price, TOP));
      g.strokeStyle = '#b3402a';
      g.lineWidth = 2.5;
      g.strokeRect(x - 12, 243, 24, 22);
      write(g, say('a.now', { n: see.price }), Math.max(34, Math.min(326, x)), 274, 12, '#b3402a');
    }
    if (see.over) {
      g.strokeStyle = '#1f7a3f';
      g.lineWidth = 2.5;
      g.strokeRect(RULE_X(lot.inside) - 9, 246, 18, 16);
    }
  }

  function bidder(
    g: Ctx,
    { name, look }: AuctionSetup['people'][number],
    i: number,
    see: AuctionGame,
    now: number,
  ) {
    const x = 62 + i * 118;
    const on = see.in[i]!;
    const holds = see.holder === i;
    box(g, x - 54, 290, 108, 128, holds ? '#ffe7b0' : '#f2e2c6', holds ? '#b9791b' : '#c9a06a', 12);
    g.globalAlpha = on ? 1 : 0.4;
    const hop = holds && !isCalm() ? Math.abs(Math.sin(now / 160)) * 5 : 0;
    person(g, look, x, 346, 1.7, { hop, back: !on });
    g.globalAlpha = 1;
    const purse = see.lot.bidders[i]!.purse;
    write(g, purse > 8 ? '💰💰' : purse > 5 ? '💰' : '👛', x + 30, 304, 15);
    write(g, on ? (holds ? '🙋' : '🤔') : '🙅', x - 34, 306, 20);
    if (on && isSweating(see, i)) write(g, '💦', x + 28, 332, 20);
    write(g, name, x, 386, 13, '#33261a', 'center', true, 100);
    write(g, say(`a.mind.${i}`), x, 404, 12, '#6b4a30', 'center', false, 102);
  }
}
