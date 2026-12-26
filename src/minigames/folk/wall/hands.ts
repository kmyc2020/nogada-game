/** 곶감 서리의 장면들이 함께 쓰는 것: 말풍선 하나, 안내 글 하나, 고르는 단추 */
import type { Ctx } from '../../../gfx/figure';
import { drawBubble } from '../../../world/art';
import { textAt } from '../../duel/draw';
import type { InputFrame, StageView } from '../../engine/types';
import type { Kit } from '../../first/kit';
import type { Point } from './chase';

const TIP_MS = 2600;

/** 한 번에 한 줄만 떠 있다. 새 말이 앞의 말을 지운다 */
export function createVoice(kit: Kit) {
  let line: { key: string; who: string; until: number } | null = null;
  let tip: { key: string; at: number } | null = null;
  const told = new Set<string>();
  return {
    say(who: string, key: string, ms = 1700) {
      line = { key, who, until: kit.now() + ms };
    },
    hush: () => (line = null),
    /** 지금 말하는 사람과 글 */
    now: () => (line && kit.now() < line.until ? line : null),
    /** 같은 안내는 한 판에 한 번 */
    guide(key: string) {
      if (told.has(key)) return;
      told.add(key);
      tip = { key, at: kit.now() };
    },
    draw(g: Ctx, view: StageView, mouths: Record<string, Point | null>) {
      const said = line && kit.now() < line.until ? line : null;
      const at = said && mouths[said.who];
      if (said && at)
        drawBubble(g, kit.label(said.key), Math.max(20, Math.min(view.width - 20, at.x)), at.y, {
          x: 0,
          y: 0,
          w: view.width,
          h: view.height,
        });
      if (!tip) return;
      const t = kit.now() - tip.at;
      if (t > TIP_MS) return;
      g.globalAlpha = Math.min(1, t / 150, (TIP_MS - t) / 250);
      textAt(g, kit.label(tip.key), view.width / 2, 128, 17, '#3b2a1e');
      g.globalAlpha = 1;
    },
  };
}
export type Voice = ReturnType<typeof createVoice>;

export const PICKS = [
  { x: 180, y: 536, w: 300, h: 52 },
  { x: 180, y: 598, w: 300, h: 52 },
] as const;
/** 누른 것, 또는 글쇠로 고른 것. cursor는 부르는 쪽이 들고 있는다 */
export function readPick(input: InputFrame, cursor: { at: 0 | 1 | null }, n: 1 | 2): 0 | 1 | null {
  for (const p of input.pad?.pressed ?? [])
    for (let i = 0; i < n; i++) {
      const b = PICKS[i]!;
      if (Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2) return i as 0 | 1;
    }
  for (const k of input.pad?.keyPressed ?? []) {
    if (k === 'up') cursor.at = 0;
    if (k === 'down' && n > 1) cursor.at = 1;
    if (k === 'm1') return 0;
    if (k === 'm2' && n > 1) return 1;
    if ((k === 'attack' || k === 'item') && cursor.at !== null) return cursor.at;
    cursor.at ??= 0;
  }
  return null;
}
export function drawPicks(g: Ctx, texts: readonly string[], cursor: 0 | 1 | null): void {
  for (const [i, str] of texts.entries()) {
    const b = PICKS[i]!;
    g.fillStyle = '#fff6e0';
    g.strokeStyle = cursor === i ? '#e8590c' : '#8d6b45';
    g.lineWidth = cursor === i ? 4 : 2;
    g.beginPath();
    g.roundRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 12);
    g.fill();
    g.stroke();
    textAt(g, str, b.x, b.y + 1, 17, '#3b2a1e', false);
  }
}
