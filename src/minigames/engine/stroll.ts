/** 걸어 다니는 장면의 손(M9-60d): 스틱·방향키로 걷고, 땅이나 사람을 누르고, 오른쪽 단추나 스페이스로 말을 건다 */
import { Stick, STICK_R } from '../../gfx/stick';
import type { PadFrame } from './types';

interface Point {
  x: number;
  y: number;
}
/** 이만큼 끌면 누른 것이 아니라 스틱이다 */
const DRAG = 14;

export interface StrollHands {
  touch: boolean;
  /** 말 걸기 단추. 말 걸 것이 없으면 null */
  button(): { x: number; y: number; r: number } | null;
  act(): void;
  tap(p: Point): void;
}

export class Stroll {
  /** 스틱 바탕의 자리. 그릴 때마다 화면에 맞춘다 */
  home: Point = { x: 74, y: 562 };
  private readonly stick = new Stick();
  private stickId: number | null = null;
  private downs = new Map<number, Point>();
  constructor(private readonly on: StrollHands) {}

  /** 쪽지나 판이 떠 있는 동안 */
  rest(): void {
    this.letGo();
    this.downs.clear();
  }
  private letGo(): void {
    this.stickId = null;
    this.stick.release();
  }

  /** 스틱이나 방향키가 가리키는 쪽(길이 0~1) */
  read(pad: PadFrame): Point {
    const { on, stick, home } = this;
    for (const p of pad.pressed) {
      const btn = on.button();
      if (btn && Math.hypot(p.x - btn.x, p.y - btn.y) < btn.r + 6) {
        on.act();
        return { x: 0, y: 0 };
      }
      if (
        on.touch &&
        this.stickId === null &&
        Math.hypot(p.x - home.x, p.y - home.y) < STICK_R + 8
      ) {
        this.stickId = p.id;
        stick.press(p.x, p.y, home);
      } else this.downs.set(p.id, { x: p.x, y: p.y });
    }
    const alive = new Set(pad.pointers.map((p) => p.id));
    for (const p of pad.pointers) {
      if (p.id === this.stickId) stick.move(p.x, p.y);
      else if (
        this.stickId === null &&
        this.downs.has(p.id) &&
        Math.hypot(p.x - p.startX, p.y - p.startY) > DRAG
      ) {
        this.downs.delete(p.id);
        this.stickId = p.id;
        stick.press(p.startX, p.startY);
        stick.move(p.x, p.y);
      }
    }
    if (this.stickId !== null && !alive.has(this.stickId)) this.letGo();
    const rest = new Map<number, Point>();
    for (const [id, p] of this.downs)
      if (alive.has(id)) rest.set(id, p);
      else on.tap(p);
    this.downs = rest;
    if (pad.keyPressed.includes('attack') && on.button()) on.act();
    const key = pad.keys;
    const x = Number(key.has('right')) - Number(key.has('left'));
    const y = Number(key.has('down')) - Number(key.has('up'));
    const n = Math.hypot(x, y) || 1;
    return x || y ? { x: x / n, y: y / n } : stick.vector();
  }

  draw(g: CanvasRenderingContext2D): void {
    if (this.on.touch || this.stick.active) this.stick.draw(g, this.home);
  }
}
