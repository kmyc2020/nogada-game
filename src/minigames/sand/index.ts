/**
 * 모래 고장(M9-60c, IDEAS 37나): 낙타 행렬이 멈춘 장터를 걸어 다닌다. 낮에는 우물·언덕 달리기·붓질, 밤에는 별 잇기.
 * 천막에서 쉬면 낮과 밤이 바뀐다. 시간 제한도 실패도 없고, 물이 돈이다. 규칙은 core/sand가 정하고 여기서는 알리기만 한다.
 */
import { cue } from '../../audio/cue';
import { createRng } from '../../core/rng';
import {
  digWait,
  RUINS,
  SAND_PIECES,
  sandAfter,
  sandSwap,
  starIsNew,
  starNext,
  swapBlock,
  type SandWork,
} from '../../core/sand';
import type { SandState } from '../../core/sandState';
import { SAND } from '../../data/sand';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow } from '../../gfx/figure';
import { Stick, STICK_R } from '../../gfx/stick';
import { sandText as t } from '../../ui/sandText';
import { defineMinigame } from '../engine/host';
import type { PadFrame, Scene, SceneContext, StageView } from '../engine/types';
import { box, write, type Ctx } from '../fair/frame';
import {
  drawCactus,
  drawCamel,
  drawFire,
  drawMoon,
  drawMound,
  drawSky,
  drawStall,
  drawTent,
  drawWell,
  longShadow,
  ridge,
  RUIN_ART,
  shimmer,
  speck,
} from './art';
import { createDig } from './dig';
import { Panel, type Board, type Choice, type PanelDef } from './panel';
import { bottle, createRun } from './run';
import { createStars } from './stars';

export interface SandPlan {
  seed: string;
  sand: SandState;
  /** 먹을 것을 넣을 자리가 있는지 */
  room: boolean;
  touch: boolean;
}

interface Point {
  x: number;
  y: number;
}
interface Target extends Point {
  id: string;
  label: string;
  /** 눌러서 고르는 높이 */
  tall: number;
}

const W = 2320;
/** 걸을 수 있는 땅의 위아래. 하늘과 맞닿는 줄이 0 */
const TOP = 70;
const LOW = 250;
const SPEED = 0.2;
const DRAG = 14;
const REACH = 88;
const REST_MS = 1500;
const NOTE_MS = 2800;
const ruinX = (i: number) => 1590 + i * 150;
const RUIN_Y = 118;
/** 사람마다 서 있는 자리 */
const AT: Record<string, Point> = {
  well: { x: 505, y: 142 },
  camel: { x: 270, y: 130 },
  pack: { x: 690, y: 112 },
  date: { x: 860, y: 112 },
  tent: { x: 1100, y: 140 },
  brush: { x: 1480, y: 150 },
  star: { x: 1310, y: 128 },
};
const WELL = { x: 430, y: 132 };
const TENT = { x: 1030, y: 118 };
const FIRE = { x: 960, y: 205 };
const EXIT = { x: 90, y: 150 };

