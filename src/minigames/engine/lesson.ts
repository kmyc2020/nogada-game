/**
 * 처음 하는 것 앞에서 판을 멈추고 까는 설명 한 장(BUILD §3 '배우는 판').
 * 장면은 `ctx.teach?.('이름', 누를 곳)`만 부른다. 글은 labels의 `how.이름`(PC는 `how.이름.pc`)이고,
 * 글이 없으면 아무 일도 없다. 그래서 이미 배운 사람에게는 부르는 쪽이 `how.` 글만 빼고 넘기면 된다
 */
import { isCalm } from '../../gfx/comfort';
import { box, write, type Ctx } from '../fair/frame';
import { drawPoint, drawTeach } from '../fair/teach';
import type { StageView } from './types';

/** 싸우며 마구 누르던 손이 설명을 넘기지 않게 */
export const LESSON_WAIT = 700;
export interface TeachSpot {
  x: number;
  y: number;
  /** 밝게 두를 동그라미 */
  r?: number;
}
export interface Lesson {
  key: string;
  text: string;
  at: TeachSpot | null;
  since: number;
}

const OK = { w: 172, h: 50 };
const OFF = { w: 112, h: 44 };

export class Lessons {
  open: Lesson | null = null;
  touch = false;
  private readonly told = new Set<string>();
  private readonly queue: Lesson[] = [];
  private off = false;

  constructor(private readonly labels: Readonly<Record<string, string>>) {}

  /** 새로 펼쳤으면 true */
  teach(key: string, now: number, at?: TeachSpot): boolean {
    if (this.off || this.told.has(key)) return false;
    const text = (!this.touch && this.labels[`how.${key}.pc`]) || this.labels[`how.${key}`];
    if (!text) return false;
    this.told.add(key);
    const next: Lesson = { key, text, at: at ?? null, since: now };
    if (this.open) this.queue.push(next);
    else this.open = next;
    return true;
  }
  private readable(now: number) {
    return this.open !== null && now - this.open.since >= LESSON_WAIT;
  }
  /** 넘겼으면 true */
  next(now: number): boolean {
    if (!this.readable(now)) return false;
    this.open = this.queue.shift() ?? null;
    if (this.open) this.open.since = now;
    return true;
  }
  /** 아무 데나 누르면 넘어가고, '설명 끄기'를 누르면 이 판에서는 더 안 나온다 */
  press(p: { x: number; y: number }, view: StageView, now: number): boolean {
    if (!this.readable(now)) return false;
    const b = offAt(view);
    if (p.x >= b.x && p.x <= b.x + OFF.w && p.y >= b.y && p.y <= b.y + OFF.h) {
      this.off = true;
      this.queue.length = 0;
    }
    return this.next(now);
  }
  draw(g: Ctx, view: StageView, now: number) {
    const { open } = this;
    if (!open) return;
    const { width: w, height: h } = view;
    const { at } = open;
    g.save();
    g.beginPath();
    g.rect(0, 0, w, h);
    if (at) g.arc(at.x, at.y, at.r ?? 34, 0, Math.PI * 2, true);
    g.fillStyle = 'rgba(24,16,8,0.55)';
    g.fill('evenodd');
    if (at) {
      g.beginPath();
      g.arc(at.x, at.y, (at.r ?? 34) + 2, 0, Math.PI * 2);
      g.strokeStyle = '#ffd43b';
      g.lineWidth = 4;
      g.stroke();
      drawPoint(g, at.x, at.y - (at.r ?? 34), now);
    }
    // 가리키는 곳을 덮지 않게 반대쪽에
    const r = at?.r ?? 34;
    const low = at !== null && h - at.y > at.y - 40;
    const y = low ? at.y + r + 16 : 62;
    const tall = drawTeach(g, open.text, { x: w / 2, y, w: Math.min(460, w - 20), gap: 8 });
    const ready = this.readable(now);
    g.globalAlpha = ready ? 1 : 0.35;
    const lift = ready && !isCalm() ? Math.sin(now / 300) * 1.5 : 0;
    const [x, top] = [w / 2 - OK.w / 2, y + tall + 14 + lift];
    box(g, x, top, OK.w, OK.h, '#4fae5a', '#2f7a3a', 14);
    write(g, this.labels['how.ok'] ?? '', w / 2, top + OK.h / 2, 19, '#ffffff');
    const o = offAt(view);
    box(g, o.x, o.y, OFF.w, OFF.h, 'rgba(255,246,224,0.92)', '#8a6a4a', 12);
    write(g, this.labels['how.off'] ?? '', o.x + OFF.w / 2, o.y + OFF.h / 2, 15, '#3b2a1e');
    g.restore();
  }
}
/** 가리키는 곳과 종이를 안 가리는 오른쪽 위 */
const offAt = (view: StageView) => ({ x: view.width - OFF.w - 8, y: 8 });
