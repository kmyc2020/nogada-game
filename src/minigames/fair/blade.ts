/**
 * 칼 맞대기(M9-20c): 떠돌이 고수의 초식을 읽어 받아치고, 빈틈에 모은 기세만큼 벤다. 규칙은 core/blade.
 * 머리·허리·찌르기는 어디서나 같은 빛깔이다. 수첩의 초식을 보고 다음 칼을 짚는 것이 이 판의 재미라, 맞는 초식을 대신 골라 주지 않는다.
 */
import { cue } from '../../audio/cue';
import {
  answerBlade,
  bladeStyle,
  bladeWon,
  isOpening,
  MAX_SPIRIT,
  startBlade,
  type BladeAnswer,
  type BladeSetup,
  type Line,
} from '../../core/blade';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import type { WandererDef } from '../../data/schema';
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

const MOVE_MS = 620;
export const LINE_TONE = ['#d6452f', '#2f7fc4', '#2f9a5a'] as const;
type Foe = Pick<WandererDef, 'name' | 'look' | 'arm' | 'forms'>;

export function bladeBoard(setup: BladeSetup, foe: Foe, say: Say, tip: string | null): Board {
  let game = startBlade(setup);
  let before = game;
  let moved = -Infinity;
  let clock = 0;

  const act = (answer: BladeAnswer) => {
    before = game;
    game = answerBlade(game, answer);
    moved = clock;
    const kind = game.last?.kind;
    if (kind === 'parry') cue('block');
    else if (kind === 'cut') cue('heavy');
    else if (kind === 'hurt' || kind === 'trap') cue('hurt');
    else if (kind === 'dodge') cue('dash');
    else if (kind === 'saw') cue('good');
  };

  return {
    won: () => bladeWon(game),
    busy: (now) => now < moved + MOVE_MS,
    known: () => game.known,
    inspect: () => ({ game, opening: isOpening(game) }),
    buttons() {
      if (isOpening(game))
        return [
          {
            id: 'cut',
            x: 10,
            y: 490,
            w: 340,
            h: 72,
            label: say('b.cut', { n: 1 + game.spirit }),
            sub: say('b.cutSub'),
            tone: 'main',
            press: () => act('cut'),
          },
          {
            id: 'wait',
            x: 10,
            y: 572,
            w: 340,
            h: 56,
            label: say('b.wait'),
            sub: say('b.waitSub'),
            press: () => act('wait'),
          },
        ];
      return [
        ...([0, 1, 2] as const).map((i): Btn => ({
          id: `line-${i}`,
          x: 10 + i * 115,
          y: 490,
          w: 110,
          h: 72,
          label: say(`b.block.${i}`),
          sub: say(`b.when.${i}`),
          ink: LINE_TONE[i],
          press: () => act(i),
        })),
        {
          id: 'back',
          x: 10,
          y: 572,
          w: 340,
          h: 56,
          label: `${say('b.back')} ${'👣'.repeat(game.steps)}`,
          sub: say(game.steps > 0 ? 'b.backSub' : 'b.noSteps'),
          off: game.steps < 1,
          press: () => act('back'),
        },
      ];
    },
    draw(g, _view, now) {
      clock = now;
      const t = Math.min(1, (now - moved) / MOVE_MS);
      const moving = t < 1;
      clearing(g, now);
      bars(g, ease(t));
      fighters(g, t, now);
      say2(g, moving);
      notebook(g);
      spirit(g);
    },
  };

  /** 한 줄 안내: 방금 벌어진 일, 아니면 지금 보이는 자세 */
  function say2(g: Ctx, moving: boolean) {
    const l = game.last;
    if (moving && l) {
      const line = l.real === null ? '' : say(`line.${l.real}`);
      const tone = { parry: 'good', cut: 'good', saw: 'good', hurt: 'bad', trap: 'bad' } as const;
      const text = say(`b.did.${l.kind}`, { line, n: l.damage });
      return ribbon(g, text, 292, l.kind in tone ? tone[l.kind as keyof typeof tone] : 'plain');
    }
    if (isOpening(game)) return ribbon(g, say('b.opening'), 292, 'good');
    const { line, feint, flip } = game.show;
    const early = bladeStyle(game) === 'early';
    const text =
      line === null
        ? 'b.hidden'
        : feint
          ? 'b.feint'
          : early
            ? 'b.ahead'
            : flip && game.at === 0
              ? 'b.flip'
              : 'b.show';
    const tone = line === null || feint || early ? 'bad' : 'plain';
    ribbon(g, say(text, { line: line === null ? '' : say(`line.${line}`) }), 292, tone);
  }

  /** 이번 초식에서 지나간 칼과, 끝까지 본 초식들 */
  function notebook(g: Ctx) {
    box(g, 8, 332, 344, 120, 'rgba(255,248,228,0.96)', '#a07a4a');
    // 지금
    write(g, say('b.now'), 18, 347, 12.5, '#6b4a2a', 'left');
    game.past.forEach((p, i) => chip(g, 62 + i * 25, 347, p.real));
    if (!isOpening(game)) {
      const x = 62 + game.past.length * 25;
      box(g, x - 10, 337, 20, 20, '#fff', '#b59a72', 5);
      write(g, '?', x, 347.5, 13, '#8a6a42');
    } else write(g, '💨', 62 + game.past.length * 25, 347, 15);
    if (game.flip) write(g, say('b.flipped'), 344, 347, 12, '#a0341f', 'right');
    g.fillStyle = 'rgba(120,84,40,0.35)';
    g.fillRect(16, 360, 328, 1);
    foe.forms.forEach((f, i) => {
      const x = 14 + (i % 2) * 170;
      const y = 374 + Math.floor(i / 2) * 24;
      const seen = (game.known & (1 << i)) !== 0;
      const fresh = game.last?.noted === i && now2() < 1400;
      if (fresh) box(g, x - 3, y - 13, 168, 26, '#ffe99a', undefined, 6);
      write(
        g,
        seen ? f.name : say('b.unknown'),
        x + 2,
        y,
        11.5,
        seen ? '#33261a' : '#a08a68',
        'left',
        seen,
        62,
      );
      if (!seen) return;
      f.lines.forEach((l, k) => chip(g, x + 72 + k * 20, y, l, 9));
      write(g, f.trap ? '🕳️' : '💨', x + 153, y, 13);
    });
    if (tip) write(g, `💡 ${tip}`, 180, 441, 11.5, '#6b3f1d', 'center', true, 330);
  }
  function now2() {
    return clock - moved;
  }

  function chip(g: Ctx, x: number, y: number, line: Line, r = 10) {
    box(g, x - r, y - r, r * 2, r * 2, LINE_TONE[line], undefined, 5);
    write(g, say(`line.short.${line}`), x, y + 0.5, r * 1.25, '#ffffff');
  }

  /** 기세 */
  function spirit(g: Ctx) {
    write(g, say('b.spirit'), 14, 470, 13, '#ffe9b8', 'left');
    for (let i = 0; i < MAX_SPIRIT; i++) {
      g.globalAlpha = i < game.spirit ? 1 : 0.22;
      write(g, '🔥', 58 + i * 22, 469, 16);
      g.globalAlpha = 1;
    }
    write(g, say('b.spiritSub'), 346, 470, 12, '#ffe9b8', 'right', false, 190);
  }

  function bars(g: Ctx, k: number) {
    for (let i = 0; i < game.maxHp; i++) {
      g.globalAlpha = i < game.hp ? 1 : 0.22;
      write(g, '❤️', 20 + i * 19, 54, 15);
      g.globalAlpha = 1;
    }
    const hp = before.foeHp + (game.foeHp - before.foeHp) * k;
    const share = Math.max(0, hp) / setup.foe.hp;
    box(g, 196, 45, 154, 18, 'rgba(30,20,10,0.7)');
    if (share > 0) box(g, 198, 47, Math.max(10, 150 * share), 14, '#d8622b', undefined, 6);
    write(g, `${game.foeHp} / ${setup.foe.hp}`, 273, 54.5, 12, '#ffffff');
  }

  function fighters(g: Ctx, t: number, now: number) {
    const moving = t < 1;
    const l = moving ? game.last : null;
    const thrust = l ? Math.sin(t * Math.PI) : 0;
    const breath = isCalm() ? 0 : Math.sin(now / 430) * 1.3;
    const hero = { x: 112, y: 214 + breath, turn: 0 };
    const him = { x: 250, y: 214 - breath, turn: 0 };
    const attack = l && l.real !== null;
    if (attack) him.x -= thrust * 52;
    if (l?.kind === 'dodge') hero.x -= thrust * 44;
    if (l?.kind === 'hurt' || l?.kind === 'trap') hero.turn = -0.3 * thrust;
    if (l?.kind === 'cut' || l?.kind === 'trap') hero.x += thrust * 74;
    if (l?.kind === 'cut') him.turn = 0.35 * thrust;
    if (l?.kind === 'trap') him.x -= thrust * 20;
    const { line, feint } = game.show;
    const hidden = !moving && !isOpening(game) && line === null;
    const tired = !moving && isOpening(game);
    if (feint && !moving && !isCalm()) him.y -= Math.abs(Math.sin(now / 95)) * 5;
    if (tired) him.turn = 0.16;
    // 내 칼
    const mine = l?.kind === 'cut' || l?.kind === 'trap' ? 0.3 - thrust * 1.7 : -0.35;
    person(g, HERO, hero.x, hero.y, 2.9, { look: 1, turn: hero.turn });
    weapon(g, 'sword', hero.x + 24, hero.y + 4, mine, 1);
    person(g, foe.look, him.x, him.y, 2.9, { look: -1, back: hidden, turn: him.turn });
    // 상대의 칼: 머리는 치켜들고, 허리는 옆으로 뉘고, 찌르기는 나를 겨눈다
    const pose = attack ? l.real : line;
    const angle = tired ? 2.5 : pose === null ? 2.9 : [-0.5, 0.95, -1.5][pose]!;
    const lift = pose === null ? 6 : [-26, 14, 0][pose]!;
    if (!hidden)
      weapon(
        g,
        foe.arm,
        him.x - 24,
        him.y + lift,
        angle + (attack && pose !== 2 ? thrust * 1.1 : 0),
        -1,
      );
    // 칼이 올 곳(보이는 대로)
    if (!moving && line !== null) {
      const y = hero.y + [-42, 6, -14][line]!;
      g.strokeStyle = LINE_TONE[line];
      g.lineWidth = 4;
      g.setLineDash(feint || bladeStyle(game) === 'early' ? [5, 5] : []);
      g.beginPath();
      if (line === 2) g.arc(hero.x + 4, y, 13, 0, 7);
      else g.ellipse(hero.x, y, 38, 11, 0, 0, 7);
      g.stroke();
      g.setLineDash([]);
      box(g, 212, 92, 76, 28, '#fff8e8', LINE_TONE[line]);
      write(g, say(`line.${line}`), 250, 106.5, 17, LINE_TONE[line]);
      if (feint) write(g, '❗', 304, 106, 24);
    } else if (hidden) write(g, '❔', 250, 108, 28);
    else if (tired) write(g, '💨', 290, 128, 30);
    if (!l) return;
    if (l.kind === 'parry') {
      const y = 214 + [-34, 6, -10][l.real!]!;
      spark(g, 172, y, t, '#fff3a8');
      write(g, '챙!', 172, y - 34, 22, '#fff8dc');
    } else if (l.kind === 'cut') {
      spark(g, him.x, him.y - 10, t, '#ffb347');
      write(g, `-${l.damage}`, him.x, 122 - t * 14, 30, '#fff3c4');
    } else if (l.kind === 'hurt' || l.kind === 'trap') {
      write(g, `-${l.damage} ❤️`, hero.x, 122 - t * 14, 24, '#ffd0c4');
    }
  }
}

