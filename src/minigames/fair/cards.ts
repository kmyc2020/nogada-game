/**
 * 그림패(M9-20d): 패를 엎어 내며 그림을 말하고, 상대의 말은 믿거나 뒤집는다. 규칙은 core/cardPlay.
 * 뒤집어 본 몸짓과 상대가 뒤집은 때를 수첩에 적어 줄 뿐, 거짓인지 짚어 주지 않는다. 그것을 읽는 것이 이 판의 재미다.
 */
import { cue } from '../../audio/cue';
import {
  answerCard,
  canCall,
  cardOf,
  cardsWon,
  full,
  GESTURES,
  peeked,
  sayable,
  stakes,
  startCards,
  tellCard,
  type CardGame,
  type CardSetup,
  type Gesture,
} from '../../core/cardPlay';
import type { Look } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import {
  box,
  ease,
  person,
  ribbon,
  write,
  type Board,
  type Btn,
  type Ctx,
  type Say,
} from './frame';

/** 귀띔 한 줄의 글자 수. 두 줄까지만 보인다 */
export const TIP_WIDTH = 33;
const SHOW_MS = 1150;
const FACE: Record<Gesture, string> = { calm: '😐', away: '🙄', laugh: '😄', cough: '😷' };
/** 그림의 세기마다 테두리 빛깔 */
const EDGE = ['#7a9a5a', '#7a9a5a', '#c98a2a', '#c2452f'];

