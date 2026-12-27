/**
 * 입력 추적 (순수). 포인터(마우스·터치·펜)와 키보드의 원시 입력을 실제 시각과 함께 받아 두었다가,
 * 고정 간격마다 그 간격에 해당하는 추상 입력(InputFrame)으로 꺼내 준다.
 *
 * - 주 버튼은 하나다: 포인터 하나 또는 동작 키 하나가 누르고 있는 동안 다른 입력원은 무시한다.
 * - 누름·뗌·탭·길게 누르기·좌우 끌기 변위·키보드 방향을 만든다.
 * - 마우스 오른쪽 버튼은 보조 동작(secondary), 방향키·표시 키는 명령(command)으로도 준다.
 * - pointercancel(전화 수신, 시스템 제스처 등)은 '취소된 뗌'으로 바꿔 눌린 채 멈추지 않게 한다.
 */
import type { Command, InputEvent, InputFrame } from './types';

export interface InputConfig {
  /** 이 시간 안에 떼고 거의 움직이지 않았으면 탭(ms). longPressMs와 같게 두어 둘 사이에 무시되는 누름이 없게 한다 */
  tapMaxMs: number;
  /** 탭으로 인정하는 최대 이동 거리(논리 px) */
  tapSlop: number;
  /** 이 시간 넘게 누르면 길게 누르기(ms) */
  longPressMs: number;
  /** 키보드만 쓸 때의 위치(스테이지 가운데) */
  centerX: number;
  centerY: number;
}

export const DEFAULT_INPUT_CONFIG: InputConfig = {
  tapMaxMs: 500,
  tapSlop: 12,
  longPressMs: 500,
  centerX: 180,
  centerY: 320,
};

export type ActionKey = 'action' | Command;
/** 누르고 있어도 한 번만 듣는 키 */
const ONCE = new Set<ActionKey>(['mark', 'tool', 'trick', 'refuse']);

/** 키보드 → 추상 키. 다른 키는 무시한다 */
export function mapKey(key: string): ActionKey | null {
  switch (key) {
    case ' ':
    case 'Spacebar':
    case 'Enter':
      return 'action';
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'left';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'right';
    case 'ArrowUp':
    case 'w':
    case 'W':
      return 'up';
    case 'ArrowDown':
    case 's':
    case 'S':
      return 'down';
    case 't':
    case 'T':
      return 'trick';
    case 'n':
    case 'N':
      return 'refuse';
    case 'f':
    case 'F':
    case 'm':
    case 'M':
      return 'mark';
    case 'b':
    case 'B':
      return 'tool';
    default:
      return null;
  }
}

/** 큐에 쌓이는 내부 기록(실제 시각) */
type Queued =
  | { kind: 'press'; t: number; x: number; y: number; byKey?: boolean }
  | { kind: 'release'; t: number; x: number; y: number; heldMs: number; cancelled: boolean }
  | { kind: 'tap'; t: number; x: number; y: number; byKey: boolean }
  | { kind: 'longpress'; t: number; x: number; y: number; byKey: boolean }
  | { kind: 'secondary'; t: number; x: number; y: number }
  | { kind: 'command'; t: number; x: number; y: number; command: Command }
  | { kind: 'move'; t: number; x: number; y: number; dx: number; moveDx: number };

type Source = { type: 'pointer'; id: number } | { type: 'key' };

interface Hold {
  source: Source;
  t: number;
  startX: number;
  startY: number;
  maxDist: number;
  longFired: boolean;
}

export class InputTracker {
  private queue: Queued[] = [];
  private hold: Hold | null = null;
  private x: number;
  private y: number;
  private left = false;
  private right = false;
  /** 마지막에 눌린 방향(둘 다 누르면 나중 것) */
  private lastDir: -1 | 1 = 1;
  /**
   * 꺼낸 입력 기준의 상태. 밀린 간격을 따라잡을 때도 각 간격은 그 시각의 상태를 본다
   * (실제로는 이미 뗐어도 뗀 시각 전 간격에서는 누르고 있는 것으로).
   */
  private frame = { down: false, downAt: 0, x: 0, y: 0 };
  /** 마지막 위치가 실제 포인터 위치인지(판 밖으로 나갔다 오면 false → 다음 움직임은 변위 없이 위치만) */
  private tracked = false;