function spark(g: Ctx, x: number, y: number, t: number, color: string) {
  if (isCalm()) return;
  g.strokeStyle = color;
  g.lineWidth = 3;
  g.globalAlpha = 1 - t;
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3;
    const [r0, r1] = [8 + t * 22, 16 + t * 40];
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    g.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** 손에 쥔 것. angle 0이면 위로 서 있고, side는 바라보는 쪽 */
export function weapon(
  g: Ctx,
  arm: WandererDef['arm'],
  x: number,
  y: number,
  angle: number,
  side: 1 | -1,
) {
  g.save();
  g.translate(x, y);
  g.rotate(-angle * side);
  g.lineCap = 'round';
  const stick = (from: number, to: number, width: number, color: string, dx = 0) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(dx, from);
    g.lineTo(dx, to);
    g.stroke();
  };
  if (arm === 'staff') {
    stick(30, -62, 7, '#8a5a2b');
    stick(-54, -62, 8, '#c9a35a');
  } else if (arm === 'spear') {
    stick(34, -60, 5, '#7a4a28');
    g.fillStyle = '#dfe6ee';
    g.beginPath();
    g.moveTo(-7, -58);
    g.lineTo(0, -82);
    g.lineTo(7, -58);
    g.fill();
    g.fillStyle = '#c0392b';
    g.fillRect(-5, -60, 10, 7);
  } else if (arm === 'fan') {
    g.fillStyle = '#f0c6de';
    g.strokeStyle = '#8a3a68';
    g.lineWidth = 1.6;
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(0, 4);
      g.arc(0, 4, 50, -Math.PI / 2 + (i - 0.5) * 0.24, -Math.PI / 2 + (i + 0.5) * 0.24);
      g.closePath();
      g.fill();
      g.stroke();
    }
  } else {
    for (const dx of arm === 'twin' ? [-7, 7] : [0]) {
      stick(12, 2, 7, '#5c3d20', dx);
      stick(0, -52, 6, '#dfe6ee', dx);
      stick(0, -50, 1.6, '#ffffff', dx);
      g.fillStyle = '#c9a02c';
      g.fillRect(dx - 8, -1, 16, 4);
    }
  }
  g.restore();
}

