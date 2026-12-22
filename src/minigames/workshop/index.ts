/**
 * 공방 작업 미니게임 (PLAN §4.3 ⑥, M3-05): 시간 제한 없는 턴제 공정 맞추기.
 *
 * - 위: 차례마다 목표 구간(초록 띠)과 저절로 변하는 양, 지나온 눈금(점과 선).
 * - 이번 차례에는 손질 3가지를 골랐을 때의 눈금이 미리 보인다(①②③). 손질은 다음 차례에도 이어진다.
 * - 아래: 손질 버튼 3개(이번 변화 / 다음 차례 변화). 차례를 다 고르면 끝나고 품질이 나온다.
 * - 조작: 버튼 누르기(탭·클릭), ←·→로 고르고 Space/Enter.
 *
 * 판 계획은 코어가 정하고, 여기서는 고른 손질 순서(성과)만 만든다. 눈금 변화와 점수는 코어 함수를 그대로 쓴다.
 */
import {
  nextState,
  qualityOf,
  replayWorkshop,
  startState,
  turnScore,
  type WorkshopPlan,
  type WorkshopResult,
  type WorkshopState,
} from '../../core/jobs/workshop';
import { inRect, type Rect } from '../engine/grid';
import { defineMinigame } from '../engine/host';
import type { InputEvent, Scene, SceneContext, StageView } from '../engine/types';

const OVER_MS = 2400;
const NOTE_MS = 1200;

const CHART = { x: 44, y: 128, w: 300, h: 260 };
const BUTTON_Y = 470;
const BUTTON_H = 72;

export interface WorkshopLayout {
  buttons: Rect[];
}

