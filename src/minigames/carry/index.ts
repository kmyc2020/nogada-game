/**
 * 짐 나르기 미니게임 (PLAN §4.3 ②, M2-02): 짐을 지고 길을 저절로 걸어가며, 기우는 짐더미를 좌우로 받친다.
 *
 * - 시간 제한·실패 종료가 없다. 길의 끝(walkMs)에 닿으면 판이 끝나고, 남은 상자만큼 품삯을 받는다.
 * - 짐이 너무 기울면 맨 위 상자 하나만 떨어지고 잠시 추스른 뒤 계속 걷는다(반응 한 번으로 판이 갈리지 않는다).
 * - 길의 턱·비탈은 warnMs 전에 미리 보인다.
 * - 조작: 마우스 좌우 이동 / 화면 아무 곳에서 좌우로 끌기(상대 이동) / ←·→ 키. 누르기·Space·방향키로 출발.
 *
 * 물리는 코어(stepCarry)를 그대로 쓴다(시뮬·검증과 어긋나지 않게). 여기서는 받침을 얼마나 옮겼는지만 넘긴다.
 */
import {
  carryPay,
  initialCarryBody,
  stepCarry,
  type CarryBody,
  type CarryPlan,
  type CarryResult,
} from '../../core/jobs/carry';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';

/** 판이 끝난 뒤 결과를 보여 주는 시간(ms) */
const OVER_MS = 1800;
/** 상자가 떨어졌다는 안내를 보여 주는 시간(ms) */
const DROP_NOTE_MS = 1400;
/** 떨어지는 상자 그림 시간(ms) */
const FALL_MS = 700;

/** 화면 배치(논리 px) */
const PIVOT_Y = 372;
const GROUND_Y = 500;
const GAUGE_Y = 524;
const ROAD_Y = 566;
/** 길 그림: 앞으로 몇 ms까지 보여 줄지 */
const ROAD_AHEAD_MS = 4500;
const PORTER_X = 180;
/** 길가 풍경이 지나가는 빠르기(논리 px/ms) */
const SCENERY_SPEED = 0.12;

type Phase = 'ready' | 'walking' | 'over';

interface FallingBox {
  at: number;
  dir: number;
  x: number;
  y: number;
}

