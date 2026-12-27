/** 얼음 알까기(M9-117, ICE §9): 차례대로 둔다. 급한 것이 하나도 없다. 이기면 그 상대의 알을 얻는다 */
import { cue } from '../../audio/cue';
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { fitFont } from '../../gfx/words';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { createFx, shout } from '../horde/fx';
import {
  drawBand,
  drawFace,
  drawHole,
  drawIce,
  drawPath,
  drawPond,
  drawStone,
  drawStones,
  type Mood,
} from './art';
import { choose, FOES, ORDER, type Move } from './foe';
import {
  copy,
  flick,
  foresee,
  isShaky,
  isStill,
  leftOf,
  powerOf,
  setUp,
  SIZE,
  step,
  TICK,
  toEdge,
  type Board,
  type Kind,
  type Stone,
} from './rules';

export interface FlickPlan {
  seed: string;
  /** 몇째 상대부터 */
  from: number;
  /** 가진 알(맑은 알은 늘 있다) */
  won: readonly Kind[];
  /** 그 상대 하나만 */
  only: boolean;
}
export interface FlickResult {
  /** 이미 가진 알로 다시 이긴 경우와 그만둔 경우를 구별한다. */
  victory: boolean;
  won: Kind[];
}

type Phase = 'pick' | 'me' | 'roll' | 'look' | 'pull' | 'over';
interface Button {
  id: 'start' | 'undo' | 'next' | 'again' | 'back';
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  main: boolean;
}

const LOOK_MS = 800;
const PULL_MS = 500;
const OVER_MS = 1300;
/** 딴 알은 앞자리부터 앉힌다 */
const FRONT = [4, 2, 3, 0, 1];
const TIP = '#3b2a1e';

/** 보이는 자리에 맞춘 틀. 세로는 상대가 위, 가로는 상대가 왼쪽 */
function frameOf(v: StageView) {
  const tall = v.width < v.height * 0.95;
  const k = tall
    ? Math.min((v.width - 40) / SIZE, (v.height - 300) / SIZE)
    : Math.min((v.height - 74) / SIZE, (v.width - 300) / SIZE);
  const ox = (v.width - SIZE * k) / 2;
  const oy = tall ? 152 + (v.height - 640) * 0.35 : (v.height - SIZE * k) / 2 - 10;
  return {
    tall,
    k,
    ox,
    oy,
    face: tall ? { x: ox + 54, y: oy - 66 } : { x: ox / 2, y: oy + 74 },
    foot: oy + SIZE * k + 30,
  };
}