export function cardBoard(setup: CardSetup, look: Look, say: Say, tip: string | null): Board {
  let game = startCards(setup);
  let before = game;
  let shown = -Infinity;
  let clock = 0;
  let picked: number | null = null;
  const claims = sayable(game, setup.deck);

  const go = (next: CardGame) => {
    before = game;
    game = next;
    shown = clock;
    picked = null;
    const l = game.last!;
    const good = l.by === 'me' ? !(l.called && l.lie) : l.called && l.lie;
    cue(l.called ? (good ? 'good' : 'hurt') : 'tap');
  };
  const name = (id: string) => cardOf(game, id).name;

  return {
    won: () => cardsWon(game),
    busy: (now) => now < shown + SHOW_MS,
    inspect: () => ({ game, picked }),
    buttons() {
      // 결과를 보여 주는 동안에는 다음 말이 새지 않게 비워 둔다
      if (clock < shown + SHOW_MS) return [];
      if (game.told) {
        const s = stakes(game, game.told.claim);
        return [
          {
            id: 'call',
            x: 10,
            y: 482,
            w: 340,
            h: 70,
            label: say('c.call'),
            sub: canCall(game)
              ? say('c.callSub', { risk: -s.right, lose: -s.wrong })
              : say('c.hushed'),
            tone: 'warn',
            off: !canCall(game),
            press: () => go(answerCard(game, true)),
          },
          {
            id: 'believe',
            x: 10,
            y: 562,
            w: 340,
            h: 66,
            label: say('c.believe'),
            sub:
              game.me.guard && cardOf(game, game.told.claim).hit
                ? say('c.guarded')
                : cardOf(game, game.told.claim).his,
            tone: 'main',
            press: () => go(answerCard(game, false)),
          },
        ];
      }
      const hand = game.me.hand.map((_, i): Btn => ({
        id: `hand-${i}`,
        x: 10 + i * 115,
        y: 398,
        w: 110,
        h: 78,
        label: '',
        bare: true,
        press: () => (picked = i),
      }));
      if (picked === null) return hand;
      const at = picked;
      const truth = game.me.hand[at]!;
      return [
        ...hand,
        ...claims.map((id, i): Btn => {
          const c = cardOf(game, id);
          const real = id === truth || !!cardOf(game, truth).wild;
          return {
            id: `say-${id.slice(5)}`,
            x: 10 + (i % 3) * 115,
            y: 484 + Math.floor(i / 3) * 74,
            w: 110,
            h: 68,
            label: `${c.emoji} ${c.name}`,
            sub: say(real ? 'c.true' : 'c.lie', { n: c.risk }),
            tone: real ? 'main' : 'plain',
            press: () => go(tellCard(game, at, id)),
          };
        }),
      ];
    },
    draw(g, _view, now) {
      clock = now;
      const t = Math.min(1, (now - shown) / SHOW_MS);
      room(g);
      seat(g, t, now);
      beans(g, 'him', 196, 44, t);
      beans(g, 'me', 10, 44, t);
      notebook(g);
      hand(g, t < 1);
      if (!game.told && picked === null && t >= 1 && cardsWon(game) === null)
        write(g, say('c.pick'), 180, 520, 15, '#ffe9b8');
    },
  };

  function room(g: Ctx) {
    g.fillStyle = '#6b4a30';
    g.fillRect(0, 0, 360, 640);
    g.fillStyle = '#8a6240';
    g.fillRect(0, 36, 360, 176);
    g.fillStyle = '#f1e2bd';
    for (const x of [18, 126, 234]) {
      g.fillRect(x, 72, 96, 98);
      g.strokeStyle = '#7a5230';
      g.lineWidth = 2;
      for (let i = 0; i <= 4; i++) {
        g.beginPath();
        g.moveTo(x + i * 24, 72);
        g.lineTo(x + i * 24, 170);
        g.moveTo(x, 72 + i * 24.5);
        g.lineTo(x + 96, 72 + i * 24.5);
        g.stroke();
      }
    }
    // 상
    box(g, -10, 204, 380, 50, '#a8743a', '#6a4424', 6);
  }

  /** 상대와 그가 한 말, 상 위의 패 */
  function seat(g: Ctx, t: number, now: number) {
    const l = t < 1 ? game.last : null;
    // 결과를 보여 주는 동안에는 방금 끝난 말을 보인다
    const told = l ? (l.by === 'him' ? l : null) : game.told;
    const mood: Gesture | null = told?.gesture ?? null;
    const away = mood === 'away';
    const hop = mood === 'laugh' && !isCalm() ? Math.abs(Math.sin(now / 170)) * 4 : 0;
    const shake = mood === 'cough' && !isCalm() ? Math.sin(now / 45) * 1.6 : 0;
    person(g, look, 276 + shake, 160, 3, { look: away ? 1 : -1, hop });
    // 상이 몸 앞을 가린다
    box(g, -10, 204, 380, 50, '#a8743a', '#6a4424', 6);
    if (mood) {
      box(g, 304, 84, 46, 46, '#fff8e8', '#a07a4a', 14);
      write(g, FACE[mood], 327, 108, 27);
    }
    if (told) {
      const c = cardOf(game, told.claim);
      box(g, 14, 80, 186, 58, '#fffdf4', '#a07a4a', 14);
      write(g, c.emoji, 44, 110, 32);
      write(g, say('c.says', { name: c.name }), 72, 101, 18, '#33261a', 'left', true, 122);
      write(g, c.his, 72, 122, 11.5, '#7a5a3a', 'left', false, 122);
    }
    // 상 위의 패: 뒤집었거나 엿보았으면 앞이 보인다
    const on = l ?? game.told;
    if (on) {
      const open = l ? l.called || (l.by === 'me' && t < 1) : peeked(game);
      const flip = l?.called ? Math.abs(Math.cos(Math.min(1, t * 3) * Math.PI)) : 1;
      g.save();
      g.translate(l?.by === 'me' ? 100 : 180, 206);
      g.scale(Math.max(0.05, flip), 1);
      card(g, open && t > 0.16 ? on.card : null, -27, -36, 54, 72);
      g.restore();
      if (!l && open) write(g, '🐦', 216, 182, 20);
    }
    message(g, l);
  }

  function message(g: Ctx, l: CardGame['last']) {
    if (l) {
      const who = l.by === 'me' ? 'me' : 'him';
      const kind = l.called ? (l.lie ? 'caught' : 'right') : 'believed';
      const change = [
        l.me && say('c.mine', { n: signed(l.me) }),
        l.him && say('c.his', { n: signed(l.him) }),
        l.blocked && say('c.blocked'),
      ]
        .filter(Boolean)
        .join(' · ');
      const good = who === 'me' ? kind !== 'caught' : kind === 'caught';
      const tone = kind === 'believed' ? 'plain' : good ? 'good' : 'bad';
      const text = say(
        `c.did.${who}.${kind}${who === 'me' && kind === 'believed' && l.lie ? '.lie' : ''}`,
        {
          name: name(l.card),
        },
      );
      return ribbon(g, `${text}${change ? ` ${change}` : ''}`, 256, tone);
    }
    if (game.told) {
      const key = peeked(game) ? 'c.peeked' : `c.see.${game.told.gesture}`;
      return ribbon(g, say(key, { name: name(game.told.card) }), 256, 'plain');
    }
    ribbon(g, say(picked === null ? 'c.mineTurn' : 'c.sayWhat'), 256, 'plain');
  }

  /** 뒤집어 본 몸짓마다 참·거짓, 내 말을 상대가 어떻게 받았는지 */
  function notebook(g: Ctx) {
    box(g, 8, 294, 344, 98, 'rgba(255,248,228,0.97)', '#a07a4a');
    GESTURES.forEach((k, i) => {
      const x = 14 + i * 84;
      const n = game.notes[k];
      const now = clock >= shown + SHOW_MS && game.told?.gesture === k;
      if (now) box(g, x - 2, 297, 82, 34, '#ffe99a', undefined, 7);
      write(g, FACE[k], x + 13, 314, 19);
      write(
        g,
        say('c.lies', { n: n.lie }),
        x + 27,
        307,
        11.5,
        n.lie ? '#b3371f' : '#a08a68',
        'left',
      );
      write(
        g,
        say('c.truths', { n: n.truth }),
        x + 27,
        322,
        11.5,
        n.truth ? '#2f7a45' : '#a08a68',
        'left',
      );
    });
    g.fillStyle = 'rgba(120,84,40,0.35)';
    g.fillRect(16, 334, 328, 1);
    write(g, say('c.heard'), 16, 347, 11.5, '#6b4a2a', 'left');
    if (game.heard.length === 0)
      write(g, say('c.legend'), 118, 347, 11.5, '#8a6a42', 'left', false);
    game.heard.slice(-7).forEach((h, i) => {
      write(g, `${cardOf(game, h.claim).emoji}${h.called ? '🔍' : '👌'}`, 118 + i * 34, 347, 12.5);
    });
    const lines = tip ? wrap(tip, TIP_WIDTH) : [say('c.untold')];
    lines
      .slice(0, 2)
      .forEach((s, i) =>
        write(
          g,
          `${i ? '' : tip ? '💡 ' : ''}${s}`,
          180,
          lines.length > 1 ? 365 + i * 15 : 372,
          11.5,
          '#6b3f1d',
          'center',
          !!tip,
          332,
        ),
      );
  }

  function hand(g: Ctx, dim: boolean) {
    const mine = game.told || dim ? 0.72 : 1;
    game.me.hand.forEach((id, i) => {
      const x = 10 + i * 115;
      const c = cardOf(game, id);
      const on = picked === i;
      g.globalAlpha = mine;
      box(g, x, 398, 110, 78, on ? '#ffe08a' : '#fffaf0', on ? '#b9791b' : EDGE[c.risk]);
      write(g, c.emoji, x + 27, 425, 30);
      write(g, c.name, x + 76, 417, 16, '#33261a', 'center', true, 58);
      write(
        g,
        c.wild ? '✨' : say('c.risk', { n: c.risk }),
        x + 76,
        437,
        11.5,
        '#7a5a3a',
        'center',
        false,
      );
      write(g, c.say, x + 55, 462, 11, '#5a4326', 'center', false, 102);
      g.globalAlpha = 1;
    });
  }

  /** 콩과 걸려 있는 힘. 등잔은 가운데 */
  function beans(g: Ctx, who: 'me' | 'him', x: number, y: number, t: number) {
    const was = before[who].beans;
    const is = game[who].beans;
    const n = was + (is - was) * ease(t);
    const max = full(game, who);
    box(g, x, y, 154, 24, 'rgba(30,20,10,0.72)');
    if (n > 0)
      box(
        g,
        x + 2,
        y + 2,
        Math.max(10, (150 * n) / max),
        20,
        who === 'me' ? '#3f8a5a' : '#c2602b',
        undefined,
        8,
      );
    write(g, `🫘 ${say(who === 'me' ? 'c.me' : 'c.him')} ${is}`, x + 77, y + 12.5, 13, '#ffffff');
    const side = game[who];
    const on = [side.guard && '🐻', side.hush && '🦉', side.peek && '🐦'].filter(Boolean).join('');
    if (on)
      write(
        g,
        on,
        who === 'me' ? x + 4 : x + 150,
        y + 38,
        15,
        '#fff',
        who === 'me' ? 'left' : 'right',
      );
    if (who === 'me')
      write(g, `🪔 ${Math.max(0, setup.rounds - game.round)}`, 180, 56, 12, '#ffe9b8');
  }

  function card(g: Ctx, id: string | null, x: number, y: number, w: number, h: number) {
    if (id === null) {
      box(g, x, y, w, h, '#7a2f2a', '#f0d9a8', 7);
      write(g, '🎴', x + w / 2, y + h / 2, 24);
      return;
    }
    const c = cardOf(game, id);
    box(g, x, y, w, h, '#fffaf0', EDGE[c.risk], 7);
    write(g, c.emoji, x + w / 2, y + h / 2 - 8, 28);
    write(g, c.name, x + w / 2, y + h - 13, 13, '#33261a');
  }
}

const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
/** 글자 수로 두 줄에 나눈다. 낱말 가운데는 자르지 않는다 */
export function wrap(s: string, max: number): string[] {
  const out: string[] = [''];
  for (const w of s.split(' ')) {
    const line = out.at(-1)!;
    if (line && line.length + w.length >= max) out.push(w);
    else out[out.length - 1] = line ? `${line} ${w}` : w;
  }
  return out;
}