export function createCarryScene(
  plan: CarryPlan,
  ctx: SceneContext<CarryResult>,
): Scene<CarryResult> {
  const ph = plan.physics;
  let body: CarryBody = initialCarryBody(plan);
  let phase: Phase = 'ready';
  let now = 0;
  let overAt = 0;
  let finished = false;
  /** 받침의 느린 평균: 짐꾼 그림을 좌우로 조금만 움직이는 데 쓴다 */
  let supportAvg = 0;
  let dropNoteUntil = -1;
  const falling: FallingBox[] = [];

  const label = (key: string, vars: Record<string, string | number> = {}) => {
    let s = ctx.labels[key] ?? key;
    for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };

  const off = () => body.lean - body.support;
  const payNow = () => carryPay(plan, { delivered: body.boxes, drops: body.drops });
  const bonus = () => Math.round(plan.boxes * plan.payPerBox * plan.fullBonusRatio);

  /** 도착했으면 남은 상자를 배달, 아니면(중간에 끝냄) 하나도 배달하지 못한 것으로 본다 */
  const snapshot = (): CarryResult => {
    if (body.t >= plan.walkMs) return { delivered: body.boxes, drops: [...body.drops] };
    const t = Math.round(body.t);
    return {
      delivered: 0,
      drops: [...body.drops, ...Array.from({ length: body.boxes }, () => t)],
    };
  };

  const startsWalk = (input: InputFrame) =>
    input.axis !== 0 ||
    input.events.some((e) => e.type === 'press' || e.type === 'tap' || e.type === 'command');

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    if (phase === 'ready') {
      if (!startsWalk(input)) return;
      phase = 'walking';
    }
    if (phase === 'walking') {
      // 플레이어는 짐을 미는 쪽을 입력한다(M2-13): 오른쪽으로 기울면 왼쪽(←·왼쪽으로 끌기)으로 밀어 세운다.
      // 물리에서는 받침이 미는 쪽의 반대로 옮겨지는 것과 같다(짐과 받침의 상대 기울기만 판정).
      const push = input.moveDx * ph.pointerSensitivity + (input.axis * ph.keySpeed * dtMs) / 1000;
      const delta = -push;
      const before = body.boxes;
      const prevOff = off();
      body = stepCarry(plan, body, dtMs, delta);
      supportAvg += (body.support - supportAvg) * Math.min(1, (dtMs / 1000) * 1.5);
      if (body.boxes < before) {
        dropNoteUntil = at + DROP_NOTE_MS;
        const top = stackTop();
        falling.push({ at, dir: Math.sign(prevOff) || 1, x: top.x, y: top.y });
      }
      if (body.t >= plan.walkMs) {
        phase = 'over';
        overAt = at;
      }
      return;
    }
    if (phase === 'over' && !finished && at - overAt >= OVER_MS) {
      finished = true;
      ctx.finish(snapshot());
    }
  }

  // ── 그리기 ──────────────────────────────────────────────

  /** 짐꾼은 미는 쪽으로 몸을 조금 옮긴다(받침의 반대 방향) */
  const porterX = () => PORTER_X - Math.max(-40, Math.min(40, (body.support - supportAvg) * 90));
  const boxSize = () => {
    const h = Math.min(46, Math.floor(236 / Math.max(plan.boxes, 1)));
    return { w: Math.min(84, Math.round(h * 1.6)), h };
  };
  /** 맨 위 상자의 화면 위치(떨어지는 상자 그림 시작점) */
  function stackTop() {
    const { h } = boxSize();
    const a = off();
    const r = h * Math.max(body.boxes, 1);
    return { x: porterX() - 8 + Math.sin(a) * r, y: PIVOT_Y - Math.cos(a) * r };
  }

  function render(g: CanvasRenderingContext2D, view: StageView) {
    const w = view.width;
    // 하늘·땅
    g.fillStyle = '#f4ead8';
    g.fillRect(0, 0, w, view.height);
    g.fillStyle = '#d8c39a';
    g.fillRect(0, GROUND_Y, w, view.height - GROUND_Y);
    g.fillStyle = '#b89a6a';
    g.fillRect(0, GROUND_Y, w, 3);

    drawScenery(g, w);
    drawRoadAhead(g, w);
    drawPorter(g);
    drawFalling(g);
    drawGauge(g, w);
    drawHud(g, w);
    drawMessage(g, w);
  }

  /** 먼 산과 길가 장승·나무: 걷는 만큼 왼쪽으로 지나간다 */
  function drawScenery(g: CanvasRenderingContext2D, w: number) {
    const shift = body.t * SCENERY_SPEED;
    g.fillStyle = '#d9cfb4';
    g.beginPath();
    g.moveTo(0, GROUND_Y);
    for (let x = 0; x <= w; x += 8) {
      const u = (x + shift * 0.2) / 70;
      g.lineTo(x, 330 - 40 * Math.sin(u) - 22 * Math.sin(u * 2.3 + 1));
    }
    g.lineTo(w, GROUND_Y);
    g.closePath();
    g.fill();
    const gap = 150;
    for (let k = -1; k < w / gap + 2; k++) {
      const x = k * gap - (shift % gap);
      const n = Math.floor((shift + x) / gap);
      if (n % 3 === 0) {
        g.fillStyle = '#8a6a44';
        g.fillRect(x - 4, GROUND_Y - 70, 8, 70);
        g.fillStyle = '#7fa06a';
        g.beginPath();
        g.arc(x, GROUND_Y - 84, 26, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = '#a88a60';
        g.fillRect(x - 3, GROUND_Y - 26, 6, 26);
      }
    }
  }

  function drawPorter(g: CanvasRenderingContext2D) {
    const x = porterX();
    const step = phase === 'walking' ? Math.sin(body.t / 140) * 10 : 0;
    const hipY = PIVOT_Y + 66;
    // 짐더미(등에 진 지게 위, 받침에서 벗어난 만큼 기운다)
    const a = off();
    const { w: bw, h: bh } = boxSize();
    const danger = Math.min(1, Math.abs(a) / ph.dropLean);
    g.save();
    g.translate(x - 8, PIVOT_Y);
    g.rotate(a);
    g.fillStyle = '#7a5a33';
    g.fillRect(-bw / 2 - 6, -5, bw + 12, 8);
    g.fillRect(-bw / 2 - 2, -5, 5, 70);
    for (let k = 0; k < body.boxes; k++) {
      const y = -(k + 1) * bh - 4;
      g.fillStyle = k % 2 === 0 ? '#c98d4b' : '#b67a3c';
      g.fillRect(-bw / 2, y, bw, bh - 3);
      g.strokeStyle = danger > 0.75 ? '#c0402b' : '#7a5a33';
      g.lineWidth = danger > 0.75 ? 3 : 1.5;
      g.strokeRect(-bw / 2, y, bw, bh - 3);
      g.beginPath();
      g.moveTo(-bw / 2, y + (bh - 3) / 2);
      g.lineTo(bw / 2, y + (bh - 3) / 2);
      g.stroke();
    }
    g.restore();
    // 다리
    g.strokeStyle = '#4a3b2a';
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, hipY);
    g.lineTo(x - 10 + step, GROUND_Y - 4);
    g.moveTo(x, hipY);
    g.lineTo(x + 10 - step, GROUND_Y - 4);
    g.stroke();
    // 몸통·팔·머리(오른쪽을 보고 걷는다)
    g.fillStyle = '#6b8fa8';
    g.fillRect(x - 16, PIVOT_Y - 4, 32, 72);
    g.strokeStyle = '#e9c9a0';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(x + 4, PIVOT_Y + 6);
    g.lineTo(x + 14, PIVOT_Y + 34);
    g.lineTo(x + 2, PIVOT_Y + 10);
    g.stroke();
    g.fillStyle = '#e9c9a0';
    g.beginPath();
    g.arc(x + 8, PIVOT_Y - 20, 15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#4a3b2a';
    g.fillRect(x - 8, PIVOT_Y - 37, 30, 7);
    g.lineCap = 'butt';
  }

  function drawFalling(g: CanvasRenderingContext2D) {
    const { w: bw, h: bh } = boxSize();
    for (const f of falling) {
      const p = (now - f.at) / FALL_MS;
      if (p < 0 || p > 1) continue;
      const x = f.x + f.dir * 70 * p;
      const y = f.y + (GROUND_Y - bh - f.y) * p * p;
      g.save();
      g.globalAlpha = 1 - p * 0.4;
      g.translate(x, y);
      g.rotate(f.dir * p * 1.6);
      g.fillStyle = '#c98d4b';
      g.fillRect(-bw / 2, -bh / 2, bw, bh - 2);
      g.restore();
    }
  }

  /** 받침에서 벗어난 정도: 가운데가 안전, 끝에 닿으면 상자가 떨어진다 */
  function drawGauge(g: CanvasRenderingContext2D, w: number) {
    const gw = w - 80;
    const x0 = 40;
    const ratio = Math.max(-1, Math.min(1, off() / ph.dropLean));
    const grad = g.createLinearGradient(x0, 0, x0 + gw, 0);
    grad.addColorStop(0, '#c0402b');
    grad.addColorStop(0.3, '#e8c35a');
    grad.addColorStop(0.5, '#7fb069');
    grad.addColorStop(0.7, '#e8c35a');
    grad.addColorStop(1, '#c0402b');
    g.fillStyle = grad;
    g.fillRect(x0, GAUGE_Y, gw, 12);
    const nx = x0 + ((ratio + 1) / 2) * gw;
    g.fillStyle = '#2b2b2b';
    g.beginPath();
    g.moveTo(nx, GAUGE_Y - 2);
    g.lineTo(nx - 7, GAUGE_Y - 12);
    g.lineTo(nx + 7, GAUGE_Y - 12);
    g.closePath();
    g.fill();
    // 기운 쪽으로 받치라는 화살표
    if (phase === 'walking' && Math.abs(ratio) > 0.45) {
      g.font = 'bold 22px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#c0402b';
      g.fillText(ratio > 0 ? '▶▶' : '◀◀', w / 2, GAUGE_Y + 30);
      g.textAlign = 'start';
      g.textBaseline = 'alphabetic';
    }
  }

  /** 앞으로 다가올 길: 턱(▲)과 비탈(빗금 띠). 왼쪽 끝이 지금 자리 */
  function drawRoadAhead(g: CanvasRenderingContext2D, w: number) {
    const x0 = 20;
    const span = w - 40;
    const xOf = (ms: number) => x0 + ((ms - body.t) / ROAD_AHEAD_MS) * span;
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(x0, ROAD_Y, span, 34);
    for (const s of plan.slopes) {
      const a = Math.max(xOf(s.fromMs), x0);
      const b = Math.min(xOf(s.toMs), x0 + span);
      if (b <= a) continue;
      g.fillStyle = 'rgba(122,90,51,0.35)';
      g.fillRect(a, ROAD_Y, b - a, 34);
      g.fillStyle = '#4a3b2a';
      g.font = '14px system-ui, sans-serif';
      g.textBaseline = 'middle';
      g.fillText(s.dir > 0 ? '⇒' : '⇐', a + 4, ROAD_Y + 17);
    }
    for (const b of plan.bumps) {
      const x = xOf(b.atMs);
      if (x < x0 - 10 || x > x0 + span) continue;
      g.fillStyle = '#7a5a33';
      g.beginPath();
      g.moveTo(x - 10, ROAD_Y + 30);
      g.lineTo(x, ROAD_Y + 10);
      g.lineTo(x + 10, ROAD_Y + 30);
      g.closePath();
      g.fill();
      g.fillStyle = '#c0402b';
      g.font = 'bold 13px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(b.dir > 0 ? '→' : '←', x, ROAD_Y + 4);
      g.textAlign = 'start';
    }
    // 지금 자리
    g.fillStyle = '#2b2b2b';
    g.fillRect(x0, ROAD_Y - 4, 3, 42);
    g.textBaseline = 'alphabetic';
    // 조작 안내
    g.fillStyle = '#4a3b2a';
    g.font = '13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(label('controls'), w / 2, ROAD_Y + 56);
    g.textAlign = 'start';
  }

  function drawHud(g: CanvasRenderingContext2D, w: number) {
    g.fillStyle = '#2b2b2b';
    g.textBaseline = 'top';
    g.font = '13px system-ui, sans-serif';
    g.fillText(plan.errandName, 16, 10);
    g.font = 'bold 17px system-ui, sans-serif';
    g.fillText(label('boxes', { n: body.boxes, total: plan.boxes }), 16, 30);
    g.textAlign = 'end';
    g.fillText(label('pay', { pay: payNow() }), w - 16, 30);
    g.textAlign = 'start';
    // 길 진행 막대
    const barW = w - 32;
    const p = Math.min(1, body.t / plan.walkMs);
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillRect(16, 56, barW, 8);
    g.fillStyle = '#4f7cac';
    g.fillRect(16, 56, barW * p, 8);
    g.textBaseline = 'alphabetic';
  }

  function message(): { text: string; warn: boolean } {
    if (phase === 'ready') return { text: label('ready'), warn: false };
    if (phase === 'over') {
      if (body.boxes === 0) return { text: label('arrivedEmpty'), warn: true };
      if (body.boxes === plan.boxes)
        return { text: label('arrivedAll', { n: body.boxes, bonus: bonus() }), warn: false };
      return { text: label('arrived', { n: body.boxes }), warn: false };
    }
    if (now < dropNoteUntil) return { text: label('dropped'), warn: true };
    const t = body.t;
    const bump = plan.bumps.find((b) => b.atMs > t && b.atMs - t <= ph.warnMs);
    if (bump) return { text: label(bump.dir > 0 ? 'bumpRight' : 'bumpLeft'), warn: true };
    const slope = plan.slopes.find((s) => s.fromMs - ph.warnMs <= t && t < s.toMs);
    if (slope) return { text: label(slope.dir > 0 ? 'slopeRight' : 'slopeLeft'), warn: true };
    return { text: label('walking'), warn: false };
  }

  function drawMessage(g: CanvasRenderingContext2D, w: number) {
    const m = message();
    g.font = 'bold 17px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const y = 96;
    const width = Math.min(w - 16, g.measureText(m.text).width + 28);
    g.fillStyle = 'rgba(255,250,240,0.94)';
    g.fillRect((w - width) / 2, y - 18, width, 36);
    g.fillStyle = m.warn ? '#c0402b' : '#2b2b2b';
    g.fillText(m.text, w / 2, y);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  return {
    update,
    render,
    currentResult: snapshot,
    inspect: () => ({
      phase,
      t: body.t,
      lean: body.lean,
      support: body.support,
      off: off(),
      boxes: body.boxes,
      drops: [...body.drops],
      pay: payNow(),
      message: message().text,
    }),
  };
}

export const carryMinigame = defineMinigame('job.carry', createCarryScene);
