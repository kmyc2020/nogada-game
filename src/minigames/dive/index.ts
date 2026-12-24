/**
 * 섬 물질 (PLAN §4.3, M6-04): 잠수부를 직접 움직여 바닥의 것을 따 온다.
 *
 * - 조작은 마을·탐험과 같다: 왼쪽 스틱(방향키)으로 한 칸씩 헤엄치고 오른쪽 단추(Space)로 돌무더기를 캔다.
 * - 가만히 있으면 숨이 줄지 않는다. 시간 제한이 없으니 생각하고 움직이면 된다.
 * - 숨 막대의 금은 '지금 올라가는 데 드는 숨'이다. 막대가 금에 닿기 전에 올라와야 한다.
 * 규칙은 코어(`core/jobs/dive`)가 갖고, 여기서는 움직임을 받아 그린다.
 */
import { cue } from '../../audio/cue';
import { isGreat } from '../../core/rarity';
import {
  cellAt,
  isGlide,
  moveCost,
  startDive,
  stepDive,
  type DiveCell,
  type DiveMove,
  type DivePlan,
  type DiveResult,
  type DiveState,
} from '../../core/jobs/dive';
import { drawFigure, HERO } from '../../gfx/figure';
import { Stick, STICK_R } from '../../gfx/stick';
import { disc, emojiAt, textAt } from '../duel/draw';
import { drawGlow } from '../../gfx/glow';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';

type Ctx = CanvasRenderingContext2D;

export interface DiveSetup {
  plan: DivePlan;
  items: Readonly<Record<string, { emoji: string; name: string }>>;
}

const CELL = 48;
/** 바다가 보이는 곳: 위에는 숨·망사리, 아래에는 조작 */
const TOP = 58;
const BOTTOM = 484;
const HOME = { x: 74, y: 562 };
const DIG = { x: 292, y: 562, r: 46 };
/** 물길 타기(이름난 어부): 누르고 나서 갈 쪽을 고른다 */
export const GLIDE = { x: 213, y: 602, r: 34 };
const STICK_ZONE_X = 190;
/** 한 칸 헤엄치는 시간(누르고 있으면 이 간격으로 이어진다) */
const STEP_MS = 190;
const DIG_MS = 320;
const OVER_MS = 1100;
/** 스틱을 이만큼 밀어야 움직인다 */
const PUSH = 0.45;

interface Pop {
  emoji: string;
  text: string;
  col: number;
  row: number;
  at: number;
  bad?: boolean;
}

