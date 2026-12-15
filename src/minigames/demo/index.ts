/**
 * 입력 연습(엔진 확인용 데모). 누름·탭·길게 누르기·좌우 끌기를 세고 화면에 보여 준다.
 * 게임 콘텐츠가 아니라 엔진·기기 입력 확인용이라 보상이 없고, 판 길이도 여기서 정한다.
 */
import { defineMinigame } from '../engine/host';
import type { InputFrame, StageView } from '../engine/types';

export interface DemoPlan {
  durationMs: number;
}

export interface DemoResult {
  presses: number;
  taps: number;
  longPresses: number;
  /** 취소된 뗌(pointercancel 등) */
  cancels: number;
  /** 누른 채 좌우로 끈 거리 합(논리 px, 반올림) */
  dragDistance: number;
  /** 가장 오래 누른 시간(ms, 반올림) */
  maxHoldMs: number;
}

export const DEMO_PLAN: DemoPlan = { durationMs: 20_000 };

const RIPPLE_MS = 450;
const KEY_SLIDE_PER_SEC = 240;

export const demoMinigame = defineMinigame<DemoPlan, DemoResult>('demo.input', (plan, ctx) => {
  const result: DemoResult = {
    presses: 0,
    taps: 0,
    longPresses: 0,
    cancels: 0,
    dragDistance: 0,
    maxHoldMs: 0,
  };
  let dragAbs = 0;
  let now = 0;
  let down = false;
  let longHeld = false;
  let marker = 180;
  const ripples: { x: number; y: number; t: number }[] = [];
  const label = (key: string) => ctx.labels[key] ?? key;

  const snapshot = (): DemoResult => ({ ...result, dragDistance: Math.round(dragAbs) });

  return {
    update(dtMs: number, input: InputFrame, t: number) {
      now = t;
      for (const e of input.events) {
        if (e.type === 'press') {
          result.presses += 1;
          longHeld = false;
        } else if (e.type === 'tap') {
          result.taps += 1;
          ripples.push({ x: e.x, y: e.y, t: e.t });
        } else if (e.type === 'longpress') {
          result.longPresses += 1;
          longHeld = true;
        } else if (e.type === 'release') {
          if (e.cancelled) result.cancels += 1;
          result.maxHoldMs = Math.max(result.maxHoldMs, Math.round(e.heldMs));
          longHeld = false;
        }
      }
      down = input.isDown;
      dragAbs += Math.abs(input.dragDx);
      marker += input.dragDx + (input.axis * KEY_SLIDE_PER_SEC * dtMs) / 1000;
      marker = Math.min(340, Math.max(20, marker));
      while (ripples.length > 0 && now - ripples[0]!.t > RIPPLE_MS) ripples.shift();
      if (now >= plan.durationMs) ctx.finish(snapshot());
    },

    render(g: CanvasRenderingContext2D, view: StageView) {
      g.fillStyle = '#dcebf0';
      g.fillRect(0, 0, view.width, view.height);

      // 남은 시간 막대
      const left = Math.max(0, 1 - now / plan.durationMs);
      g.fillStyle = '#b9d3dc';
      g.fillRect(16, 16, view.width - 32, 10);
      g.fillStyle = '#2f6f8f';
      g.fillRect(16, 16, (view.width - 32) * left, 10);

      // 세기
      g.fillStyle = '#2b2b2b';
      g.font = '16px system-ui, sans-serif';
      g.textBaseline = 'top';
      const lines: [string, number][] = [
        [label('presses'), result.presses],
        [label('taps'), result.taps],
        [label('longPresses'), result.longPresses],
        [label('drag'), Math.round(dragAbs)],
      ];
      lines.forEach(([name, value], i) => g.fillText(`${name} ${value}`, 20, 44 + i * 24));

      // 누르는 원
      const cx = view.width / 2;
      const cy = 340;
      g.beginPath();
      g.arc(cx, cy, down ? 84 : 72, 0, Math.PI * 2);
      g.fillStyle = down ? '#2f6f8f' : '#fffaf0';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#2f6f8f';
      g.stroke();
      if (longHeld) {
        g.beginPath();
        g.arc(cx, cy, 100, 0, Math.PI * 2);
        g.strokeStyle = '#c0582b';
        g.stroke();
      }

      // 탭 물결
      for (const r of ripples) {
        const k = (now - r.t) / RIPPLE_MS;
        g.beginPath();
        g.arc(r.x, r.y, 12 + 40 * k, 0, Math.PI * 2);
        g.strokeStyle = `rgba(192, 88, 43, ${1 - k})`;
        g.lineWidth = 3;
        g.stroke();
      }

      // 끌기 표시
      g.fillStyle = '#b9d3dc';
      g.fillRect(20, 556, view.width - 40, 8);
      g.fillStyle = '#c0582b';
      g.fillRect(marker - 14, 546, 28, 28);

      g.fillStyle = '#6b6457';
      g.textAlign = 'center';
      g.fillText(label('hint'), cx, 596);
      g.textAlign = 'start';
    },

    currentResult: snapshot,
  };
});