/** 노을 진 숲속 빈터 */
function clearing(g: Ctx, now: number) {
  const sky = g.createLinearGradient(0, 36, 0, 190);
  sky.addColorStop(0, '#3c3a68');
  sky.addColorStop(1, '#e08a5c');
  g.fillStyle = sky;
  g.fillRect(0, 0, 360, 200);
  g.fillStyle = '#ffd59a';
  g.beginPath();
  g.arc(180, 150, 34, 0, 7);
  g.fill();
  for (const [y, h, color] of [
    [176, 74, '#5a4668'],
    [196, 58, '#35384f'],
  ] as const) {
    g.fillStyle = color;
    for (let i = -1; i < 11; i++) {
      const x = i * 38 + (h % 3) * 9;
      const top = y - h - ((i * 37) % 23);
      g.beginPath();
      g.moveTo(x - 24, y);
      g.lineTo(x, top);
      g.lineTo(x + 24, y);
      g.fill();
    }
    g.fillRect(0, y - 1, 360, 30);
  }
  g.fillStyle = '#6f7a48';
  g.fillRect(0, 196, 360, 130);
  g.fillStyle = '#83904f';
  g.beginPath();
  g.ellipse(180, 256, 172, 38, 0, 0, 7);
  g.fill();
  g.fillStyle = '#2e2438';
  g.fillRect(0, 326, 360, 314);
  if (isCalm()) return;
  // 떨어지는 잎
  for (let i = 0; i < 7; i++) {
    const t = (now / 5200 + i * 0.143) % 1;
    g.fillStyle = ['#e8a33c', '#d8622b', '#c9c24a'][i % 3]!;
    g.save();
    g.translate(((i * 61 + t * 90) % 380) - 10, 60 + t * 220);
    g.rotate(t * 9 + i);
    g.fillRect(-4, -2, 8, 4);
    g.restore();
  }
}
