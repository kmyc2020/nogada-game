/**
 * 달래와 소금 붓기(M9-76b): 아무리 부어도 "싱겁네". 달래가 등을 돌린 사이에 퍼내 손님 둘을 살린다.
 * 규칙은 salt.ts, 그림은 saltArt.ts. 지시서는 docs/design/jobs/salt.md
 */
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { disc, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { drawKitchen, drawPot, drawSteam, POT } from './fireArt';
import { eyed, SALT, startSalt, stepSalt, VESSELS, type Mode, type SaltEvent } from './salt';
import {
  drawApron,
  drawCook,
  drawCrates,
  drawGreens,
  drawGuest,
  drawHeap,
  drawLine,
  drawNail,
  drawSight,
  drawStove,
  drawStream,
  drawVessel,
  guestShadow,
  hillY,
  LIP,
  NAIL,
  POT_Y,
} from './saltArt';

export interface SaltPlan {
  seed: string;
  /** 이 그릇부터(0~3). 진 그릇에서 다시 할 때 */
  from?: number;
}
export interface SaltResult {
  ms: number;
  stage: number;
  /** 들킨 수와 몰래 퍼낸 소금(되), 살린 손님 */
  caught: number;
  scooped: number;
  saved: number;
  won: boolean;
}
const PUP = BUILD.pup.k * 1.35;
const HER: Point = { x: -138, y: 12 };
/** 퍼내는 내가 선 곳과, 끝에 소금산 옆으로 비켜선 곳 */
const ME: Point = { x: 46, y: -152 };
const ASIDE: Point = { x: 88, y: -172 };
const GUESTS = [
  { look: { shirt: '#6f8f5a', hat: 'straw' }, x: 122, y: 26 },
  { look: { shirt: '#8a6fb0', hat: 'gat' }, x: 156, y: 14 },
] as const;
type Close = { who: 'her' | 'guest' | null; ms: number };
/** 이긴 뒤의 줄. 셋째 줄에 앞치마를 가져가고, 넷째 줄에 턴다 */
const WON: readonly Close[] = [
  { who: 'guest', ms: 2400 },
  { who: 'her', ms: 2400 },
  { who: 'her', ms: 2600 },
  { who: 'her', ms: 2600 },
  { who: null, ms: 1500 },
  { who: 'her', ms: 2300 },
  { who: 'her', ms: 3000 },
];
const [RUN, TAKE, SHAKE, STATUE] = [0, 1, 2, 4] as const;
const LOST: readonly Close[] = [
  { who: 'her', ms: 2200 },
  { who: 'her', ms: 1900 },
];

export function createSaltScene(plan: SaltPlan, ctx: SceneContext<SaltResult>): Scene<SaltResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const rng = createRng('salt', plan.seed);
  const s = startSalt(plan.from ?? 0);
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let down = false;
  let steam = 0.5;
  let soundAt = 0;
  let shake = { at: -1e9, k: 0 };
  let say: { text: string; until: number; who: 'her' | 0 | 1 } | null = null;
  let madAt = -1e9;
  let lastSaltyAt = -1e9;
  const faintAt = [-1, -1];
  let line = -1;
  let lineAt = 0;
  let done = false;
  const toss: { at: number; n: number }[] = [];

  const result = (): SaltResult => ({
    ms: Math.round(s.t),
    stage: s.stage,
    caught: s.caught,
    scooped: Math.round(s.scooped * 10),
    saved: SALT.guests - s.fallen,
    won: s.won,
  });
  const close = () => (s.won ? WON : LOST);
  const speak = (key: string, ms = 2200, who: 'her' | 0 | 1 = 'her') =>
    (say = { text: L(`say.${key}`), until: now + ms, who });
  const jolt = (k: number) => (shake = { at: now, k });

  const frame = () => {
    const tall = view.height > view.width;
    const z = Math.min(view.width / 348, (view.height - 66) / (tall ? 360 : 340), 1.7);
    const spare = view.height - 66 - 340 * z;
    return { z, x: view.width / 2, y: 66 + 300 * z + Math.max(0, spare) * 0.5 };
  };
  const seen = (p: Point): Point => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };

  function turned(mode: Mode) {
    switch (mode) {
      case 'hush':
        fx.ring('tap', -10);
        break;
      case 'watch':
        fx.ring('zap', -4);
        jolt(4);
        break;
      case 'shine':
        fx.ring('ice4', 4);
        break;
      case 'mirror':
        fx.ring('ice2', 7);
        break;
      case 'stare':
        fx.ring('thud');
        jolt(6);
        speak('stare', SALT.stare - 300);
        break;
      case 'chase':
        fx.ring('dash', 3);
        fx.ring('good', 4);
        speak('chase', 2000);
        break;
      default:
    }
  }
  function hear(e: SaltEvent) {
    switch (e.type) {
      case 'green':
        toss.push({ at: now, n: e.n });
        fx.ring('throw', e.n * 2);
        break;
      case 'vessel':
        speak(`vessel.${e.stage}`, 2400);
        fx.ring(e.stage > 1 ? 'thud' : 'pick', -e.stage);
        if (e.stage > 1) jolt(3 + e.stage * 2);
        break;
      case 'mode':
        turned(e.mode);
        break;
      case 'caught':
        madAt = now;
        speak(`caught.${Math.min(3, s.caught)}`, 1800);
        fx.ring('heavy', 2);
        fx.ring('splash', -2);
        jolt(16);
        fx.word(seen({ x: 0, y: -236 }), L('caught'), 42, '#ff8787', 0);
        fx.burst(seen({ x: 0, y: hillY(Math.min(1, s.level)) }), '#ffffff', 34, 340, 6);
        break;
      case 'phew':
        fx.word(seen({ x: 92, y: -190 }), L('phew'), 22, '#ffffff', 0);
        break;
      case 'faint': {
        const i = e.n - 1;
        const p = GUESTS[i]!;
        faintAt[i] = now;
        fx.ring('crack', 2);
        fx.ring('hurt');
        jolt(18);
        fx.cloud(seen({ x: p.x, y: p.y - 20 }), 40);
        fx.word(seen({ x: 110, y: -60 }), L('faint'), 30, '#ffffff', 0);
        break;
      }
      case 'taste':
        fx.ring('good', e.stage * 2);
        say = null;
        break;
      case 'verdict':
        speak('bland', 1500);
        fx.ring('bite', -2);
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
    if (now > 300 && s.phase === 'greens' && !say) speak('start', 1e9);
    const had = s.scooped;
    for (const e of stepSalt(s, { hold: down, pressed }, dt, rng.next)) hear(e);
    while (toss[0] && now - toss[0].at > 360) {
      const { n } = toss.shift()!;
      fx.ring('splash', n);
      fx.burst(seen({ x: -90 + n * 44, y: POT_Y }), '#d8f5a2', 9, 170, 5);
    }
    steam += (0.7 * (1 - Math.min(1, s.level * 1.6)) - steam) * Math.min(1, dt / 500);
    if (s.phase === 'pour' && now > soundAt) {
      if (s.scooped > had) {
        // 오래 퍼낼수록 빨라지고 소리가 오른다
        soundAt = now + 170 - Math.min(1, s.streak / SALT.rush) * 90;
        fx.ring('pick', Math.round(Math.min(12, s.streak / 150)));
        fx.burst(seen({ x: 18, y: hillY(s.level) }), '#ffffff', 5, 150, 4);
      } else if (s.mode === 'back') {
        soundAt = now + 300;
        fx.ring('knock', -8);
      }
    }
    if (s.level > 0.8 && now - lastSaltyAt > 3200 && s.phase === 'pour') {
      lastSaltyAt = now;
      const who = s.fallen > 0 ? 1 : ((s.caught % 2) as 0 | 1);
      if (!say || now > say.until) speak(`plead.${who}`, 1300, who);
    }
    if (line >= 0) {
      s.lean = Math.max(0, s.lean - dt / 200);
      ending(pressed);
    }
  }
  function ending(skip: boolean) {
    const age = now - lineAt;
    if (s.won && line === SHAKE && age < 1000) {
      // 앞치마에 모인 소금이 도로 쏟아진다
      s.level = Math.min(1.05, s.level + 0.02);
      if (now > soundAt) {
        soundAt = now + 60;
        fx.ring('tap', 6);
        fx.burst(seen({ x: 0, y: hillY(s.level) }), '#ffffff', 8, 200, 5);
      }
    }
    if (age <= close()[line]!.ms && !(skip && age > 500)) return;
    if (line === close().length - 1) {
      done = true;
      ctx.finish(result());
      return;
    }
    line++;
    lineAt = now;
    if (!s.won) fx.ring('bite', -2);
    else if (line === TAKE) fx.ring('grab');
    else if (line === SHAKE) {
      fx.ring('blast', -2);
      jolt(14);
    } else if (line === STATUE) {
      s.level = 1.05;
      fx.ring('crack', 2);
      jolt(8);
      fx.cloud(seen(ASIDE), 44);
    } else fx.ring('tap', line);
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
    inside(g, f.x / f.z + 20, f.y / f.z + 20, (v.height - f.y) / f.z + 20);
    g.restore();
    fx.over(g);
    g.restore();
    hud(g);
    bubble(g);
  }
  function inside(g: Ctx, half: number, up: number, low: number) {
    drawKitchen(g, half, up, low, 0.45);
    drawNail(g);
    const pour = s.phase === 'pour';
    const mad = now - madAt < 1300;
    const me = stand();
    drawCrates(g, me.x, me.y + 20);
    hero(g);
    drawStove(g, now);
    g.save();
    g.translate(0, POT_Y - POT.y);
    drawPot(g, { meat: 0, boil: 0.7 * (1 - Math.min(1, s.level * 2)), lid: null, now, calm });
    drawSteam(g, steam, now);
    g.restore();
    drawGreens(g, s.greens - toss.length, now);
    if (s.phase !== 'greens') drawHeap(g, s.level);
    if (pour) drawLine(g, s.level > 0.72 && now % 300 < 190);
    if (pour) vessel(g, mad);
    if (pour && eyed(s)) {
      const from =
        s.mode === 'mirror' ? { x: HER.x + 42, y: HER.y - 102 } : { x: HER.x + 12, y: HER.y - 54 };
      drawSight(g, from.x, from.y, mad);
    }
    for (const m of toss) {
      const k = (now - m.at) / 360;
      g.font = '28px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🌿', (-90 + m.n * 44) * k, -150 + (POT_Y + 150) * k - Math.sin(k * Math.PI) * 50);
    }
    cook(g, half, mad);
    for (const i of [1, 0] as const) guest(g, i, half);
    dog(g, half);
    apron(g);
  }
  function stand(): Point {
    if (!s.won || line < SHAKE) return ME;
    const k = line > SHAKE ? 1 : ease(Math.min(1, (now - lineAt) / 500));
    return { x: ME.x + (ASIDE.x - ME.x) * k, y: ME.y + (ASIDE.y - ME.y) * k };
  }
  function vessel(g: Ctx, mad: boolean) {
    const hide = ease(s.lean);
    if (s.lean < 0.5) drawStream(g, 4, LIP, hillY(s.level) + 2, 5 + s.stage * 4, now);
    g.save();
    g.translate(4 + hide * 84, LIP + hide * 10);
    g.rotate(hide * 0.9);
    drawVessel(g, s.stage, 1 - hide);
    g.restore();
    if (!mad) return;
    // 달래가 직접 들이붓는 한 바가지
    const k = Math.min(1, (now - madAt) / 500);
    if (k < 1) drawStream(g, -34, -250, hillY(s.level), 34, now);
    g.save();
    g.translate(-34, -250 - k * 20);
    g.scale(-1.5, 1.5);
    drawVessel(g, 1, 1);
    g.restore();
  }
  function hero(g: Ctx) {
    const lean = ease(s.lean);
    const statue = s.won && line >= STATUE;
    g.save();
    const me = stand();
    g.translate(me.x - lean * 10, me.y + lean * 8);
    g.rotate(-lean * 0.35);
    g.scale(1.5, 1.5);
    if (statue) {
      g.scale(0.8, 0.8);
      drawGuest(g, HERO, { face: -1, step: 0, salty: false, statue: true, now });
      g.restore();
      return;
    }
    const scoop = Math.sin(now / 60);
    g.strokeStyle = HERO.shirt;
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    if (s.phase === 'pour') {
      for (const k of [-1, 1]) {
        g.moveTo(k * 8, -2);
        if (lean > 0.5) g.lineTo(-20 + k * 3, 6 + scoop * 7);
        else g.lineTo(-18 + k * 7, -30);
      }
      g.stroke();
    }
    drawFigure(g, HERO, { look: lean > 0.5 ? -1 : -0.5, blink: now % 3100 < 120 });
    // 퍼낸 소금은 앞치마 속으로. 배가 불러 온다
    if (!(s.won && line >= TAKE)) {
      const fat = Math.min(1, s.scooped / 3.2);
      g.fillStyle = '#3a2718';
      g.beginPath();
      g.ellipse(-1, 3, 8 + fat * 9, 7.5 + fat * 6, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#4f8fb5';
      g.beginPath();
      g.ellipse(-1, 3, 6.6 + fat * 9, 6.2 + fat * 6, 0, 0, Math.PI * 2);
      g.fill();
    }
    if (s.phase === 'pour' && lean > 0.5) {
      disc(g, -21, 8 + scoop * 7, 7, '#3a2718');
      disc(g, -21, 8 + scoop * 7, 5.4, '#ffffff');
    }
    if (eyed(s) && s.phase === 'pour' && !calm) {
      // 시치미 떼는 땀방울
      disc(g, 11, -14 + ((now / 50) % 12), 2.2, '#a5d8ff');
    }
    g.restore();
  }
  function cook(g: Ctx, half: number, mad: boolean) {
    const age = s.t - s.modeAt;
    let x = HER.x;
    let mode: Mode = s.mode;
    if (s.phase !== 'pour') {
      mode = s.phase === 'greens' ? 'back' : 'watch';
    } else if (mode === 'chase') {
      const out = Math.min(1, age / 600) * Math.min(1, Math.max(0, (SALT.chase - age) / 600));
      x = HER.x - out * (half - 60);
      mode = 'watch';
    }
    g.save();
    g.translate(x, HER.y);
    drawCook(g, { mode, age, now, mad, calm });
    g.restore();
    if (s.phase === 'pour' && s.mode === 'hush')
      textAt(g, '?', x, HER.y - 96, 34 + Math.min(1, age / 150) * 8, '#ffe066');
  }
  function guest(g: Ctx, i: 0 | 1, half: number) {
    const home = GUESTS[i];
    const fell = faintAt[i]! >= 0;
    const hot = s.level > 0.55;
    let { x, y } = home as Point;
    let face = -1;
    let step = 0;
    if (s.won && line >= RUN && !fell) {
      const k = line > RUN ? 1 : Math.max(0, (now - lineAt - 1100) / 1100);
      x += k * (half - 60);
      if (k > 0) [face, step] = [1, Math.sin(now / 45)];
      if (k >= 1) return;
    } else if (s.level > 0.8 && !fell && !calm) y -= Math.abs(Math.sin(now / 80 + i)) * 6;
    g.save();
    g.translate(x, y);
    guestShadow(g);
    if (fell) {
      const k = Math.min(1, (now - faintAt[i]!) / 420);
      g.translate(0, -18 + k * 10);
      g.rotate((i ? 1 : -1) * k * k * 1.45);
    } else g.translate(0, -18);
    drawGuest(g, home.look, { face, step, salty: hot, statue: fell, now });
    g.restore();
  }
  function dog(g: Ctx, half: number) {
    const age = s.t - s.modeAt;
    if (s.phase !== 'pour' || s.mode !== 'chase') {
      drawPup(g, 'pup', 88, 34, now, { face: -1, sit: true, k: PUP });
      return;
    }
    // 국자를 물고 달아난다
    const k = Math.min(1, age / 700);
    const back = Math.max(0, (age - SALT.chase + 700) / 700);
    const far = -half - 20;
    const x = back > 0 ? far + (88 - far) * back : 88 + (far - 88) * k;
    drawPup(g, 'pup', x, 34, now, { face: back > 0 ? 1 : -1, moving: true, k: PUP });
  }
  function apron(g: Ctx) {
    if (!s.won || line < TAKE) return;
    const k = ease(Math.min(1, (now - lineAt) / 500));
    const held = { x: -10, y: -268 };
    if (line === TAKE) drawApron(g, ME.x + (held.x - ME.x) * k, ME.y + (held.y - ME.y) * k, 0);
    else if (line === SHAKE) {
      if (now - lineAt < 1000) drawStream(g, 0, held.y + 50, hillY(s.level), 46, now);
      drawApron(g, held.x, held.y, calm ? 0 : Math.sin(now / 45) * 0.3);
    } else {
      const q = line === SHAKE + 1 ? k : 1;
      drawApron(
        g,
        held.x + (NAIL.x - held.x) * q,
        held.y + (NAIL.y - held.y) * q,
        Math.sin(now / 260) * 0.04,
      );
    }
  }
  function bubble(g: Ctx) {
    const area = { x: 0, y: 66, w: view.width, h: view.height - 72 };
    const over = (p: Point, text: string) => {
      const q = seen(p);
      drawBubble(g, text, q.x, q.y, area);
    };
    const her = { x: HER.x, y: HER.y - 92 };
    if (line >= 0) {
      const { who } = close()[line]!;
      if (who === null) return;
      if (who === 'guest' && now - lineAt > 1900) return;
      const key = `${s.won ? 'won' : 'lost'}.${line}`;
      over(who === 'her' ? her : { x: 130, y: -36 }, L(key));
      return;
    }
    if (s.phase === 'taste' && s.t - s.tasteAt < SALT.verdict) return over(her, '…');
    if (!say || now > say.until) return;
    // 치켜든 국자를 가리지 않는다
    if (say.who === 'her' && (s.mode === 'shine' || s.mode === 'mirror')) return;
    if (say.who === 'her') return over(her, say.text);
    const p = GUESTS[say.who];
    over({ x: p.x, y: p.y - 54 }, say.text);
  }
  function hud(g: Ctx) {
    if (line >= 0) return;
    const [key, color] =
      s.phase === 'greens'
        ? (['greens', '#d8f5a2'] as const)
        : s.phase === 'taste'
          ? (['taste', '#ffe066'] as const)
          : s.slapped && eyed(s)
            ? (['slap', '#ff8787'] as const)
            : eyed(s)
              ? ([s.mode === 'mirror' ? 'mirror' : 'watch', '#ff8787'] as const)
              : s.mode === 'hush' || s.mode === 'shine'
                ? ([s.mode, '#ffe066'] as const)
                : s.mode === 'chase'
                  ? (['chase', '#8ce99a'] as const)
                  : (['back', '#8ce99a'] as const);
    const mid = view.width / 2;
    g.fillStyle = 'rgba(43,29,20,0.9)';
    g.beginPath();
    g.roundRect(mid - 158, 6, 316, 56, 16);
    g.fill();
    textAt(g, L(key, { n: s.greens, of: SALT.greens }), mid, 24, 18, color, false);
    // 이 그릇을 얼마나 더 버티면 되나
    const k = s.phase === 'pour' ? Math.max(0, s.left / VESSELS[s.stage]!.ms) : 1;
    textAt(g, L(`left.${s.stage}`), mid - 76, 47, 13, '#f1e3cd', false);
    g.fillStyle = '#5b4636';
    g.beginPath();
    g.roundRect(mid - 6, 42, 150, 10, 5);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.roundRect(mid - 6, 42, Math.max(6, 150 * k), 10, 5);
    g.fill();
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase: line >= 0 ? 'told' : s.phase,
      mode: s.mode,
      level: s.level,
      lean: s.lean,
      greens: s.greens,
      left: s.left,
      line,
    }),
  };
}
export const saltMinigame = defineMinigame<SaltPlan, SaltResult>('salt', createSaltScene);
