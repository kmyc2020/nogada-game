/**
 * 달래와 의자 고치기(M9-76b): 엉덩이가 내려오기 전에 못을 다 박는다.
 * 규칙은 chair.ts, 그림은 chairArt.ts. 지시서는 docs/design/jobs/chair.md
 */
import { createRng } from '../../core/rng';
import type { Look } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { aimOf, CHAIR, judge, SITTERS, startChair, stepChair, type ChairEvent } from './chair';
import {
  drawBar,
  drawChair,
  drawHammer,
  drawMaker,
  drawNail,
  drawSawing,
  drawSeat,
  drawSitter,
  drawTally,
  drawWreck,
  DROP,
  nailX,
  SEAT,
} from './chairArt';
import { drawKitchen } from './fireArt';
import { drawCook } from './saltArt';

export interface ChairPlan {
  seed: string;
  /** 이 의자부터(0~4). 진 의자에서 다시 할 때 */
  from?: number;
}
export interface ChairResult {
  ms: number;
  who: number;
  falls: number;
  closes: number;
  /** 한 방에 박은 못 */
  perfect: number;
  won: boolean;
}
const PUP = BUILD.pup.k * 1.35;
const HER: Point = { x: 142, y: -4 };
const ME = -118;
const LOOKS: readonly (Look | 'dallae')[] = [
  { shirt: '#8d8676', hat: 'straw', beard: true },
  { shirt: '#c2543f', hat: 'scarf' },
  { shirt: '#8a6fb0', hat: 'gat' },
  { shirt: '#6f8f5a', hat: 'none' },
  'dallae',
];
const BIG = [1, 0.95, 1, 1.4, 1.02] as const;
type Close = { who: 'her' | null; ms: number };
const WON: readonly Close[] = [
  { who: 'her', ms: 2200 },
  { who: 'her', ms: 2500 },
  { who: 'her', ms: 2400 },
  { who: null, ms: 1500 },
  { who: 'her', ms: 2600 },
  { who: 'her', ms: 2500 },
];
const [BITE, SIT, CRASH] = [1, 2, 3] as const;
const LOST: readonly Close[] = [
  { who: 'her', ms: 2300 },
  { who: 'her', ms: 2100 },
];

