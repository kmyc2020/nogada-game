/**
 * 마을이 알아보기 (M9-05 ②): 전설 이상의 펫과 걸으면 주민이 놀라 돌아보고, 아이들이 졸졸 따라온다.
 * 그런 펫이 있을 때만 뒤에서 받는다. 보기만 하는 것이라 규칙과 저장은 모른다.
 */
import type { Look } from '../data';
import { lateText } from '../ui/lateText';
import { drawFigure, shadow, type Ctx } from '../gfx/figure';
import { drawBubble, emoji, type Rect } from './art';

interface Point {
  x: number;
  y: number;
}
interface Onlooker extends Point {
  lookX: number;
}
interface Kid extends Point {
  look: Look;
  lookX: number;
  moving: boolean;
  from: number;
}
interface Star {
  name: string;
  /** 초전설이면 더 놀란다 */
  mythic: boolean;
}

const t = lateText.awe;
/** 이만큼 가까우면 알아본다 */
const SEE = 105;
const GAZE_MS = 2300;
/** 한 번 놀란 사람은 한동안 덤덤하다 */
const CALM_MS = 40_000;
const SHY_MS = 9000;
const KID_LOOKS: Look[] = [
  { shirt: '#f2a65a', hat: 'none' },
  { shirt: '#6fb7c9', hat: 'none' },
  { shirt: '#d9798f', hat: 'straw' },
];

export function createAwe() {
  const seen = new Map<Onlooker, number>();
  let kids: Kid[] = [];
  let trail: Point[] = [];
  let words: { who: Point; text: string; until: number; up: number } | null = null;
  let said = 0;
  let quietUntil = 0;

  const say = (who: Point, list: readonly string[] | string, now: number, up: number) => {
    const text = typeof list === 'string' ? list : list[said % list.length]!;
    said += 1;
    words = { who, text, until: now + 2600, up };
    quietUntil = now + SHY_MS;
  };

  /** 지금 넋을 놓고 보는 중인지 */
  const gazing = (w: Onlooker, now: number) => now - (seen.get(w) ?? -Infinity) < GAZE_MS;

  return {
    gazing,
    /** 놀라 뛰는 높이 */
    hop(w: Onlooker, now: number): number {
      const k = (now - (seen.get(w) ?? -Infinity)) / 420;
      return k < 1 ? Math.sin(k * Math.PI) * 11 : 0;
    },
    /** outdoors가 아니면(밤·궂은 날·구름섬) 아이들은 집에 있다 */
    update(
      me: Point,
      crowd: readonly Onlooker[],
      star: Star,
      outdoors: boolean,
      dt: number,
      now: number,
    ) {
      if (words && words.until <= now) words = null;
      for (const w of crowd) {
        if (Math.hypot(w.x - me.x, w.y - me.y) > SEE) continue;
        if (now - (seen.get(w) ?? -Infinity) > CALM_MS) {
          seen.set(w, now);
          if (!words) say(w, said % 3 === 0 ? t.star(star.name) : t.wow, now, 30);
        }
        if (gazing(w, now)) w.lookX = Math.sign(me.x - w.x) * 0.9;
      }

      const last = trail.at(-1);
      const jump = last ? Math.hypot(last.x - me.x, last.y - me.y) : 0;
      if (jump > 120) {
        // 다른 곳으로 옮겨 왔다
        trail = [];
        kids = [];
      }
      if (!last || jump > 5) trail.push({ x: me.x, y: me.y });
      if (trail.length > 60) trail.shift();
      const many = outdoors ? (star.mythic ? 3 : 2) : 0;
      if (kids.length > many) kids.length = many;
      // 조금 걸으면 하나씩 달려 나온다
      if (kids.length < many && trail.length >= 24 + kids.length * 8) {
        const at = trail[0]!;
        kids.push({
          ...at,
          look: KID_LOOKS[kids.length]!,
          lookX: 0,
          moving: false,
          from: now,
        });
      }
      kids.forEach((k, i) => {
        const to = trail[Math.max(0, trail.length - 15 - i * 5)]!;
        // 나란히 서지 않게 좌우로 조금 벌린다
        const x = to.x + (i % 2 ? 11 : -11);
        const d = Math.hypot(x - k.x, to.y - k.y);
        k.moving = d > 3;
        if (k.moving) {
          const step = Math.min(d, Math.max(70, d * 3.4) * dt);
          k.x += ((x - k.x) / d) * step;
          k.y += ((to.y - k.y) / d) * step;
        }
        k.lookX = Math.sign(me.x - k.x) * 0.9;
      });
      if (!words && kids.length > 0 && now > quietUntil)
        say(kids[said % kids.length]!, t.kids, now, 22);
    },
    items(g: Ctx, now: number): { y: number; draw(): void }[] {
      return kids.map((k, i) => ({
        y: k.y + 9,
        draw() {
          const joy = k.moving
            ? Math.abs(Math.sin(now / 95 + i)) * 4
            : Math.max(0, Math.sin(now / 260 + i * 2)) * 5;
          const size = 0.68 * Math.min(1, (now - k.from) / 300);
          shadow(g, k.x, k.y + 11, 7);
          g.save();
          g.translate(k.x, k.y + 3 - joy);
          g.scale(size, size);
          drawFigure(g, k.look, { look: k.lookX, step: k.moving ? Math.sin(now / 70 + i) : 0 });
          g.restore();
        },
      }));
    },
    /** 머리 위의 놀란 표시와 말 */
    drawWords(g: Ctx, crowd: readonly Onlooker[], quiet: boolean, rect: Rect, now: number) {
      for (const w of crowd)
        if (gazing(w, now) && words?.who !== w)
          emoji(g, '❗', w.x, w.y - 32 - this.hop(w, now), 13);
      if (words && !quiet) drawBubble(g, words.text, words.who.x, words.who.y - words.up, rect);
    },
  };
}
export type Awe = ReturnType<typeof createAwe>;
