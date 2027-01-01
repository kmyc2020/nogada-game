/**
 * 간판 다는 날(M9-76g): 국 이름을 고르고, 기우는 쪽을 받쳐 사다리를 세운다.
 * 규칙은 sign.ts. 지시서는 docs/design/jobs/sign.md
 */
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPup, BUILD, type Pup } from '../../gfx/pupArt';
import { BOARD, drawBoard } from '../../gfx/signArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputEvent, InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { drawDallae } from './art';
import { drawGoat } from './laundryArt';
import { isSteady, SIGN, startSign, stepSign, type Side, type SignEvent } from './sign';

export interface SignPlan {
  seed: string;
  /** 이미 고른 국 이름(1~4)이면 고르지 않고 사다리부터 */
  sign?: number;
  /** 이 못부터 */
  nail?: number;
  pup?: Pup;
}
export interface SignResult {
  ms: number;
  sign: number;
  nail: number;
  falls: number;
  won: boolean;
}
type Who = 'her' | 'me' | 'guest' | null;
const WON: readonly (readonly [Who, string, number])[] = [
  ['her', 'won.1', 1900],
  [null, '', 1500],
  ['me', 'won.2', 2000],
  ['her', 'won.3', 1700],
  ['her', 'won.4', 2700],
  [null, '', 1700],
  ['guest', 'won.5', 2500],
  ['her', 'won.6', 2300],
];
const [DROP, WALK] = [1, 5] as const;
const LOST: readonly (readonly [Who, string, number])[] = [
  ['her', 'lost.1', 2100],
  ['me', 'lost.2', 1900],
];
/** 사다리의 밑과 길이, 간판이 걸리는 곳 */
const FOOT: Point = { x: 0, y: 6 };
const TALL = 206;
const SPOT: Point = { x: 0, y: -246 };
const INK = '#3a2718';

const box = (g: Ctx, c: string, x: number, y: number, w: number, h: number, r = 2) => {
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};

