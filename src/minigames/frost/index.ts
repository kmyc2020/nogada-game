/**
 * 북쪽 얼음 고장(M9-60d, IDEAS 37다): 눈 고개 너머 얼음집 마을을 걸어 다닌다. 하루에 장작 하나로 큰 화롯불이 자라고,
 * 그만큼 집에 불이 들고 사람들이 나온다. 얼음낚시·눈썰매·오로라의 노래는 몇 번이고 논다. 규칙은 core/frost가 정한다.
 */
import { cue } from '../../audio/cue';
import type { PetLook } from '../../core/pets';
import { canStoke, frostAfter, frostNext, frostStage } from '../../core/frost';
import type { FrostNews, FrostState } from '../../core/frostState';
import { createRng } from '../../core/rng';
import { FROST } from '../../data/frost';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { frostText as t } from '../../ui/frostText';
import { defineMinigame } from '../engine/host';
import { Stroll } from '../engine/stroll';
import type { Scene, SceneContext, StageView } from '../engine/types';
import { box, write, type Ctx } from '../fair/frame';
import { ridge, speck } from '../sand/art';
import { Panel, type Board, type Choice, type PanelDef } from '../sand/panel';
import {
  disc,
  drawAurora,
  drawFeast,
  drawHearth,
  drawIgloo,
  drawLanterns,
  drawLog,
  drawNight,
  drawPillar,
  drawPot,
  drawSled,
  drawSnow,
  drawSnowman,
  drawStatue,
  say,
  sparkle,
} from './art';
import { createFishing } from './fish';
import { createSledding } from './sled';
import { createSong } from './song';

