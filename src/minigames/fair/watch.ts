/** 달 없는 밤 마을 지키기(M9-20c)의 판. 규칙은 core/watch.ts */
import { cue } from '../../audio/cue';
import {
  act,
  canDo,
  COLS,
  foeAt,
  gongRest,
  isLit,
  isSeen,
  ROWS,
  startWatch,
  thingAt,
  toDawn,
  type Foe,
  type PieceKind,
  type Thing,
  type WatchAct,
  type WatchSetup,
} from '../../core/watch';
import { WATCH_LIGHTS } from '../../core/watchNight';
import { isCalm } from '../../gfx/comfort';
import type { Look } from '../../data/schema';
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

export interface WatchFace {
  name: string;
  emoji: string;
  /** 펫은 그림 대신 이모지 */
  look: Look | null;
  desc: string;
}

const X0 = 10;
const Y0 = 116;
const W = 68;
const H = 54;
const MOVE_MS = 520;
const cx = (c: number) => X0 + W * c + W / 2;
const cy = (r: number) => (r < 0 ? 92 : Y0 + H * r + H / 2);
const PIECES: PieceKind[] = ['fence', 'trap', 'lamp'];
const PIECE_EMOJI = { fence: '🪵', trap: '🪤', lamp: '🏮' } as const;

