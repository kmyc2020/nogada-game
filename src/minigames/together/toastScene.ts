/**
 * 엄니 거는 날 ②(M9-76e): 엄니를 문 위에 걸고 온 손님과 건배한다. 외상 장부는 누르지 않는다.
 * 규칙은 toast.ts, 그림은 tuskArt.ts. 지시서는 docs/design/jobs/tusk.md §3
 */
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { drawDallae, drawRoom } from './art';
import { ROUNDS, shown, startToast, stepToast, TOAST, type Call, type ToastEvent } from './toast';
import type { Pt } from './tusk';
import { drawBook, drawCup, drawHung, GUESTS } from './tuskArt';

export interface ToastPlan {
  round?: number;
}
export interface ToastResult {
  ms: number;
  clinks: number;
  great: number;
  best: number;
  bills: number;
  again: number;
  won: boolean;
}
type Talker = 'her' | 'guest' | 'me';
type Line = readonly [Talker, string];
const OPEN: readonly Line[] = [
  ['her', 'open.1'],
  ['her', 'open.2'],
  ['her', 'open.3'],
  ['her', 'open.4'],
];
/** 엄니가 바로 걸리는 줄 */
const STRAIGHT = 2;
const TALL = { w: 340, h: 430 } as const;
const WIDE = { w: 560, h: 300 } as const;
/** 앉은 자리와 잔을 내미는 자리: 손님 여섯, 달래, 강아지, 나 */
type Spot = { at: Pt; cup: Pt };
const spot = (x: number, y: number, a: number, b: number): Spot => ({
  at: { x, y },
  cup: { x: a, y: b },
});
const SPOTS: Record<'tall' | 'wide', { table: Pt & { rx: number; ry: number }; seats: Spot[] }> = {
  tall: {
    table: { x: 170, y: 238, rx: 104, ry: 122 },
    seats: [
      spot(36, 138, 100, 176),
      spot(28, 240, 92, 246),
      spot(36, 342, 100, 316),
      spot(304, 138, 240, 176),
      spot(312, 240, 248, 246),
      spot(304, 342, 240, 316),
      spot(170, 100, 170, 142),
      spot(262, 404, 206, 364),
      spot(150, 412, 170, 262),
    ],
  },
  wide: {
    table: { x: 280, y: 166, rx: 176, ry: 82 },
    seats: [
      spot(88, 88, 164, 112),
      spot(70, 168, 148, 170),
      spot(88, 250, 164, 226),
      spot(472, 88, 396, 112),
      spot(490, 168, 412, 170),
      spot(472, 250, 396, 226),
      spot(280, 70, 280, 108),
      spot(366, 286, 334, 236),
      spot(262, 288, 280, 186),
    ],
  },
};
const SELF = 8;
const PUP = BUILD.pup.k * 1.25;