export function createSignScene(plan: SignPlan, ctx: SceneContext<SignResult>): Scene<SignResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const rng = createRng('sign', plan.seed);
  const s = startSign(plan.nail);
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let sign = plan.sign ?? 0;
  let picking = !plan.sign;
  let at = 1;
  /** 고를 때 누른 손을 떼기 전에는 받치지 않는다 */
  let armed = false;
  let side: Side = 0;
  let meX = 0;
  let strike = -1e9;
  let goatAt = -1e9;
  let goatSide = 1;
  let shake = { at: -1e9, k: 0 };
  let say: { text: string; until: number } | null = null;
  let lines: typeof WON | null = null;
  let line = 0;
  let lineAt = 0;
  let done = false;

  const result = (): SignResult => ({
    ms: Math.round(s.t),
    sign,
    nail: Math.min(s.nail, SIGN.nails - 1),
    falls: s.falls,
    won: s.phase === 'end',
  });
  const speak = (key: string, ms = 1900) => (say = { text: L(key), until: now + ms });
  const frame = () => {
    const top = 62;
    const z = Math.min(view.width / 340, (view.height - top - 12) / 348, 1.8);
    return {
      z,
      x: view.width / 2,
      y: top + 290 * z + Math.max(0, view.height - top - 348 * z) / 2,
    };
  };
  const seen = (p: Point): Point => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };
  /** 사다리 위 k(0~1)만큼 올라간 곳 */
  const rung = (k: number): Point => {
    const a = s.lean * 0.3;
    return { x: FOOT.x + Math.sin(a) * TALL * k, y: FOOT.y - Math.cos(a) * TALL * k };
  };
  const plates = () => {
    const wide = view.width > view.height;
    const w = Math.min(wide ? 200 : 290, view.width - 40);
    const h = 52;
    const gap = 12;
    const cols = wide ? 2 : 1;
    const rows = 4 / cols;
    const y0 = view.height / 2 - (rows * (h + gap)) / 2 + 24;
    const list = [1, 2, 3, 4].map((id, i) => ({
      id,
      x: view.width / 2 + (cols === 1 ? 0 : (i % 2 ? 0.5 : -0.5) * (w + gap)),
      y: y0 + Math.floor(i / cols) * (h + gap) + h / 2,
      w,
      h,
    }));
    const go = { id: 0, x: view.width / 2, y: y0 + rows * (h + gap) + 34, w: 180, h: 52 };
    return { list, go, cols };
  };

  function hear(e: SignEvent) {
    switch (e.type) {
      case 'hit':
        strike = now;
        fx.ring('knock', e.n * 2);
        fx.burst(seen({ x: SPOT.x + (s.nail - 1) * 56, y: SPOT.y }), '#ffe066', 7, 150, 4);
        break;
      case 'nail':
        fx.ring('great', e.n * 2);
        fx.word(seen({ x: 0, y: -170 }), L('nail', { n: e.n }), 28, '#8ce99a', 0);
        if (e.n < SIGN.nails) speak(`say.nail${e.n}`);
        break;
      case 'warn':
        fx.ring(e.kind === 'goat' ? 'dash' : 'nibble', e.kind === 'goat' ? 4 : -2);
        speak(`say.${e.kind}`, 1500);
        if (e.kind === 'goat') {
          goatAt = now;
          // 염소는 반대쪽에서 달려와 이쪽으로 기울게 한다
          goatSide = -e.side;
        }
        break;
      case 'shake':
        fx.ring(e.kind === 'goat' ? 'thud' : e.kind === 'wind' ? 'roar' : 'swing', 3);
        if (e.kind === 'goat') {
          shake = { at: now, k: 9 };
          fx.word(seen({ x: -e.side * 40, y: -50 }), L('bump'), 30, '#ffffff', 0);
        }
        break;
      case 'fall':
        say = null;
        fx.ring('crack', -2);
        fx.ring('thud');
        shake = { at: now, k: 15 };
        fx.word(seen({ x: e.side * 60, y: -70 }), L('fall'), 34, '#ffc9c9', 0);
        for (const k of [0, 1, 2]) fx.cloud(seen({ x: e.side * (50 + k * 36), y: 0 }), 34);
        break;
      case 'up':
        speak(`say.up${Math.min(2, s.falls)}`, 2100);
        break;
      case 'end':
      case 'lost':
        lines = e.type === 'end' ? WON : LOST;
        line = -1;
        lineAt = now + (e.type === 'end' ? 300 : 1500);
    }
  }
  function choose(id: number) {
    if (at !== id) fx.ring('tap', id);
    at = id;
  }
  function start() {
    sign = at;
    picking = false;
    fx.ring('pick', 3);
    speak('say.start', 2400);
  }
  function update(dt: number, input: InputFrame, t: number) {
    if (done) return;
    now = t;
    fx.tick(now);
    const press = input.events.find((e) => e.type === 'press');
    if (picking) return pick(press, input);
    if (lines) return talkOn(!!press);
    // Space는 어느 쪽인지 모르니 받치지 않는다
    if (press?.type === 'press') armed = !press.byKey;
    if (!input.isDown) armed = false;
    side = input.axis || (input.isDown && armed ? sideOf(input.x) : 0);
    meX += ((side || 0) * 36 - meX) * Math.min(1, dt / 70);
    for (const e of stepSign(s, side, dt, rng)) hear(e);
  }
  const sideOf = (x: number): Side => (x < view.width / 2 ? -1 : 1);
  function pick(press: InputEvent | undefined, input: InputFrame) {
    const { list, go, cols } = plates();
    for (const e of input.events) {
      if (e.type !== 'command') continue;
      const by = { left: -1, right: 1, up: -cols, down: cols }[e.command as 'left'] ?? 0;
      if (by) choose(((at - 1 + by + 4) % 4) + 1);
    }
    if (press?.type !== 'press') return;
    if (press.byKey) return start();
    const on = (p: { x: number; y: number; w: number; h: number }) =>
      Math.abs(press.x - p.x) <= p.w / 2 && Math.abs(press.y - p.y) <= p.h / 2;
    const hit = list.find(on);
    if (hit) choose(hit.id);
    else if (on(go)) start();
  }
  function talkOn(skip: boolean) {
    if (now < lineAt) return;
    const age = now - lineAt;
    if (line >= 0 && age < lines![line]![2] && !(skip && age > 350 && lines![line]![0])) return;
    line++;
    lineAt = now;
    if (line >= lines!.length) {
      done = true;
      ctx.finish(result());
      return;
    }
    if (lines === WON && line === DROP) {
      fx.ring('won');
      fx.burst(seen(SPOT), '#ffe066', 30, 320, 7);
    } else fx.ring('tap', line);
  }

  // ── 그리기 ──────────────────────────────────────
  function render(g: Ctx, v: StageView) {
    view = v;
    const f = frame();
    const q = calm ? 0 : shake.k * Math.max(0, 1 - (now - shake.at) / 300);
    g.fillStyle = '#39406b';
    g.fillRect(0, 0, v.width, v.height);
    g.save();
    g.translate(f.x + Math.sin(now * 0.9) * q, f.y + Math.cos(now * 1.1) * q);
    g.scale(f.z, f.z);
    house(g, f.x / f.z + 20, f.y / f.z + 20, (v.height - f.y) / f.z + 20);
    actors(g, f.x / f.z);
    g.restore();
    fx.over(g);
    if (picking) return menu(g);
    if (lines) return told(g);
    hud(g);
    if (say && now < say.until) {
      const p = seen({ x: rung(1).x, y: rung(1).y - 30 });
      drawBubble(g, say.text, p.x, Math.max(112, p.y), box4());
    }
  }
  const box4 = () => ({ x: 0, y: 8, w: view.width, h: view.height - 16 });
  function house(g: Ctx, half: number, up: number, low: number) {
    const sky = g.createLinearGradient(0, -up, 0, 0);
    sky.addColorStop(0, '#39406b');
    sky.addColorStop(1, '#f0a36b');
    g.fillStyle = sky;
    g.fillRect(-half, -up, half * 2, up);
    box(g, '#6f7f50', -half, -6, half * 2, low + 6, 0);
    box(g, '#a88d62', -half, 2, half * 2, 34, 0);
    // 벽과 처마. 간판은 처마 밑에 걸린다
    box(g, INK, -168, -218, 336, 222, 3);
    box(g, '#e0c392', -164, -214, 328, 216, 2);
    for (const x of [-164, -84, 74, 154]) box(g, '#7d5b38', x, -214, 10, 216, 0);
    for (const x of [-134, 96]) {
      box(g, INK, x, -150, 48, 52, 3);
      box(g, '#ffd27a', x + 4, -146, 40, 44, 2);
      box(g, INK, x + 22, -146, 3, 44, 0);
      box(g, INK, x + 4, -126, 40, 3, 0);
    }
    box(g, INK, -42, -128, 84, 132, 3);
    box(g, '#8d6b45', -38, -124, 76, 126, 2);
    box(g, '#6f5233', -1, -124, 3, 126, 0);
    g.fillStyle = INK;
    g.beginPath();
    g.moveTo(-198, -212);
    g.quadraticCurveTo(-120, -292, 0, -296);
    g.quadraticCurveTo(120, -292, 198, -212);
    g.closePath();
    g.fill();
    g.fillStyle = '#c9a452';
    g.beginPath();
    g.moveTo(-188, -217);
    g.quadraticCurveTo(-112, -286, 0, -290);
    g.quadraticCurveTo(112, -286, 188, -217);
    g.closePath();
    g.fill();
  }
  /** 천에 싸인 간판. 이긴 뒤에 천이 벗겨지면 거꾸로다 */
  function board(g: Ctx) {
    const bare = lines === WON && line >= DROP;
    const k = bare ? (line > DROP ? 1 : Math.min(1, (now - lineAt) / 700)) : 0;
    const nails = lines === WON ? 3 : s.nail;
    g.save();
    g.translate(SPOT.x, SPOT.y);
    // 못을 박기 전에는 한쪽이 들떠 덜렁거린다
    const loose = nails ? 0 : Math.sin(now / 160) * (calm ? 0.01 : 0.03);
    g.rotate(loose);
    g.scale(1.14, 1.14);
    drawBoard(g, bare ? L(`name.${sign}`) : null, sign);
    if (k < 1) {
      g.globalAlpha = 1 - k * k;
      g.translate(0, k * 120);
      box(g, INK, -BOARD.w / 2 - 6, -BOARD.h / 2 - 5, BOARD.w + 12, BOARD.h + 12, 8);
      box(g, '#d9688a', -BOARD.w / 2 - 3, -BOARD.h / 2 - 2, BOARD.w + 6, BOARD.h + 6, 7);
      for (const x of [-50, -18, 16, 48]) box(g, '#b94f70', x, -BOARD.h / 2 + 2, 3, BOARD.h - 2, 1);
    }
    g.restore();
    for (let i = 0; i < nails; i++) {
      g.fillStyle = '#dee2e6';
      g.beginPath();
      g.arc(SPOT.x + (i - 1) * 78, SPOT.y - 13, 4, 0, 7);
      g.fill();
    }
  }
  function ladder(g: Ctx) {
    const a = s.phase === 'down' || s.phase === 'lost' ? fallen() : s.lean * 0.3;
    g.save();
    g.translate(FOOT.x, FOOT.y);
    g.rotate(a);
    const good = s.phase === 'hang' && isSteady(s);
    for (const [c, w] of [
      [INK, 9],
      [good || lines === WON ? '#d2a05a' : '#e07b5a', 5],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      for (const x of [-17, 17]) {
        g.moveTo(x * 1.25, 0);
        g.lineTo(x, -TALL - 14);
      }
      for (let i = 1; i < 8; i++) {
        g.moveTo(-18, -i * 26);
        g.lineTo(18, -i * 26);
      }
      g.stroke();
    }
    g.restore();
  }
  const fallen = () => {
    const k = Math.min(1, (s.t - s.downAt) / 420);
    const back = s.phase === 'down' ? Math.max(0, (s.t - s.downAt - 1250) / 450) : 0;
    return Math.sign(s.lean) * (0.3 + k * k * 1.1) * (1 - Math.min(1, back));
  };
  function actors(g: Ctx, edge: number) {
    board(g);
    const over = lines === WON;
    const fell = s.phase === 'down' || s.phase === 'lost';
    const walkedOff = over && line >= DROP;
    ladder(g);
    // 달래: 사다리 위 → 떨어지면 바닥에 → 이기면 내려와 나란히
    const top = rung(0.86);
    const reach = s.shake?.kind === 'reach' ? s.shake.side * (s.shake.on ? 1 : 0.5) : 0;
    g.save();
    if (fell) {
      const k = Math.min(1, (s.t - s.downAt) / 420);
      const way = Math.sign(s.lean);
      g.translate(top.x + way * k * 70, top.y + (18 - top.y) * k * k);
      g.rotate(k < 1 ? way * k * 1.4 : 0);
    } else if (walkedOff) g.translate(-62, 24);
    else {
      g.translate(top.x + reach * 12, top.y);
      g.rotate(s.lean * 0.22 + reach * 0.3);
    }
    const hit = Math.min(1, (now - strike) / 260);
    drawDallae(g, now, {
      face: fell ? 1 : walkedOff ? 1 : reach || 1,
      moving: false,
      ready: false,
      hit,
    });
    g.restore();
    // 나
    const x = walkedOff ? 62 : fell ? -Math.sign(s.lean) * 46 : meX;
    g.save();
    g.translate(x, 22);
    shadow(g, 0, 0, 14);
    g.translate(0, -18);
    g.scale(1.3, 1.3);
    if (!walkedOff && !fell) g.rotate(-Math.sign(meX) * Math.min(0.26, Math.abs(meX) / 130));
    drawFigure(g, HERO, {
      look: walkedOff ? -0.6 : meX > 4 ? -1 : meX < -4 ? 1 : 0,
      step: side && Math.abs(meX) < 30 ? Math.sin(now / 60) : 0,
      back: walkedOff && line === DROP,
      blink: now % 3100 < 120,
    });
    g.restore();
    drawPup(g, plan.pup ?? 'friend', -112, 30, now, {
      face: 1,
      sit: true,
      k: BUILD[plan.pup ?? 'friend'].k * 1.2,
    });
    // 염소: 구석에서 풀을 씹다가 달려와 들이받는다
    const age = now - goatAt;
    const home = Math.min(edge - 22, 136);
    const run = Math.min(1, age / SIGN.warn);
    const back = Math.min(1, Math.max(0, (age - SIGN.warn - 200) / 900));
    const from = goatSide * home;
    const gx = age > 2600 ? home : from + (goatSide * 34 - from) * run * run * (1 - back);
    g.save();
    g.translate(gx, 34);
    g.scale(0.8, 0.8);
    drawGoat(g, {
      mode: age < SIGN.warn ? 'run' : 'chew',
      age: Math.min(age, 1e6),
      now,
      face: age < SIGN.warn + 200 ? -goatSide : gx > 0 ? -1 : 1,
      blind: false,
      won: false,
      calm,
    });
    g.restore();
    if (over && line >= WALK) {
      const k = line > WALK ? 1 : Math.min(1, (now - lineAt) / 1300);
      g.save();
      g.translate(edge + 20 - (edge + 14) * ease(k), 52);
      shadow(g, 0, 0, 13);
      g.translate(0, -18);
      g.scale(1.25, 1.25);
      // 고개가 돌아간다
      g.rotate(line > WALK || k > 0.7 ? -0.5 : 0);
      drawFigure(
        g,
        { shirt: '#8a6fb0', hat: 'gat' },
        { look: -1, step: k < 1 ? Math.sin(now / 70) : 0 },
      );
      g.restore();
    }
    wind(g, edge);
  }
  function wind(g: Ctx, half: number) {
    if (s.shake?.kind !== 'wind') return;
    const { on, side: way } = s.shake;
    g.strokeStyle = on ? 'rgba(230,243,255,0.9)' : 'rgba(230,243,255,0.5)';
    g.lineWidth = on ? 5 : 3;
    g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const k = (now / (on ? 420 : 900) + i * 0.23) % 1;
      const x = way * (-half + k * half * 2);
      const y = -220 + i * 30;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + way * 30, y - 10, x + way * 62, y);
      g.stroke();
    }
  }
  function menu(g: Ctx) {
    g.fillStyle = 'rgba(28,20,14,0.6)';
    g.fillRect(0, 0, view.width, view.height);
    const { list, go } = plates();
    textAt(g, L('pick'), view.width / 2, list[0]!.y - 54, 21, '#ffe066', false);
    for (const p of list) {
      const on = p.id === at;
      box(g, on ? '#ffe066' : INK, p.x - p.w / 2 - 3, p.y - p.h / 2 - 3, p.w + 6, p.h + 6, 12);
      box(g, on ? '#f0c684' : '#c9995c', p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, 9);
      textAt(g, `${L(`emoji.${p.id}`)} ${L(`name.${p.id}`)}`, p.x, p.y, 19, INK, false);
    }
    box(g, '#2b8a3e', go.x - go.w / 2, go.y - go.h / 2, go.w, go.h, 14);
    textAt(g, L('pick.go'), go.x, go.y, 19, '#ffffff', false);
  }
  function told(g: Ctx) {
    if (line < 0 || line >= lines!.length) return;
    const [who, key] = lines![line]!;
    if (!who) return;
    const spot: Record<'her' | 'me' | 'guest', Point> =
      lines === WON
        ? {
            her: line < DROP ? { x: 0, y: -226 } : { x: -62, y: -36 },
            me: { x: 62, y: -36 },
            guest: { x: 6, y: -6 },
          }
        : {
            her: { x: Math.sign(s.lean) * 70, y: -44 },
            me: { x: -Math.sign(s.lean) * 46, y: -36 },
            guest: FOOT,
          };
    const p = seen(spot[who]);
    drawBubble(g, L(key, { name: L(`name.${sign}`) }), p.x, Math.max(70, p.y), box4());
  }
  function hud(g: Ctx) {
    const mid = view.width / 2;
    const good = isSteady(s);
    box(g, 'rgba(43,29,20,0.9)', mid - 130, 6, 260, 50, 16);
    const lit = s.phase === 'hang';
    const key = !lit ? 'again' : good ? 'good' : `lean${s.lean > 0 ? 1 : -1}`;
    textAt(g, L(key), mid, 22, 18, !lit ? '#ffffff' : good ? '#8ce99a' : '#ffa8a8', false);
    textAt(
      g,
      L('left', { nail: s.nail + 1, hit: SIGN.hits - s.hit, falls: SIGN.falls - s.falls }),
      mid,
      43,
      14,
      '#ffe066',
      false,
    );
    if (!lit) return;
    // 받칠 쪽의 화살표
    const need = good ? (s.shake ? s.shake.side : 0) : Math.sign(s.lean);
    for (const w of [-1, 1]) {
      const p = { x: mid + w * Math.min(mid - 40, 210), y: view.height - 52 };
      const on = side === w;
      g.globalAlpha = need === w ? 1 : 0.42;
      box(g, on ? '#2b8a3e' : need === w ? '#c0582b' : INK, p.x - 32, p.y - 32, 64, 64, 20);
      textAt(g, w < 0 ? '◀' : '▶', p.x, p.y + 1, 28, '#ffffff', false);
      g.globalAlpha = 1;
    }
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase: picking ? 'pick' : lines ? 'talk' : s.phase,
      line,
      lean: s.lean,
      v: s.v,
      hit: s.hit,
      side,
      shake: s.shake?.kind ?? null,
    }),
  };
}
export const signMinigame = defineMinigame<SignPlan, SignResult>('sign', createSignScene);
