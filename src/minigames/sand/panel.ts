/** 모래 고장에서 뜨는 쪽지: 말과 고를 것. 손가락으로 누르거나 위아래 키로 골라 스페이스로 누른다 */
import type { PadFrame, StageView } from '../engine/types';
import { box, write, type Ctx } from '../fair/frame';

export interface Choice {
  label: string;
  /** 오른쪽에 적는 값이나 까닭 */
  side?: string;
  off?: boolean;
  do(): void;
}
export interface PanelDef {
  who: string;
  say: string;
  choices: Choice[];
}

/** 판 하나(달리기·붓질·별) */
export interface Board {
  update(dt: number, pad: PadFrame, now: number): void;
  render(g: Ctx, view: StageView, now: number): void;
  inspect(): Record<string, unknown>;
}

/** 낱말 단위로 줄을 바꾼다 */
export function wrap(g: Ctx, s: string, max: number): string[] {
  const rows: string[] = [];
  for (const word of s.split(' ')) {
    const last = rows.at(-1);
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= max)
      rows[rows.length - 1] = `${last} ${word}`;
    else rows.push(word);
  }
  return rows;
}

const BTN = 46;

export class Panel {
  private at = 0;
  private born = 0;
  private spots: { x: number; y: number; w: number; h: number }[] = [];
  private frame = { x: 0, y: 0, w: 0, h: 0 };
  constructor(
    readonly def: PanelDef,
    private readonly shut: () => void,
    now: number,
  ) {
    this.born = now;
    this.at = Math.max(
      0,
      def.choices.findIndex((c) => !c.off),
    );
  }

  private press(i: number): void {
    const c = this.def.choices[i];
    if (c && !c.off) c.do();
  }

  update(pad: PadFrame, now: number): void {
    // 걷다가 누른 것이 새 쪽지까지 누르지 않게
    if (now - this.born < 180) return;
    const { choices } = this.def;
    for (const k of pad.keyPressed) {
      if (k === 'attack' || k === 'item') return this.press(this.at);
      const way = k === 'down' ? 1 : k === 'up' ? -1 : 0;
      if (way) this.at = (this.at + way + choices.length) % choices.length;
    }
    const p = pad.pressed[0];
    if (!p) return;
    const hit = this.spots.findIndex(
      (s) => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h,
    );
    if (hit >= 0) return this.press(hit);
    const f = this.frame;
    if (p.x < f.x || p.x > f.x + f.w || p.y < f.y) this.shut();
  }

  render(g: Ctx, { width, height }: StageView): void {
    const w = Math.min(380, width - 16);
    const x = (width - w) / 2;
    const { who, say, choices } = this.def;
    g.font = '15px system-ui, sans-serif';
    const rows = wrap(g, say, w - 32);
    const h = 44 + rows.length * 21 + choices.length * (BTN + 6) + 10;
    const y = height - h - 10;
    this.frame = { x, y, w, h };
    box(g, x, y, w, h, 'rgba(255,249,234,0.98)', '#a86b3c', 14);
    write(g, who, x + 16, y + 21, 14, '#a3562a', 'left');
    rows.forEach((r, i) => write(g, r, x + 16, y + 46 + i * 21, 15, '#33261a', 'left', false));
    this.spots = choices.map((c, i) => {
      const s = {
        x: x + 10,
        y: y + 44 + rows.length * 21 + i * (BTN + 6),
        w: w - 20,
        h: BTN,
      };
      box(
        g,
        s.x,
        s.y,
        s.w,
        s.h,
        c.off ? '#e6dcc8' : i === 0 ? '#c9603a' : '#fff',
        i === this.at ? '#5b3a22' : c.off ? '#cdbfa5' : '#c99a6a',
        10,
      );
      const ink = c.off ? '#8a7d68' : i === 0 ? '#fff' : '#33261a';
      if (c.side) {
        write(g, c.label, s.x + 14, s.y + BTN / 2 + 1, 15, ink, 'left', true, s.w - 110);
        write(g, c.side, s.x + s.w - 14, s.y + BTN / 2 + 1, 14, ink, 'right', true, 92);
      } else write(g, c.label, s.x + s.w / 2, s.y + BTN / 2 + 1, 15, ink);
      return s;
    });
  }

  /** 시험이 누를 자리 */
  inspect(): { label: string; x: number; y: number; off: boolean }[] {
    return this.def.choices.map((c, i) => {
      const s = this.spots[i];
      return { label: c.label, x: s ? s.x + s.w / 2 : 0, y: s ? s.y + s.h / 2 : 0, off: !!c.off };
    });
  }
}

/** 위쪽 한 줄 안내 */
export function banner(g: Ctx, w: number, s: string, y = 8): void {
  g.font = 'bold 15px system-ui, sans-serif';
  const rows = wrap(g, s, Math.min(400, w - 24) - 24);
  const wide = Math.max(...rows.map((r) => g.measureText(r).width)) + 28;
  const h = rows.length * 20 + 14;
  box(g, (w - wide) / 2, y, wide, h, 'rgba(255,249,234,0.95)', '#a86b3c', 12);
  rows.forEach((r, i) => write(g, r, w / 2, y + 17.5 + i * 20, 15, '#33261a'));
}