export function createChairScene(
  plan: ChairPlan,
  ctx: SceneContext<ChairResult>,
): Scene<ChairResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const rng = createRng('chair', plan.seed);
  const s = startChair(plan.from ?? 0);
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let down = false;
  let shake = { at: -1e9, k: 0 };
  let say: { text: string; until: number; who: 'her' | 'guest' } | null = null;
  let sawAt = -1e9;
  let hitAt = -1e9;
  let hitX = 0;
  let hitTop = SEAT;
  let stompAt = -1e9;
  /** 달래의 핀잔. 못 박는 동안에는 가리니 앉은 다음에 한 번 */
  let tease: 'no' | 'owed' | 'said' = 'no';
  let teaseTill = 0;
  let full = 0;
  let line = -1;
  let lineAt = 0;
  let done = false;

  const result = (): ChairResult => ({
    ms: Math.round(s.t),
    who: s.who,
    falls: s.falls,
    closes: s.closes,
    perfect: s.perfect,
    won: s.won,
  });
  const close = () => (s.won ? WON : LOST);
  const jolt = (k: number) => (shake = { at: now, k });
  const speak = (key: string, ms = 2200, who: 'her' | 'guest' = 'her') =>
    (say = { text: L(`say.${key}`), until: now + ms, who });
  const mine = () => SITTERS[s.who]!.id === 'dallae';

  const frame = () => {
    const z = Math.min(view.width / 348, (view.height - 66) / 338, 1.7);
    const spare = view.height - 66 - 338 * z;
    return { z, x: view.width / 2, y: 66 + 292 * z + Math.max(0, spare) * 0.5 };
  };
  const seen = (p: Point): Point => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };
  const nailTop = () => SEAT - 4 - 24 * (1 - Math.min(1, s.depth));

  function scold() {
    if (tease !== 'owed' || mine()) return;
    tease = 'said';
    teaseTill = now + 3200;
    speak('floor', 3200);
  }
  function hear(e: ChairEvent) {
    switch (e.type) {
      case 'cut':
        sawAt = now;
        fx.ring('dig', e.n * 2);
        fx.burst(seen({ x: 0, y: -52 }), '#f1d19c', 12, 190, 4);
        if (e.n === CHAIR.cuts) {
          fx.ring('snap');
          jolt(6);
        }
        break;
      case 'enter':
        speak(
          `enter.${e.who}`,
          CHAIR.enter + 1100,
          SITTERS[e.who]!.id === 'dallae' ? 'her' : 'guest',
        );
        if (now < teaseTill) speak('floor', teaseTill - now);
        fx.ring('tap', -e.who);
        break;
      case 'hit': {
        hitAt = now;
        hitX = nailX(e.nail, SITTERS[s.who]!.nails);
        hitTop = SEAT - 4;
        const at = seen({ x: hitX, y: SEAT - 8 });
        const word = seen({ x: hitX, y: SEAT + 32 });
        if (e.how === 'great') {
          fx.ring('heavy', 4);
          fx.ring('good', e.nail * 3);
          fx.burst(at, '#ffe066', 22, 300, 5);
          fx.word(word, L('great'), 30, '#b2f2bb', 0);
          jolt(7);
        } else if (e.how === 'bent') {
          fx.ring('crack', -3);
          fx.ring('hurt', -2);
          fx.burst(at, '#ff8787', 14, 240, 5);
          fx.word(word, L('bent'), 28, '#ff8787', 0);
          jolt(12);
        } else {
          fx.ring('knock', e.how === 'near' ? 2 : -4);
          fx.burst(at, '#f1d19c', 7, 150, 4);
          fx.word(word, L(e.how), 22, '#ffffff', 0);
        }
        if (tease === 'no' && (e.how === 'bent' || e.how === 'miss')) tease = 'owed';
        break;
      }
      case 'stomp':
        stompAt = now;
        fx.ring('thud', -4);
        jolt(11);
        break;
      case 'count':
        speak(`count.${e.n}`, 1100);
        fx.ring('tap', e.n * 3);
        break;
      case 'close':
        fx.word(seen({ x: 0, y: -250 }), L('close'), 34, '#ffe066', 0);
        fx.ring('bell', 4);
        break;
      case 'fixed':
        say = null;
        fx.ring('great');
        break;
      case 'sit':
        fx.ring('grab', -3);
        jolt(5 * BIG[s.who]!);
        fx.cloud(seen({ x: 0, y: -4 }), 30);
        speak(`sit.${s.who}`, CHAIR.show, mine() ? 'her' : 'guest');
        scold();
        break;
      case 'fall':
        fx.ring('crack', 1);
        fx.ring('blast', -5);
        jolt(20);
        fx.cloud(seen({ x: 0, y: -14 }), 60);
        fx.word(seen({ x: 0, y: -210 }), L('fall'), 44, '#ff8787', 0);
        speak(`fall.${Math.min(3, s.falls)}`, CHAIR.show + 400);
        if (s.falls < CHAIR.falls) scold();
        break;
      case 'end':
        line = 0;
        lineAt = now;
        say = null;
        fx.ring(s.won ? 'won' : 'lost');
    }
  }
  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    const pressed = input.isDown && !down;
    down = input.isDown;
    if (now > 300 && s.phase === 'saw' && !say) speak('start', 1e9);
    for (const e of stepChair(s, { hold: down, pressed }, dt, rng.next)) hear(e);
    // 힘이 찰수록 소리가 오른다
    const step = s.power < 0 ? 0 : Math.floor(s.power * 7);
    if (step > full) fx.ring('pick', step * 2);
    full = step;
    if (line >= 0) ending(pressed);
  }
  function ending(skip: boolean) {
    const age = now - lineAt;
    if (age <= close()[line]!.ms && !(skip && age > 500)) return;
    if (line === close().length - 1) {
      done = true;
      ctx.finish(result());
      return;
    }
    line++;
    lineAt = now;
    if (s.won && line === CRASH) {
      fx.ring('crack', 1);
      fx.ring('blast', -5);
      jolt(20);
      fx.cloud(seen({ x: 0, y: 10 }), 50);
      fx.word(seen({ x: 0, y: -190 }), L('fall'), 44, '#ff8787', 0);
    } else if (s.won && line === BITE) fx.ring('bite', 2);
    else fx.ring('tap', line);
  }

  // ── 그리기 ──────────────────────────────────────
  function render(g: Ctx, v: StageView) {
    view = v;
    const f = frame();
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 300);
    g.fillStyle = '#2b1d14';
    g.fillRect(0, 0, v.width, v.height);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    g.save();
    g.translate(f.x, f.y);
    g.scale(f.z, f.z);
    drawKitchen(g, f.x / f.z + 20, f.y / f.z + 20, (v.height - f.y) / f.z + 20, 0.55);
    if (line >= 0) tavern(g);
    else work(g, f.x / f.z);
    g.restore();
    fx.over(g);
    g.restore();
    hud(g);
    bubble(g);
  }
  function work(g: Ctx, half: number) {
    const w = SITTERS[s.who]!;
    const age = s.t - s.at;
    if (!mine() || s.phase === 'saw') {
      g.save();
      g.translate(HER.x, HER.y);
      g.scale(0.94, 0.94);
      drawCook(g, { mode: 'watch', age: 0, now, mad: false, calm });
      g.restore();
    }
    drawPup(g, 'pup', -152, 30, now, { face: 1, sit: true, k: PUP });
    if (s.phase === 'saw') {
      const k = ease(Math.min(1, (now - sawAt) / 190));
      const to = s.cuts % 2 ? 1 : -1;
      drawMaker(g, ME, 0, { now, squash: 1 - k, worry: false });
      drawSawing(g, s.cuts / CHAIR.cuts, s.cuts ? to * (k * 2 - 1) : -1);
      return;
    }
    const fell = s.phase === 'show' && s.fell;
    const fixed = s.phase === 'fix' ? (s.nail + Math.min(1, s.depth)) / w.nails : 1;
    sitter(g, half, age);
    if (fell) drawWreck(g, Math.min(1, age / 420));
    else {
      drawChair(
        g,
        s.phase === 'enter' ? 0 : fixed,
        calm ? 0 : Math.sin(now / 90) * Math.max(0, 1 - (now - hitAt) / 260),
        mine(),
      );
      const n = s.phase === 'enter' ? 0 : s.phase === 'fix' ? s.nail : w.nails;
      for (let i = 0; i < w.nails; i++)
        drawNail(g, nailX(i, w.nails), i < n ? 1 : i === n ? Math.min(0.9, s.depth) : 0, {
          now: i === n && s.phase === 'fix',
          bent: i === n && s.t < s.bentTill,
          t: now,
        });
    }
    maker(g, w.nails);
    if (s.phase === 'fix' || s.phase === 'enter')
      drawBar(g, {
        power: s.power,
        aim: aimOf(s),
        zone: w.zone,
        bend: CHAIR.bend,
        hot: s.power >= 0 && judge(s, s.power) === 'great',
      });
  }
  function maker(g: Ctx, nails: number) {
    const swing = now - hitAt;
    drawMaker(g, ME, 0, {
      now,
      squash: swing < 200 ? 1 - swing / 200 : Math.max(0, s.power) * 0.6,
      worry: s.phase === 'fix' && s.high < 0.35,
    });
    if (s.phase !== 'fix' && swing > 260) return;
    if (swing < 190) {
      const k = swing / 190;
      drawHammer(g, hitX, hitTop, k < 0.3 ? 0 : (k - 0.3) * 0.5);
    } else
      drawHammer(
        g,
        nailX(Math.min(s.nail, nails - 1), nails),
        nailTop(),
        0.34 + Math.max(0, s.power) * 0.75,
      );
  }
  function sitter(g: Ctx, half: number, age: number) {
    const big = BIG[s.who]!;
    const stand = SEAT - 8 - DROP;
    let y = SEAT - 8 - DROP * s.high;
    let x = 0;
    let step = 0;
    let face = 0;
    let turn = 0;
    if (s.phase === 'enter') {
      const k = ease(Math.min(1, age / (CHAIR.enter * 0.75)));
      x = (1 - k) * (half + 60);
      y = stand;
      if (k < 1) [face, step] = [-1, Math.sin(now / 70)];
    } else if (s.phase === 'plop') {
      const k = age / CHAIR.plop;
      y += (SEAT - 4 - y) * k * k;
    } else if (s.phase === 'show' && !s.fell) {
      y = SEAT - 4 + (calm ? 0 : Math.abs(Math.sin(age / 70)) * -9 * Math.max(0, 1 - age / 400));
    } else if (s.phase === 'show') {
      // 데굴데굴 굴러 나간다
      const k = Math.max(0, age - 260) / 1300;
      y = Math.min(-4, SEAT + age * 0.3);
      x = k * (half + 130);
      turn = k * 11;
    } else if (s.who === 1 && s.high > 0.9) face = Math.sin(now / 320) > 0 ? 1 : -1;
    const shiver = s.high < 0.3 ? Math.sin(now / 60) : Math.sin(now / 330);
    g.save();
    g.translate(x, turn ? -44 : 0);
    g.rotate(turn);
    drawSitter(g, LOOKS[s.who]!, turn ? 40 : y, {
      big,
      step: step || Math.max(0, 1 - (now - stompAt) / 160),
      wiggle: calm || s.phase !== 'fix' ? 0 : shiver,
      face,
    });
    g.restore();
  }
  function tavern(g: Ctx) {
    const at = (i: number) => -136 + i * 68;
    for (let i = 0; i < 5; i++) {
      const from = plan.from ?? 0;
      const ok = i < from || !!s.seated[i - from];
      if (i > s.who) continue;
      g.save();
      g.translate(at(i), -14);
      if (i === 3) g.scale(1.15, 1.15);
      drawSeat(g, LOOKS[i]!, { ok, bite: i === 4, now, face: i < 2 ? 0.8 : -0.8 });
      g.restore();
    }
    if (!s.won) {
      g.save();
      g.translate(128, -2);
      g.scale(0.94, 0.94);
      drawCook(g, { mode: 'watch', age: 0, now, mad: false, calm });
      g.restore();
    }
    // 이빨 자국 이야기가 나오면 딴 데를 본다
    drawPup(g, 'pup', 100, 32, now, {
      face: s.won && line >= BITE ? 1 : -1,
      sit: true,
      k: PUP,
    });
    const sits = s.won && line >= SIT;
    const crashed = s.won && line >= CRASH;
    const k = ease(Math.min(1, (now - lineAt) / 600));
    const x = !sits ? -60 : line === SIT ? -60 + k * 60 : 0;
    if (s.won) {
      g.save();
      g.translate(0, 26);
      g.scale(0.5, 0.5);
      if (crashed) drawWreck(g, line > CRASH ? 1 : Math.min(1, (now - lineAt) / 420));
      else drawChair(g, 0.1, 0, false);
      g.restore();
    }
    const sit = line === SIT ? k * 26 : 0;
    g.save();
    g.translate(x, 30 - sit);
    g.scale(0.78, 0.78);
    if (crashed) {
      g.translate(0, -12);
      g.rotate(-Math.min(1, (now - lineAt) / 300 + (line > CRASH ? 1 : 0)) * 1.35);
      g.translate(0, 18);
    }
    drawMaker(g, 0, 0, { now, squash: 0, worry: crashed });
    g.restore();
  }
  function bubble(g: Ctx) {
    const area = { x: 0, y: 66, w: view.width, h: view.height - 72 };
    const over = (p: Point, text: string) => {
      const q = seen(p);
      drawBubble(g, text, q.x, q.y, area);
    };
    if (line >= 0) {
      if (close()[line]!.who === null) return;
      over({ x: s.won ? 136 : 126, y: -94 }, L(`${s.won ? 'won' : 'lost'}.${line}`));
      return;
    }
    if (!say || now > say.until) return;
    if (say.who === 'her' && !(mine() && s.phase !== 'saw'))
      return over({ x: HER.x, y: HER.y - 92 }, say.text);
    // 머리 옆에서 말한다. 못과 엉덩이는 가리지 않는다
    const top = SEAT - 8 - DROP * (s.phase === 'fix' ? s.high : s.phase === 'enter' ? 1 : 0);
    over({ x: 76, y: top - 92 }, say.text);
  }
  function hud(g: Ctx) {
    if (line >= 0) return;
    const how = s.power >= 0 ? judge(s, s.power) : null;
    const [key, color] =
      s.phase === 'saw'
        ? (['saw', '#ffe066'] as const)
        : s.phase === 'enter'
          ? (['enter', '#ffe066'] as const)
          : s.phase !== 'fix'
            ? ([s.fell ? 'fell' : 'safe', s.fell ? '#ff8787' : '#8ce99a'] as const)
            : s.t < s.bentTill
              ? (['pull', '#ff8787'] as const)
              : how === 'great'
                ? (['now', '#8ce99a'] as const)
                : how === 'bent'
                  ? (['hard', '#ff8787'] as const)
                  : how
                    ? (['more', '#ffe066'] as const)
                    : (['hold', '#ffffff'] as const);
    const mid = view.width / 2;
    g.fillStyle = 'rgba(43,29,20,0.9)';
    g.beginPath();
    g.roundRect(mid - 158, 6, 316, 56, 16);
    g.fill();
    const nails = SITTERS[s.who]!.nails;
    textAt(
      g,
      L(key, { n: s.phase === 'saw' ? s.cuts : Math.min(nails, s.nail + 1), of: nails }),
      mid,
      24,
      18,
      color,
      false,
    );
    for (let i = 0; i < SITTERS.length; i++)
      drawTally(
        g,
        mid - 132 + i * 27,
        46,
        i < (plan.from ?? 0) ? true : (s.seated[i - (plan.from ?? 0)] ?? null),
        i === s.who,
      );
    textAt(g, L('falls', { n: s.falls, of: CHAIR.falls }), mid + 84, 47, 13, '#f1e3cd', false);
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase: line >= 0 ? 'told' : s.phase,
      cuts: s.cuts,
      nail: s.nail,
      depth: s.depth,
      power: s.power,
      aim: aimOf(s),
      high: s.high,
      line,
    }),
  };
}
export const chairMinigame = defineMinigame<ChairPlan, ChairResult>('chair', createChairScene);