export function createToastScene(
  plan: ToastPlan,
  ctx: SceneContext<ToastResult>,
): Scene<ToastResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  let view: StageView = { width: 360, height: 640 };
  const s = startToast(plan.round ?? 0);
  let now = 0;
  let lines: readonly Line[] | null = OPEN;
  let line = 0;
  let lineAt = -1;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let joyAt = -1e9;
  let reach: { to: Pt; at: number } = { to: { x: 0, y: 0 }, at: -1e9 };
  let say: { who: Talker; seat: number; text: string; until: number } | null = null;
  let seat = 0;
  let done = false;

  const result = (): ToastResult => ({
    ms: Math.round(s.t),
    clinks: s.clinks,
    great: s.great,
    best: s.best,
    bills: s.bills,
    again: s.again,
    won: s.phase === 'end',
  });
  const tall = () => view.height > view.width;
  const layout = () => (tall() ? SPOTS.tall : SPOTS.wide);
  const size = () => (tall() ? TALL : WIDE);
  const frame = () => {
    const top = tall() ? Math.max(66, (view.height - 560) * 0.5 + 66) : 58;
    const { w, h } = size();
    const z = Math.min((view.height - top - 56) / h, (view.width - (tall() ? 16 : 20)) / w, 1.5);
    return { z, x: (view.width - w * z) / 2, y: top + 46 * z };
  };
  const seen = (p: Pt): Pt => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };
  const cupOf = (c: Call): Pt =>
    c.kind === 'all' ? { x: layout().table.x, y: layout().table.y } : layout().seats[c.seat]!.cup;
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  const speak = (who: Talker, key: string, ms = 1300, at = seat) =>
    (say = { who, seat: at, text: L(`say.${key}`), until: now + ms });

  function hear(e: ToastEvent) {
    switch (e.type) {
      case 'call':
        if (e.call.kind === 'book') {
          fx.ring('tap', -6);
          speak('her', `book${(s.calls.indexOf(e.call) % 2) + 1}`, 1300);
        } else if (e.call.kind === 'all') {
          fx.ring('great', 3);
          speak('her', 'all', 1600);
        } else fx.ring('tap', 2);
        break;
      case 'clink': {
        const at = seen(cupOf(e.call));
        const all = e.call.kind === 'all';
        reach = { to: cupOf(e.call), at: now };
        joyAt = now;
        jolt(all ? 260 : e.great ? 55 : 25, all ? 26 : e.great ? 9 : 4);
        fx.ring('bell', Math.min(14, e.row * 1.5));
        fx.ring(e.great ? 'good' : 'knock', Math.min(12, e.row));
        fx.burst(
          at,
          '#fff3bf',
          all ? 46 : e.great ? 18 : 9,
          all ? 460 : 260,
          all ? 10 : 6,
          e.great,
        );
        if (e.great) fx.wave(at, all ? 190 : 60, '#ffd43b', all ? 14 : 8);
        fx.word(
          at,
          L(all ? 'all' : e.great ? 'great' : 'ok'),
          all ? 58 : e.great ? 34 : 24,
          '#ffe066',
          30,
        );
        break;
      }
      case 'early': {
        const at = seen(cupOf(e.call));
        reach = { to: cupOf(e.call), at: now };
        shake = { at: now, k: 8 };
        fx.ring('splash', 2);
        fx.splash(at, 1);
        fx.word(at, L('early'), 26, '#74c0fc', 26);
        speak('guest', `wet${(s.spills % 2) + 1}`, 1100, e.call.seat);
        break;
      }
      case 'late':
        fx.ring('no');
        fx.word(seen(cupOf(e.call)), L('late'), 22, '#ced4da', 20);
        speak('guest', 'alone', 1100, e.call.seat);
        break;
      case 'billed':
        reach = { to: cupOf(e.call), at: now };
        shake = { at: now, k: 10 };
        fx.ring('coin', -6);
        fx.ring('hurt', -3);
        fx.word(seen(cupOf(e.call)), L('billed'), 32, '#ff8787', 34);
        speak('her', 'billed', 1500);
        break;
      case 'round':
        if (e.ok) {
          fx.ring('won', e.n * 2);
          joyAt = now + 200;
          speak('guest', `more${e.n}`, TOAST.rest + 500, 1);
        } else {
          fx.ring('lost', 4);
          speak('her', 'refill', TOAST.rest + 500);
        }
        break;
      case 'end':
        joyAt = now + 500;
        lines = [
          ['guest', 'close.1'],
          ['her', 'close.2'],
          ['her', s.bills ? 'close.bill' : 'close.none'],
        ];
        line = 0;
        seat = 1;
        lineAt = now + 1500;
        say = null;
    }
  }
  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    const press = input.pad?.pressed[0];
    const key = input.pad?.keyPressed.includes('attack') ?? false;
    if (now < frozen) return;
    if (lines) return talkOn(!!press || key);
    let tap: { seat: number | null } | null = key ? { seat: null } : null;
    if (press) {
      // 나와 있는 것 가운데 누른 데서 가장 가까운 것
      const near = s.calls
        .filter((c) => shown(s, c))
        .map((c) => {
          const q = seen(cupOf(c));
          return { c, d: Math.hypot(q.x - press.x, q.y - press.y) };
        })
        .sort((a, b) => a.d - b.d)[0];
      if (near && (near.c.kind === 'all' || near.d < 74)) tap = { seat: near.c.seat };
    }
    for (const e of stepToast(s, tap, dt)) hear(e);
  }
  function talkOn(skip: boolean) {
    if (lineAt < 0) lineAt = now + 500;
    const age = now - lineAt;
    if (age < 0 || (age <= 2600 && !(skip && age > 300))) return;
    line++;
    lineAt = now;
    if (line < lines!.length) {
      fx.ring(lines === OPEN && line === STRAIGHT ? 'knock' : 'tap');
      return;
    }
    if (s.phase === 'end') {
      done = true;
      ctx.finish(result());
      return;
    }
    lines = null;
    fx.ring('bell');
  }

  // ── 그리기 ──────────────────────────────────────
  function render(g: Ctx, v: StageView) {
    view = v;
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 320);
    g.fillStyle = '#2b1d14';
    g.fillRect(0, 0, v.width, v.height);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    g.save();
    const f = frame();
    g.translate(f.x, f.y);
    g.scale(f.z, f.z);
    inside(g);
    g.restore();
    fx.over(g);
    g.restore();
    talk(g);
    if (!lines) hud(g);
  }
  const hanging = () => lines === OPEN && line < STRAIGHT;
  function inside(g: Ctx) {
    const { table, seats } = layout();
    const { w } = size();
    drawRoom(g, size(), now, true, true);
    const tilt = hanging() ? 0.3 + (calm ? 0 : Math.sin(now / 300) * 0.05) : 0;
    drawHung(g, w / 2, -34, 1, tilt);
    const joy = calm || now < joyAt ? 0 : Math.max(0, 1 - (now - joyAt) / 700);
    const row = [...seats.keys()].sort((a, b) => seats[a]!.at.y - seats[b]!.at.y);
    let laid = false;
    for (const i of row) {
      if (!laid && seats[i]!.at.y > table.y) {
        laid = true;
        board(g);
      }
      sitter(g, i, joy);
    }
    cups(g);
  }
  function board(g: Ctx) {
    const { table: t } = layout();
    const o = (x: number, y: number, rx: number, ry: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    };
    o(t.x, t.y + 10, t.rx + 3, t.ry + 3, '#3a2718');
    o(t.x, t.y, t.rx + 3, t.ry + 3, '#3a2718');
    o(t.x, t.y, t.rx, t.ry, '#b0804c');
    o(t.x, t.y - 2, t.rx - 9, t.ry - 9, '#c4945e');
    // 가운데 국 냄비
    o(t.x, t.y + 3, 29, 20, '#3a2718');
    o(t.x, t.y, 26, 17, '#5a4636');
    o(t.x, t.y - 1, 22, 13, '#e0a95a');
    for (let i = 0; i < 3; i++) {
      const k = (now / 1700 + i / 3) % 1;
      o(
        t.x - 10 + i * 10,
        t.y - 12 - k * 30,
        5 + k * 5,
        4 + k * 5,
        `rgba(255,255,255,${(0.3 * (1 - k)).toFixed(2)})`,
      );
    }
  }
  function sitter(g: Ctx, i: number, joy: number) {
    const { at } = layout().seats[i]!;
    const { table } = layout();
    const up = joy * Math.abs(Math.sin(now / 80 + i * 1.3)) * 10;
    if (i === 7) return drawPup(g, 'pup', at.x, at.y, now, { face: -1, sit: true, k: PUP });
    g.save();
    if (i === 6) {
      g.translate(hanging() ? at.x - 52 : at.x, at.y - (hanging() ? 42 : 0));
      if (hanging()) {
        g.fillStyle = '#3a2718';
        g.fillRect(-17, 2, 34, 34);
        g.fillStyle = '#a9794a';
        g.fillRect(-14, 5, 28, 28);
      }
      drawDallae(g, now, { face: 1, moving: false, ready: false, hit: 1 });
      g.restore();
      return;
    }
    shadow(g, at.x, at.y + 6, 17);
    g.translate(at.x, at.y - 18 - up);
    g.scale(1.55, 1.55);
    if (i === SELF) drawFigure(g, HERO, { back: true });
    else
      drawFigure(g, GUESTS[i]!, {
        look: at.x < table.x ? 0.9 : -0.9,
        blink: (now + i * 700) % 2900 < 110,
      });
    g.restore();
  }
  function cups(g: Ctx) {
    const { seats } = layout();
    for (const c of s.calls) {
      const since = s.t - c.doneAt;
      const on = shown(s, c);
      if (lines && s.phase !== 'end') break;
      if (!on && (c.state === 'on' || since > 320)) continue;
      const k = on ? ease((s.t - (c.due - c.lead)) / 220) : 1 - since / 320;
      if (c.kind === 'all') {
        for (let i = 0; i < 6; i++) arm(g, seats[i]!, cupOf(c), k * 0.72, 'cup');
      } else if (c.kind === 'book') {
        const { at } = seats[6]!;
        const to = cupOf(c);
        drawBook(
          g,
          at.x + (to.x - at.x) * k,
          at.y - 14 + (to.y - at.y + 14) * k,
          0.5 + k * 0.5,
          now,
        );
      } else arm(g, seats[c.seat]!, cupOf(c), k, c.kind);
      if (on && c.kind !== 'book') halo(g, c);
    }
    // 내 잔은 늘 앞에 있다가 부딪치러 간다
    const me = seats[SELF]!;
    const go = Math.max(0, 1 - Math.abs((now - reach.at) / 110 - 1));
    const home = { x: me.at.x + 20, y: me.at.y - 50 };
    drawCup(
      g,
      home.x + (reach.to.x - home.x) * go * 0.86,
      home.y + (reach.to.y - home.y) * go * 0.86,
      1.15,
      go * 0.5,
      'cup',
    );
  }
  function arm(g: Ctx, from: Spot, to: Pt, k: number, kind: 'cup' | 'bowl') {
    const a = { x: from.at.x, y: from.at.y - 16 };
    const x = a.x + (to.x - a.x) * k;
    const y = a.y + (to.y - a.y) * k;
    // 강아지는 그릇만 쑥 민다
    if (kind === 'cup')
      for (const [wide, color] of [
        [10, '#3a2718'],
        [6, '#f7d9b9'],
      ] as const) {
        g.strokeStyle = color;
        g.lineWidth = wide;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(a.x + (x - a.x) * 0.08, a.y + (y - a.y) * 0.08);
        g.lineTo(x, y + 4);
        g.stroke();
      }
    drawCup(g, x, y, 1.15, (to.x < from.at.x ? -1 : 1) * 0.12, kind);
  }
  /** 오므라드는 테. 잔에 닿을 때가 짠! */
  function halo(g: Ctx, c: Call) {
    const at = cupOf(c);
    const base = c.kind === 'all' ? 62 : 25;
    const left = (c.due - s.t) / c.lead;
    const r = Math.max(base * 0.72, base + left * (c.kind === 'all' ? 90 : 46));
    const hot = Math.abs(s.t - c.due) <= TOAST.good;
    const ring = (radius: number, wide: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      g.arc(at.x, at.y, radius, 0, Math.PI * 2);
      g.stroke();
    };
    ring(base, 3, 'rgba(255,255,255,0.75)');
    ring(r, hot ? 9 : 7, '#3a2718');
    ring(r, hot ? 6 : 4, hot ? '#8ce99a' : '#ffe066');
  }
  function talk(g: Ctx) {
    const room = { x: 0, y: lines ? 8 : 50, w: view.width, h: view.height - 60 };
    const { seats } = layout();
    const over = (who: Talker, i: number, text: string) => {
      const { at } = seats[who === 'her' ? 6 : who === 'me' ? SELF : Math.min(5, i)]!;
      const up = who === 'her' ? (hanging() ? 104 : 62) : 52;
      const q = seen({ x: who === 'her' && hanging() ? at.x - 52 : at.x, y: at.y - up });
      drawBubble(g, text, q.x, q.y, room);
    };
    if (lines) {
      const on = lines[line];
      if (on && lineAt >= 0 && now >= lineAt) over(on[0], seat, L(on[1], { n: s.bills }));
      return;
    }
    if (say && now <= say.until) over(say.who, say.seat, say.text);
  }
  function hud(g: Ctx) {
    const mid = view.width / 2;
    g.fillStyle = 'rgba(43,29,20,0.88)';
    g.beginPath();
    g.roundRect(mid - 170, 7, 340, 38, 15);
    g.fill();
    textAt(
      g,
      L('round', { n: s.round + 1, of: ROUNDS.length }),
      mid - 122,
      26,
      15,
      '#ffffff',
      false,
    );
    textAt(g, L('row', { n: s.row }), mid - 24, 26, 15, '#ffe066', false);
    const left = TOAST.spills - s.spills;
    textAt(
      g,
      L('drink', { n: Math.max(0, left) }),
      mid + 98,
      26,
      15,
      left < 2 ? '#ff8787' : '#ffffff',
      false,
    );
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase: lines ? 'talk' : s.phase,
      line,
      round: s.round,
      spills: s.spills,
      view: { w: view.width, h: view.height },
      on: s.calls
        .filter((c) => shown(s, c))
        .map((c) => ({ ...seen(cupOf(c)), kind: c.kind, wait: c.due - s.t })),
    }),
  };
}
export const toastMinigame = defineMinigame<ToastPlan, ToastResult>('toast', createToastScene, {
  pad: true,
});