export interface FrostPlan {
  seed: string;
  day: number;
  frost: FrostState;
  /** 데리고 온 동료 */
  pets: PetLook[];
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

const W = 940;
const H = 900;
/** 하늘과 맞닿는 줄. 걸을 수 있는 땅은 그 아래 */
const EDGE = 200;
const TOP = 262;
const LOW = 872;
const SPEED = 0.2;
const REACH = 84;
const NOTE_MS = 3600;
const FULL = FROST.stages.length;
const FIRE = { x: 430, y: 560 };
const POND = { x: 800, y: 792, rx: 104, ry: 54 };
const EXIT = { x: 345, y: 850 };
const PILLARS = { x: 505, y: 296 };
const POT = { x: 330, y: 560 };
const SNOWMAN = { x: 285, y: 702 };
const DUCK = { x: 665, y: 452 };
const STATUE = { x: 730, y: 470 };
const FEAST = { x: 462, y: 706 };
const HILL = { x: 105, y: 400 };
/** 불이 드는 차례대로. 앞의 둘은 메아리 아재와 성에의 집 */
const HOMES = [
  { x: 205, y: 545, id: 'echo' },
  { x: 800, y: 420, id: 'carver' },
  { x: 655, y: 590, id: '' },
  { x: 170, y: 770, id: '' },
  { x: 580, y: 800, id: '' },
] as const;
/** 비켜 가는 납작하게 둥근 것. from은 그 단계부터 놓인다 */
interface Lump extends Point {
  rx: number;
  ry: number;
  from: number;
}
const lump = (x: number, y: number, rx: number, ry = rx / 1.5, from = 0): Lump => ({
  x,
  y,
  rx,
  ry,
  from,
});
const LUMPS: readonly Lump[] = [
  lump(FIRE.x, FIRE.y, 46),
  ...HOMES.map((o) => lump(o.x, o.y - 18, 58)),
  lump(POND.x, POND.y, POND.rx + 8, POND.ry + 4),
  lump(POT.x, POT.y, 30, 20, 3),
  lump(FEAST.x, FEAST.y - 2, 90, 34, 5),
];

export function createFrostScene(
  plan: FrostPlan,
  ctx: SceneContext<Record<string, never>>,
): Scene<Record<string, never>> {
  let frost = plan.frost;
  let now = 0;
  const me = { x: 440, y: 800, face: 1, step: 0, moving: false };
  const pets = plan.pets.map((look, i) => ({
    look,
    x: me.x - 30 - i * 26,
    y: me.y + 16,
    go: false,
  }));
  let goal: Point | null = null;
  let want: string | null = null;
  let panel: Panel | null = null;
  let board: Board | null = null;
  let note = { say: '', until: 0 };
  let round = 0;
  /** 장작을 던진 때 */
  let threwAt = -9999;
  let grewAt = -9999;
  let view: StageView = { width: 360, height: 640 };
  let cam = { x: 0, y: 0 };
  let k = 1;

  const stage = () => frostStage(frost.logs);
  const seen = () => frost.fish;
  const tell = (s: string) => (note = { say: s, until: now + NOTE_MS });
  const close = () => (panel = null);
  const open = (def: PanelDef) => {
    panel = new Panel(def, close, now);
  };
  const bye = (label: string = t.close): Choice => ({ label, do: close });

  /** 규칙이 받아들이면 이쪽 상태도 같은 규칙으로 옮긴다 */
  function did(news: FrostNews): boolean {
    const reply = ctx.report?.({ type: 'frost/did', news });
    if (reply && !reply.ok) return false;
    frost = frostAfter(frost, plan.day, news);
    return true;
  }
  const start = (make: (seed: string) => Board) => {
    panel = null;
    round += 1;
    board = make(`${plan.seed}/${round}`);
  };
  const back = () => {
    board = null;
  };

  function targets(): Target[] {
    const s = stage();
    const list: Target[] = [
      {
        id: 'fire',
        x: FIRE.x,
        y: FIRE.y + 24,
        label: canStoke(frost, plan.day) ? t.fire.put : t.look,
        tall: 90,
      },
      { id: 'exit', ...EXIT, label: t.look, tall: 70 },
      { id: 'pillars', x: PILLARS.x, y: PILLARS.y + 8, label: t.look, tall: 90 },
    ];
    for (const f of FROST.folk)
      if (s >= f.from) list.push({ id: f.id, x: f.at[0], y: f.at[1], label: t.talk, tall: 54 });
    for (const o of HOMES)
      if (o.id && s < FROST.folk.find((f) => f.id === o.id)!.from)
        list.push({ id: `home.${o.id}`, x: o.x, y: o.y + 12, label: t.look, tall: 80 });
    if (s >= 2) list.push({ id: 'snowman', ...SNOWMAN, label: t.look, tall: 50 });
    if (s >= 3) list.push({ id: 'duck', ...DUCK, label: t.look, tall: 60 });
    if (s >= 4 && plan.pets.length) list.push({ id: 'pet', ...STATUE, label: t.look, tall: 60 });
    if (s >= 5) list.push({ id: 'feast', x: FEAST.x, y: FEAST.y + 34, label: t.look, tall: 50 });
    return list;
  }
  const far = (o: Point) => Math.hypot(o.x - me.x, (o.y - me.y) * 1.15);
  const nearest = (): Target | null =>
    targets()
      .filter((o) => far(o) < REACH)
      .sort((a, b) => far(a) - far(b))[0] ?? null;

  const fishing = () =>
    start((seed) =>
      createFishing(
        createRng(seed, 'frost.fish'),
        seen,
        plan.touch,
        (id, cm) => void did({ fish: { [id]: cm } }),
        back,
      ),
    );
  const sledding = (): void =>
    start((seed) =>
      createSledding(
        seed,
        stage() >= 4 ? plan.pets : [],
        stage() >= 3,
        plan.touch,
        (n) => {
          if (n > frost.sled) did({ sled: n });
        },
        (again) => {
          back();
          if (again) sledding();
        },
      ),
    );
  const singing = () =>
    start((seed) =>
      createSong(
        createRng(seed, 'frost.song'),
        plan.touch,
        (n) => {
          if (n > frost.song) did({ song: n });
        },
        back,
      ),
    );
  const PLAY: Record<string, { label: string; do(): void }> = {
    grumble: { label: t.fish.do, do: fishing },
    snowball: { label: t.sled.do, do: sledding },
    echo: { label: t.song.do, do: singing },
  };

  function stoke(): void {
    const before = stage();
    if (!did({ log: true })) return;
    threwAt = now;
    cue('throw');
    if (stage() > before) {
      grewAt = now + 500;
      cue('great');
      tell(t.fire.up[stage()]!);
    } else {
      cue('good');
      tell(t.fire.got);
    }
  }
  function talk(o: Target): void {
    cue('tap');
    goal = null;
    want = null;
    me.moving = false;
    const plain = (who: string, s: string) => open({ who, say: s, choices: [bye(t.ok)] });
    if (o.id === 'fire') {
      if (canStoke(frost, plan.day)) return stoke();
      const left = frostNext(frost.logs);
      return plain(t.fire.who, `${t.fire.done} ${left === null ? t.fire.full : t.fire.next(left)}`);
    }
    if (o.id === 'exit')
      return open({
        who: t.exit.who,
        say: t.exit.say,
        choices: [{ label: t.out, do: () => ctx.finish({}) }, bye()],
      });
    if (o.id === 'pillars') return singing();
    if (o.id === 'snowman') return plain(t.snowman.who, t.snowman.say);
    if (o.id === 'duck') return plain(t.statue.who, t.statue.duck);
    if (o.id === 'pet') return plain(t.statue.who, t.statue.pet);
    if (o.id === 'feast') {
      cue('eat');
      return plain(t.feast.who, t.feast.say);
    }
    const inside = o.id.startsWith('home.');
    const who = FROST.folk.find((f) => f.id === (inside ? o.id.slice(5) : o.id))!;
    const line = who.lines[stage()]!;
    if (inside) return plain('', line);
    const play = PLAY[who.id];
    open({ who: who.name, say: line, choices: play ? [play, bye()] : [bye(t.ok)] });
  }

  /** 막힌 곳을 눌렀으면 그 곁 */
  function beside(p: Point): Point {
    for (const b of LUMPS) {
      if (stage() < b.from) continue;
      const nx = (p.x - b.x) / b.rx;
      const ny = (p.y - b.y) / b.ry;
      const d = Math.hypot(nx, ny);
      if (d < 1.1)
        return { x: b.x + (d ? nx / d : 0) * b.rx * 1.1, y: b.y + (d ? ny / d : 1) * b.ry * 1.1 };
    }
    return p;
  }
  const toWorld = (p: Point): Point => ({ x: p.x / k + cam.x, y: p.y / k + cam.y });
  function tap(p: Point): void {
    const at = toWorld(p);
    const hit = targets()
      .filter((o) => {
        const wide = o.id === 'pillars' ? 120 : 40;
        return Math.abs(o.x - at.x) < wide && at.y > o.y - o.tall && at.y < o.y + 24;
      })
      .sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0];
    if (hit && far(hit) < REACH) return talk(hit);
    want = hit?.id ?? null;
    goal = hit ? { x: hit.x - Math.sign(hit.x - me.x || 1) * 34, y: hit.y + 34 } : beside(at);
  }
  const actBtn = () => ({ x: view.width - 62, y: view.height - 78, r: 42 });
  const hands = new Stroll({
    touch: plan.touch,
    button: () => (nearest() ? actBtn() : null),
    act: () => talk(nearest()!),
    tap,
  });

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
    me.x += to.x * SPEED * dt;
    me.y += to.y * SPEED * dt;
    const warm = stage();
    for (const b of LUMPS) {
      if (warm < b.from) continue;
      const nx = (me.x - b.x) / b.rx;
      const ny = (me.y - b.y) / b.ry;
      const d = Math.hypot(nx, ny) || 1;
      if (d >= 1) continue;
      me.x = b.x + (nx / d) * b.rx;
      me.y = b.y + (ny / d) * b.ry;
      if (!goal) continue;
      // 눌러서 가는 길이면 가까운 쪽으로 둘레를 따라 돈다
      let [tx, ty] = [-ny * b.rx, nx * b.ry];
      const n = Math.hypot(tx, ty) || 1;
      const way = to.x * tx + to.y * ty < 0 ? -1 : 1;
      [tx, ty] = [(tx / n) * way, (ty / n) * way];
      me.x += tx * SPEED * dt;
      me.y += ty * SPEED * dt;
    }
    me.x = Math.max(36, Math.min(W - 36, me.x));
    me.y = Math.max(TOP, Math.min(LOW, me.y));
    me.moving = Math.hypot(me.x - from.x, me.y - from.y) > dt * 0.02;
    if (goal && !me.moving) goal = null;
    if (Math.abs(to.x) > 0.2) me.face = Math.sign(to.x);
    if (me.moving) me.step += dt / 95;
    pets.forEach((p, i) => {
      const lead = i ? pets[i - 1]! : me;
      const d = Math.hypot(lead.x - p.x, lead.y + 4 - p.y);
      p.go = d > 40;
      if (!p.go) return;
      const v = Math.min(d - 36, SPEED * 1.15 * dt);
      p.x += ((lead.x - p.x) / d) * v;
      p.y += ((lead.y + 4 - p.y) / d) * v;
    });
    if (!want) return;
    const o = targets().find((x) => x.id === want);
    if (o && far(o) < REACH - 26) talk(o);
    else if (!goal) {
      if (o && far(o) < REACH) talk(o);
      want = null;
    }
  }

  return {
    update(dt, input, at) {
      now = at;
      const pad = input.pad;
      if (!pad) return;
      if (board) {
        hands.rest();
        return board.update(dt, pad, now);
      }
      if (panel) {
        hands.rest();
        return panel.update(pad, now);
      }
      const held = hands.read(pad);
      if (panel || board) return;
      walk(dt, held);
    },
    render(g, next) {
      view = next;
      if (board) return board.render(g, next, now);
      const { width: w, height: h } = next;
      k = Math.max(1, Math.min(1.7, w / W, 1.7), h / H);
      const [vw, vh] = [w / k, h / k];
      cam = {
        x: vw >= W ? (W - vw) / 2 : Math.max(0, Math.min(W - vw, me.x - vw / 2)),
        y: Math.max(0, Math.min(H - vh, me.y - vh * 0.52)),
      };
      hands.home = { x: 74, y: h - 78 };
      village(g, w, h);
      hud(g, w);
      if (!panel) {
        hands.draw(g);
        const near = nearest();
        if (near) button(g, near.label);
      }
      panel?.render(g, next);
    },
    currentResult: () => ({}),
    inspect: () => ({
      x: me.x,
      y: me.y,
      goal,
      frost,
      stage: stage(),
      near: nearest()?.id ?? null,
      spots: targets().map((o) => ({
        id: o.id,
        x: (o.x - cam.x) * k,
        y: (o.y - 14 - cam.y) * k,
      })),
      choices: panel?.inspect() ?? null,
      board: board?.inspect() ?? null,
      note: now < note.until ? note.say : null,
      size: { w: view.width, h: view.height },
    }),
  };

  function village(g: Ctx, w: number, h: number): void {
    const calm = isCalm();
    const beat = calm ? 0 : now;
    const s = stage();
    const line = (EDGE - cam.y) * k;
    if (line > -40) {
      drawNight(g, w, Math.max(10, line + 30), beat);
      drawAurora(g, w, line + 10, beat, 0.35 + s * 0.12);
      ridge(g, w, line + 4, 54, cam.x * 0.4 + 60, '#3a5c94', h);
      ridge(g, w, line + 16, 30, cam.x * 0.7 + 400, '#7f9fcb', h);
    }
    const snow = g.createLinearGradient(0, line, 0, (H - cam.y) * k);
    snow.addColorStop(0, s >= 3 ? '#b9c9e6' : '#8ca6cd');
    snow.addColorStop(1, s >= 3 ? '#e2ebf8' : '#b7cbe6');
    g.fillStyle = snow;
    g.fillRect(0, Math.max(0, line + 14), w, h);

    g.save();
    g.scale(k, k);
    g.translate(-cam.x, -cam.y);
    // 눈밭의 결과 발자국 길
    for (let i = 0; i < 70; i++) {
      const y = EDGE + 40 + speck(i, 2) * (H - EDGE - 40);
      disc(g, speck(i) * (W + 300) - 150, y, 26 + speck(i, 3) * 34, 4, 'rgba(255,255,255,0.34)');
    }
    g.lineCap = 'round';
    for (const [x1, y1, x2, y2] of [
      [370, 900, 425, 610],
      [425, 610, 190, 440],
      [425, 610, 500, 320],
      [440, 600, 730, 720],
      [450, 590, 620, 450],
    ] as const) {
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 42;
      g.beginPath();
      g.moveTo(x1, y1);
      g.quadraticCurveTo((x1 + x2) / 2 + 24, (y1 + y2) / 2, x2, y2);
      g.stroke();
    }
    // 불빛이 닿는 만큼 눈이 노랗다
    const glow = g.createRadialGradient(FIRE.x, FIRE.y, 10, FIRE.x, FIRE.y, 130 + s * 90);
    glow.addColorStop(0, 'rgba(255,190,90,0.65)');
    glow.addColorStop(0.5, 'rgba(255,180,90,0.25)');
    glow.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = glow;
    g.fillRect(FIRE.x - 620, FIRE.y - 620, 1240, 1240);
    pond(g);
    // 썰매 언덕
    disc(g, HILL.x - 36, HILL.y - 16, 100, 62, '#f4f9ff');
    disc(g, HILL.x - 26, HILL.y + 2, 88, 44, '#dfeaf8');

    const things: { y: number; draw(): void }[] = [];
    const put = (x: number, y: number, draw: () => void) =>
      things.push({
        y,
        draw: () => {
          g.save();
          g.translate(x, y);
          draw();
          g.restore();
        },
      });
    HOMES.forEach((o, i) => put(o.x, o.y, () => drawIgloo(g, i < s, 1)));
    put(FIRE.x, FIRE.y, () => drawHearth(g, s, beat));
    for (let i = 0; i < 5; i++)
      put(PILLARS.x + (i - 2) * 46, PILLARS.y - (i % 2) * 8, () => drawPillar(g, i, 0.85, 0));
    put(HILL.x + 10, HILL.y + 6, () => {
      g.rotate(-0.9);
      drawSled(g);
    });
    put(EXIT.x, EXIT.y, () => {
      disc(g, 0, 4, 16, 5, 'rgba(40,60,110,0.3)');
      g.fillStyle = '#7b4b2a';
      g.fillRect(-3, -44, 6, 48);
      box(g, -34, -58, 68, 24, '#c98a52', '#7b4b2a', 6);
      write(g, `◀ ${t.out}`, 0, -45, 13, '#fff8e8');
    });
    for (const f of FROST.folk)
      if (s >= f.from)
        put(f.at[0], f.at[1], () => {
          const bob = s >= FULL && !calm ? -Math.abs(Math.sin(now / 260 + f.at[0])) * 5 : 0;
          shadow(g, 0, 14, 12);
          g.translate(0, bob);
          drawFigure(g, f.look, {
            look: Math.max(-1, Math.min(1, (me.x - f.at[0]) / 60)),
            blink: !calm && (now / 1000 + f.at[0]) % 4 < 0.14,
          });
        });
    if (s >= 2) put(SNOWMAN.x, SNOWMAN.y, () => drawSnowman(g));
    if (s >= 3) {
      put(POT.x, POT.y, () => drawPot(g, beat));
      put(DUCK.x, DUCK.y, () => drawStatue(g, null, beat));
    }
    if (s >= 4) {
      const look = plan.pets[0];
      if (look) put(STATUE.x, STATUE.y, () => drawStatue(g, look, beat));
      things.push({ y: 500, draw: () => drawLanterns(g, [270, 480], [590, 480], beat) });
      things.push({ y: 690, draw: () => drawLanterns(g, [590, 690], [880, 660], beat) });
    }
    if (s >= 3) things.push({ y: 352, draw: () => drawLanterns(g, [40, 352], [236, 340], beat) });
    if (s >= FULL) put(FEAST.x, FEAST.y, () => drawFeast(g));
    for (const p of pets)
      put(p.x, p.y, () =>
        drawPet(g, p.look.emoji, 0, 0, now, {
          ...p.look,
          face: me.x < p.x ? -1 : 1,
          moving: p.go && me.moving,
          size: 20,
        }),
      );
    put(me.x, me.y, () => {
      shadow(g, 0, 14, 12);
      drawFigure(g, HERO, { look: me.face * 0.8, step: me.moving ? Math.sin(me.step) : 0 });
      if (canStoke(frost, plan.day)) {
        // 들고 온 장작
        g.translate(0, -36 + (me.moving ? Math.sin(me.step * 2) : 0));
        drawLog(g);
      }
    });
    for (const o of things.sort((a, b) => a.y - b.y)) o.draw();
    // 던진 장작과 솟는 불티
    const fly = (now - threwAt) / 500;
    if (fly < 1) {
      g.save();
      g.translate(me.x + (FIRE.x - me.x) * fly, me.y - 36 + (FIRE.y - 10 - me.y + 36) * fly);
      g.translate(0, -Math.sin(fly * Math.PI) * 60);
      g.rotate(fly * 7);
      drawLog(g);
      g.restore();
    }
    const grow = (now - grewAt) / 1800;
    if (grow > 0 && grow < 1) {
      g.strokeStyle = `rgba(255,214,130,${1 - grow})`;
      g.lineWidth = 16 * (1 - grow) + 2;
      g.beginPath();
      g.ellipse(FIRE.x, FIRE.y, grow * 560, grow * 380, 0, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const d = 40 + grow * 260 * (0.6 + speck(i) * 0.6);
        sparkle(
          g,
          FIRE.x + Math.cos(a) * d,
          FIRE.y - 20 + Math.sin(a) * d * 0.7,
          10 * (1 - grow),
          '#ffe08a',
        );
      }
    }
    if (!panel) {
      const near = nearest();
      if (near) {
        g.strokeStyle = 'rgba(255,255,255,0.95)';
        g.lineWidth = 2.5;
        g.setLineDash([7, 6]);
        g.beginPath();
        g.ellipse(near.x, near.y + 12, 30, 11, 0, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }
      for (const o of targets()) if (hint(o.id)) mark(g, o.x, o.y - o.tall - 4, calm);
    }
    g.restore();
    if (!calm)
      drawSnow(g, w, h, now, Math.round((s >= 5 ? 24 : 90 - s * 12) * Math.min(2, w / 420)));
  }

  function pond(g: Ctx): void {
    const { x, y, rx, ry } = POND;
    disc(g, x, y + 3, rx + 8, ry + 6, '#f4f9ff');
    const ice = g.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
    ice.addColorStop(0, '#d6f0ff');
    ice.addColorStop(1, '#8cc0e2');
    g.fillStyle = ice;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 2;
    for (const [a, b, c, d] of [
      [-70, -8, -20, 14],
      [-20, 14, 4, 34],
      [30, -30, 62, -6],
    ] as const) {
      g.beginPath();
      g.moveTo(x + a, y + b);
      g.lineTo(x + c, y + d);
      g.stroke();
    }
    for (const [a, b] of [
      [-52, -20],
      [34, 14],
    ] as const) {
      disc(g, x + a, y + b, 19, 9, '#f4f9ff');
      disc(g, x + a, y + b, 14, 6, '#1f4f7c');
    }
  }

  /** 오늘 장작과 아직 못 해 본 놀이 */
  function hint(id: string): boolean {
    if (id === 'fire') return canStoke(frost, plan.day);
    if (id === 'grumble') return !Object.keys(frost.fish).length;
    if (id === 'snowball') return !frost.sled;
    if (id === 'pillars') return !frost.song;
    return false;
  }
  function mark(g: Ctx, x: number, y: number, calm: boolean): void {
    const at = y + (calm ? 0 : Math.sin(now / 280) * 3);
    disc(g, x, at, 12, 12, '#7a4a12');
    disc(g, x, at, 10, 10, '#ffcf3a');
    write(g, '!', x, at + 1, 15, '#7a2d10');
  }
  function button(g: Ctx, label: string): void {
    const { x, y, r } = actBtn();
    disc(g, x, y, r + 2, r + 2, '#a8741c');
    disc(g, x, y, r - 1, r - 1, '#ffcf4a');
    write(g, label, x, y + 1, 15, '#4a2c08', 'center', true, r * 1.8);
  }
  function hud(g: Ctx, w: number): void {
    const s = stage();
    box(g, 8, 8, 164, 36, 'rgba(255,255,255,0.93)', '#5f7fae', 13);
    write(g, t.warm(s, FULL), 20, 27, 15, '#a3452a', 'left', true, 84);
    for (let i = 0; i < FULL; i++)
      disc(g, 112 + i * 12, 26, 4.5, 4.5, i < s ? '#ff9a3c' : '#c8d3e4');
    box(g, 180, 8, 116, 36, 'rgba(255,255,255,0.93)', '#5f7fae', 13);
    write(
      g,
      t.fishes(Object.keys(frost.fish).length, FROST.fish.length),
      238,
      27,
      15,
      '#2b3c63',
      'center',
      true,
      104,
    );
    if (now < note.until) say(g, w, note.say, 54, 'rgba(112,52,30,0.92)');
  }
}

export const frostMinigame = defineMinigame<FrostPlan, Record<string, never>>(
  'frost',
  createFrostScene,
  { pad: true },
);