  constructor(readonly config: InputConfig = DEFAULT_INPUT_CONFIG) {
    this.x = config.centerX;
    this.y = config.centerY;
    this.frame.x = config.centerX;
    this.frame.y = config.centerY;
  }

  // ── 포인터 ─────────────────────────────────────────

  /** 받아들였으면 true(다른 입력원이 누르고 있으면 false) */
  pointerDown(id: number, x: number, y: number, t: number): boolean {
    if (this.hold) return false;
    this.x = x;
    this.y = y;
    this.tracked = true;
    this.startHold({ type: 'pointer', id }, t, x, y);
    return true;
  }

  /** 마우스 오른쪽 버튼: 누르기 상태와 상관없는 한 번짜리 보조 동작 */
  secondary(x: number, y: number, t: number): void {
    this.x = x;
    this.y = y;
    this.queue.push({ kind: 'secondary', t, x, y });
  }

  pointerMove(id: number, x: number, y: number, t: number): void {
    const hold = this.hold;
    if (hold && !isPointer(hold.source, id)) return;
    if (x === this.x && y === this.y && this.tracked) return;
    // 누르지 않은 채 움직이는 마우스도 위치는 따라간다(끌기 변위는 누른 채일 때만)
    const moveDx = this.tracked ? x - this.x : 0;
    this.queue.push({ kind: 'move', t, x, y, dx: hold ? moveDx : 0, moveDx });
    this.tracked = true;
    if (hold) {
      hold.maxDist = Math.max(hold.maxDist, Math.hypot(x - hold.startX, y - hold.startY));
    }
    this.x = x;
    this.y = y;
  }

  pointerUp(id: number, x: number, y: number, t: number): void {
    if (!this.hold || !isPointer(this.hold.source, id)) return;
    this.pointerMove(id, x, y, t);
    this.endHold(t, false);
  }

  /** 포인터가 판 밖으로 나갔다(누르고 있지 않을 때). 다시 들어온 첫 움직임은 변위로 세지 않는다 */
  pointerLeave(id: number): void {
    if (this.hold && isPointer(this.hold.source, id)) return;
    this.tracked = false;
  }

  pointerCancel(id: number, t: number): void {
    if (!this.hold || !isPointer(this.hold.source, id)) return;
    this.endHold(t, true);
  }

  // ── 키보드 ─────────────────────────────────────────

  /** repeat: 키를 누르고 있어 반복된 입력. 방향 명령만 다시 내고 나머지는 무시한다 */
  keyDown(key: ActionKey, t: number, repeat = false): void {
    if (key !== 'action' && (!repeat || !ONCE.has(key))) {
      this.queue.push({ kind: 'command', t, x: this.x, y: this.y, command: key });
    }
    if (repeat) return;
    if (key === 'left') {
      this.left = true;
      this.lastDir = -1;
    } else if (key === 'right') {
      this.right = true;
      this.lastDir = 1;
    } else if (key === 'action' && !this.hold) {
      this.startHold({ type: 'key' }, t, this.x, this.y);
    }
  }

  keyUp(key: ActionKey, t: number): void {
    if (key === 'left') this.left = false;
    else if (key === 'right') this.right = false;
    else if (this.hold?.source.type === 'key') this.endHold(t, false);
  }

  /** 창이 포커스를 잃었을 때 등: 눌린 것을 모두 푼다(취소) */
  releaseAll(t: number): void {
    this.left = false;
    this.right = false;
    if (this.hold) this.endHold(t, true);
  }