export function watchBoard(
  setup: WatchSetup,
  faces: Readonly<Record<string, WatchFace>>,
  say: Say,
): Board {
  let game = startWatch(setup);
  let before = game;
  let moved = -1e9;
  let clock = 0;
  let tool: PieceKind = 'fence';
  let who = game.waiting[0]?.id ?? null;
  let note: string | null = null;

  const helperNow = () => game.waiting.find((h) => h.id === who) ?? game.waiting[0] ?? null;

  function run(a: WatchAct) {
    if (!canDo(game, a)) return false;
    before = game;
    game = act(game, a);
    moved = clock;
    const has = (type: string) => game.events.some((e) => e.type === type);
    if (has('reach')) cue('lost');
    else if (has('down') || has('hit')) cue('grab');
    return true;
  }

  function pressCell(c: number, r: number) {
    const foe = foeAt(game, c, r);
    if (foe) {
      const def = setup.foes[foe.kind];
      const seen = isSeen(game, foe);
      const ok = run({ type: 'stone', c, r });
      note = !seen
        ? say('n.dark')
        : ok
          ? `${def.emoji} ${def.name}: ${def.desc}`
          : say('n.noHands');
      return;
    }
    const thing = thingAt(game, c, r);
    if (thing) {
      if (run({ type: 'back', c, r })) {
        if (thing.kind === 'helper') who = thing.helper.id;
        note = say('n.back');
      } else note = describe(thing);
      return;
    }
    if (r < 1) {
      note = say('n.forest');
      return;
    }
    const h = game.phase === 'prep' ? helperNow() : null;
    const ok = run(h ? { type: 'helper', id: h.id, c, r } : { type: tool, c, r });
    if (ok) {
      note = null;
      who = game.waiting[0]?.id ?? null;
    } else if (tool === 'lamp' && !h && (game.hands > 0 || game.prep > 0)) note = say('n.lamps');
    else note = say(game.phase === 'prep' ? 'n.noPrep' : 'n.noHands');
  }
  const describe = (t: Thing) =>
    t.kind === 'helper'
      ? `${faces[t.helper.id]!.emoji} ${faces[t.helper.id]!.desc}`
      : say(`n.${t.kind}.desc`);

  const cells = (): Btn[] =>
    Array.from({ length: COLS * ROWS }, (_, i) => {
      const c = i % COLS;
      const r = Math.floor(i / COLS);
      return {
        id: `cell-${c}-${r}`,
        x: X0 + W * c,
        y: Y0 + H * r,
        w: W,
        h: H,
        label: '',
        bare: true,
        press: () => pressCell(c, r),
      };
    });

  function tools(): Btn[] {
    if (game.waiting.length > 0) {
      const w = 340 / game.waiting.length;
      return game.waiting.map((h, i) => ({
        id: `who-${i}`,
        x: 10 + i * w,
        y: 508,
        w: w - 5,
        h: 54,
        label: `${faces[h.id]!.emoji} ${faces[h.id]!.name}`,
        on: helperNow() === h,
        press: () => {
          who = h.id;
          note = `${faces[h.id]!.emoji} ${faces[h.id]!.desc}`;
        },
      }));
    }
    const left = game.phase === 'prep' ? game.prep : game.hands;
    const rest = gongRest(game);
    return [
      ...PIECES.map((k, i): Btn => ({
        id: `tool-${k}`,
        x: 10 + i * 86,
        y: 508,
        w: 81,
        h: 54,
        label: `${PIECE_EMOJI[k]} ${say(`n.${k}`)}`,
        sub: say(`n.${k}.sub`),
        on: tool === k && left > 0,
        press: () => {
          tool = k;
          note = say(`n.${k}.desc`);
        },
      })),
      {
        id: 'gong',
        x: 268,
        y: 508,
        w: 82,
        h: 54,
        label: `🔔 ${say('n.gong')}`,
        sub: rest > 0 ? say('n.gongRest', { n: rest }) : say('n.gongSub'),
        off: !canDo(game, { type: 'gong' }),
        press: () => {
          run({ type: 'gong' });
          note = say('n.gongDid');
        },
      },
    ];
  }

  const left = () => (game.phase === 'prep' ? game.waiting.length + game.prep : game.hands);

  return {
    won: () => (game.phase === 'won' ? true : game.phase === 'lost' ? false : null),
    lights: () => game.lights,
    busy: (now) =>
      now - moved < MOVE_MS && game.events.length + before.foes.length > 0 && stepped(),
    inspect: () => ({
      kind: 'watch',
      phase2: game.phase,
      turn: game.turn,
      lights: game.lights,
      hands: game.hands,
      prep: game.prep,
      foes: game.foes.map(({ kind, c, r, hp }) => ({ kind, c, r, hp, seen: r >= 0 })),
      things: game.things.length,
    }),
    buttons: () => [
      ...cells(),
      ...tools(),
      {
        id: 'next',
        x: 10,
        y: 570,
        w: 340,
        h: 58,
        label: say(game.phase === 'prep' ? 'n.start' : 'n.next'),
        sub:
          left() > 0
            ? say(game.phase === 'prep' ? 'n.leftPrep' : 'n.left', { n: left() })
            : say(game.phase === 'prep' ? 'n.startSub' : 'n.nextSub'),
        tone: left() > 0 ? 'plain' : 'main',
        press: () => {
          note = null;
          run({ type: 'next' });
        },
      },
    ],
    draw(g, _view, now) {
      clock = now;
      const t = ease(Math.min(1, (now - moved) / MOVE_MS));
      ground(g, now);
      for (const thing of game.things) drawThing(g, thing, now);
      for (const f of game.foes) drawFoe(g, f, t, now);
      marks(g, t);
      status(g);
      ribbon(g, note ?? headline(), 468, note ? 'plain' : tone());
    },
  };

  /** 차례가 넘어갔을 때만 기다린다. 놓을 때마다 기다리면 답답하다 */
  function stepped() {
    return game.turn !== before.turn;
  }
  function headline(): string {
    if (game.phase === 'prep')
      return game.waiting.length > 0
        ? say('n.place', { name: faces[helperNow()!.id]!.name })
        : say(game.prep > 0 ? 'n.prep' : 'n.ready');
    const e = game.events;
    const reach = e.filter((x) => x.type === 'reach').length;
    if (reach > 0) return say('n.reached', { n: before.lights - game.lights });
    const down = e.filter((x) => x.type === 'down').length;
    if (down > 0) return say('n.downs', { n: down });
    return say(game.hands > 0 ? 'n.how' : 'n.done');
  }
  function tone() {
    return game.events.some((x) => x.type === 'reach')
      ? 'bad'
      : game.events.some((x) => x.type === 'down')
        ? 'good'
        : 'plain';
  }

  function ground(g: Ctx, now: number) {
    g.fillStyle = '#10182b';
    g.fillRect(0, 0, 360, 640);
    // 숲 그늘
    g.fillStyle = '#0b1f1c';
    g.fillRect(0, 36, 360, 80);
    for (let i = 0; i < 13; i++) {
      const x = i * 30;
      g.fillStyle = i % 2 ? '#123028' : '#0e2721';
      g.beginPath();
      g.moveTo(x - 24, 116);
      g.lineTo(x, 62 + (i % 3) * 7);
      g.lineTo(x + 24, 116);
      g.fill();
    }
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const lit = isLit(game, c, r);
        const near = r >= 3;
        const dark = (r + c) % 2 === 0;
        g.fillStyle = lit
          ? dark
            ? '#8a7a3c'
            : '#968443'
          : near
            ? dark
              ? '#3f5a40'
              : '#466347'
            : dark
              ? '#1f3431'
              : '#243b37';
        g.fillRect(X0 + W * c, Y0 + H * r, W, H);
        // 지금 고른 것을 놓을 수 있는 칸
        const h = game.phase === 'prep' ? helperNow() : null;
        const can = canDo(game, h ? { type: 'helper', id: h.id, c, r } : { type: tool, c, r });
        if (!can) continue;
        g.strokeStyle = 'rgba(255,240,190,0.28)';
        g.lineWidth = 1.5;
        g.strokeRect(X0 + W * c + 4, Y0 + H * r + 4, W - 8, H - 8);
      }
    // 마을 어귀의 등불
    g.fillStyle = '#5a4128';
    g.fillRect(0, Y0 + H * ROWS, 360, 26);
    for (let i = 0; i < WATCH_LIGHTS; i++) {
      const on = i < game.lights;
      const y = Y0 + H * ROWS + 13;
      if (on) {
        g.fillStyle = `rgba(255,214,110,${isCalm() ? 0.3 : 0.26 + 0.06 * Math.sin(now / 300 + i)})`;
        g.beginPath();
        g.arc(cx(i), y, 20, 0, 7);
        g.fill();
      }
      g.globalAlpha = on ? 1 : 0.25;
      write(g, '🏮', cx(i), y, 18);
      g.globalAlpha = 1;
    }
  }

  function pips(g: Ctx, c: number, y: number, hp: number, color: string) {
    for (let i = 0; i < hp; i++) {
      g.fillStyle = '#1a120a';
      g.fillRect(cx(c) - hp * 3.5 + i * 7 - 0.5, y - 0.5, 7, 6);
      g.fillStyle = color;
      g.fillRect(cx(c) - hp * 3.5 + i * 7 + 0.5, y + 0.5, 5, 4);
    }
  }

  function drawThing(g: Ctx, t: Thing, now: number) {
    const x = cx(t.c);
    const y = cy(t.r);
    if (t.kind === 'trap') write(g, '🪤', x, y, 26);
    else if (t.kind === 'fence') {
      for (let i = -2; i <= 2; i++)
        box(g, x + i * 12 - 4.5, y - 17, 9, 32, '#a8743a', '#5a3a1a', 3);
      box(g, x - 31, y - 8, 62, 6, '#c08a4a', undefined, 2);
      box(g, x - 31, y + 4, 62, 6, '#c08a4a', undefined, 2);
      pips(g, t.c, y + 19, t.hp, '#ffd45e');
    } else if (t.kind === 'lamp') {
      g.fillStyle = 'rgba(255,214,110,0.35)';
      g.beginPath();
      g.arc(x, y, 24 + (isCalm() ? 0 : Math.sin(now / 260) * 1.5), 0, 7);
      g.fill();
      write(g, '🏮', x, y, 27);
    } else if (t.kind === 'helper') {
      const face = faces[t.helper.id]!;
      g.fillStyle = 'rgba(255,244,210,0.3)';
      g.beginPath();
      g.ellipse(x, y + 12, 26, 10, 0, 0, 7);
      g.fill();
      if (face.look) {
        person(g, face.look, x, y + 2, 1.25, { back: true });
        write(g, face.emoji, x + 21, y - 12, 15);
      } else write(g, face.emoji, x, y - 1, 30);
      pips(g, t.c, y + 20, t.hp, '#8fe3c7');
    }
  }

  function drawFoe(g: Ctx, f: Foe, t: number, now: number) {
    const old = before.foes.find((x) => x.no === f.no) ?? { c: f.c, r: -1 };
    const x = cx(old.c) + (cx(f.c) - cx(old.c)) * t;
    const y = cy(old.r) + (cy(f.r) - cy(old.r)) * t;
    const bob = isCalm() ? 0 : Math.sin(now / 240 + f.no) * 1.6;
    if (!isSeen(game, f)) {
      const blink = !isCalm() && (now / 90 + f.no * 13) % 37 < 1;
      if (!blink)
        for (const s of [-1, 1]) {
          g.fillStyle = '#ffe14a';
          g.beginPath();
          g.ellipse(x + s * 7, y + bob, 4.5, 3.4, s * 0.3, 0, 7);
          g.fill();
          g.fillStyle = '#1a120a';
          g.fillRect(x + s * 7 - 1, y + bob - 3, 2, 6);
        }
      return;
    }
    const def = setup.foes[f.kind];
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(x, y + 14, 17, 5, 0, 0, 7);
    g.fill();
    write(g, def.emoji, x, y - 2 + bob, f.kind === 'chief' ? 38 : 29);
    g.save();
    g.translate(x - cx(f.c), y - cy(f.r));
    pips(g, f.c, cy(f.r) + 18, f.hp, '#ff7a5c');
    g.restore();
  }

  /** 방금 벌어진 일을 칸 위에 잠깐 띄운다 */
  function marks(g: Ctx, t: number) {
    if (clock - moved > 900) return;
    g.globalAlpha = 1 - Math.max(0, (clock - moved - 500) / 400);
    for (const e of game.events) {
      if (e.type === 'down') write(g, '💨', cx(e.c), cy(e.r) - 12 * t, 28);
      else if (e.type === 'hit')
        write(g, `-${e.damage}`, cx(e.c) + 18, cy(e.r) - 8 - 12 * t, 18, '#ffef9a');
      else if (e.type === 'break') write(g, '💥', cx(e.c), cy(e.r), 26);
      else if (e.type === 'reach') write(g, '💢', cx(e.c), cy(ROWS - 1) + 24, 26);
    }
    g.globalAlpha = 1;
  }

  function status(g: Ctx) {
    const text = game.phase === 'prep' ? say('n.prepTime') : say('n.dawn', { n: toDawn(game) });
    write(g, text, 14, 52, 14, '#ffe9b8', 'left');
    const n = left();
    write(
      g,
      say(game.phase === 'prep' ? 'n.toPlace' : 'n.hands', { n }),
      346,
      52,
      14,
      n > 0 ? '#ffe9b8' : '#a0a8b8',
      'right',
    );
  }
}
