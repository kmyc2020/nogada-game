/** 네 장면이 함께 쓰는 것: 입력, 멈칫, 말, 화면 (M9-113) */
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import type { ButtonId, ButtonLook } from '../duel/controls';
import { Controls } from '../duel/controls';
import type { InputFrame, SceneContext, StageView } from '../engine/types';
import { createFx } from '../horde/fx';
import type { Hook, RodInput } from './hook';

export interface Cam {
  x: number;
  y: number;
  z: number;
}
/** 한 장면. done이면 다음으로 넘어간다 */
export interface Part {
  step(input: RodInput, dt: number): void;
  /** 화면 좌표로 옮겨진 뒤의 땅 위 그림 */
  draw(g: Ctx, box: Box): void;
  /** 화면에 붙는 것 */
  over?(g: Ctx, view: StageView): void;
  aim(view: StageView): Cam;
  readonly me: Point;
  readonly hook: Hook;
  readonly done: boolean;
  readonly buttons: readonly ButtonId[];
  readonly calmStick?: boolean;
  /** 말하는 이의 머리 위 */
  mouth(who: string): Point | null;
  peek(): Record<string, unknown>;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Kit = ReturnType<typeof createKit>;

/** 단추에서 이만큼 끌면 그쪽으로 겨눈다 */
const DRAG = 14;

export function createKit<R>(ctx: SceneContext<R>) {
  const calm = isCalm();
  const controls = new Controls();
  Object.assign(controls, { roaming: true, strides: true, strip: false });
  const fx = createFx();
  const label = (key: string) => ctx.labels[key] ?? key;
  let shake = { at: -1e9, k: 0 };
  let says: { who: string; text: string; until: number }[] = [];
  const told = new Set<string>();
  const kit = {
    calm,
    controls,
    fx,
    label,
    now: 0,
    stopUntil: 0,
    /** 옆으로 밀라는 화살을 보인 수 */
    arrows: 0,
    /** 소굴에서 얻은 목도리 */
    scarf: false,
    /** 지금 화면이 보는 곳. 마우스가 가리키는 땅을 잴 때 쓴다 */
    cam: { x: 0, y: 0, z: 0 } as Cam,
    view: { width: 360, height: 640 } as StageView,
    stop: (ms: number) => (kit.stopUntil = Math.max(kit.stopUntil, kit.now + ms)),
    jolt: (k: number) => (shake = { at: kit.now, k }),
    shaken: () => (calm ? 0 : shake.k * Math.max(0, 1 - (kit.now - shake.at) / 240)),
    speak(who: string, key: string, ms = 1800) {
      says = says.filter((o) => o.who !== who);
      says.push({ who, text: label(key), until: kit.now + ms });
    },
    hush: () => (says = []),
    /** 판을 멈추고 까는 설명 한 장. 글이 없으면 지나간다 */
    teach(key: string, at?: { x: number; y: number; r?: number }) {
      if (told.has(key)) return;
      told.add(key);
      ctx.teach?.(key, at);
    },
    bubbles(g: Ctx, box: Box, mouth: Part['mouth']) {
      says = says.filter((o) => kit.now < o.until);
      const shown: { text: string; x: number; y: number }[] = [];
      // 나중 말부터. 겹쳐서 글을 가릴 먼저 한 말은 잠깐 숨긴다
      for (const o of [...says].reverse()) {
        const at = mouth(o.who);
        if (!at || at.x < box.x - 90 || at.x > box.x + box.w + 90) continue;
        const x = Math.min(box.x + box.w - 20, Math.max(box.x + 20, at.x));
        const y = Math.min(box.y + box.h - 20, Math.max(box.y + 60, at.y));
        if (shown.some((q) => Math.abs(q.x - x) < 190 && Math.abs(q.y - y) < 48)) continue;
        shown.push({ text: o.text, x, y });
      }
      for (const o of shown) drawBubble(g, o.text, o.x, o.y, box);
    },
    /** 화면의 점 → 땅의 점 */
    land(p: Point): Point {
      const { cam, view } = kit;
      return {
        x: cam.x + (p.x - view.width / 2) / (cam.z || 1),
        y: cam.y + (p.y - view.height / 2) / (cam.z || 1),
      };
    },
    read(input: InputFrame, part: Part): RodInput {
      controls.only = part.buttons;
      controls.stickless = part.calmStick ?? false;
      controls.read(input, { bomb: false, pet: false, aim: true }, kit.now);
      const c = controls.take();
      const { pad } = input;
      const spot = controls.spot('throw');
      const finger = pad?.pointers.find(
        (p) => Math.hypot(p.startX - spot.x, p.startY - spot.y) < spot.r + 8,
      );
      let point: number | null = null;
      if (controls.cursor && !finger) {
        const at = kit.land(controls.cursor);
        point = Math.atan2(at.y - part.me.y, at.x - part.me.x);
      }
      if (finger && !finger.mouse) {
        const [dx, dy] = [finger.x - finger.startX, finger.y - finger.startY];
        if (Math.hypot(dx, dy) > DRAG) point = Math.atan2(dy, dx);
      }
      return {
        x: c.moveX,
        y: c.moveY,
        run: controls.running,
        dash: c.dash,
        attack: c.attackPressed,
        hook: c.throw,
        held: !!finger || (pad?.keys.has('throw') ?? false),
        point,
      };
    },
    /** 땅을 그릴 자리로 옮기고 그린다 */
    world(g: Ctx, cam: Cam, draw: (box: Box) => void) {
      const { view } = kit;
      const box = {
        x: cam.x - view.width / 2 / cam.z,
        y: cam.y - view.height / 2 / cam.z,
        w: view.width / cam.z,
        h: view.height / cam.z,
      };
      const q = kit.shaken();
      g.save();
      g.scale(cam.z, cam.z);
      g.translate(-box.x + Math.sin(kit.now * 0.9) * q, -box.y + Math.cos(kit.now * 1.1) * q);
      draw(box);
      g.restore();
    },
    looks(part: Part): Partial<Record<ButtonId, ButtonLook>> {
      const { hook } = part;
      const all: Partial<Record<ButtonId, ButtonLook>> = {
        attack: { on: true, title: label('bat') },
        dash: { on: true, title: label('roll') },
        throw: {
          on: !hook.line,
          title: label('hook'),
          color: '#3f8f86',
          beat: hook.casts === 0 && !calm ? 1 + 0.12 * beat(kit.now % 1200) : 1,
        },
        run: { on: controls.running, title: label('run') },
      };
      return Object.fromEntries(part.buttons.map((id) => [id, all[id]!]));
    },
  };
  return kit;
}
/** 1.2초에 한 번 두근 */
const beat = (t: number) => (t < 260 ? Math.sin((t / 260) * Math.PI) : 0);
/** a를 b쪽으로 조금 */
export const ease = (a: number, b: number, k: number) => a + (b - a) * k;
export const clampTo = (v: number, half: number, all: number) =>
  half * 2 > all ? all / 2 : Math.min(all - half, Math.max(half, v));
