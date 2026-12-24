/**
 * 물의 주인과 겨루기(M9-20a). 규칙은 core/lordFight, 여기서는 고비마다 다른 물을 그리고 고르게 한다.
 * 시간 제한이 없다. 성과는 이겼는지뿐이고 상은 코어가 준다.
 */
import { cue } from '../../audio/cue';
import {
  canDo,
  COLS,
  isEdge,
  isRough,
  lordWon,
  playLord,
  RAGE_MAX,
  ROWS,
  startLord,
  type LordAct,
  type LordGame,
} from '../../core/lordFight';
import type { LordRules } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import { defineMinigame } from '../engine/host';
import type { Scene, SceneContext } from '../engine/types';
import {
  box,
  buttonPad,
  ease,
  person,
  ribbon,
  words,
  write,
  type Btn,
  type Ctx,
} from '../fair/frame';
import { drawLord, type LordArt } from './fish';

export interface LordPlan {
  seed: string;
  rules: LordRules;
  name: string;
  art: LordArt;
  /** 크기(cm) */
  size: number;
}
export interface LordResult {
  won: boolean;
}

const SHOW_MS = 620;
const HELLO_MS = 2600;
const STAGE_MS = 1700;
const ARROW = ['⬅️', '⬇️', '➡️'] as const;
const WAYS = [0, 1, 2] as const;
/** 가두기 판의 칸 */
const HEX = { x: 24, y: 78, w: 48, h: 50 };
const cellAt = (cell: number) => {
  const r = Math.floor(cell / COLS);
  return {
    x: HEX.x + (cell % COLS) * HEX.w + (r % 2) * (HEX.w / 2),
    y: HEX.y + r * HEX.h,
  };
};

