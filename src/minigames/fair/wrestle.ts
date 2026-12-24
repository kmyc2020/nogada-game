/**
 * 씨름판: 상대의 몸짓을 보고 맞는 기술로 받는다. 어깨를 들썩이면 눈속임일 때가 많고, 버릇은 상대마다 정해져 있다.
 * 가을 장날(fairPlay)과 저녁 주막(innWrestle)이 같은 판을 쓰고, 주막은 지난 차례와 귀띔을 더 보여 준다.
 */
import { cue } from '../../audio/cue';
import {
  BOUTS,
  grapple,
  startWrestle,
  TIP_OVER,
  wrestleWon,
  type Answer,
  type FairSetup,
  type Hold,
} from '../../core/fairPlay';
import {
  grappleInn,
  innWon,
  startInn,
  styleNow,
  type InnGame,
  type InnSetup,
} from '../../core/innWrestle';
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

interface Show {
  hold: Hold | null;
  twitch: boolean;
  tired: boolean;
  yawn?: boolean;
}
/** 판이 그리는 데 쓰는 것. 두 규칙이 함께 갖고 있다 */
interface Bout {
  lean: number;
  power: number;
  maxPower: number;
  won: number;
  lost: number;
  show: Show;
  last: {
    real: Hold | null;
    answer: Answer;
    hit: boolean;
    move: number;
    rose?: boolean;
  } | null;
}
interface Rules<G extends Bout> {
  start: G;
  grapple(game: G, answer: Answer): G;
  won(game: G): boolean | null;
  /** 주막: 지난 차례와 귀띔 */
  inn?: { past(game: G): InnGame['past']; tip: string | null; changed(a: G, b: G): boolean };
}

export const wrestleBoard = (setup: FairSetup, rival: Look, say: Say): Board =>
  grappleBoard({ start: startWrestle(setup), grapple, won: wrestleWon }, rival, say);

export const innBoard = (setup: InnSetup, rival: Look, say: Say, tip: string | null): Board =>
  grappleBoard<InnGame>(
    {
      start: startInn(setup),
      grapple: grappleInn,
      won: innWon,
      inn: { past: (g) => g.past, tip, changed: (a, b) => styleNow(a) !== styleNow(b) },
    },
    rival,
    say,
  );