export function workshopLayout(width = 360): WorkshopLayout {
  const side = 12;
  const gap = 8;
  const w = (width - side * 2 - gap * 2) / 3;
  return {
    buttons: [0, 1, 2].map((k) => ({ x: side + k * (w + gap), y: BUTTON_Y, w, h: BUTTON_H })),
  };
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export function createWorkshopScene(
  plan: WorkshopPlan,
  ctx: SceneContext<WorkshopResult>,
): Scene<WorkshopResult> {
  const layout = workshopLayout();
  const turns = plan.bands.length;
  const choices: number[] = [];
  const states: WorkshopState[] = [];
  let state = startState(plan);
  let selected = 1;
  let keyboardUsed = false;
  let now = 0;
  let note: { text: string; until: number } | null = null;
  let overAt: number | null = null;
  let finished = false;

  const label = (key: string) => ctx.labels[key] ?? key;
  const scores = () => states.map((s, t) => turnScore(plan, t, s.gauge));
  const average = () => {
    const xs = scores();
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  };
  const finalReplay = () => {
    const r = replayWorkshop(plan, { choices });
    if (!r.ok) throw new Error(r.reason);
    return r.replay;
  };

  const snapshot = (): WorkshopResult => ({ choices: [...choices] });

  const choose = (c: number, at: number) => {
    if (overAt !== null) return;
    const turn = choices.length;
    state = nextState(plan, state, turn, c);
    choices.push(c);
    states.push(state);
    const score = turnScore(plan, turn, state.gauge);
    note = {
      text: (score >= 1
        ? label('inBand')
        : score > 0
          ? label('nearBand')
          : label('offBand')
      ).replace('{action}', plan.actions[c]!.name),
      until: at + NOTE_MS,
    };
    if (choices.length >= turns) {
      overAt = at;
      const q = finalReplay().quality;
      note = {
        text: label('done').replace('{quality}', label(`q${q}`)),
        until: at + OVER_MS,
      };
    }
  };

  const onEvent = (e: InputEvent) => {
    switch (e.type) {
      // 길게 누르기에 다른 뜻이 없으므로 천천히 눌러도 탭으로 받는다
      case 'longpress':
      case 'tap': {
        if (e.byKey) {
          keyboardUsed = true;
          return choose(selected, e.t);
        }
        const k = layout.buttons.findIndex((r) => inRect(r, e.x, e.y));
        if (k >= 0) {
          selected = k;
          choose(k, e.t);
        }
        return;
      }
      case 'command':
        keyboardUsed = true;
        if (e.command === 'left') selected = Math.max(0, selected - 1);
        else if (e.command === 'right') selected = Math.min(2, selected + 1);
        return;
      default:
        return;
    }
  };

  return {
    update(_dtMs, input, t) {
      now = t;
      for (const e of input.events) onEvent(e);
      if (overAt !== null && now >= overAt + OVER_MS && !finished) {
        finished = true;
        ctx.finish(snapshot());
      }
    },

    render(g, view) {
      drawBackground(g, view);
      drawChart(g);
      drawButtons(g);
      drawHud(g, view);
    },

    currentResult: snapshot,

    inspect: () => ({
      phase: overAt === null ? 'working' : 'over',
      now,
      turn: choices.length,
      turns,
      gauge: state.gauge,
      pending: state.pending,
      choices: [...choices],
      selected,
      average: Math.round(average() * 100) / 100,
      quality: overAt === null ? null : finalReplay().quality,
      layout,
    }),
  };

  // ── 그리기 ────────────────────────────────────────

  function yOf(v: number) {
    return CHART.y + CHART.h - (v / plan.gaugeMax) * CHART.h;
  }
  function xOf(turn: number) {
    return CHART.x + (turn + 0.5) * (CHART.w / turns);
  }

  function drawBackground(g: CanvasRenderingContext2D, view: StageView) {
    const bg = g.createLinearGradient(0, 0, 0, view.height);
    bg.addColorStop(0, '#f1e4cc');
    bg.addColorStop(1, '#d8c19a');
    g.fillStyle = bg;
    g.fillRect(0, 0, view.width, view.height);
  }

  function drawChart(g: CanvasRenderingContext2D) {
    const colW = CHART.w / turns;
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(CHART.x, CHART.y, CHART.w, CHART.h);
    const current = choices.length;
    plan.bands.forEach(([lo, hi], t) => {
      const x = CHART.x + t * colW;
      if (t === current && overAt === null) {
        g.fillStyle = 'rgba(247,225,74,0.25)';
        g.fillRect(x, CHART.y, colW, CHART.h);
      }
      g.fillStyle = 'rgba(63,138,74,0.45)';
      g.fillRect(x + 4, yOf(hi), colW - 8, yOf(lo) - yOf(hi));
      // 차례 번호와 저절로 변하는 양
      g.fillStyle = '#2b2b2b';
      g.font = '12px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'top';
      g.fillText(String(t + 1), x + colW / 2, CHART.y + CHART.h + 4);
      g.fillStyle = plan.drifts[t]! < 0 ? '#2b55a0' : '#a33a2a';
      g.font = 'bold 12px system-ui, sans-serif';
      g.fillText(signed(plan.drifts[t]!), x + colW / 2, CHART.y + CHART.h + 20);
    });
    g.fillStyle = '#5e554b';
    g.font = '11px system-ui, sans-serif';
    g.textAlign = 'end';
    g.fillText(label('drift'), CHART.x - 4, CHART.y + CHART.h + 20);
    g.fillText(label('turnRow'), CHART.x - 4, CHART.y + CHART.h + 4);
    // 축 눈금
    g.textBaseline = 'middle';
    for (const v of [0, plan.gaugeMax / 2, plan.gaugeMax]) {
      g.fillText(String(v), CHART.x - 4, yOf(v));
    }
    // 지나온 눈금
    g.strokeStyle = '#7a4a2a';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(CHART.x, yOf(plan.start));
    states.forEach((s, t) => g.lineTo(xOf(t), yOf(s.gauge)));
    g.stroke();
    states.forEach((s, t) => {
      const sc = turnScore(plan, t, s.gauge);
      g.fillStyle = sc >= 1 ? '#2f7a3a' : sc > 0 ? '#c08a2a' : '#c0402b';
      g.beginPath();
      g.arc(xOf(t), yOf(s.gauge), 6, 0, Math.PI * 2);
      g.fill();
    });
    // 이번 차례 미리 보기: 손질마다 눈금
    if (overAt === null) {
      plan.actions.forEach((_, c) => {
        const g2 = nextState(plan, state, current, c).gauge;
        const x = xOf(current) + (c - 1) * 12;
        g.globalAlpha = c === selected ? 1 : 0.6;
        g.fillStyle = c === selected ? '#c0582b' : '#5e554b';
        g.beginPath();
        g.arc(x, yOf(g2), 7, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ffffff';
        g.font = 'bold 10px system-ui, sans-serif';
        g.textAlign = 'center';
        g.fillText(String(c + 1), x, yOf(g2) + 0.5);
        g.globalAlpha = 1;
      });
    }
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function drawButtons(g: CanvasRenderingContext2D) {
    plan.actions.forEach((a, k) => {
      const r = layout.buttons[k]!;
      const on = keyboardUsed ? k === selected : false;
      g.fillStyle = overAt !== null ? 'rgba(255,250,240,0.6)' : on ? '#c0582b' : '#fffaf0';
      g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = '#5e554b';
      g.lineWidth = 1.5;
      g.strokeRect(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5);
      g.fillStyle = on ? '#ffffff' : '#2b2b2b';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'bold 15px system-ui, sans-serif';
      g.fillText(`${k + 1} ${a.emoji} ${a.name}`, r.x + r.w / 2, r.y + 22);
      g.font = '12px system-ui, sans-serif';
      g.fillText(
        label('effect').replace('{now}', signed(a.delta)).replace('{later}', signed(a.later)),
        r.x + r.w / 2,
        r.y + 48,
      );
    });
    g.fillStyle = '#2b2b2b';
    g.font = '13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText(label('legend'), 180, BUTTON_Y + BUTTON_H + 14);
    g.fillText(label('legend2'), 180, BUTTON_Y + BUTTON_H + 34);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function drawHud(g: CanvasRenderingContext2D, view: StageView) {
    const w = view.width;
    g.fillStyle = '#2b2b2b';
    g.textBaseline = 'top';
    g.font = '16px system-ui, sans-serif';
    g.fillText(
      label('turn')
        .replace('{n}', String(Math.min(turns, choices.length + 1)))
        .replace('{total}', String(turns)),
      16,
      10,
    );
    g.font = '14px system-ui, sans-serif';
    g.fillText(
      label('gauge')
        .replace('{name}', plan.gauge)
        .replace('{v}', String(state.gauge))
        .replace('{later}', signed(state.pending)),
      16,
      34,
    );
    g.textAlign = 'end';
    const avg = Math.round(average() * 100);
    g.fillText(
      label('average')
        .replace('{score}', String(avg))
        .replace('{quality}', label(`q${qualityOf(plan, average())}`)),
      w - 16,
      12,
    );
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const message = note && (now < note.until || overAt !== null) ? note.text : label('ready');
    g.font = 'bold 16px system-ui, sans-serif';
    const width = Math.min(w - 16, g.measureText(message).width + 28);
    g.fillStyle = 'rgba(255,250,240,0.94)';
    g.fillRect((w - width) / 2, 82, width, 32);
    g.fillStyle = '#2b2b2b';
    g.fillText(message, w / 2, 98);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }
}

export const workshopMinigame = defineMinigame('job.workshop', createWorkshopScene);