export function createLordScene(plan: LordPlan, ctx: SceneContext<LordResult>): Scene<LordResult> {
  const say = words(ctx.labels);
  const pad = buttonPad();
  const calm = isCalm();
  let game: LordGame = startLord(plan.rules, plan.seed);
  /** 움직임을 보여 주는 동안 보이는 앞 상태 */
  let before = game;
  let now = 0;
  let actAt = -9999;
  let stageAt = 0;
  let overAt: number | null = null;
  let finished = false;
  let cursor: number | null = null;

  const showing = () => now - actAt < SHOW_MS;
  const hello = () => now < HELLO_MS;
  const banner = () =>
    game.stage > 0 && game.stage < 3 && now >= stageAt && now < stageAt + STAGE_MS;
  const busy = () => showing() || hello() || (stageAt > 0 && now < stageAt + STAGE_MS);
  /** 지금 보여 줄 고비. 넘긴 순간에는 앞 고비의 마지막 모습을 마저 보여 준다 */
  const shown = () => (showing() ? before.stage : Math.min(game.stage, 2));

  function act(what: LordAct) {
    if (!canDo(game, what)) return;
    before = game;
    game = playLord(game, what);
    actAt = now;
    for (const b of game.beats) {
      if (b.type === 'held') cue(b.ok ? 'block' : 'snap');
      else if (b.type === 'watched') cue('splash');
      else if (b.type === 'swam') cue('throw');
      else if (b.type === 'caged') cue('great');
      else if (b.type === 'hid' || b.type === 'worn') cue('snap');
      else if (b.type === 'reeled') cue('reel');
      else if (b.type === 'slacked') cue('dash');
      else if (b.type === 'leapt') cue('roar');
      else if (b.type === 'stage' && b.to < 3) stageAt = now + SHOW_MS;
    }
  }

  function buttons(): Btn[] {
    if (lordWon(game) !== null) return [];
    if (game.stage === 0) {
      const list: Btn[] = WAYS.map((way) => ({
        id: `hold-${way}`,
        x: 8 + way * 116,
        y: 482,
        w: 112,
        h: 74,
        label: `${ARROW[way]} ${say(`way.${way}`)}`,
        sub: say('hold'),
        press: () => act({ do: 'hold', way }),
      }));
      list.push({
        id: 'watch',
        x: 60,
        y: 570,
        w: 240,
        h: 56,
        label: say('watch'),
        sub: game.watch > 0 ? say('watchSub', { n: game.watch }) : say('watchNo'),
        off: game.watch === 0,
        press: () => act({ do: 'watch' }),
      });
      return list;
    }
    if (game.stage === 1) return [];
    const [low, high] = isRough(game) ? [3, 4] : [1, 2];
    const half = [Math.floor(low / 2), Math.floor(high / 2)];
    return [
      {
        id: 'reel',
        x: 8,
        y: 482,
        w: 170,
        h: 74,
        label: say('reel'),
        sub: say('reelSub', { low, high }),
        tone: game.rage + high >= RAGE_MAX && game.dist > 3 ? 'warn' : 'main',
        press: () => act({ do: 'reel' }),
      },
      {
        id: 'ease',
        x: 182,
        y: 482,
        w: 170,
        h: 74,
        label: say('ease'),
        sub: say('easeSub', { low: half[0]!, high: half[1]! }),
        press: () => act({ do: 'ease' }),
      },
      {
        id: 'slack',
        x: 60,
        y: 570,
        w: 240,
        h: 56,
        label: say('slack'),
        sub: say('slackSub'),
        off: game.rage === 0,
        press: () => act({ do: 'slack' }),
      },
    ];
  }

  /** 가두기: 누른 자리에서 가장 가까운 칸. 키보드는 방향키로 옮기고 스페이스로 막는다 */
  function cage(input: Parameters<Scene<LordResult>['update']>[1]) {
    for (const e of input.events) {
      if (e.type === 'command') {
        const at = cursor ?? game.fish;
        const r = Math.floor(at / COLS);
        const c = at % COLS;
        const y = r + (e.command === 'down' ? 1 : e.command === 'up' ? -1 : 0);
        const x = c + (e.command === 'right' ? 1 : e.command === 'left' ? -1 : 0);
        if (y >= 0 && y < ROWS && x >= 0 && x < COLS) cursor = y * COLS + x;
      }
      if (e.type !== 'tap' && e.type !== 'longpress') continue;
      if (e.byKey) {
        if (cursor !== null) act({ do: 'block', cell: cursor });
        return;
      }
      cursor = null;
      let best = -1;
      let near = 32;
      for (let cell = 0; cell < COLS * ROWS; cell++) {
        const p = cellAt(cell);
        const far = Math.hypot(e.x - p.x, e.y - p.y);
        if (far < near) [near, best] = [far, cell];
      }
      if (best >= 0) act({ do: 'block', cell: best });
      return;
    }
  }

  function update(_dt: number, input: Parameters<Scene<LordResult>['update']>[1], t: number) {
    now = t;
    const tapped = input.events.some((e) => e.type === 'tap' || e.type === 'longpress');
    if (lordWon(game) !== null && overAt === null && !showing()) {
      overAt = now;
      cue(lordWon(game) ? 'won' : 'lost');
    }
    if (overAt !== null) {
      if (!finished && tapped && now > overAt + 1000) {
        finished = true;
        ctx.finish({ won: lordWon(game) === true });
      }
      return;
    }
    if (busy()) return;
    if (game.stage === 1) cage(input);
    else pad.read(input, buttons())?.press();
  }

  // ── 그림 ─────────────────────────────────────────────────

  function sea(g: Ctx, top: number) {
    const deep = g.createLinearGradient(0, top, 0, 640);
    deep.addColorStop(0, '#3f86a6');
    deep.addColorStop(0.5, '#245b7c');
    deep.addColorStop(1, '#143a56');
    g.fillStyle = deep;
    g.fillRect(0, top, 360, 640 - top);
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const y = top + 18 + i * 44;
      const drift = calm ? 0 : Math.sin(now / 900 + i) * 10;
      const x = ((i * 137) % 300) + drift;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 18, y - 6, x + 36, y);
      g.quadraticCurveTo(x + 54, y + 6, x + 72, y);
      g.stroke();
    }
  }

  function boat(g: Ctx, y: number, lean: number) {
    const bob = calm ? 0 : Math.sin(now / 480) * 3;
    g.save();
    g.translate(180, y + bob);
    g.rotate(lean);
    person(g, HERO, 0, -20, 1.7, { back: true });
    g.fillStyle = '#7a4e2c';
    g.strokeStyle = '#3f2716';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-62, -8);
    g.quadraticCurveTo(0, 8, 62, -8);
    g.quadraticCurveTo(48, 24, 0, 25);
    g.quadraticCurveTo(-48, 24, -62, -8);
    g.fill();
    g.stroke();
    g.restore();
  }

  function rope(g: Ctx, x: number, y: number, tight: boolean) {
    g.strokeStyle = tight ? '#fff' : 'rgba(255,255,255,0.7)';
    g.lineWidth = tight ? 2.5 : 1.6;
    g.beginPath();
    g.moveTo(196, 118);
    g.quadraticCurveTo(tight ? (196 + x) / 2 : 150, tight ? (118 + y) / 2 : y - 40, x, y);
    g.stroke();
  }

  function sky(g: Ctx) {
    g.fillStyle = '#c3d8de';
    g.fillRect(0, 0, 360, 170);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (const [x, y, w] of [
      [70, 84, 44],
      [290, 100, 52],
      [180, 68, 34],
    ] as const) {
      g.beginPath();
      g.ellipse(x, y, w, 11, 0, 0, 7);
      g.fill();
    }
  }

  function drawHold(g: Ctx) {
    sky(g);
    sea(g, 160);
    const beat = showing()
      ? game.beats.find((b) => b.type === 'held' || b.type === 'watched')
      : undefined;
    const k = beat ? Math.sin(Math.min(1, (now - actAt) / SHOW_MS) * Math.PI) : 0;
    const way = beat?.way ?? 1;
    const [dx, dy] = [(way - 1) * 92 * k, way === 1 ? 62 * k : 10 * k];
    const drift = calm ? 0 : Math.sin(now / 1100) * 14;
    const x = 180 + dx + drift * (1 - k);
    const y = 300 + dy;
    const flipped = plan.rules.turnAt > 0 && game.held >= plan.rules.turnAt;
    drawLord(g, plan.art, x, y, {
      size: 210,
      now: calm ? 0 : now,
      shadow: 0.35,
      flip: way === 0 && k > 0 ? true : way === 2 ? false : flipped,
      turn: way === 1 ? k * 0.5 : 0,
    });
    rope(g, x + (way === 0 && k > 0 ? -84 : 84), y, k > 0);
    boat(g, 158, (way - 1) * 0.12 * k);
    if (beat?.type === 'held')
      write(
        g,
        say(beat.ok ? 'held' : 'slipped'),
        180,
        226 - k * 14,
        24,
        beat.ok ? '#d9ffd0' : '#ffd0c2',
      );
    // 지나간 쪽을 차례대로. 되풀이하는 길이만큼 끊어 보여 준다
    box(g, 8, 396, 344, 44, 'rgba(255,250,238,0.95)', '#b59a72', 9);
    write(g, say('past'), 16, 418, 12.5, '#5a4632', 'left', true, 52);
    const list = (showing() ? before : game).seen.slice(-9);
    list.forEach((w, i) => write(g, ARROW[w], 86 + i * 28, 418, 18));
    write(g, '❔', 86 + list.length * 28, 418, 17);
  }

  function drawCage(g: Ctx) {
    sea(g, 0);
    const see = showing() ? before : game;
    const blocks =
      showing() && game.stage === 1 && game.boards === before.boards ? game.blocks : see.blocks;
    const fresh = showing() ? game.blocks.at(-1) : undefined;
    for (let cell = 0; cell < COLS * ROWS; cell++) {
      const { x, y } = cellAt(cell);
      const shut = blocks.includes(cell);
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        g.lineTo(x + Math.cos(a) * HEX.w * 0.56, y + Math.sin(a) * HEX.h * 0.64);
      }
      g.closePath();
      g.fillStyle = shut
        ? '#6d6257'
        : isEdge(cell)
          ? 'rgba(16,30,44,0.62)'
          : 'rgba(150,214,232,0.34)';
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.28)';
      g.lineWidth = 1.5;
      g.stroke();
      if (shut) {
        const drop = cell === fresh && !calm ? (1 - ease((now - actAt) / 260)) * 26 : 0;
        write(g, '🪨', x, y - drop, 24);
      }
      if (cursor === cell) {
        g.strokeStyle = '#ffd45e';
        g.lineWidth = 4;
        g.stroke();
      }
    }
    const swam = showing() ? game.beats.find((b) => b.type === 'swam') : undefined;
    const from = cellAt(swam ? swam.from : see.fish);
    const to = cellAt(swam ? swam.to : see.fish);
    const k = swam ? ease((now - actAt) / (SHOW_MS * 0.8)) : 1;
    const x = from.x + (to.x - from.x) * k;
    const y = from.y + (to.y - from.y) * k;
    drawLord(g, plan.art, x, y, {
      size: 58,
      now: calm ? 0 : now,
      flip: to.x < from.x,
      shadow: 0,
    });
    if (showing() && game.beats.some((b) => b.type === 'hid'))
      write(g, say('hid'), 180, 416, 24, '#ffd0c2');
    if (showing() && game.beats.some((b) => b.type === 'caged'))
      write(g, say('caged'), 180, 416, 28, '#fff3a8');
    box(g, 8, 482, 344, 96, 'rgba(255,250,238,0.95)', '#b59a72', 12);
    write(g, say('cage1'), 180, 506, 15, '#33261a', 'center', true, 326);
    write(g, say('cage2'), 180, 530, 13.5, '#5a4632', 'center', false, 326);
    write(g, say('cage3'), 180, 554, 13.5, '#5a4632', 'center', false, 326);
  }

  function drawReel(g: Ctx) {
    sky(g);
    sea(g, 160);
    const see = showing() ? before : game;
    const k = showing() ? ease((now - actAt) / SHOW_MS) : 1;
    const dist = showing() ? before.dist + (game.dist - before.dist) * k : game.dist;
    const near = 1 - dist / plan.rules.dist;
    const leap = showing() && game.beats.some((b) => b.type === 'leapt');
    const hop = leap ? Math.sin(k * Math.PI) * 120 : 0;
    const x = 180 + (calm ? 0 : Math.sin(now / 700) * 22 * (1 - near));
    const y = 372 - near * 110 - hop;
    const rough = isRough(see) && !showing();
    drawLord(g, plan.art, x, y, {
      size: 110 + near * 150,
      now: calm ? 0 : now * (rough ? 2 : 1),
      shadow: leap ? 0 : 0.5 * (1 - near),
      turn: leap ? -0.7 + k * 1.4 : 0,
    });
    if (see.rage >= 6 && !calm) {
      g.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 14; i++) {
        g.beginPath();
        g.arc(x - 90 + ((i * 53) % 180), y + 24 - ((now / 14 + i * 23) % 60), 2 + (i % 3), 0, 7);
        g.fill();
      }
    }
    rope(g, x + 46 + near * 40, y, true);
    boat(g, 158, leap ? 0.12 : 0);
    if (leap) write(g, say('leapt'), 180, 232, 26, '#ffd0c2');
    // 숨과 성난 정도
    box(g, 8, 386, 344, 54, 'rgba(255,250,238,0.95)', '#b59a72', 9);
    write(g, say('rage'), 16, 400, 13, '#5a4632', 'left', true, 60);
    const rage = showing() ? game.rage : see.rage;
    for (let i = 0; i < RAGE_MAX; i++)
      box(
        g,
        78 + i * 27,
        392,
        24,
        16,
        i < rage ? (i >= 6 ? '#d9480f' : '#e8912d') : '#e2d4bb',
        undefined,
        4,
      );
    write(
      g,
      isRough(game) ? say('rough') : say('soft'),
      16,
      425,
      13.5,
      isRough(game) ? '#b02a12' : '#2f6b3a',
      'left',
      true,
      200,
    );
    const left = plan.rules.reels - game.reels;
    write(
      g,
      left > 0 ? say('left', { n: left }) : say('wearing'),
      344,
      425,
      13,
      left > 0 ? '#5a4632' : '#b02a12',
      'right',
      true,
      130,
    );
    box(g, 8, 360, 344, 20, 'rgba(20,40,56,0.7)', undefined, 7);
    g.fillStyle = '#8fe3c7';
    g.fillRect(12, 364, 336 * near, 12);
    write(g, say('dist', { n: Math.ceil(dist) }), 180, 370, 12.5, '#fff');
  }

  function bar(g: Ctx) {
    box(g, -4, -8, 368, 44, 'rgba(18,34,48,0.92)');
    write(g, plan.name, 12, 19, 15, '#d8f0ff', 'left', true, 130);
    WAYS.forEach((i) => {
      const x = 166 + i * 28;
      g.fillStyle = i < game.stage ? '#8fe3c7' : i === game.stage ? '#ffd45e' : '#4f6474';
      g.beginPath();
      g.arc(x, 18, 11, 0, 7);
      g.fill();
      write(g, i < game.stage ? '✓' : String(i + 1), x, 19, 13, '#18283a');
    });
    // 줄
    const cut = showing() && game.line < before.line;
    write(g, '🧵', 254, 19, 14);
    for (let i = 0; i < plan.rules.line; i++) {
      g.fillStyle =
        i < game.line
          ? '#f4ecd0'
          : cut && i < before.line && now % 160 < 80
            ? '#ff6b4a'
            : '#4f6474';
      g.fillRect(266 + i * 12, 11, 9, 15);
    }
  }

  const tip = (): { s: string; tone: 'plain' | 'good' | 'bad' } => {
    if (game.stage === 0) {
      const p = plan.rules.pattern;
      if (plan.rules.turnAt > 0 && game.held === plan.rules.turnAt)
        return { s: say('turned'), tone: 'bad' };
      return {
        s: say('tip0', { p, n: game.held, all: plan.rules.holds }),
        tone: 'plain',
      };
    }
    if (game.stage === 1) return { s: say('tip1'), tone: 'plain' };
    return { s: say('tip2'), tone: 'plain' };
  };

  function render(g: Ctx) {
    const at = shown();
    if (at === 0) drawHold(g);
    else if (at === 1) drawCage(g);
    else drawReel(g);
    if (at !== 1) {
      const { s, tone } = tip();
      ribbon(g, s, 444, tone);
      if (lordWon(game) === null) {
        g.globalAlpha = showing() ? 0.55 : 1;
        if (!banner()) pad.draw(g, buttons());
        g.globalAlpha = 1;
      }
    } else ribbon(g, tip().s, 444);
    bar(g);
    if (hello()) paintHello(g);
    else if (banner()) paintStage(g);
    if (overAt !== null) paintOver(g, overAt);
  }

  function paintHello(g: Ctx) {
    const k = Math.min(1, now / 500) * Math.min(1, (HELLO_MS - now) / 300);
    g.fillStyle = `rgba(8,22,34,${0.86 * k})`;
    g.fillRect(0, 36, 360, 604);
    g.globalAlpha = k;
    // 배 밑으로 지나가는 큰 그림자
    const x = calm ? 180 : -160 + (now / HELLO_MS) * 660;
    drawLord(g, plan.art, x, 420, { size: 330, now: calm ? 0 : now, shadow: 0.2 });
    write(g, say('hello'), 180, 96, 16, '#bfe3f2');
    write(g, plan.name, 180, 134, 32, '#fff3c4', 'center', true, 320);
    write(g, say('size', { n: plan.size }), 180, 172, 16, '#bfe3f2');
    g.globalAlpha = 1;
  }

  function paintStage(g: Ctx) {
    const k = Math.min(1, (now - stageAt) / 200, (stageAt + STAGE_MS - now) / 200);
    g.globalAlpha = Math.max(0, k);
    box(g, 20, 210, 320, 112, 'rgba(18,34,48,0.94)', '#8fe3c7', 16);
    write(g, say('stage', { n: game.stage + 1 }), 180, 238, 15, '#8fe3c7');
    write(g, say(`s${game.stage}`), 180, 266, 23, '#fff');
    write(g, say(`s${game.stage}.sub`), 180, 298, 14, '#cfe6ef', 'center', false, 300);
    g.globalAlpha = 1;
  }

  function paintOver(g: Ctx, at: number) {
    const won = lordWon(game) === true;
    const k = calm ? 1 : Math.min(1, (now - at) / 600);
    g.fillStyle = `rgba(8,22,34,${0.86 * k})`;
    g.fillRect(0, 36, 360, 604);
    if (won) {
      // 물 위로 솟구쳐 배를 덮는 크기를 보여 준다
      drawLord(g, plan.art, 180, 390 + (1 - ease(k)) * 260, {
        size: 320,
        now: calm ? 0 : now,
        turn: -0.12,
      });
    }
    write(
      g,
      say(won ? 'won' : 'lost'),
      180,
      92,
      28,
      won ? '#fff3c4' : '#d8e4ea',
      'center',
      true,
      330,
    );
    write(
      g,
      won ? say('size', { n: plan.size }) : say('lostSub'),
      180,
      134,
      won ? 24 : 15,
      '#fff',
      'center',
      won,
      320,
    );
    write(g, say('tap'), 180, 606, 15, '#bfe3f2', 'center', false);
  }

  return {
    update,
    render,
    currentResult: () => ({ won: lordWon(game) === true }),
    inspect: () => ({
      phase: overAt !== null ? 'over' : busy() ? 'show' : 'play',
      stage: game.stage,
      line: game.line,
      game,
      buttons: buttons().map(({ id, x, y, w, h, off }) => ({ id, x, y, w, h, off: !!off })),
    }),
  };
}

export const lordMinigame = defineMinigame<LordPlan, LordResult>('fishing.lord', createLordScene);