function grappleBoard<G extends Bout>(rules: Rules<G>, rival: Look, say: Say): Board {
  const { inn } = rules;
  let game = rules.start;
  let before = game;
  let moved = -Infinity;
  let clock = 0;
  /** 이 상대에게서 본 눈속임 */
  let learned: { shown: number; real: number } | null = null;

  const act = (answer: Answer) => {
    before = game;
    game = rules.grapple(game, answer);
    moved = clock;
    if (game.last?.hit) cue('thud');
    const real = game.last?.real;
    const shown = before.show.hold;
    if (before.show.twitch && real != null && shown !== null && real !== shown)
      learned = { shown, real };
  };

  return {
    won: () => rules.won(game),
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
      if (inn) innYard(g);
      else fairGround(g);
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
        const text = l.rose
          ? 'w.rose'
          : l.answer === 'brace'
            ? 'w.braced'
            : l.hit
              ? 'w.hit'
              : 'w.miss';
        ribbon(
          g,
          say(text, { real: l.real === null ? '' : say(`hold.${l.real}`) }),
          398,
          l.rose ? 'bad' : l.hit ? 'good' : l.answer === 'brace' ? 'plain' : 'bad',
        );
      } else {
        const { hold, tired, twitch, yawn } = game.show;
        ribbon(
          g,
          tired
            ? say('w.tired')
            : yawn
              ? say('w.yawn')
              : hold === null
                ? say('w.hidden')
                : say(twitch ? 'w.twitch' : 'w.show', { hold: say(`hold.${hold}`) }),
          398,
          tired ? 'good' : twitch || yawn || hold === null ? 'bad' : 'plain',
        );
      }
      if (inn) history(g, inn);
      else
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
      write(g, say('w.power'), 14, 467, 13, inn ? '#ffe9b8' : '#33261a', 'left');
      for (let i = 0; i < game.maxPower; i++) {
        g.fillStyle = i < game.power ? '#d8622b' : '#cdbb98';
        g.fillRect(48 + i * 20, 462, 16, 10);
      }
    },
  };

  /** 지난 차례 다섯: 보인 몸짓 ▸ 정말로 건 기술. 버릇을 읽는 실마리다 */
  function history(g: Ctx, { past, tip, changed }: NonNullable<Rules<G>['inn']>) {
    const list = past(game).slice(-5);
    const fresh = list.length === 0;
    if (fresh) {
      const again = game.won + game.lost > 0;
      const text = again && changed(before, game) ? 'w.changed' : again ? 'w.next' : 'w.read';
      write(g, say(text), 180, 446, 13, '#ffe9b8', 'center', true, 340);
    }
    list.forEach((p, i) => {
      const { hold, twitch, tired, yawn } = p.show;
      const x = 8 + i * 69;
      box(g, x, 435, 66, 22, i === list.length - 1 ? '#fff3c4' : '#e6d6b4');
      const seen = yawn ? '🥱' : hold === null ? '❔' : ARROW[hold]!;
      const real = p.real === null ? '' : ARROW[p.real]!;
      const text = tired
        ? '💨'
        : !twitch && !yawn && hold !== null && hold === p.real
          ? real
          : `${twitch ? '❗' : ''}${seen}▸${real}`;
      write(g, text, x + 33, 446.5, 13, '#33261a', 'center', true, 62);
    });
    if (!tip) return;
    // 긴 귀띔은 가운데 가까운 띄어쓰기에서 두 줄로
    const cut = tip.length > 28 ? tip.indexOf(' ', Math.floor(tip.length / 2) - 2) : -1;
    const lines = cut < 0 ? [tip] : [tip.slice(0, cut), tip.slice(cut + 1)];
    const top = 392 - lines.length * 17 - 8;
    box(g, 8, top, 344, lines.length * 17 + 8, 'rgba(38,26,48,0.86)');
    lines.forEach((line, i) =>
      write(
        g,
        `${i ? '' : '💡 '}${line}`,
        180,
        top + 12.5 + i * 17,
        12.5,
        '#ffe9b8',
        'center',
        true,
        332,
      ),
    );
  }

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
      write(g, i < game.won ? '🏅' : '○', 42 + i * 24, 212, 15, inn ? '#ffe9b8' : '#7a5a30');
      write(g, i < game.lost ? '🏅' : '○', 318 - i * 24, 212, 15, inn ? '#ffe9b8' : '#7a5a30');
    }
  }

  function fighters(g: Ctx, t: number, now: number) {
    const moving = t < 1;
    const l = game.last;
    const swing = moving && l ? Math.sin(Math.min(1, t) * Math.PI) * Math.sign(l.move) : 0;
    const breath = isCalm() ? 0 : Math.sin(now / 420) * 1.2;
    const { hold, twitch, tired, yawn } = game.show;
    // 상대의 몸짓: 밀기는 앞으로 숙이고, 들기는 낮추고, 당기기는 뒤로 젖힌다
    const turn = moving ? 0 : tired || yawn || hold === null ? 0.05 : [-0.34, 0, 0.32][hold]!;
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
        back: !moving && !tired && !yawn && hold === null,
        turn: turn + (moving ? swing * 0.4 : 0),
      },
    );
    // 샅바
    g.fillStyle = '#d8452b';
    g.fillRect(166 + shift, 318, 34, 7);
    if (moving) return;
    if (tired) write(g, '💨', 280 + shift, 246, 30);
    else if (yawn) write(g, '🥱', 280 + shift, 246, 30);
    else if (hold === null) write(g, '❔', 280 + shift, 246, 30);
    else {
      write(g, ARROW[hold]!, 284 + shift, 250, 30);
      if (twitch) write(g, '❗', 312 + shift, 246, 28);
    }
  }
}

/** 가을 장터 */
function fairGround(g: Ctx) {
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
}

/** 해 진 주막 마당: 초가지붕과 불 켜진 창 */
function innYard(g: Ctx) {
  const sky = g.createLinearGradient(0, 0, 0, 150);
  sky.addColorStop(0, '#2b2a55');
  sky.addColorStop(1, '#8a4f6a');
  g.fillStyle = sky;
  g.fillRect(0, 0, 360, 160);
  g.fillStyle = '#5c4a55';
  g.fillRect(0, 150, 360, 490);
  // 벽과 창
  g.fillStyle = '#a5825c';
  g.fillRect(34, 92, 292, 66);
  g.fillStyle = '#6b4a30';
  for (let i = 0; i < 5; i++) g.fillRect(34 + i * 71.5, 92, 6, 66);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = '#ffd98a';
    g.fillRect(52 + i * 71.5, 102, 42, 30);
    g.fillStyle = '#8a6038';
    g.fillRect(72 + i * 71.5, 102, 2, 30);
    g.fillRect(52 + i * 71.5, 116, 42, 2);
  }
  // 초가지붕
  g.fillStyle = '#b8954f';
  g.beginPath();
  g.moveTo(8, 100);
  g.quadraticCurveTo(40, 52, 110, 48);
  g.lineTo(250, 48);
  g.quadraticCurveTo(320, 52, 352, 100);
  g.closePath();
  g.fill();
  g.strokeStyle = '#97773a';
  g.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    g.beginPath();
    g.moveTo(74 + i * 19, 54);
    g.lineTo(28 + i * 28, 98);
    g.stroke();
  }
}