  /** 일시정지·재개 때: 쌓인 입력을 버리고 눌린 것을 조용히 푼다 */
  reset(): void {
    this.queue = [];
    this.hold = null;
    this.left = false;
    this.right = false;
    this.frame.down = false;
    this.tracked = false;
  }

  // ── 간격마다 꺼내기 ────────────────────────────────

  /** 실제 시각 realEnd까지의 입력을 꺼내 판 시간으로 바꾼다 */
  drain(realEnd: number, toSim: (realTime: number) => number): InputFrame {
    this.checkLongPress(realEnd);
    const taken: Queued[] = [];
    const rest: Queued[] = [];
    for (const q of this.queue) (q.t <= realEnd ? taken : rest).push(q);
    this.queue = rest;
    // 안정 정렬: 같은 시각이면 들어온 순서(누름 → 뗌 → 탭)
    taken.sort((a, b) => a.t - b.t);

    const events: InputEvent[] = [];
    const frame = this.frame;
    let dragDx = 0;
    let moveDx = 0;
    for (const q of taken) {
      frame.x = q.x;
      frame.y = q.y;
      if (q.kind === 'move') {
        dragDx += q.dx;
        moveDx += q.moveDx;
        continue;
      }
      if (q.kind === 'press') {
        frame.down = true;
        frame.downAt = q.t;
      } else if (q.kind === 'release') frame.down = false;
      const t = toSim(q.t);
      if (q.kind === 'command') {
        events.push({ type: 'command', t, command: q.command });
      } else if (q.kind === 'tap' || q.kind === 'longpress') {
        const e = { type: q.kind, t, x: q.x, y: q.y } as const;
        events.push(q.byKey ? { ...e, byKey: true } : e);
      } else if (q.kind === 'release') {
        events.push({
          type: 'release',
          t,
          x: q.x,
          y: q.y,
          heldMs: q.heldMs,
          cancelled: q.cancelled,
        });
      } else if (q.kind === 'press') {
        events.push({ type: 'press', t, x: q.x, y: q.y, ...(q.byKey && { byKey: true }) });
      } else events.push({ type: q.kind, t, x: q.x, y: q.y });
    }
    const axis = this.left && this.right ? this.lastDir : this.left ? -1 : this.right ? 1 : 0;
    return {
      events,
      isDown: frame.down,
      heldMs: frame.down ? Math.max(0, realEnd - frame.downAt) : 0,
      x: frame.x,
      y: frame.y,
      dragDx,
      moveDx,
      axis,
    };
  }

  // ── 내부 ───────────────────────────────────────────

  private startHold(source: Source, t: number, x: number, y: number) {
    this.hold = { source, t, startX: x, startY: y, maxDist: 0, longFired: false };
    this.queue.push({ kind: 'press', t, x, y, ...(source.type === 'key' && { byKey: true }) });
  }

  private endHold(t: number, cancelled: boolean) {
    const hold = this.hold;
    if (!hold) return;
    this.checkLongPress(t);
    const heldMs = Math.max(0, t - hold.t);
    this.queue.push({ kind: 'release', t, x: this.x, y: this.y, heldMs, cancelled });
    if (
      !cancelled &&
      heldMs <= this.config.tapMaxMs &&
      hold.maxDist <= this.config.tapSlop &&
      !hold.longFired
    ) {
      const byKey = hold.source.type === 'key';
      this.queue.push({ kind: 'tap', t, x: this.x, y: this.y, byKey });
    }
    this.hold = null;
  }

  private checkLongPress(until: number) {
    const hold = this.hold;
    if (!hold || hold.longFired) return;
    const at = hold.t + this.config.longPressMs;
    if (until < at || hold.maxDist > this.config.tapSlop) return;
    hold.longFired = true;
    const byKey = hold.source.type === 'key';
    this.queue.push({ kind: 'longpress', t: at, x: this.x, y: this.y, byKey });
  }
}

function isPointer(source: Source, id: number): boolean {
  return source.type === 'pointer' && source.id === id;
}
