/**
 * 동시 입력 추적 (순수): 손가락 여러 개와 키 여러 개를 함께 받는다(전투의 이동 + 공격).
 * 한 손가락 게임은 `InputTracker`를 그대로 쓴다.
 */
import type { PadFrame, PadKey, PadPointer } from './types';

/** 글쇠 자리(e.code)로 고른다: 한글 입력 상태에서도 WASD가 듣는다 */
const PAD_CODES: Readonly<Record<string, PadKey>> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'attack',
  KeyJ: 'attack',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyK: 'dash',
  KeyQ: 'throw',
  KeyL: 'throw',
  KeyE: 'item',
  KeyR: 'bomb',
  KeyU: 'bomb',
  KeyF: 'pet',
  KeyI: 'pet',
  KeyG: 'big',
  Enter: 'item',
  Digit1: 'm1',
  Digit2: 'm2',
  Digit3: 'm3',
  Digit4: 'm4',
  Digit5: 'm5',
  Digit6: 'six',
};

export const mapPadKey = (code: string): PadKey | null => PAD_CODES[code] ?? null;

export class PadTracker {
  private pointers = new Map<number, PadPointer>();
  private pressed: PadPointer[] = [];
  /** 눌린 글쇠 자리 → 뜻. 같은 뜻의 두 글쇠 중 하나만 떼도 풀리지 않게 자리로 센다 */
  private codes = new Map<string, PadKey>();
  private keyPressed: PadKey[] = [];
  private cursor: { x: number; y: number } | null = null;

  /** 마우스가 있는 곳 */
  hover(x: number, y: number): void {
    this.cursor = { x, y };
  }

  pointerDown(id: number, x: number, y: number, mouse = false): void {
    const p = { id, x, y, startX: x, startY: y, ...(mouse && { mouse }) };
    this.pointers.set(id, p);
    this.pressed.push(p);
  }

  pointerMove(id: number, x: number, y: number): void {
    const p = this.pointers.get(id);
    if (p) this.pointers.set(id, { ...p, x, y });
  }

  pointerUp(id: number): void {
    this.pointers.delete(id);
  }

  keyDown(code: string): void {
    const key = mapPadKey(code);
    if (!key || this.codes.has(code)) return;
    this.codes.set(code, key);
    this.keyPressed.push(key);
  }

  keyUp(code: string): void {
    this.codes.delete(code);
  }

  reset(): void {
    this.pointers.clear();
    this.codes.clear();
    this.pressed = [];
    this.keyPressed = [];
  }

  /** 지금 상태를 꺼내고 '새로 눌린 것'을 비운다 */
  read(): PadFrame {
    const frame: PadFrame = {
      pointers: [...this.pointers.values()],
      pressed: this.pressed,
      keys: new Set(this.codes.values()),
      keyPressed: this.keyPressed,
      ...(this.cursor && { cursor: this.cursor }),
    };
    this.pressed = [];
    this.keyPressed = [];
    return frame;
  }
}
