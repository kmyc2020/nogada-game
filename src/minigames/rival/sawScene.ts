/**
 * 대패와 톱질(M9-82): 톱을 끌었다 놓아 결 하나~셋을 켠다. 대패의 차례에는 어깨와 콧노래를 읽고
 * 톱을 꽉 잡을 수 있다. 서두를 것이 하나도 없다. 규칙과 대패의 머리는 `saw.ts`
 */
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { drawBubble } from '../../world/art';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { box, buttonPad, ease, ribbon, words, write, type Btn, type Ctx } from '../fair/frame';
import { drawPoint, drawTeach, skipButton } from '../fair/teach';
import { createFx } from '../horde/fx';
import {
  cutBy,
  leftAll,
  leftIn,
  LESSON,
  most,
  pins,
  reach,
  startLesson,
  startSaw,
  stuck,
  think,
  type Count,
  type Round,
  type Saw,
  type Side,
  type Think,
} from './saw';
import {
  BLADE,
  drawChalk,
  drawHorse,
  drawLog,
  drawMade,
  drawNote,
  drawPile,
  drawSaw,
  drawSawyer,
  drawStand,
  drawYard,
  FLOOR,
  MADE,
  MAT,
  rowOf,
  standAt,
  topOf,
  type Face,
  type Made,
} from './sawArt';

export interface SawPlan {
  seed: string;
  from: Round;
  /** 배우는 나무부터 */
  learn?: boolean;
  /** 이 한 판만 하고 끝낸다(마을에서 겨룰 때) */
  only?: boolean;
}
export interface SawResult {
  won: number;
  /** 꽉 잡아 끊은 콧노래 */
  holds: number;
  made: Made | null;
  /** 진 판 */
  lost: number;
}
type Phase = 'open' | 'me' | 'think' | 'raise' | 'cut' | 'fall' | 'end' | 'make' | 'grow';

/** 끈 거리마다 손에 걸리는 자리 */
const STOPS = [34, 78, 122] as const;
const RADII: Record<Round, readonly number[]> = { 1: [84], 2: [98], 3: [54, 66, 80] };
/** 셋째 판: 위에 얹어 둔 자리 */
const RACK = [
  { x: 66, y: 160 },
  { x: 172, y: 160 },
  { x: 288, y: 160 },
] as const;
const RACK_K = 0.6;
const SHOULDER = [0, 5, 11, 18] as const;
const LEAN = [0, 0.12, 0.45, 0.95] as const;
const RING_MS = 380;
const INK = '#3b2a1e';