function createScene(plan: FlickPlan, ctx: SceneContext<FlickResult>): Scene<FlickResult> {
  const L = (key: string) => ctx.labels[key] ?? '';
  const fx = createFx();
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let at = plan.from;
  let round = 0;
  let turn = 0;
  const won: Kind[] = [...plan.won];
  let deck: Kind[] = [];
  let board: Board = setUp([], []);
  let phase: Phase = 'me';
  let since = 0;
  /** 내 마지막 수를 두기 전의 판. 무르기는 한 판에 한 번 */
  let before: Board | null = null;
  let undone = false;
  let move: Move | null = null;
  let mover: 0 | 1 = 0;
  /** 이번 수에 빠진 알의 수(내 것, 상대 것) */
  let sunk: [number, number] = [0, 0];
  let stillAt: number | null = null;
  let frozen = 0;
  let shake = { until: 0, size: 0 };
  let slow = 0;
  let carry = 0;
  /** 고른 알과 겨누기 */
  let chosen = 4;
  let start: { x: number; y: number } | null = null;
  let aim: { dir: number; power: number } | null = null;
  let keyDir = -Math.PI / 2;
  let keyed = false;
  let charging: number | null = null;
  let mood: { is: Mood; until: number } = { is: 'calm', until: 0 };
  let say: { text: string; until: number } | null = null;
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();
  const melted = new Map<string, number>();
  let gazed = { x: SIZE / 2, y: SIZE * 0.7 };

  const foe = () => ORDER[at]!;
  const mine = () => board.stones.filter((s) => s.side === 0 && !s.out);
  const stone = (id: number): Stone => board.stones.find((s) => s.id === id)!;
  const enter = (next: Phase) => {
    phase = next;
    since = now;
  };
  const speak = (key: string, ms = 2200) => {
    say = { text: L(`${foe()}.${key}`), until: now + ms };
  };
  /** 안내는 하나씩, 한 번만 */
  const hint = (key: string) => {
    if (told.has(key)) return;
    told.add(key);
    // 내 차례는 기다려 주니 안내도 둘 때까지 남는다
    tip = { text: L(key), until: Infinity };
  };
  const lay = () => {
    board = setUp(deck, FOES[foe()].stones);
  };
  const deal = () => {
    deck = ['clear', 'clear', 'clear', 'clear', 'clear'];
    won.forEach((k, i) => {
      if (i < FRONT.length) deck[FRONT[i]!] = k;
    });
  };
  const open = () => {
    lay();
    round++;
    turn = 0;
    before = null;
    undone = false;
    mover = 0;
    melted.clear();
    fx.clear();
    mood = { is: 'calm', until: 0 };
    speak('hi', 2600);
    if (won.length > 0) enter('pick');
    else myTurn();
  };
  function myTurn() {
    enter('me');
    mover = 0;
    start = aim = null;
    charging = null;
    if (!mine().some((s) => s.id === chosen)) {
      chosen = [...mine()].sort((p, q) => p.y - q.y)[0]!.id;
    }
    hint('tip.pull');
    if (told.has('tip.pull') && (!tip || now > tip.until)) {
      if (board.stones.some((s) => s.side === 1 && isShaky(s))) hint('tip.shaky');
      else if (board.holes.length > 0) hint('tip.hole');
    }
  }
  const theirTurn = () => {
    mover = 1;
    move = choose(board, foe(), createRng(plan.seed, foe(), round, turn));
    enter('look');
  };
  const shoot = (id: number, dir: number, power: number) => {
    sunk = [0, 0];
    stillAt = null;
    slow = carry = 0;
    turn++;
    flick(board, id, dir, power);
    cue('knock', 5 - Math.round(power * 5));
    if (mover === 0) tip = null;
    start = aim = null;
    enter('roll');
  };
  const jolt = (stop: number, size: number) => {
    frozen = Math.max(frozen, now + stop);
    if (!isCalm()) shake = { until: now + 180, size };
  };

  /** 다 멎었다: 이겼나, 졌나, 다음 차례인가 */
  const rest = () => {
    if (sunk[1] > 0) mood = { is: 'sad', until: now + 1700 };
    else if (sunk[0] > 0) mood = { is: 'glad', until: now + 1500 };
    if (leftOf(board, 1) === 0) {
      speak('lost', 6000);
      mood = { is: 'sad', until: Infinity };
      cue('won');
      enter('over');
    } else if (leftOf(board, 0) === 0) {
      speak('won', 6000);
      mood = { is: 'glad', until: Infinity };
      cue('lost');
      enter('over');
    } else {
      // 같은 말을 되풀이하지 않게 처음과 크게 당했을 때만
      const key = sunk[1] > 0 ? 'bad' : sunk[0] > 0 ? 'good' : '';
      const word = `${round}.${foe()}.${key}`;
      if (key && (!told.has(word) || Math.max(...sunk) > 1)) {
        told.add(word);
        speak(key, 1900);
      }
      if (mover === 0) theirTurn();
      else myTurn();
    }
  };
  const isWin = () => leftOf(board, 1) === 0;

  const roll = (dt: number) => {
    if (now < frozen) return;
    // 마지막 알이 끝으로 가면 숨을 죽인다
    slow = board.stones.some((s) => {
      if (s.out || leftOf(board, s.side) > 1 || toEdge(s) > 42) return false;
      const next = { x: s.x + s.vx * 0.02, y: s.y + s.vy * 0.02 };
      return Math.hypot(s.vx, s.vy) > 20 && toEdge(next) < toEdge(s);
    })
      ? 1
      : 0;
    carry += (dt / 1000) * (slow ? 0.35 : 1);
    while (carry >= TICK && now >= frozen) {
      carry -= TICK;
      for (const h of step(board, TICK)) {
        if (h.type === 'knock') {
          if (h.power < 0.03) continue;
          cue('knock', Math.round(7 - h.power * 12));
          fx.burst(h, '#ffffff', 3 + Math.round(h.power * 9), 60 + h.power * 200, 2.6);
          if (h.power > 0.3) {
            fx.wave(h, 20 + h.power * 34, '#ffffff', 5);
            jolt(25 + h.power * 35, 1 + h.power * 6);
          }
        } else if (h.type === 'plop') {
          const s = stone(h.id);
          sunk[s.side]++;
          const big = s.r > 20;
          // 물기둥은 판 밖의 물에서 오른다
          const out = {
            x: h.x + (h.x < 0 ? -9 : h.x > SIZE ? 9 : 0),
            y: h.y + (h.y > SIZE ? 14 : 0),
          };
          fx.splash(out, big ? 2 : 1.1);
          cue('splash', big ? -7 : Math.max(0, sunk[s.side] - 1) * 3);
          jolt(0, big ? 12 : 3);
          if (s.side === 1 && sunk[1] > 1) {
            fx.word(
              { x: SIZE / 2, y: SIZE / 2 },
              L(sunk[1] === 2 ? 'two' : sunk[1] === 3 ? 'three' : 'more'),
              30 + sunk[1] * 3,
              '#ffe066',
              0,
            );
            cue('great', sunk[1] - 2);
            jolt(90, 9);
          }
        } else if (h.type === 'stick') cue('tap', -3);
        else {
          melted.set(`${h.x},${h.y}`, now);
          cue('sizzle');
          fx.cloud(h, 16);
        }
      }
    }
    if (!isStill(board)) stillAt = null;
    else if (stillAt === null) {
      stillAt = now;
      if (board.stones.some(isShaky)) cue('nibble');
    } else if (now - stillAt > (sunk[0] + sunk[1] > 0 ? 520 : 260)) rest();
  };

  // ── 단추 ───────────────────────────────────────────
  const buttons = (): Button[] => {
    const f = frameOf(view);
    const list: Button[] = [];
    const add = (id: Button['id'], x: number, y: number, w: number, main: boolean) =>
      list.push({ id, x: x - w / 2, y: y - 25, w, h: 50, text: L(id), main });
    if (phase === 'pick') {
      if (f.tall) add('start', view.width / 2, f.foot + 74, 170, true);
      else
        add('start', view.width - f.ox / 2, view.height / 2 + 40, Math.min(130, f.ox - 16), true);
    } else if (phase === 'me' && before && !undone && !start) {
      if (f.tall) add('undo', view.width / 2, f.foot + 74, 120, false);
      else
        add('undo', view.width - f.ox / 2, view.height / 2 + 40, Math.min(116, f.ox - 16), false);
    } else if (phase === 'over' && now - since > OVER_MS) {
      const y = view.height / 2 + 66;
      if (isWin()) add('next', view.width / 2, y, 170, true);
      else if (!undone && before) {
        add('back', view.width / 2 - 74, y, 138, false);
        add('again', view.width / 2 + 74, y, 138, true);
      } else add('again', view.width / 2, y, 170, true);
    }
    return list;
  };
  const press = (id: Button['id']) => {
    cue('tap');
    if (id === 'start') return myTurn();
    if (id === 'undo' || id === 'back') {
      board = before!;
      before = null;
      undone = true;
      mood = { is: 'calm', until: 0 };
      say = null;
      return myTurn();
    }
    if (id === 'next') {
      const prize = FOES[foe()].prize;
      if (!won.includes(prize)) won.push(prize);
      if (plan.only || at === ORDER.length - 1) return ctx.finish({ victory: true, won: [...won] });
      at++;
      deal();
    }
    open();
  };

  // ── 조작 ───────────────────────────────────────────
  const toBoard = (p: { x: number; y: number }) => {
    const f = frameOf(view);
    return { x: (p.x - f.ox) / f.k, y: (p.y - f.oy) / f.k };
  };
  const nearest = (p: { x: number; y: number }, reach: number): Stone | null => {
    const q = toBoard(p);
    const far = (s: Stone) => Math.hypot(s.x - q.x, s.y - q.y);
    const s = [...mine()].sort((a, b) => far(a) - far(b))[0];
    return s && far(s) < reach ? s : null;
  };
  const release = () => {
    if (aim && aim.power > 0) {
      before = undone ? null : copy(board);
      shoot(chosen, aim.dir, aim.power);
    }
    start = aim = null;
  };
  const control = (dt: number, input: InputFrame) => {
    for (const e of input.events) {
      if (e.type === 'press' && !e.byKey) {
        const b = buttons().find(
          (o) => e.x >= o.x && e.x <= o.x + o.w && e.y >= o.y && e.y <= o.y + o.h,
        );
        if (b) return press(b.id);
        if (phase === 'pick') {
          const s = nearest(e, 30);
          if (s) swap(s.id);
        } else if (phase === 'me') {
          const s = nearest(e, 70);
          if (!s) continue;
          chosen = s.id;
          start = { x: e.x, y: e.y };
          keyed = false;
          charging = null;
          cue('grab');
        }
      } else if (e.type === 'press') {
        const main = buttons().find((o) => o.main);
        if (main) return press(main.id);
        if (phase === 'me') [keyed, charging] = [true, now];
      } else if (e.type === 'release') {
        if (e.cancelled) {
          start = aim = null;
          charging = null;
        } else if (start) {
          pull(e);
          release();
          return;
        } else if (charging !== null) {
          aim = { dir: keyDir, power: sweep() };
          charging = null;
          release();
          return;
        }
      } else if (e.type === 'command' && phase === 'me' && !start) {
        if (e.command === 'up' || e.command === 'down') {
          const all = mine().sort((p, q) => p.x - q.x);
          const i = all.findIndex((s) => s.id === chosen);
          chosen = all[(i + (e.command === 'up' ? 1 : all.length - 1)) % all.length]!.id;
          keyed = true;
          cue('tap');
        } else if (e.command === 'left' || e.command === 'right') keyed = true;
        else if (e.command === 'tool' || e.command === 'mark') {
          if (buttons().some((o) => o.id === 'undo')) return press('undo');
        }
      }
    }
    if (phase !== 'me') return;
    // 당기던 중에 멈췄다 돌아오면 손을 놓은 것으로 친다
    if (start && !input.isDown) start = aim = null;
    if (start) pull(input);
    else if (keyed) {
      keyDir += (input.axis * dt * 0.9) / 1000;
      aim = { dir: keyDir, power: charging === null ? 0.75 : sweep() };
    } else if (!start) {
      aim = null;
      const s = nearest(input, 34);
      if (s) chosen = s.id;
    }
  };
  /** 글쇠로 누르고 있는 동안 찼다가 다시 준다 */
  const sweep = () => {
    const q = ((now - charging!) / 1100) % 2;
    return Math.max(0.12, q < 1 ? q : 2 - q);
  };
  const pull = (p: { x: number; y: number }) => {
    const [dx, dy] = [start!.x - p.x, start!.y - p.y];
    const was = aim?.power ?? 0;
    const power = powerOf(Math.hypot(dx, dy));
    aim = power > 0 ? { dir: Math.atan2(dy, dx), power } : null;
    if (aim) keyDir = aim.dir;
    if (Math.floor(power * 6) > Math.floor(was * 6)) cue('reel', Math.round(power * 8));
  };
  /** 자리의 알을 가진 알로 바꾼다. 딴 알은 하나씩뿐이라 다른 자리에 있으면 그리로 옮겨 온다 */
  const swap = (i: number) => {
    const kinds: Kind[] = ['clear', ...won];
    const next = kinds[(kinds.indexOf(deck[i]!) + 1) % kinds.length]!;
    if (next !== 'clear') deck = deck.map((k) => (k === next ? 'clear' : k));
    deck[i] = next;
    chosen = i;
    cue('pick', kinds.indexOf(next) * 2);
    lay();
  };

  /** 처음 하는 것은 판을 멈추고 알려 준다 */
  function learn() {
    if (phase === 'pick') ctx.teach?.('pick');
    if (phase !== 'me') return;
    const f = frameOf(view);
    const s = stone(chosen);
    ctx.teach?.('pull', { x: f.ox + s.x * f.k, y: f.oy + s.y * f.k, r: s.r * f.k + 10 });
    if (!before || leftOf(board, 0) >= leftOf(before, 0)) return;
    const b = buttons().find((o) => o.id === 'undo');
    if (b) ctx.teach?.('undo', { x: b.x + b.w / 2, y: b.y + b.h / 2, r: b.w / 2 + 6 });
  }

  deal();
  open();

  // ── 그리기 ─────────────────────────────────────────
  const bubble = (g: Ctx, str: string) => {
    const f = frameOf(view);
    const max = f.tall ? view.width - f.face.x - 74 : f.ox - 26;
    g.font = 'bold 15px system-ui, sans-serif';
    const lines: string[] = [''];
    for (const word of str.split(' ')) {
      const last = lines.at(-1)!;
      const next = last ? `${last} ${word}` : word;
      if (last && g.measureText(next).width > max) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 22;
    const h = lines.length * 20 + 14;
    const x = f.tall ? f.face.x + 56 : Math.max(6, f.face.x - w / 2);
    const y = f.tall ? f.face.y - 44 : f.face.y + 98;
    g.fillStyle = '#fff6e0';
    g.strokeStyle = '#3b2a1e';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(x, y, w, h, 10);
    g.fill();
    g.stroke();
    g.beginPath();
    if (f.tall) {
      g.moveTo(x + 1, y + 12);
      g.lineTo(x - 10, y + 24);
      g.lineTo(x + 1, y + 26);
    } else {
      g.moveTo(f.face.x - 8, y + 1);
      g.lineTo(f.face.x, y - 11);
      g.lineTo(f.face.x + 8, y + 1);
    }
    g.fill();
    g.stroke();
    g.fillStyle = TIP;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, x + 11, y + 17 + i * 20));
  };
  const drawButton = (g: Ctx, b: Button) => {
    g.fillStyle = 'rgba(10,20,40,0.45)';
    g.beginPath();
    g.roundRect(b.x, b.y + 4, b.w, b.h, 14);
    g.fill();
    g.fillStyle = b.main ? '#ffd43b' : '#fff6e0';
    g.strokeStyle = '#3b2a1e';
    g.lineWidth = 2.5;
    g.beginPath();
    g.roundRect(b.x, b.y, b.w, b.h, 14);
    g.fill();
    g.stroke();
    fitFont(g, b.text, b.w - 16, 17);
    g.fillStyle = TIP;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(b.text, b.x + b.w / 2, b.y + b.h / 2 + 1);
  };
  const drawPanel = (g: Ctx) => {
    const win = isWin();
    const [x, y] = [view.width / 2, view.height / 2];
    g.fillStyle = 'rgba(8,16,34,0.45)';
    g.fillRect(0, 0, view.width, view.height);
    g.fillStyle = '#fff6e0';
    g.strokeStyle = '#3b2a1e';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x - 158, y - 116, 316, 222, 18);
    g.fill();
    g.stroke();
    textAt(g, L(win ? 'win' : 'lose'), x, y - 84, 30, win ? '#e59a00' : '#5b6b86');
    if (win && plan.only && L('rematch')) {
      textAt(g, L('rematch'), x, y - 16, 17, TIP);
    } else if (win) {
      const prize = FOES[foe()].prize;
      drawStone(g, { x: x - 100, y: y - 18, r: 28, kind: prize, side: 0, now, id: 0 });
      g.textAlign = 'left';
      g.fillStyle = TIP;
      g.font = '800 18px system-ui, sans-serif';
      g.fillText(L(prize), x - 58, y - 30);
      fitFont(g, L(`${prize}.sub`), 206, 14);
      g.fillText(L(`${prize}.sub`), x - 58, y - 6);
    } else {
      g.save();
      g.translate(x, y - 12);
      g.scale(0.72, 0.72);
      drawFace(g, foe(), null, 'glad', now);
      g.restore();
    }
  };

  return {
    update(dtMs, input, t) {
      now = t;
      fx.tick(now);
      control(dtMs, input);
      if (now - since > 500) learn();
      if (phase === 'roll') roll(dtMs);
      else if (phase === 'look' && now - since > LOOK_MS) {
        cue('reel');
        enter('pull');
      } else if (phase === 'pull' && now - since > PULL_MS) {
        shoot(move!.id, move!.dir, move!.power);
      }
      // 눈: 노리는 알, 구르는 알, 내가 고른 알
      const moving = board.stones.filter((s) => !s.out && (s.vx || s.vy));
      const to =
        phase === 'look' || phase === 'pull'
          ? stone(move!.target)
          : phase === 'roll'
            ? moving.sort((p, q) => Math.hypot(q.vx, q.vy) - Math.hypot(p.vx, p.vy))[0]
            : phase === 'me' && start
              ? stone(chosen)
              : { x: SIZE / 2, y: SIZE * 0.7 };
      if (to) {
        gazed = { x: gazed.x + (to.x - gazed.x) * 0.16, y: gazed.y + (to.y - gazed.y) * 0.16 };
      }
    },

    render(g, v) {
      view = { width: v.width, height: v.height };
      const f = frameOf(view);
      drawPond(g, view.width, view.height, now);
      const j = now < shake.until ? shake.size * ((shake.until - now) / 180) : 0;
      g.save();
      g.translate(Math.sin(now * 0.9) * j, Math.cos(now * 1.3) * j);

      // 상대
      g.save();
      g.translate(f.face.x, f.face.y);
      const eye = { x: f.ox + gazed.x * f.k - f.face.x, y: f.oy + gazed.y * f.k - f.face.y };
      drawFace(g, foe(), eye, now < mood.until ? mood.is : 'calm', now);
      g.restore();

      g.save();
      g.translate(f.ox, f.oy);
      g.scale(f.k, f.k);
      drawIce(g);
      for (const h of board.holes) drawHole(g, h, now, now - (melted.get(`${h.x},${h.y}`) ?? -1e9));
      fx.under(g);
      // 고른 알의 테
      if (phase === 'me') {
        const s = stone(chosen);
        g.strokeStyle = '#ffd43b';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(s.x, s.y, s.r + 5 + Math.sin(now / 160) * 1.5, 0, Math.PI * 2);
        g.stroke();
      } else if (phase === 'look' || phase === 'pull') {
        const s = stone(move!.target);
        g.strokeStyle = 'rgba(214,61,61,0.85)';
        g.lineWidth = 3;
        g.setLineDash([7, 6]);
        g.lineDashOffset = -now / 40;
        g.beginPath();
        g.arc(s.x, s.y, s.r + 6, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }
      const held =
        phase === 'me' && aim
          ? { id: chosen, ...aim }
          : phase === 'pull'
            ? { ...move!, power: move!.power * Math.min(1, (now - since) / 320) }
            : null;
      if (held && phase === 'me') {
        const s = stone(held.id);
        drawPath(g, board, held.id, foresee(board, held.id, held.dir, held.power), now);
        drawBand(g, s, held.dir, held.power);
      }
      drawStones(g, board, now, held?.id);
      if (held) {
        const s = stone(held.id);
        const back = held.power * (phase === 'me' ? 5 : 16);
        drawStone(g, {
          ...s,
          x: s.x - Math.cos(held.dir) * back,
          y: s.y - Math.sin(held.dir) * back,
          held: true,
          now,
        });
      }
      fx.over(g);
      g.restore();
      g.restore();

      if (slow && phase === 'roll') {
        const dim = g.createRadialGradient(
          view.width / 2,
          f.oy + (SIZE * f.k) / 2,
          SIZE * f.k * 0.35,
          view.width / 2,
          f.oy + (SIZE * f.k) / 2,
          SIZE * f.k * 0.95,
        );
        dim.addColorStop(0, 'rgba(6,12,28,0)');
        dim.addColorStop(1, 'rgba(6,12,28,0.6)');
        g.fillStyle = dim;
        g.fillRect(0, 0, view.width, view.height);
      }

      // 이름표와 버릇
      const [nx, ny] = f.tall ? [f.face.x + 60, f.face.y + 22] : [f.face.x, f.oy - 8];
      g.save();
      if (f.tall) {
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(10,20,40,0.8)';
        g.lineWidth = 4;
        g.font = '800 17px system-ui, sans-serif';
        g.strokeText(L(foe()), nx, ny);
        g.fillStyle = '#ffffff';
        g.fillText(L(foe()), nx, ny);
        g.font = '700 14px system-ui, sans-serif';
        g.strokeText(L(`${foe()}.way`), nx, ny + 21);
        g.fillStyle = '#bfe0ff';
        g.fillText(L(`${foe()}.way`), nx, ny + 21);
      } else {
        const y = f.face.y + 176;
        shout(g, L(foe()), nx, y, 17, '#ffffff');
        shout(g, L(`${foe()}.way`), nx, y + 23, 14, '#bfe0ff');
      }
      g.restore();
      if (say && now < say.until) bubble(g, say.text);

      // 차례와 안내
      const line =
        phase === 'pick'
          ? L('pick')
          : tip && now < tip.until && phase === 'me'
            ? tip.text
            : phase === 'me'
              ? L('mine')
              : phase === 'look' || phase === 'pull'
                ? `${L(foe())} ${L('theirs')}`
                : '';
      if (line) {
        if (f.tall) shout(g, line, view.width / 2, f.foot + 22, 17, '#ffffff');
        else {
          const x = view.width - f.ox / 2;
          const words = line.split(' ');
          const half = Math.ceil(words.length / 2);
          const rows = line.length > 9 ? [words.slice(0, half), words.slice(half)] : [words];
          rows.forEach((r, i) =>
            shout(g, r.join(' '), x, view.height / 2 - 40 + i * 24, 16, '#ffffff'),
          );
        }
      }
      if (phase === 'pick') {
        const kind = deck[chosen]!;
        const text = `${L(kind)} — ${L(`${kind}.sub`)}`;
        if (f.tall) shout(g, text, view.width / 2, f.foot + 126, 14, '#ffe9b8');
      }
      if (phase === 'over' && now - since > OVER_MS) drawPanel(g);
      for (const b of buttons()) drawButton(g, b);
    },

    currentResult: () => ({ victory: phase === 'over' && isWin(), won: [...won] }),
    inspect() {
      const f = frameOf(view);
      const spot = (s: Stone) => ({
        id: s.id,
        side: s.side,
        kind: s.kind,
        x: (f.ox + s.x * f.k) / view.width,
        y: (f.oy + s.y * f.k) / view.height,
      });
      return {
        phase,
        foe: foe(),
        view,
        stones: board.stones.filter((s) => !s.out).map(spot),
        holes: board.holes.length,
        undone,
        won: [...won],
        power: aim?.power ?? 0,
        buttons: buttons().map((b) => ({
          id: b.id,
          x: (b.x + b.w / 2) / view.width,
          y: (b.y + b.h / 2) / view.height,
        })),
      };
    },
  };
}

export const flickMinigame = defineMinigame<FlickPlan, FlickResult>('flick', createScene);