export function createDiveScene(
  setup: DiveSetup,
  ctx: SceneContext<DiveResult>,
): Scene<DiveResult> {
  const { plan, items } = setup;
  const label = (key: string) => ctx.labels[key] ?? key;
  const stick = new Stick();
  const left = (360 - plan.cols * CELL) / 2;
  const worldH = plan.rows * CELL;

  let s: DiveState = startDive(plan);
  let moves = '';
  /** 앞 칸에서 지금 칸으로 가는 그림 */
  let from = { col: s.col, row: s.row };
  let movedAt = -1e9;
  let busyUntil = 0;
  let bumpAt = -1e9;
  let digAt = -1e9;
  let stungAt = -1e9;
  let face = 1;
  let touch = true;
  let gliding = false;
  let stickId: number | null = null;
  const queued: DiveMove[] = [];
  let cam = 0;
  let clock = 0;
  let overAt: number | null = null;
  let message = { text: startText(), at: 0 };
  const pops: Pop[] = [];

  function startText(): string {
    if (isGreat(plan.find?.grade)) return label('gate');
    return plan.find ? label('glow') : (plan.omen?.text ?? label('start'));
  }

  const xOf = (col: number) => left + (col + 0.5) * CELL;
  const yOf = (row: number) => (row + 0.5) * CELL;
  const say = (text: string) => {
    message = { text, at: clock };
  };

  /** 곧장 위로 올라가는 데 드는 숨(바위가 막으면 옆으로 한 칸 돌아가는 몫까지) */
  const homeCost = (): number => {
    let cost = 0;
    for (let row = s.row; row > 0; row--) {
      const step = moveCost(plan, { ...s, row }, 'U');
      cost += step ?? 3;
    }
    return cost;
  };

  const act = (move: DiveMove): void => {
    if (move === 'L' || move === 'l') face = -1;
    if (move === 'R' || move === 'r') face = 1;
    const before = s;
    const step = stepDive(plan, s, move);
    if (!step) {
      bumpAt = clock;
      busyUntil = clock + STEP_MS;
      return;
    }
    moves += move;
    s = step.state;
    from = { col: before.col, row: before.row };
    movedAt = clock;
    busyUntil = clock + (move === 'P' ? DIG_MS : STEP_MS);
    if (move === 'P') digAt = clock;
    cue(step.stung ? 'zap' : step.got ? 'item' : move === 'P' ? 'dig' : 'bubble');
    const at = { col: s.col, row: s.row, at: clock };
    if (step.got) {
      const item = items[step.got];
      pops.push({ emoji: item?.emoji ?? '📦', text: item?.name ?? step.got, ...at });
      if (s.bag.length === plan.heavyFrom) say(label('heavy'));
    }
    if (isGlide(move)) gliding = false;
    if (step.gate) say(label(step.gate === 'open' ? 'gateOpen' : 'gateShut'));
    if (step.aired) pops.push({ emoji: '💨', text: label('air'), ...at });
    if (step.stung) {
      stungAt = clock;
      pops.push({ emoji: '⚡', text: label('sting'), bad: true, ...at });
    }
    if (step.dropped) {
      busyUntil = clock + 700;
      from = { col: s.col, row: 0 };
      say(label('faint').replace('{n}', String(step.dropped.length)));
    } else if (step.surfaced) {
      busyUntil = clock + 260;
      say(
        before.bag.length > 0
          ? label('kept').replace('{n}', String(before.bag.length))
          : label('empty'),
      );
    }
    if (s.over) overAt = clock;
  };

  const direction = (input: InputFrame): DiveMove | null => {
    const pad = input.pad;
    if (!pad) return null;
    for (const p of pad.pressed) {
      touch = true;
      if (p.x < STICK_ZONE_X && stickId === null) {
        stickId = p.id;
        const near = Math.hypot(p.startX - HOME.x, p.startY - HOME.y) < STICK_R + 24;
        stick.press(p.startX, p.startY, near ? HOME : undefined);
      } else if (canGlide() && Math.hypot(p.x - GLIDE.x, p.y - GLIDE.y) <= GLIDE.r + 10)
        toggleGlide();
      else if (p.x >= STICK_ZONE_X) press('P');
    }
    const held = pad.pointers.find((p) => p.id === stickId);
    if (held) stick.move(held.x, held.y);
    else if (stickId !== null) {
      stick.release();
      stickId = null;
    }
    const KEYS = { up: 'U', down: 'D', left: 'L', right: 'R' } as const;
    for (const k of pad.keyPressed) {
      touch = false;
      if (k === 'attack' || k === 'item') press('P');
      else if (k === 'dash') toggleGlide();
      else if (k in KEYS) press(KEYS[k as keyof typeof KEYS]);
    }
    const v = stick.vector();
    if (Math.max(Math.abs(v.x), Math.abs(v.y)) >= PUSH) {
      if (Math.abs(v.x) > Math.abs(v.y)) return v.x > 0 ? 'R' : 'L';
      return v.y > 0 ? 'D' : 'U';
    }
    for (const k of ['down', 'up', 'left', 'right'] as const) if (pad.keys.has(k)) return KEYS[k];
    return null;
  };

  /** 톡 누른 것은 하나까지 모아 두었다가 이어서 한다 */
  const press = (m: DiveMove) => {
    queued.length = 0;
    queued.push(m);
  };

  const camTarget = () =>
    Math.max(0, Math.min(worldH - (BOTTOM - TOP), yOf(s.row) - (BOTTOM - TOP) * 0.42));

  const canGlide = () => plan.glide > 0 && !s.glided;
  const toggleGlide = () => {
    if (!canGlide()) return;
    gliding = !gliding;
    if (gliding) say(label('glideReady'));
  };

  const canDig = () => cellAt(plan, s, s.col, s.row)?.kind === 'pile';

  return {
    update(dt, input, now) {
      clock = now;
      const held = direction(input);
      cam += (camTarget() - cam) * Math.min(1, dt / 110);
      if (overAt !== null) {
        if (clock - overAt > OVER_MS) ctx.finish({ moves });
        return;
      }
      while (pops.length > 0 && clock - pops[0]!.at > 900) pops.shift();
      if (clock < busyUntil) return;
      const next = queued.shift() ?? held;
      if (!next) return;
      if (next !== 'P') return act(gliding && canGlide() ? (next.toLowerCase() as DiveMove) : next);
      // 물 위에서는 같은 단추로 들어간다
      if (s.row === 0) act('D');
      else if (canDig()) act('P');
      else say(label('noPile'));
    },

    render(g, view) {
      drawSea(g, view);
    },

    currentResult: () => ({ moves }),

    inspect: () => ({
      col: s.col,
      row: s.row,
      breath: s.breath,
      divesLeft: s.divesLeft,
      bag: s.bag.length,
      kept: s.kept.length,
      ready: clock >= busyUntil && overAt === null,
      over: s.over,
      dig: DIG,
      glide: canGlide() ? GLIDE : null,
      gliding,
      omen: plan.omen?.legendId ?? null,
      stick: HOME,
    }),
  };

  function drawSea(g: Ctx, view: StageView): void {
    g.save();
    g.beginPath();
    g.rect(0, TOP, view.width, BOTTOM - TOP);
    g.clip();
    g.translate(0, TOP - cam);
    // 하늘과 물: 깊을수록 어둡다
    g.fillStyle = '#cfeaf5';
    g.fillRect(0, 0, view.width, CELL);
    const water = g.createLinearGradient(0, CELL * 0.6, 0, worldH);
    water.addColorStop(0, '#5fc0d8');
    water.addColorStop(0.35, '#2f8fb8');
    water.addColorStop(0.7, '#1f5f92');
    water.addColorStop(1, '#173f6b');
    g.fillStyle = water;
    g.fillRect(0, CELL * 0.62, view.width, worldH);
    drawLight(g);
    drawWalls(g, view);
    drawBuoy(g);
    drawBell(g);
    for (let row = 1; row < plan.rows; row++)
      for (let col = 0; col < plan.cols; col++) {
        const y = row * CELL - cam;
        if (y < -CELL || y > BOTTOM - TOP) continue;
        const at = row * plan.cols + col;
        const cell = s.cells[at]!;
        // 빛나는 것(M8-07a): 깊은 곳에서도 멀리서 보인다
        if (at === plan.find?.at && ['item', 'pile', 'gate'].includes(cell.kind))
          drawGlow(g, xOf(col), yOf(row), 21, plan.find.color, clock);
        drawCell(g, cell, xOf(col), yOf(row), row * 31 + col * 17);
      }
    drawDiver(g);
    for (const p of pops) {
      const k = (clock - p.at) / 900;
      if (k > 1) continue;
      g.globalAlpha = 1 - k * k;
      const y = yOf(p.row) - 30 - k * 26;
      emojiAt(g, p.emoji, xOf(p.col), y, 22);
      textAt(g, p.text, xOf(p.col), y - 20, 13, p.bad ? '#b3261e' : '#1f4a5a');
      g.globalAlpha = 1;
    }
    g.restore();
    drawHud(g, view);
    drawControls(g, view);
  }

  function drawLight(g: Ctx): void {
    g.fillStyle = 'rgba(255,255,255,0.07)';
    for (let i = 0; i < 4; i++) {
      const x = 30 + i * 96 + Math.sin(clock / 2600 + i) * 12;
      g.beginPath();
      g.moveTo(x, CELL * 0.62);
      g.lineTo(x + 34, CELL * 0.62);
      g.lineTo(x - 26, CELL * 7);
      g.lineTo(x - 84, CELL * 7);
      g.fill();
    }
    g.strokeStyle = '#eaf8fc';
    g.lineWidth = 3;
    g.beginPath();
    for (let x = 0; x <= 360; x += 8)
      g.lineTo(x, CELL * 0.62 + Math.sin(x / 22 + clock / 420) * 2.4);
    g.stroke();
  }

  /** 양옆 바위벽과 바닥 모래, 깊이를 알려 주는 눈금 */
  function drawWalls(g: Ctx, view: StageView): void {
    g.fillStyle = '#d9c79a';
    g.beginPath();
    g.moveTo(0, worldH);
    for (let x = 0; x <= view.width; x += 24) g.lineTo(x, worldH - 9 + Math.sin(x / 31) * 4);
    g.lineTo(view.width, worldH);
    g.fill();
    g.fillStyle = 'rgba(20,45,65,0.35)';
    for (let row = 1; row < plan.rows; row++)
      for (const side of [0, 1]) {
        const w = left + 2 + ((row * 7 + side * 5) % 6);
        const x = side === 0 ? 0 : view.width - w;
        g.beginPath();
        g.roundRect(x, row * CELL, w, CELL - 2, 6);
        g.fill();
      }
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 1;
    g.setLineDash([5, 9]);
    for (let row = 4; row < plan.rows; row += 4) {
      g.beginPath();
      g.moveTo(left, (row + 1) * CELL);
      g.lineTo(view.width - left, (row + 1) * CELL);
      g.stroke();
    }
    g.setLineDash([]);
  }

  /** 물 위에 띄운 태왁: 딴 것이 여기 모인다 */
  function drawBuoy(g: Ctx): void {
    const x = xOf(0);
    const y = CELL * 0.62 + Math.sin(clock / 500) * 2;
    disc(g, x, y - 4, 13, '#e8893a');
    g.fillStyle = '#f7c08a';
    g.beginPath();
    g.ellipse(x - 4, y - 9, 5, 3, -0.5, 0, Math.PI * 2);
    g.fill();
    s.kept
      .slice(-3)
      .forEach((id, i) => emojiAt(g, items[id]?.emoji ?? '📦', x + 20 + i * 15, y - 6, 14));
  }

  /** 용궁 문: 돌기둥 둘과 지붕, 가운데 진주 */
  function drawGate(g: Ctx, x: number, y: number): void {
    g.fillStyle = '#c9dfe0';
    g.fillRect(x - 19, y - 12, 7, 34);
    g.fillRect(x + 12, y - 12, 7, 34);
    g.fillStyle = '#3f7f8c';
    g.beginPath();
    g.moveTo(x - 27, y - 10);
    g.quadraticCurveTo(x, y - 34, x + 27, y - 10);
    g.lineTo(x + 20, y - 8);
    g.lineTo(x - 20, y - 8);
    g.fill();
    disc(g, x, y + 7 + Math.sin(clock / 500) * 2, 8, '#f3fbff');
  }

  /** 전설의 징조: 깊은 데서 종소리가 물결로 퍼진다 */
  function drawBell(g: Ctx): void {
    const color = plan.omen?.color;
    if (!color) return;
    for (let i = 0; i < 3; i++) {
      const k = (clock / 3200 + i / 3) % 1;
      g.globalAlpha = (1 - k) * 0.55;
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(180, worldH - 40, 20 + k * 300, Math.PI, 0);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  function drawCell(g: Ctx, cell: DiveCell, x: number, y: number, seed: number): void {
    const sway = Math.sin(clock / 600 + seed) * 2;
    if (cell.kind === 'rock') {
      g.fillStyle = '#4d6270';
      g.beginPath();
      g.roundRect(x - 22, y - 19, 44, 40, 14);
      g.fill();
      g.fillStyle = '#6c8290';
      g.beginPath();
      g.roundRect(x - 17, y - 16, 26, 14, 8);
      g.fill();
    } else if (cell.kind === 'pile') {
      disc(g, x - 10, y + 10, 10, '#8b7a62');
      disc(g, x + 10, y + 10, 10, '#7c6c56');
      disc(g, x, y + 1, 11, '#a39175');
      if ((clock / 260 + seed) % 7 < 1) textAt(g, '✦', x + 9, y - 9, 13, '#fff7cf', false);
      // 용 구슬이 비추면 속에 든 것이 보인다
      if (plan.pearl) emojiAt(g, items[cell.item]?.emoji ?? '📦', x, y + 1, 19);
      else textAt(g, '?', x, y + 2, 14, '#fff4d8', false);
    } else if (cell.kind === 'gate') {
      drawGate(g, x, y);
    } else if (cell.kind === 'item') {
      disc(g, x, y + 2, 16, 'rgba(255,255,255,0.16)');
      emojiAt(g, items[cell.item]?.emoji ?? '📦', x + sway * 0.6, y + 2, 25);
    } else if (cell.kind === 'bubble') {
      for (const [dx, dy, r] of [
        [-7, 6, 7],
        [6, 1, 10],
        [-2, -11, 6],
      ] as const) {
        g.strokeStyle = 'rgba(240,252,255,0.9)';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x + dx, y + dy + sway, r, 0, Math.PI * 2);
        g.stroke();
        disc(g, x + dx - r * 0.3, y + dy + sway - r * 0.3, r * 0.22, '#fff');
      }
    } else if (cell.kind === 'jelly') {
      const cy = y - 4 + sway * 1.5;
      // 허물 물옷을 입으면 쏘이지 않으니 흐리게 그린다
      if (plan.stingproof) g.globalAlpha = 0.4;
      g.strokeStyle = 'rgba(247,190,220,0.85)';
      g.lineWidth = 2.5;
      for (const dx of [-8, -3, 3, 8]) {
        g.beginPath();
        g.moveTo(x + dx, cy + 3);
        g.quadraticCurveTo(x + dx + sway * 2, cy + 12, x + dx - sway, cy + 20);
        g.stroke();
      }
      g.fillStyle = 'rgba(240,150,195,0.92)';
      g.beginPath();
      g.arc(x, cy + 3, 14, Math.PI, 0);
      g.fill();
      disc(g, x - 4, cy - 2, 1.8, '#5a2a44');
      disc(g, x + 4, cy - 2, 1.8, '#5a2a44');
      g.globalAlpha = 1;
    }
  }

  function drawDiver(g: Ctx): void {
    const k = Math.min(1, (clock - movedAt) / STEP_MS);
    const e = k * (2 - k);
    const bump = clock - bumpAt < 140 ? Math.sin((clock - bumpAt) / 14) * 2.5 : 0;
    const x = xOf(from.col + (s.col - from.col) * e) + bump;
    let y = yOf(from.row + (s.row - from.row) * e);
    if (s.row === 0 && k >= 1) y += Math.sin(clock / 500) * 2;
    const digging = clock - digAt < DIG_MS;
    const swimming = s.row > 0 || k < 1;
    g.save();
    g.translate(x, y + (s.row === 0 && k >= 1 ? 8 : 0));
    g.scale(face * 1.25, 1.25);
    if (swimming) {
      const down = s.row > from.row && k < 1;
      const up = s.row < from.row && k < 1;
      g.rotate(digging ? 0.9 : down ? 1.1 : up ? -0.35 : 0.35 + Math.sin(clock / 400) * 0.06);
    }
    drawFigure(g, HERO_DIVER, {
      look: 1,
      step: k < 1 ? Math.sin(clock / 45) : 0,
      ...(clock - stungAt < 260 && { flash: '#f3a6c8' }),
    });
    // 물안경
    g.fillStyle = '#26333d';
    g.fillRect(-5, -16, 13, 6);
    g.fillStyle = '#aee6f5';
    g.fillRect(-3, -15, 10, 4);
    if (s.bag.length > 0) {
      const r = 7 + Math.min(6, s.bag.length);
      g.strokeStyle = '#f2e3b8';
      g.lineWidth = 1.6;
      disc(g, -14, 6, r, 'rgba(120,95,50,0.65)');
      g.stroke();
    }
    g.restore();
    // 물 위에 뜬 동안에는 몸 아래가 물에 잠겨 보인다
    if (s.row === 0 && k >= 1) {
      g.fillStyle = 'rgba(95,192,216,0.62)';
      g.fillRect(x - 18, CELL * 0.66, 36, 24);
    } else if (Math.floor(clock / 700) % 2 === 0) {
      const t = (clock % 700) / 700;
      disc(g, x + 6 * face, y - 22 - t * 22, 3 * (1 - t * 0.4), 'rgba(235,250,255,0.7)');
    }
  }

  function drawHud(g: Ctx, view: StageView): void {
    g.fillStyle = '#17394f';
    g.fillRect(0, 0, view.width, TOP);
    const home = homeCost();
    const spare = s.breath - home;
    const tone = s.row === 0 || spare > 5 ? '#49b6a6' : spare > 1 ? '#e6a23a' : '#d9483b';
    const x = 74;
    const w = 180;
    textAt(g, label('breath'), 40, 21, 15, '#e8f6fb', false);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath();
    g.roundRect(x, 12, w, 18, 9);
    g.fill();
    g.fillStyle = tone;
    g.beginPath();
    g.roundRect(x, 12, Math.max(0.001, (w * s.breath) / plan.breath), 18, 9);
    g.fill();
    if (s.row > 0) {
      // 올라가는 데 드는 숨의 금
      const gx = x + (w * Math.min(home, plan.breath)) / plan.breath;
      g.fillStyle = '#fff';
      g.fillRect(gx - 1.5, 8, 3, 26);
      textAt(g, '▲', gx, 42, 11, '#fff', false);
    }
    textAt(g, String(s.breath), x + w / 2, 22, 13, '#fff', false);
    for (let i = 0; i < plan.dives; i++) {
      g.globalAlpha = i < s.divesLeft ? 1 : 0.25;
      emojiAt(g, '🤿', 280 + i * Math.min(26, 66 / (plan.dives - 1)), 21, 17);
    }
    g.globalAlpha = 1;
    const heavy = s.bag.length >= plan.heavyFrom;
    textAt(
      g,
      label('bag').replace('{bag}', String(s.bag.length)).replace('{kept}', String(s.kept.length)),
      278,
      45,
      13,
      heavy ? '#ffc46b' : '#e8f6fb',
      false,
    );
  }

  function drawControls(g: Ctx, view: StageView): void {
    g.fillStyle = '#17394f';
    g.fillRect(0, BOTTOM, view.width, view.height - BOTTOM);
    stick.draw(g, HOME);
    const surface = s.row === 0;
    const on = surface || canDig();
    g.globalAlpha = on ? 1 : 0.5;
    disc(g, DIG.x, DIG.y, DIG.r, surface ? '#2f7f9f' : '#c0582b');
    textAt(g, label(surface ? 'enter' : 'dig'), DIG.x, DIG.y - (touch ? 0 : 7), 19, '#fff', false);
    if (!touch) textAt(g, 'Space', DIG.x, DIG.y + 15, 12, '#fff', false);
    if (plan.glide > 0) {
      g.globalAlpha = canGlide() ? 1 : 0.35;
      disc(g, GLIDE.x, GLIDE.y, GLIDE.r, gliding ? '#e6a23a' : '#2f7f9f');
      textAt(g, label('glide'), GLIDE.x, GLIDE.y - (touch ? 0 : 5), 13, '#fff', false);
      if (!touch) textAt(g, 'Shift', GLIDE.x, GLIDE.y + 10, 10, '#fff', false);
    }
    g.globalAlpha = 1;
    const hint =
      clock - message.at < (canDig() ? 700 : 2600)
        ? message.text
        : canDig()
          ? label('pile')
          : s.row > 0 && s.breath - homeCost() <= 2
            ? label('goUp')
            : '';
    if (hint) {
      g.font = '800 15px system-ui, sans-serif';
      const w = g.measureText(hint).width + 26;
      g.fillStyle = 'rgba(255,252,240,0.94)';
      g.beginPath();
      g.roundRect((view.width - w) / 2, BOTTOM - 34, w, 28, 14);
      g.fill();
      textAt(g, hint, view.width / 2, BOTTOM - 19, 15, '#1f3a4a', false);
    }
  }
}

/** 물질할 때는 모자 대신 수건을 두른다 */
const HERO_DIVER = { ...HERO, shirt: '#26333d', hat: 'scarf' as const };

export const diveMinigame = defineMinigame<DiveSetup, DiveResult>('job.dive', createDiveScene, {
  pad: true,
});