export function createSandScene(
  plan: SandPlan,
  ctx: SceneContext<Record<string, never>>,
): Scene<Record<string, never>> {
  const rng = createRng(plan.seed, 'sand.camp');
  let sand = plan.sand;
  let night = false;
  let restAt: number | null = null;
  let turned = false;
  let now = 0;
  const me = { x: 190, y: 190, face: 1, step: 0, moving: false };
  let goal: Point | null = null;
  let want: string | null = null;
  let panel: Panel | null = null;
  let board: Board | null = null;
  let note = { say: '', until: 0 };
  let round = 0;
  const said = new Map<string, number>();
  const stick = new Stick();
  let stickId: number | null = null;
  let downs = new Map<number, Point>();
  let view: StageView = { width: 360, height: 640 };
  let cam = 0;
  let sky = 200;
  let k = 1;
  let home = { x: 74, y: 562 };

  const folk = (id: string) => SAND.folks.find((f) => f.id === id)!;
  const linesOf = (id: string) => (night ? folk(id).night : folk(id).day);
  const tell = (say: string) => {
    if (say) note = { say, until: now + NOTE_MS };
  };
  /** 말은 차례로 돌아가며 */
  const line = (id: string): string => {
    const list = linesOf(id);
    const n = said.get(id) ?? rng.int(0, list.length - 1);
    said.set(id, n + 1);
    return list[n % list.length]!;
  };
  const close = () => (panel = null);
  const open = (def: PanelDef) => {
    panel = new Panel(def, close, now);
  };
  const bye = (label: string = t.close): Choice => ({ label, do: close });

  /** 규칙이 받아들이면 이쪽 상태도 같은 규칙으로 옮긴다 */
  function did(what: SandWork, score?: number): number {
    const next = sandAfter(sand, what, score);
    if (!next) return 0;
    const reply = ctx.report?.({
      type: 'sand/do',
      what,
      ...(score === undefined ? {} : { score }),
    });
    if (reply && !reply.ok) return 0;
    const gain = next.water - sand.water;
    sand = next;
    return gain;
  }
  function start(make: (seed: string) => Board): void {
    panel = null;
    round += 1;
    board = make(`${plan.seed}/${round}`);
  }
  const back = () => {
    board = null;
  };

  function targets(): Target[] {
    const list: Target[] = [
      { id: 'exit', ...EXIT, label: t.exit.who, tall: 80 },
      { id: 'well', ...(night ? WELL : AT.well!), label: night ? t.look : t.talk, tall: 90 },
      { id: 'tent', ...AT.tent!, label: t.talk, tall: 80 },
      { id: 'camel', ...AT.camel!, label: t.talk, tall: 80 },
    ];
    for (const id of ['pack', 'date', 'brush', 'star'])
      if (linesOf(id).length) list.push({ id, ...AT[id]!, label: t.talk, tall: 80 });
    SAND.ruins.forEach((_, i) =>
      list.push({ id: `ruin.${i}`, x: ruinX(i), y: RUIN_Y + 14, label: t.look, tall: 110 }),
    );
    return list;
  }
  const far = (o: Point) => Math.hypot(o.x - me.x, (o.y - me.y) * 1.2);
  const nearest = (): Target | null =>
    targets()
      .filter((o) => far(o) < REACH)
      .sort((a, b) => far(a) - far(b))[0] ?? null;

  function shop(id: 'pack' | 'date', who: string, say: string): void {
    const goods =
      id === 'pack' ? SAND_PIECES.filter((p) => p.water > 0) : SAND.foods.map((f) => ({ ...f }));
    open({
      who,
      say,
      choices: [
        ...goods.map((o): Choice => {
          const block = swapBlock(sand, o.id);
          const full = id === 'date' && !plan.room;
          return {
            label: `${o.emoji} ${o.name}`,
            side:
              block === 'already-done'
                ? id === 'pack'
                  ? t.shop.has
                  : t.shop.ate
                : t.water(o.water),
            off: block !== null || full,
            do: () => {
              const next = sandSwap(sand, o.id);
              const reply = next && ctx.report?.({ type: 'sand/swap', id: o.id });
              if (!next || (reply && !reply.ok)) return tell(t.shop.full);
              sand = next;
              cue('coin');
              shop(id, who, t.shop.got(o.name));
            },
          };
        }),
        bye(),
      ],
    });
    if (id === 'date' && !plan.room) tell(t.shop.full);
  }

  function talk(o: Target): void {
    cue('tap');
    goal = null;
    want = null;
    me.moving = false;
    if (o.id === 'exit')
      return open({
        who: t.exit.who,
        say: t.exit.say,
        choices: [{ label: t.out, do: () => ctx.finish({}) }, bye(t.shop.more)],
      });
    if (o.id.startsWith('ruin.')) return ruin(Number(o.id.slice(5)));
    const who = folk(o.id).name;
    if (o.id === 'well') {
      if (night) return open({ who: '', say: t.well.night, choices: [bye(t.ok)] });
      const off = sand.did.includes('well');
      return open({
        who,
        say: line('well'),
        choices: [
          {
            label: t.well.do,
            side: off ? t.well.done : t.water(SAND.well),
            off,
            do: () => {
              close();
              if (did('well') > 0) {
                cue('splash');
                tell(t.well.got);
              }
            },
          },
          bye(),
        ],
      });
    }
    if (o.id === 'camel')
      return open({
        who,
        say: line('camel') + (!night && sand.best ? ` ${t.run.best(sand.best)}` : ''),
        choices: night
          ? [bye(t.ok)]
          : [
              {
                label: t.run.do,
                do: () =>
                  start((seed) =>
                    createRun(seed, plan.touch, (score) => {
                      back();
                      tell(t.gain(did('run', score)));
                    }),
                  ),
              },
              bye(),
            ],
      });
    if (o.id === 'pack') return shop('pack', who, `${line('pack')} ${t.shop.pack}`);
    if (o.id === 'date') return shop('date', who, `${line('date')} ${t.shop.date}`);
    if (o.id === 'tent')
      return open({
        who,
        say: line('tent'),
        choices: [
          {
            label: night ? t.rest.toDay : t.rest.toNight,
            do: () => {
              close();
              restAt = now;
              turned = false;
            },
          },
          bye(),
        ],
      });
    if (o.id === 'star') {
      const index = starNext(sand);
      const fresh = starIsNew(sand);
      return open({
        who,
        say: line('star'),
        choices: [
          {
            label: t.star.do,
            do: () =>
              start((seed) =>
                createStars(index, fresh, seed, () => {
                  back();
                  tell(t.gain(did('star')));
                }),
              ),
          },
          bye(),
        ],
      });
    }
    open({
      who,
      say: digWait(sand) === 'all' ? t.dig.all : line('brush'),
      choices: [bye(t.ok)],
    });
  }

  function ruin(i: number): void {
    const r = SAND.ruins[i]!;
    const plain = (say: string, who = '') => open({ who, say, choices: [bye(t.ok)] });
    if (i < sand.dug) return plain(r.found, r.name);
    if (i > sand.dug) return plain(t.dig.buried);
    const wait = digWait(sand);
    if (wait === 'rest') return plain(t.dig.rest);
    if (wait === 'star') return plain(t.dig.star);
    if (night) return plain(t.dig.night);
    open({
      who: folk('brush').name,
      say: t.dig.peek,
      choices: [
        {
          label: t.dig.do,
          do: () =>
            start((seed) =>
              createDig(i, seed, plan.touch, () => {
                back();
                did('dig');
              }),
            ),
        },
        bye(),
      ],
    });
  }

  const toWorld = (p: Point): Point => ({ x: p.x / k + cam, y: (p.y - sky) / k });
  function tap(p: Point): void {
    const at = toWorld(p);
    const hit = targets()
      .filter((o) => Math.abs(o.x - at.x) < 44 && at.y > o.y - o.tall && at.y < o.y + 22)
      .sort((a, b) => Math.abs(a.x - at.x) - Math.abs(b.x - at.x))[0];
    if (hit && far(hit) < REACH) return talk(hit);
    want = hit?.id ?? null;
    goal = hit ? { x: hit.x - Math.sign(hit.x - me.x || 1) * 46, y: hit.y + 34 } : at;
  }
  const actBtn = () => ({ x: view.width - 62, y: view.height - 78, r: 42 });

  /** 스틱이나 방향키가 가리키는 쪽 */
  function read(pad: PadFrame): Point {
    const btn = actBtn();
    for (const p of pad.pressed) {
      const near = nearest();
      if (near && Math.hypot(p.x - btn.x, p.y - btn.y) < btn.r + 6) {
        talk(near);
        return { x: 0, y: 0 };
      }
      if (plan.touch && stickId === null && Math.hypot(p.x - home.x, p.y - home.y) < STICK_R + 8) {
        stickId = p.id;
        stick.press(p.x, p.y, home);
      } else downs.set(p.id, { x: p.x, y: p.y });
    }
    const alive = new Set(pad.pointers.map((p) => p.id));
    for (const p of pad.pointers) {
      if (p.id === stickId) stick.move(p.x, p.y);
      else if (
        stickId === null &&
        downs.has(p.id) &&
        Math.hypot(p.x - p.startX, p.y - p.startY) > DRAG
      ) {
        downs.delete(p.id);
        stickId = p.id;
        stick.press(p.startX, p.startY);
        stick.move(p.x, p.y);
      }
    }
    if (stickId !== null && !alive.has(stickId)) letGo();
    const rest = new Map<number, Point>();
    for (const [id, p] of downs)
      if (alive.has(id)) rest.set(id, p);
      else tap(p);
    downs = rest;
    if (pad.keyPressed.includes('attack')) {
      const near = nearest();
      if (near) talk(near);
    }
    const key = pad.keys;
    const x = Number(key.has('right')) - Number(key.has('left'));
    const y = Number(key.has('down')) - Number(key.has('up'));
    const n = Math.hypot(x, y) || 1;
    return x || y ? { x: x / n, y: y / n } : stick.vector();
  }
  function letGo(): void {
    stickId = null;
    stick.release();
  }

  function walk(dt: number, held: Point): void {
    let to = held;
    if (held.x || held.y) {
      goal = null;
      want = null;
    } else if (goal) {
      const d = Math.hypot(goal.x - me.x, goal.y - me.y);
      if (d < 6) goal = null;
      else to = { x: (goal.x - me.x) / d, y: (goal.y - me.y) / d };
    }
    const from = { x: me.x, y: me.y };
    me.x = Math.max(40, Math.min(W - 50, me.x + to.x * SPEED * dt));
    me.y = Math.max(TOP, Math.min(LOW, me.y + to.y * SPEED * 0.8 * dt));
    me.moving = Math.hypot(me.x - from.x, me.y - from.y) > 0.2;
    if (goal && !me.moving) goal = null;
    if (Math.abs(to.x) > 0.2) me.face = Math.sign(to.x);
    if (me.moving) me.step += dt / 95;
    if (!want) return;
    const o = targets().find((x) => x.id === want);
    if (o && far(o) < REACH - 26) talk(o);
    else if (!goal) want = null;
  }

  return {
    update(dt, input, at) {
      now = at;
      const pad = input.pad;
      if (!pad) return;
      if (board) {
        letGo();
        downs.clear();
        return board.update(dt, pad, now);
      }
      if (restAt !== null) {
        if (!turned && now - restAt > REST_MS / 2) {
          turned = true;
          night = !night;
          me.x = TENT.x + 10;
          me.y = 165;
          tell(night ? t.rest.night : t.rest.day);
          cue(night ? 'bell' : 'good');
        }
        if (now - restAt > REST_MS) restAt = null;
        return;
      }
      if (panel) {
        letGo();
        downs.clear();
        return panel.update(pad, now);
      }
      const held = read(pad);
      if (panel || board) return;
      walk(dt, held);
    },
    render(g, stage) {
      view = stage;
      if (board) return board.render(g, stage, now);
      const { width: w, height: h } = stage;
      const low = plan.touch ? 130 : 40;
      k = Math.max(1, Math.min(1.5, (h * 0.62) / (LOW + 40)));
      sky = h - low - (LOW + 30) * k;
      home = { x: 74, y: h - 78 };
      cam = Math.max(0, Math.min(W - w / k, me.x - w / k / 2));
      camp(g, w, h);
      hud(g, w);
      if (!panel) {
        if (plan.touch || stick.active) stick.draw(g, home);
        const near = nearest();
        if (near) button(g, near.id === 'exit' ? t.look : near.label);
      }
      panel?.render(g, stage);
      if (restAt !== null) {
        const p = (now - restAt) / REST_MS;
        g.fillStyle = `rgba(20,14,40,${Math.max(0, 1 - Math.abs(p - 0.5) * 2.4)})`;
        g.fillRect(0, 0, w, h);
      }
    },
    currentResult: () => ({}),
    inspect: () => ({
      x: me.x,
      y: me.y,
      night,
      sand,
      near: nearest()?.id ?? null,
      spots: targets().map((o) => ({
        id: o.id,
        x: (o.x - cam) * k,
        y: sky + (o.y - 24) * k,
        wx: o.x,
        wy: o.y,
      })),
      choices: panel?.inspect() ?? null,
      board: board?.inspect() ?? null,
      note: now < note.until ? note.say : null,
      size: { w: view.width, h: view.height },
    }),
  };

  function camp(g: Ctx, w: number, h: number): void {
    const calm = isCalm();
    const beat = calm ? 0 : now;
    drawSky(g, w, sky + 30, night, beat);
    if (night) drawMoon(g, w * 0.78, sky * 0.45, 22);
    ridge(g, w, sky + 6, 60, cam * 0.15, night ? '#3b3f78' : '#eec58a', h);
    ridge(g, w, sky + 18, 40, cam * 0.35 + 300, night ? '#454277' : '#e6b472', h);
    const ground = g.createLinearGradient(0, sky, 0, h);
    ground.addColorStop(0, night ? '#544a7c' : '#eec27a');
    ground.addColorStop(1, night ? '#3a3360' : '#d79a52');
    g.fillStyle = ground;
    g.fillRect(0, sky + 14, w, h);
    if (!night && !calm) shimmer(g, w, sky - 6, sky + 26, now);

    g.save();
    g.translate(0, sky);
    g.scale(k, k);
    g.translate(-cam, 0);
    const right = cam + w / k;
    // 바람 무늬
    g.lineWidth = 2;
    g.strokeStyle = night ? 'rgba(160,150,220,0.2)' : 'rgba(160,95,45,0.22)';
    for (let i = Math.floor(cam / 90) - 1; i * 90 < right; i++)
      for (let j = 0; j < 4; j++) {
        const x = i * 90 + speck(i, j + 1) * 60;
        const y = 40 + j * 78 + speck(i, j + 9) * 40;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 20, y - 7, x + 40, y);
        g.stroke();
      }
    // 도읍 자리는 바닥 돌이 깔려 있다
    g.fillStyle = night ? 'rgba(130,120,180,0.3)' : 'rgba(190,140,85,0.4)';
    for (let i = 0; i < 26; i++)
      if (sand.dug > i / 5.2)
        g.fillRect(ruinX(0) - 60 + i * 27, 140 + (i % 3) * 20 + speck(i) * 6, 22, 11);

    const things: { y: number; x: number; r: number; draw(): void }[] = [];
    const put = (x: number, y: number, r: number, draw: () => void) =>
      things.push({ x, y, r, draw });
    const wide = (long: number, span: number) => () => {
      if (!night) longShadow(g, 0, 0, span, long);
    };
    const person = (id: string) => {
      const p = AT[id]!;
      if (!linesOf(id).length) return;
      put(p.x, p.y, 40, () => {
        if (night) shadow(g, 0, 14, 12);
        else longShadow(g, 0, 13, 20, 30);
        drawFigure(g, folk(id).look, {
          look: Math.max(-1, Math.min(1, (me.x - p.x) / 60)),
          blink: !calm && (now / 1000 + p.x) % 4 < 0.14,
        });
      });
    };
    for (const id of Object.keys(AT)) person(id);
    // 떠날 때 타는 낙타 셋
    for (let i = 0; i < 3; i++)
      put(40 + i * 46, 118 + i * 16, 60, () => {
        wide(30, 40)();
        drawCamel(g, 0, 0, 1, {
          face: i === 1 ? -1 : 1,
          gait: 0,
          sleep: night,
          rug: ['#b8413a', '#3f7fa0', '#5f8f55'][i]!,
        });
      });
    put(AT.camel!.x + 58, AT.camel!.y + 12, 60, () => {
      wide(30, 42)();
      drawCamel(g, 0, 0, 1.15, { face: -1, gait: 0, sleep: night, rug: '#e0a020' });
    });
    put(WELL.x, WELL.y, 60, () => {
      wide(40, 60)();
      drawWell(g, beat);
    });
    put(AT.pack!.x, AT.pack!.y + 26, 80, () => {
      wide(44, 90)();
      drawStall(g, '#8a5b9a', '🪔 🐚 🐪', !night);
    });
    put(AT.date!.x, AT.date!.y + 26, 80, () => {
      wide(44, 90)();
      drawStall(g, '#c25a44', '🍱 🌴 🥞', night);
    });
    put(TENT.x, TENT.y, 100, () => {
      wide(60, 110)();
      drawTent(g, night);
    });
    put(FIRE.x, FIRE.y, 170, () => {
      if (night) {
        const glow = g.createRadialGradient(0, -10, 6, 0, -10, 160);
        glow.addColorStop(0, 'rgba(255,180,90,0.5)');
        glow.addColorStop(1, 'rgba(255,170,80,0)');
        g.fillStyle = glow;
        g.fillRect(-160, -170, 320, 320);
      }
      drawFire(g, beat, night);
    });
    for (const [i, x] of [360, 600, 1190, 1400, 2290].entries())
      put(x, 84 + (i % 2) * 20, 40, () => {
        wide(36, 14)();
        drawCactus(g, 42 + speck(i) * 22);
      });
    // 별지기의 망원경
    put(AT.star!.x + 38, AT.star!.y + 10, 40, () => {
      g.strokeStyle = '#5b3a22';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-9, 2);
      g.lineTo(0, -26);
      g.lineTo(9, 2);
      g.stroke();
      g.save();
      g.translate(0, -28);
      g.rotate(-0.7);
      g.fillStyle = '#c99a3a';
      g.fillRect(-14, -5, 34, 10);
      g.fillRect(18, -7, 7, 14);
      g.restore();
    });
    SAND.ruins.forEach((r, i) =>
      put(ruinX(i), RUIN_Y, 80, () => {
        if (i < sand.dug) {
          wide(50, 80)();
          RUIN_ART[r.id]!(g, beat);
        } else drawMound(g, i === sand.dug && digWait(sand) === null, beat);
      }),
    );
    put(me.x, me.y, 40, () => {
      if (night) shadow(g, 0, 14, 12);
      else longShadow(g, 0, 13, 20, 30);
      drawFigure(g, HERO, { look: me.face * 0.8, step: me.moving ? Math.sin(me.step) : 0 });
    });
    const near = panel ? null : nearest();
    for (const o of things.sort((a, b) => a.y - b.y)) {
      if (o.x + o.r < cam || o.x - o.r > right) continue;
      g.save();
      g.translate(o.x, o.y);
      o.draw();
      g.restore();
    }
    if (near) {
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 2.5;
      g.setLineDash([7, 6]);
      g.beginPath();
      g.ellipse(near.x, near.y + 14, 30, 11, 0, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
    for (const o of targets())
      if (hint(o.id)) {
        const y = o.y - o.tall - 2 + (calm ? 0 : Math.sin(now / 280) * 3);
        g.fillStyle = '#ffcf3a';
        g.strokeStyle = '#7a4a12';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(o.x, y + 24, 11, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        write(g, '!', o.x, y + 25, 15, '#7a2d10');
      }
    g.restore();
  }

  /** 오늘 아직 안 한 일이 있는 곳 */
  function hint(id: string): boolean {
    if (id === 'well') return !night && !sand.did.includes('well');
    if (id === 'camel') return !night && !sand.did.includes('run');
    if (id === 'star') return night && !sand.did.includes('star');
    if (id === `ruin.${sand.dug}`) return !night && digWait(sand) === null;
    return false;
  }

  function button(g: Ctx, label: string): void {
    const { x, y, r } = actBtn();
    g.fillStyle = '#ffcf4a';
    g.strokeStyle = '#a8741c';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    write(g, label, x, y + 1, 15, '#4a2c08', 'center', true, r * 1.8);
  }

  function hud(g: Ctx, w: number): void {
    box(g, 8, 8, 92, 34, 'rgba(255,249,234,0.94)', '#a86b3c', 12);
    bottle(g, 26, 26, 0.85);
    write(g, t.water(sand.water), 42, 26, 16, '#1f6f92', 'left', true, 54);
    box(g, 106, 8, 126, 34, 'rgba(255,249,234,0.94)', '#a86b3c', 12);
    write(g, t.dug(sand.dug, RUINS), 169, 26, 15, '#5b3a22', 'center', true, 116);
    box(g, 238, 8, 62, 34, night ? '#38406f' : '#ffe08a', '#a86b3c', 12);
    write(g, night ? t.night : t.day, 269, 26, 15, night ? '#fff2c4' : '#7a3d10');
    if (now >= note.until) return;
    g.font = 'bold 15px system-ui, sans-serif';
    const nw = Math.min(w - 16, g.measureText(note.say).width + 28);
    box(g, (w - nw) / 2, 52, nw, 34, 'rgba(70,45,80,0.92)', '#ffffff', 16);
    write(g, note.say, w / 2, 70, 15, '#ffffff', 'center', true, nw - 16);
  }
}

export const sandMinigame = defineMinigame<SandPlan, Record<string, never>>(
  'sand',
  createSandScene,
  { pad: true },
);