export function createSawScene(plan: SawPlan, ctx: SceneContext<SawResult>): Scene<SawResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const pad = buttonPad();
  let now = 0;
  /** 멈칫하는 동안 서는 시계 */
  let t = 0;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let game = 0;
  let turn = 0;
  let s: Saw = startSaw(plan.from, 'me');
  let phase: Phase = 'open';
  let since = 0;
  let front = 0;
  let frontAt = -1e9;
  /** 끈 거리(부호 있음). null이면 안 잡고 있다 */
  let drag: number | null = null;
  let keyN = 0;
  let felt = 0;
  let plot: Think | null = null;
  let grabbed = false;
  let cut = { log: 0, from: 0, to: 0, ms: 0, side: 'me' as Side, held: false, stuck: false };
  let ringsDone = 0;
  let bendAt = -1e9;
  let lastBy = 0;
  let dust = 0;
  let won = plan.from - 1;
  /** 배우는 나무를 켜는 중. knotRead: 옹이 설명을 읽었다 */
  let learning = false;
  let knotRead = false;
  let holds = 0;
  let lost = 0;
  let made: Made | null = null;
  let stiffUntil = -1e9;
  const dusty = { me: false, him: false };
  let say: { text: string; until: number } | null = null;
  let tip: string | null = null;
  const told = new Set<string>();
  let done = false;

  const enter = (next: Phase) => {
    phase = next;
    since = t;
  };
  const speak = (key: string, ms = 2400) => (say = { text: L(`say.${key}`), until: now + ms });
  const hint = (key: string) => {
    // 안내는 켤 때까지 남는다. 앞의 것이 보이면 다음 차례로 미룬다
    if (learning || told.has(key) || tip) return;
    told.add(key);
    tip = L(`tip.${key}`);
  };
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  const result = (): SawResult => ({ won, holds, made, lost });
  const roll = () => createRng(plan.seed, 'saw', game, turn);

  const lesson = () => (learning ? (LESSON[turn - 1] ?? null) : null);
  function start(round: Round, first: Side, learn = false) {
    if (learning) dusty.me = dusty.him = false;
    learning = learn;
    tip = null;
    say = null;
    game++;
    turn = 0;
    s = learn ? startLesson() : startSaw(round, first);
    front = 0;
    frontAt = -1e9;
    dust = 0;
    plot = null;
    drag = null;
    fx.clear();
    if (!learn) speak(String(round), 3000);
    enter('open');
  }
  function nextTurn() {
    turn++;
    keyN = 0;
    felt = 0;
    drag = null;
    grabbed = false;
    if (leftIn(s.logs[front]!) === 0) bring(s.logs.findIndex((l) => leftIn(l) > 0));
    if (s.turn === 'me') {
      plot = null;
      enter('me');
      if (s.pinned) hint('pin');
      if (s.logs.length > 1) hint('log');
      hint('pull');
      const log = s.logs[front]!;
      if (log.knots.some((k) => k > log.cut && k <= log.cut + 3)) hint('knot');
    } else {
      plot = learning ? { log: 0, n: lesson()!.n, hum: false } : think(s, roll());
      // 콧노래는 말풍선에 가리지 않게
      if (plot.hum) say = null;
      bring(plot.log);
      enter('think');
    }
  }
  function bring(i: number) {
    if (i === front || i < 0) return;
    front = i;
    frontAt = t;
    fx.ring('knock', -4);
  }
  /** 켠다. 규칙은 바로 돌고 톱은 따라간다 */
  function slice(n: Count, held: boolean) {
    // 배우는 동안에는 시킨 만큼만 켜진다
    if (s.turn === 'me' && learning && n !== lesson()!.n) {
      keyN = 0;
      felt = 0;
      return fx.ring('no');
    }
    const log = s.logs[front]!;
    const side = s.turn;
    const from = log.cut;
    const want = held ? Math.max(1, n - 1) : n;
    const got = cutBy(s, front, n, held);
    cut = {
      log: front,
      from,
      to: from + got,
      ms: RING_MS * got,
      side,
      held,
      stuck: got < want && stuck(log),
    };
    lastBy = got;
    ringsDone = 0;
    drag = null;
    tip = null;
    enter('cut');
  }

  // ── 입력 ─────────────────────────────────────────

  const pulled = () => {
    if (keyN > 0) return keyN;
    const far = Math.abs(drag ?? 0);
    return STOPS.filter((d) => far >= d).length;
  };
  /** 지금 밝힐 결 수 */
  const lit = () => {
    const log = s.logs[front]!;
    if (phase === 'me') return reach(log, Math.min(most(s), pulled())) - log.cut;
    return 0;
  };
  function mine(input: InputFrame) {
    const open = s.logs.flatMap((l, i) => (leftIn(l) > 0 ? [i] : []));
    for (const e of input.events) {
      if (e.type === 'command') {
        if (e.command === 'left') keyN = Math.min(most(s), keyN + 1);
        if (e.command === 'right') keyN = Math.max(0, keyN - 1);
        if (e.command === 'up' || e.command === 'down') {
          const d = e.command === 'up' ? -1 : 1;
          bring(open[(open.indexOf(front) + d + open.length) % open.length]!);
        }
      } else if (e.type === 'press' && !e.byKey) {
        const i = s.logs.length > 1 ? rackHit(e.x, e.y) : -1;
        if (i >= 0) {
          if (leftIn(s.logs[i]!) > 0) bring(i);
        } else {
          drag = 0;
          keyN = 0;
        }
      } else if (e.type === 'tap' && e.byKey && keyN > 0) {
        return slice(keyN as Count, false);
      } else if (e.type === 'release' && drag !== null) {
        const n = Math.min(most(s), pulled());
        drag = null;
        if (e.cancelled || n === 0) felt = 0;
        else return slice(n as Count, false);
      }
    }
    if (drag !== null && input.isDown) drag = Math.max(-150, Math.min(150, drag + input.dragDx));
    const n = pulled();
    if (n !== felt) {
      if (n > most(s)) fx.ring('block', 4);
      else if (n > felt) fx.ring('tap', [0, 0, 4, 7][n]!);
      felt = n;
    }
  }
  function rackHit(x: number, y: number) {
    return RACK.findIndex((p) => Math.hypot(p.x - x, p.y - y) < 56);
  }

  function buttons(): Btn[] {
    if (!learning) return choices();
    return [...choices(), skipButton(L('skip'), () => start(plan.from, 'me'))];
  }
  function choices(): Btn[] {
    if (learning && phase === 'think' && turn === 2 && !knotRead)
      return [
        {
          id: 'ok',
          x: 90,
          y: 552,
          w: 180,
          h: 64,
          label: L('ok'),
          tone: 'main',
          press: () => {
            knotRead = true;
            since = t;
          },
        },
      ];
    if (phase === 'raise' && s.holds.me > 0 && !grabbed)
      return [
        {
          id: 'hold',
          x: 22,
          y: 552,
          w: 150,
          h: 64,
          label: L('hold'),
          sub: L('times', { n: s.holds.me }),
          tone: 'warn',
          press: grab,
        },
        {
          id: 'go',
          x: 188,
          y: 552,
          w: 150,
          h: 64,
          label: L('go'),
          off: learning,
          tone: 'main',
          press: () => slice(plot!.n, false),
        },
      ];
    if (phase === 'end') {
      const win = s.winner === 'me';
      if (learning)
        return [
          {
            id: 'next',
            x: 90,
            y: 552,
            w: 180,
            h: 64,
            label: L('begin'),
            tone: 'main',
            press: () => start(plan.from, 'me'),
          },
        ];
      if (plan.only && win)
        return [
          {
            id: 'done',
            x: 90,
            y: 552,
            w: 180,
            h: 64,
            label: L('done'),
            tone: 'main',
            press: leave,
          },
        ];
      return [
        ...(plan.only
          ? [{ id: 'leave', x: 22, y: 552, w: 104, h: 64, label: L('leave'), press: leave }]
          : []),
        {
          id: win ? 'next' : 'again',
          x: plan.only ? 138 : 90,
          y: 552,
          w: plan.only ? 200 : 180,
          h: 64,
          label: L(win ? 'next' : 'again'),
          tone: 'main',
          press: () => start((win ? s.round + 1 : s.round) as Round, win ? 'him' : 'me'),
        },
      ];
    }
    if (phase === 'make')
      return MADE.map((id, i) => ({
        id,
        x: 14 + i * 114,
        y: 500,
        w: 104,
        h: 118,
        label: '',
        bare: true,
        press: () => {
          made = id;
          fx.ring('great');
          fx.burst({ x: 180, y: FLOOR - 40 }, '#f4d999', 18, 220, 5);
          enter('grow');
        },
      }));
    return [];
  }
  function leave() {
    done = true;
    ctx.finish(result());
  }
  function grab() {
    const n = plot!.n;
    grabbed = true;
    if (plot!.hum) holds++;
    stiffUntil = t + 1800;
    fx.ring('block');
    fx.ring('crack', 5);
    fx.word({ x: MAT.x, y: bladeY() }, L(n === 1 ? 'one' : 'grab'), n === 1 ? 24 : 32, '#ffd43b');
    jolt(110, 5);
    if (n > 1 && !learning) speak('held', 2200);
    slice(n, true);
  }

  // ── 한 걸음 ──────────────────────────────────────────

  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    if (now >= frozen) t += dt;
    const age = t - since;
    // 켜는 글쇠가 '건너뛰기'를 누르지 않게
    const keys =
      phase === 'me' && input.events.some((e) => e.type === 'command' || ('byKey' in e && e.byKey));
    const hit = keys ? null : pad.read(input, buttons());
    if (hit) {
      hit.press();
      return;
    }
    switch (phase) {
      case 'open':
        if (age > 1100 || (age > 250 && input.events.some((e) => e.type === 'press'))) nextTurn();
        break;
      case 'me':
        mine(input);
        break;
      case 'think':
        if (age < 620 || (learning && turn === 2 && !knotRead)) break;
        enter('raise');
        fx.ring('swing', -6);
        if (plot!.n > 1 && s.holds.me > 0) hint('hold');
        break;
      case 'raise':
        if (s.holds.me === 0 && age > 1000) slice(plot!.n, false);
        break;
      case 'cut':
        saw(age);
        break;
      case 'fall':
        if (age > 1250) {
          if (s.winner === 'me' && s.round === 3) enter('make');
          else enter('end');
        }
        break;
      case 'grow':
        if (age > 1700) {
          done = true;
          ctx.finish(result());
        }
        break;
      default:
    }
  }
  const cutNow = () =>
    phase === 'cut'
      ? cut.from + (cut.to - cut.from) * Math.min(1, (t - since) / Math.max(1, cut.ms))
      : s.logs[front]!.cut;
  function saw(age: number) {
    const n = cut.to - cut.from;
    const passed = Math.min(n, Math.floor(age / RING_MS + 0.5));
    while (ringsDone < passed) {
      ringsDone++;
      dust++;
      fx.ring('dig', ringsDone + (cut.side === 'me' ? 0 : -3));
      const y = bladeY();
      for (const x of [-1, 1])
        fx.burst({ x: MAT.x + x * (RADII[s.round][cut.log]! * 0.7), y }, '#f0cf8c', 7, 130, 3);
      shake = { at: now, k: 1.2 };
      if (leftAll(s) + (n - ringsDone) <= 4) fx.ring('crack', -8 - ringsDone);
    }
    if (age < cut.ms + 90) return;
    if (cut.stuck) {
      bendAt = t;
      fx.ring('knock', -6);
      fx.word({ x: MAT.x, y: bladeY() }, L('knot'), 26, '#ff922b');
      jolt(90, 6);
      if (!learning) speak(`knot.${cut.side}`, 2300);
    }
    if (s.winner) return drop();
    if (leftIn(s.logs[cut.log]!) === 0) {
      fx.ring('thud', 3);
      fx.burst({ x: MAT.x, y: MAT.y + 40 }, '#e3bd77', 12, 200, 4);
      shake = { at: now, k: 6 };
    }
    if (cut.side === 'him' && !learning && pins(s, roll())) {
      fx.ring('thud', 5);
      speak('pin', 2200);
    }
    nextTurn();
  }
  function drop() {
    const win = s.winner === 'me';
    frozen = Math.max(frozen, now + 200);
    shake = { at: now + 200, k: 14 };
    fx.ring('heavy');
    fx.word({ x: MAT.x, y: 250 }, L('fall'), 46, '#ffd43b', 20);
    fx.burst({ x: MAT.x, y: MAT.y + 60 }, '#f0cf8c', 22, 260, 5);
    dusty[win ? 'him' : 'me'] = true;
    if (learning) say = null;
    else if (win) {
      won = Math.max(won, s.round);
      speak(`lost.${s.round}`, 6000);
    } else {
      lost++;
      speak(`won.${lastBy}`, 6000);
    }
    landed = false;
    enter('fall');
  }
  let landed = false;

  // ── 그리기 ──────────────────────────────────────────

  function frontView() {
    const log = s.logs[front]!;
    const r = RADII[s.round][front]!;
    return { log, r, x: MAT.x, y: MAT.y };
  }
  function bladeY() {
    const { log, r, y } = frontView();
    return topOf({ y, r }) + rowOf({ r, rings: log.rings }) * cutNow();
  }
  const falling = () => phase === 'fall' || phase === 'end' || phase === 'make' || phase === 'grow';

  function render(g: Ctx, view: StageView) {
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 260);
    g.save();
    if (now >= shake.at) g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    drawYard(g, view.width, view.height);
    if (s.logs.length > 1) rack(g);
    const { log, r } = frontView();
    drawHorse(g, MAT.y + r, r * 1.5);
    drawPile(g, dust);
    const y = bladeY();
    const over = falling();
    const age = t - since;
    // 켜는 동안 톱이 오간다
    const go = phase === 'cut' && age < cut.ms ? Math.sin((age / RING_MS) * Math.PI * 2) * 26 : 0;
    const way = drag ?? -(keyN > 0 ? STOPS[Math.min(2, keyN - 1)]! : 0);
    const sx = phase === 'me' ? way * 0.4 : cut.side === 'me' ? -go : go;
    const left = leftAll(s);
    const tilt = over || left > 4 || s.logs.length > 1 ? 0 : ((5 - left) * Math.PI) / 180;
    const come = Math.min(1, (t - frontAt) / 260);
    const from = RACK[front]!;
    const k = ease(come);
    if (over)
      drawLog(g, {
        x: MAT.x,
        y: MAT.y,
        r,
        rings: 1,
        knots: [],
        cut: 0,
        lit: 0,
        turn: 0,
        back: true,
      });
    else
      drawLog(g, {
        x: from.x + (MAT.x - from.x) * (come < 1 ? k : 1),
        y: from.y + (MAT.y - from.y) * (come < 1 ? k : 1),
        r: r * (come < 1 ? RACK_K + (1 - RACK_K) * k : 1),
        rings: log.rings,
        knots: log.knots,
        cut: cutNow(),
        lit: come < 1 ? 0 : lit(),
        turn: tilt + (phase === 'cut' && left <= 4 ? Math.sin(age / 40) * 0.008 : 0),
      });
    people(g, y, sx);
    if (over) slab(g, r, log.rings, log.knots, age);
    if (!over) {
      const n = leftIn(log);
      const cutting = lit();
      const text = `${L('left')} ${n}${cutting > 0 ? ` → ${n - cutting}` : ''}`;
      drawChalk(g, text, MAT.x, FLOOR - 6, cutting > 0 ? 142 : 104);
    }
    fx.over(g);
    if (phase === 'grow' && made) {
      const up = ease(age / 1300);
      drawMade(g, made, 180, FLOOR - 20 - up * 60, 0.4 + up * 1.5);
    }
    g.restore();
    over2(g, view, y);
  }
  function rack(g: Ctx) {
    g.fillStyle = '#8d6239';
    for (const p of RACK) g.fillRect(p.x - 44, 206, 88, 8);
    for (const [i, log] of s.logs.entries()) {
      if (i === front || leftIn(log) === 0) continue;
      const p = RACK[i]!;
      drawLog(g, {
        ...p,
        r: RADII[3][i]! * RACK_K,
        rings: log.rings,
        knots: [],
        cut: log.cut,
        lit: 0,
        turn: 0,
      });
      drawChalk(g, leftIn(log), p.x, 226);
    }
  }
  function people(g: Ctx, blade: number, sx: number) {
    const y = MAT.y + 24 + Math.round(((blade - MAT.y) * 0.45) / 10) * 10;
    const over = falling();
    const age = t - since;
    const winner = s.winner;
    const down = over && phase !== 'grow' ? ease((age - (phase === 'fall' ? 150 : -1e4)) / 350) : 0;
    const rise =
      phase === 'raise' ? ease(age / 260) : phase === 'cut' && cut.side === 'him' ? 1 : 0;
    const n = plot && (phase === 'raise' || phase === 'cut') ? plot.n : 0;
    const hum = !!plot?.hum && (phase === 'think' || phase === 'raise');
    const face: Face = over
      ? winner === 'me'
        ? 'lost'
        : 'glad'
      : t < stiffUntil
        ? 'stiff'
        : hum
          ? 'hum'
          : 'plain';
    const pull = phase === 'me' ? Math.min(1, Math.abs(sx) / 50) : 0;
    drawStand(g, 'me', y);
    drawStand(g, 'him', y);
    if (!over) drawSaw(g, MAT.x + sx, blade, bend(), grabbed && phase === 'cut');
    drawSawyer(
      g,
      {
        side: 'me',
        y,
        hand: over ? { x: 74, y: y + 8 } : { x: MAT.x - BLADE + sx, y: blade },
        lean: pull * 0.8,
        shoulder: 0,
        face: over ? (winner === 'me' ? 'glad' : 'lost') : grabbed ? 'stiff' : 'plain',
        fallen: over && winner === 'him' ? down : 0,
        dusty: dusty.me && (!over || down > 0.8 || winner === 'me'),
        tight: grabbed && phase === 'cut',
        foot: false,
      },
      now,
    );
    drawSawyer(
      g,
      {
        side: 'him',
        y,
        hand: over ? { x: 286, y: y + 8 } : { x: MAT.x + BLADE + sx, y: blade },
        lean: LEAN[n] * rise,
        shoulder: SHOULDER[n] * rise,
        face,
        fallen: over && winner === 'me' ? down : 0,
        dusty: dusty.him && (!over || down > 0.8 || winner === 'him'),
        tight: false,
        foot: s.pinned,
      },
      now,
    );
    if (hum) {
      for (let i = 0; i < 2; i++) {
        const k = (now / 1400 + i * 0.5) % 1;
        drawNote(g, 292 - k * 34 + Math.sin(k * 9) * 5, y - 52 - k * 46, k);
      }
    }
  }
  const bend = () => {
    const k = (t - bendAt) / 380;
    return k < 1 ? Math.sin(k * Math.PI * 5) * 20 * (1 - k) : 0;
  };
  /** 떨어진 앞토막이 이긴 쪽 발치로 굴러 두 번 튄다 */
  function slab(g: Ctx, r: number, rings: number, knots: readonly number[], age: number) {
    if (phase === 'make' || phase === 'grow') return;
    const k = phase === 'fall' ? Math.min(1, age / 1100) : 1;
    if (k > 0.36 && !landed) {
      landed = true;
      fx.ring('thud');
      fx.burst({ x: 180, y: FLOOR }, '#e3bd77', 16, 240, 5);
    }
    const small = 0.62;
    const to = s.winner === 'me' ? 112 : 248;
    const ground = FLOOR + 16 - r * small;
    const x = MAT.x + (to - MAT.x) * ease(k);
    const drop = Math.min(1, k / 0.36);
    const hop = k > 0.36 ? Math.abs(Math.sin(((k - 0.36) / 0.64) * Math.PI * 2)) * 34 * (1 - k) : 0;
    drawLog(g, {
      x,
      y: MAT.y + (ground - MAT.y) * drop * drop - hop,
      r: r * (1 - (1 - small) * drop),
      rings,
      knots,
      cut: 0,
      lit: 0,
      turn: ((to - MAT.x) / 60) * ease(k) * 1.6,
    });
  }

  function over2(g: Ctx, view: StageView, blade: number) {
    const over = falling();
    if (!over) {
      const me = s.turn === 'me' && phase !== 'cut' ? true : phase === 'cut' && cut.side === 'me';
      textAt(g, L(me ? 'me' : 'him'), 180, 30, 24, me ? '#2f6f8f' : '#a8743a');
      if (won < s.round && !learning) ribbon(g, L('goal'), 52);
      if (!learning) counts(g);
    } else if (phase === 'fall' || phase === 'end') {
      const win = s.winner === 'me';
      textAt(g, L(win ? 'iwin' : 'ilose'), 180, 56, 38, win ? '#e59a00' : '#d43d3d');
    } else if (phase === 'make') textAt(g, L('make'), 180, 56, 26, INK);
    if (phase === 'me') {
      const n = Math.min(most(s), pulled());
      if (n > 0 && t - frontAt > 260) textAt(g, L(`n${n}`), 180, blade - 34, 30, '#e59a00');
      rail(g, n);
    }
    if (phase === 'make') {
      const list = buttons();
      for (const [i, b] of list.entries()) {
        box(g, b.x, b.y, b.w, b.h, '#fff6e0', '#b59a72', 14);
        drawMade(g, MADE[i]!, b.x + b.w / 2, b.y + 50, 1);
        write(g, L(b.id), b.x + b.w / 2, b.y + 102, 15, INK);
      }
    }
    pad.draw(g, buttons());
    const rect = { x: 0, y: 0, w: view.width, h: view.height };
    if (say && now < say.until && phase !== 'make' && phase !== 'grow') {
      const y = MAT.y + 24 + Math.round(((blade - MAT.y) * 0.45) / 10) * 10;
      const fallen = over && s.winner === 'me';
      drawBubble(
        g,
        say.text,
        standAt('him') - 14,
        over ? (fallen ? FLOOR - 60 : y - 58) : Math.min(y - 58, blade - 30),
        rect,
      );
    }
    if (tip && !over) drawTeach(g, tip, { x: 180, y: 497 });
    if (learning) teach(g);
  }
  /** 꽉 잡기가 서로 몇 번 남았는지. 아낄지 쓸지는 이것을 보고 정한다 */
  function counts(g: Ctx) {
    const tag = (x: number, key: string, n: number) => {
      box(g, x, 86, 160, 28, n > 0 ? '#fff6e0' : '#d9cdb8', n > 0 ? '#f08c1a' : '#a8977c', 10);
      write(g, L(key), x + 12, 100, 15, n > 0 ? INK : '#8a7a62', 'left');
      write(
        g,
        n > 0 ? L('times', { n }) : L('spent'),
        x + 148,
        100,
        15,
        n > 0 ? '#c25a00' : '#8a7a62',
        'right',
      );
    };
    tag(14, 'mine', s.holds.me);
    if (s.round > 1) tag(186, 'his', s.holds.him);
  }
  function teach(g: Ctx) {
    if (phase === 'end') return void drawTeach(g, L('teach.end'), { x: 180, y: 90 });
    const list = buttons();
    const at = phase === 'open' ? 1 : turn;
    let key: string | null = null;
    if (phase === 'open' || phase === 'me') key = String(at);
    else if (phase === 'think' && turn === 2 && !knotRead) key = 'knot';
    else if (phase === 'raise') key = String(turn);
    if (key) drawTeach(g, L(`teach.${key}`), { x: 180, y: 66, step: [at, LESSON.length] });
    const b = list.find((o) => o.id === 'ok' || o.id === 'hold');
    if (b) drawPoint(g, b.x + b.w / 2, b.y, now);
    else if (phase === 'me' && drag === null) {
      // 끄는 시늉: 시킨 자리까지 갔다가 다시
      const k = ease(Math.min(1, ((now % 1500) / 1500) * 1.3));
      drawPoint(g, 98 + STOPS[lesson()!.n - 1]! * k, 552, now);
    }
  }
  /** 끈 만큼이 보이는 자: 세 자리에서 '톡' 걸린다 */
  function rail(g: Ctx, n: number) {
    const y = 566;
    const far = Math.min(150, keyN > 0 ? STOPS[keyN - 1]! : Math.abs(drag ?? 0));
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(90,60,30,0.3)';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(98, y);
    g.lineTo(98 + 150, y);
    g.stroke();
    if (far > 0) {
      g.strokeStyle = '#e59a00';
      g.beginPath();
      g.moveTo(98, y);
      g.lineTo(98 + far, y);
      g.stroke();
    }
    STOPS.forEach((d, i) => {
      const x = 98 + d;
      const shut = i + 1 > most(s);
      g.fillStyle = shut ? '#b7a58c' : i < n ? '#e59a00' : '#fff6e0';
      g.strokeStyle = '#8d6b45';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 12, 0, 7);
      g.fill();
      g.stroke();
      write(g, shut ? '✕' : String(i + 1), x, y + 1, 14, i < n && !shut ? '#ffffff' : INK);
    });
  }

  start(plan.from, 'me', plan.learn);
  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase,
      learning,
      step: turn,
      round: s.round,
      turn: s.turn,
      left: leftAll(s),
      logs: s.logs.map(leftIn),
      front,
      pulled: pulled(),
      pinned: s.pinned,
      mine: s.holds.me,
      plan: plot,
      winner: s.winner,
      buttons: buttons().map((b) => ({ id: b.id, x: b.x + b.w / 2, y: b.y + b.h / 2 })),
    }),
  };
}
export const sawMinigame = defineMinigame<SawPlan, SawResult>('saw', createSawScene);
