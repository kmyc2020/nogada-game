/**
 * 시작할 때 판을 멈추고 먼저 펼치는 설명(BUILD §3 '시작할 때 설명').
 * 장면은 `ctx.teach?.('이름', 누를 곳)`만 부른다. 글은 labels의 `how.이름`(PC는 `how.이름.pc`)이고
 * 빈 줄(`\n\n`)마다 한 장이라 넘겨 본다. `how.start`는 판이 열리자마자 저절로 펴진다.
 * `how.quiet`가 있으면 펴지 않고 적어만 둔다. 적어 둔 것은 '잠시 멈춤'에서 다시 본다
 */
import { isCalm } from '../../gfx/comfort';
import { box, write, type Ctx } from '../fair/frame';
import { drawPoint, drawTeach } from '../fair/teach';
import type { StageView } from './types';

/** 싸우며 마구 누르던 손이 설명을 넘기지 않게. 둘째 장부터는 짧게 */
export const LESSON_WAIT = 700;
const PAGE_WAIT = 200;
export interface TeachSpot {
  x: number;
  y: number;
  /** 밝게 두를 동그라미 */
  r?: number;
}
export interface Lesson {
  key: string;
  pages: readonly string[];
  page: number;
  /** 첫 장에서만 가리킨다 */
  at: TeachSpot | null;
  since: number;
  wait: number;
}
interface Spot {
  x: number;
  y: number;
}

const OK = { w: 172, h: 50 };
const BACK = { w: 96, h: 50 };
const SKIP = { w: 112, h: 44 };
const inside = (p: Spot, b: Spot, size: { w: number; h: number }) =>
  p.x >= b.x && p.x <= b.x + size.w && p.y >= b.y && p.y <= b.y + size.h;

/** 이 기기에서 이미 편 설명. 화면 쪽이 넘겨준다 */
export interface Taught {
  has(key: string): boolean;
  add(key: string): void;
}

export class Lessons {
  open: Lesson | null = null;
  touch = false;
  private readonly told = new Set<string>();
  private readonly queue: Lesson[] = [];
  /** 다시 볼 것: 마지막으로 나온 여러 장짜리. 없으면 마지막 한 장 */
  private book: string | null = null;
  /** 지난번에 그린 '이전' 자리 */
  private backAt: Spot | null = null;

  constructor(
    private readonly labels: Readonly<Record<string, string>>,
    private readonly taught: Taught | null = null,
  ) {}

