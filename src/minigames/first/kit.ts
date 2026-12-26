/** 첫 5분의 네 차례가 함께 쓰는 것: 조작, 글, 흔들림, 두근거리는 단추, 나중에 할 일 */
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { Controls } from '../duel/controls';
import type { InputFrame, StageView } from '../engine/types';

/** 새 단추가 튀어나오는 시간 */
const POP_MS = 300;

export interface Part {
  update(dtMs: number, input: InputFrame): void;
  render(g: Ctx, view: StageView): void;
  inspect(): Record<string, unknown>;
}

export function createKit(labels: Readonly<Record<string, string>>) {
  const calm = isCalm();
  const controls = new Controls();
  let now = 0;
  let jolt = { at: -1e9, by: 0 };
  let soon: { at: number; run(): void }[] = [];
  /** 단추가 처음 나타난 때 */
  const born = new Map<string, number>();
  return {
    calm,
    controls,
    labels,
    label: (key: string) => labels[key] ?? key,
    now: () => now,
    tick(at: number) {
      now = at;
      const due = soon.filter((e) => e.at <= now);
      soon = soon.filter((e) => e.at > now);
      for (const e of due) e.run();
    },
    later: (ms: number, run: () => void) => soon.push({ at: now + ms, run }),
    shake: (by: number) => (jolt = { at: now, by }),
    quake(g: Ctx) {
      const by = calm ? 0 : jolt.by * Math.max(0, 1 - (now - jolt.at) / 260);
      g.translate(Math.sin(now * 0.9) * by, Math.cos(now * 1.1) * by);
    },
    /** 막 나타난 단추는 튀어나와 두근거린다(크기의 배율) */
    beat(key: string): number {
      if (!born.has(key)) born.set(key, now);
      const t = now - born.get(key)!;
      if (t < POP_MS) {
        const k = t / POP_MS;
        return k < 0.6 ? (k / 0.6) * 1.2 : 1.2 - ((k - 0.6) / 0.4) * 0.2;
      }
      return calm ? 1 : 1 + 0.06 * (1 - Math.cos(((t - POP_MS) / 600) * Math.PI * 2));
    },
    /** 이번에 누르거나 글쇠를 친 것이 있나 */
    pressed: (input: InputFrame) =>
      (input.pad?.pressed.length ?? 0) +
        (input.pad?.keyPressed.filter((k) => ['attack', 'item'].includes(k)).length ?? 0) >
      0,
  };
}
export type Kit = ReturnType<typeof createKit>;