  private pages(key: string): readonly string[] {
    const text = (!this.touch && this.labels[`how.${key}.pc`]) || this.labels[`how.${key}`];
    return text ? text.split('\n\n') : [];
  }
  /** 새로 펼쳤으면 true */
  teach(key: string, now: number, at?: TeachSpot): boolean {
    if (this.told.has(key)) return false;
    const pages = this.pages(key);
    if (pages.length === 0) return false;
    this.told.add(key);
    if (pages.length > 1 || !this.book || this.pages(this.book).length < 2) this.book = key;
    if (this.labels['how.quiet'] || this.taught?.has(key)) return false;
    const next: Lesson = { key, pages, page: 0, at: at ?? null, since: now, wait: LESSON_WAIT };
    if (this.open) this.queue.push(next);
    else this.open = next;
    return true;
  }
  get canReview() {
    return this.book !== null;
  }
  review(now: number): boolean {
    if (!this.book || this.open) return false;
    const key = this.book;
    this.open = { key, pages: this.pages(key), page: 0, at: null, since: now, wait: PAGE_WAIT };
    return true;
  }
  private readable(now: number) {
    return this.open !== null && now - this.open.since >= this.open.wait;
  }
  private turn(by: number, now: number) {
    const { open } = this;
    if (!open) return;
    open.page += by;
    open.since = now;
    open.wait = PAGE_WAIT;
  }
  private close(now: number) {
    if (this.open) this.taught?.add(this.open.key);
    this.open = this.queue.shift() ?? null;
    if (this.open) this.open.since = now;
  }
  /** 다음 장으로. 마지막 장이면 덮는다. 넘겼으면 true */
  next(now: number): boolean {
    if (!this.open || !this.readable(now)) return false;
    if (this.open.page + 1 < this.open.pages.length) this.turn(1, now);
    else this.close(now);
    return true;
  }
  back(now: number): boolean {
    if (!this.open || this.open.page === 0 || !this.readable(now)) return false;
    this.turn(-1, now);
    return true;
  }
  /** 아무 데나 누르면 다음 장. '이전'과 '건너뛰기'만 따로 */
  press(p: Spot, view: StageView, now: number): boolean {
    if (!this.open || !this.readable(now)) return false;
    if (this.open.pages.length > 1 && inside(p, skipAt(view), SKIP)) {
      this.close(now);
      return true;
    }
    if (this.open.page > 0 && this.backAt && inside(p, this.backAt, BACK)) return this.back(now);
    return this.next(now);
  }
  draw(g: Ctx, view: StageView, now: number) {
    const { open } = this;
    if (!open) return;
    const { width: w, height: h } = view;
    const at = open.page === 0 ? open.at : null;
    const many = open.pages.length > 1;
    const last = open.page === open.pages.length - 1;
    g.save();
    g.beginPath();
    g.rect(0, 0, w, h);
    if (at) g.arc(at.x, at.y, at.r ?? 34, 0, Math.PI * 2, true);
    g.fillStyle = many ? 'rgba(24,16,8,0.68)' : 'rgba(24,16,8,0.55)';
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
    const y = low ? at.y + r + 16 : many ? Math.max(62, h * 0.2) : 62;
    const tall = drawTeach(g, open.pages[open.page]!, {
      x: w / 2,
      y,
      w: Math.min(460, w - 20),
      gap: 8,
      step: many ? [open.page + 1, open.pages.length] : null,
    });
    const ready = this.readable(now);
    g.globalAlpha = ready || many ? 1 : 0.35;
    const lift = ready && !isCalm() ? Math.sin(now / 300) * 1.5 : 0;
    const back = open.page > 0;
    // '다음'은 늘 한자리에. 잇달아 눌러도 '이전'이 안 눌리게 첫 장에서도 자리를 비워 둔다
    const side = many ? BACK.w + 10 : 0;
    const wide = OK.w + side;
    const top = y + tall + 18;
    const x = w / 2 - wide / 2 + side;
    box(g, x, top + lift, OK.w, OK.h, '#4fae5a', '#2f7a3a', 14);
    const go = this.labels[last ? 'how.ok' : 'how.next'] ?? '';
    write(g, go, x + OK.w / 2, top + lift + OK.h / 2, 19, '#ffffff');
    this.backAt = back ? { x: w / 2 - wide / 2, y: top } : null;
    if (this.backAt) {
      box(g, this.backAt.x, top, BACK.w, BACK.h, '#fff6e0', '#8a6a4a', 14);
      const to = this.labels['how.back'] ?? '';
      write(g, to, this.backAt.x + BACK.w / 2, top + BACK.h / 2, 17, '#3b2a1e');
    }
    if (many) {
      box(g, 8, 8, 78, SKIP.h, 'rgba(59,42,30,0.92)', '#ffe066', 12);
      const page = `${open.page + 1} / ${open.pages.length}`;
      write(g, page, 47, 8 + SKIP.h / 2, 18, '#ffe066');
      const o = skipAt(view);
      box(g, o.x, o.y, SKIP.w, SKIP.h, 'rgba(255,246,224,0.92)', '#8a6a4a', 12);
      const skip = this.labels['how.skip'] ?? '';
      write(g, skip, o.x + SKIP.w / 2, o.y + SKIP.h / 2, 15, '#3b2a1e');
    }
    g.restore();
  }
}
const skipAt = (view: StageView) => ({ x: view.width - SKIP.w - 8, y: 8 });
