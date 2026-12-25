/**
 * 철에만 열리는 길 (M9-50b, IDEAS 34가): 뗏목(raft)·언 강(ice)·낙엽 굴(leaf).
 * 길을 끝까지 가면 그 철의 풍경이 펼쳐지고 거닐다 돌아온다. 실패가 없고, 도중에 돌아서도 잃는 것이 없다.
 */
import { cue } from '../../audio/cue';
import { createRng } from '../../core/rng';
import type { WayDef } from '../../data/schema';
import { defineMinigame } from '../engine/host';
import type { Scene, SceneContext, StageView } from '../engine/types';
import { box, FONT, words, write, type Btn, type Ctx } from '../fair/frame';
import { WIDE, type Point, type Trail, type TrailTools } from './frame';
import { iceTrail } from './ice';
import { leafTrail } from './leaf';
import { raftTrail } from './raft';
import { makeView } from './view';

export interface WayPlan {
  id: WayDef['id'];
  /** 해마다 다른 길이 된다 */
  seed: string;
  /** 처음이면 풍경 앞에 놓인 집 장식 */
  gift: string | null;
}
export interface WayResult {
  /** 끝까지 갔다 */
  done: boolean;
}

const TRAILS: Record<WayDef['id'], (tools: TrailTools) => Trail> = {
  'way.raft': raftTrail,
  'way.ice': iceTrail,
  'way.leaf': leafTrail,
};
const BADGE = { 'way.raft': '🐸', 'way.ice': '🧤', 'way.leaf': '🌰' };
const HINT_MS = 8000;
const FADE_MS = 700;
const SHOUT_MS = 1500;

export function createWayScene(plan: WayPlan, ctx: SceneContext<WayResult>): Scene<WayResult> {
  const say = words(ctx.labels);
  let now = 0;
  let view: StageView = { width: 360, height: 640 };
  let shouts: (Point & { text: string; color: string; at: number })[] = [];
  let zoom = 1;
  const cam = { x: 0, y: 0, ready: false };
  let finished = false;
  const tools: TrailTools = {
    say,
    rng: createRng(plan.seed, plan.id),
    shout: (text, at, color = '#33261a') => shouts.push({ text, ...at, color, at: now }),
    toWorld: (p) => ({ x: p.x / zoom + cam.x, y: p.y / zoom + cam.y }),
  };
  const trail = TRAILS[plan.id](tools);
  /** 길 끝에 닿은 때. 어두워졌다가 풍경이 열린다 */
  let arrivedAt: number | null = null;
  let place: ReturnType<typeof makeView> | null = null;

  const end = () => {
    if (finished) return;
    finished = true;
    ctx.finish({ done: true });
  };
  const button = (): Btn => ({
    id: 'home',
    x: view.width / 2 - 110,
    y: view.height - 74,
    w: 220,
    h: 54,
    label: say('home'),
    press: end,
  });

  function look(dt: number) {
    zoom = Math.max(0.8, Math.min(1.6, view.width / 380, view.height / 520));
    const [w, h] = [view.width / zoom, view.height / zoom];
    let x: number;
    let y: number;
    if (place) {
      x = WIDE / 2 - w / 2;
      y = 290 - h * 0.5;
    } else {
      const me = trail.me();
      x = w >= WIDE ? (WIDE - w) / 2 : Math.max(-20, Math.min(WIDE + 20 - w, me.x - w / 2));
      y = me.y - h * trail.at;
    }
    const k = cam.ready ? 1 - Math.exp(-dt * 8) : 1;
    cam.x += (x - cam.x) * k;
    cam.y += (y - cam.y) * k;
    cam.ready = true;
  }

  return {
    update(dtMs, input, t) {
      now = t;
      const dt = dtMs / 1000;
      shouts = shouts.filter((s) => now - s.at < SHOUT_MS);
      if (place) {
        const b = button();
        const hit = input.pad?.pressed.find(
          (p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h,
        );
        const key = input.pad?.keyPressed.some((k) => k === 'attack' || k === 'item');
        if (now - arrivedAt! > FADE_MS * 2 && (hit || key)) return end();
        if (!input.pad?.pointers.some((p) => p.startY >= b.y)) place.update(dt, input, now);
      } else if (arrivedAt === null) {
        trail.update(dt, input, now);
        if (trail.done()) {
          arrivedAt = now;
          cue('won');
        }
      } else if (now - arrivedAt > FADE_MS) {
        place = makeView(plan.id, tools, { gift: plan.gift, found: trail.found() });
        shouts = [];
        cam.ready = false;
      }
      look(dt);
    },
    render(g, stage) {
      view = stage;
      look(0);
      const rect = { x: cam.x, y: cam.y, w: view.width / zoom, h: view.height / zoom };
      g.save();
      g.scale(zoom, zoom);
      g.translate(-cam.x, -cam.y);
      if (place) place.draw(g, rect);
      else trail.draw(g, rect, now);
      g.restore();
      if (!place) {
        const me = trail.me();
        trail.veil?.(g, view, { x: (me.x - cam.x) * zoom, y: (me.y - cam.y) * zoom }, zoom);
      }
      g.save();
      g.scale(zoom, zoom);
      g.translate(-cam.x, -cam.y);
      for (const s of shouts) {
        const k = (now - s.at) / SHOUT_MS;
        g.globalAlpha = Math.min(1, 2.4 - k * 2.4);
        bubble(g, s.text, s.x, s.y - k * 18, s.color, rect);
      }
      g.restore();
      g.globalAlpha = 1;
      drawHud(g);
      drawFade(g);
    },
    currentResult: () => ({ done: arrivedAt !== null }),
    inspect: () => ({
      phase: place ? 'view' : arrivedAt === null ? 'go' : 'fade',
      me: place ? place.me() : trail.me(),
      found: trail.found(),
      took: place?.took() ?? false,
      button: place && button(),
      cam: { ...cam },
      zoom,
      ...trail.inspect(),
    }),
  };

  function drawHud(g: Ctx) {
    if (place) {
      panel(g, say(place.took() ? 'gift' : place.waiting() ? 'viewGift' : 'view'), 14);
      if (now - arrivedAt! < FADE_MS * 2) return;
      const b = button();
      box(g, b.x, b.y + 3, b.w, b.h, 'rgba(40,24,10,0.35)');
      box(g, b.x, b.y, b.w, b.h, '#3d7d54', '#245237');
      write(g, b.label, b.x + b.w / 2, b.y + b.h / 2, 17, '#ffffff');
      return;
    }
    if (now < HINT_MS && arrivedAt === null) {
      g.globalAlpha = Math.min(1, (HINT_MS - now) / 700);
      panel(g, say('hint'), 14);
      g.globalAlpha = 1;
    }
    const n = trail.found();
    if (n === 0) return;
    box(g, view.width - 78, view.height - 52, 66, 38, 'rgba(255,250,238,0.94)', '#b59a72');
    write(g, `${BADGE[plan.id]} ${n}`, view.width - 45, view.height - 33, 18);
  }

  function drawFade(g: Ctx) {
    let dark = Math.max(0, 1 - now / 500);
    if (arrivedAt !== null) {
      const k = (now - arrivedAt) / FADE_MS;
      dark = k < 1 ? k : Math.max(0, 2 - k);
    }
    if (dark <= 0) return;
    g.fillStyle = `rgba(20,20,16,${dark.toFixed(3)})`;
    g.fillRect(0, 0, view.width, view.height);
  }

  function panel(g: Ctx, text: string, y: number) {
    const w = Math.min(view.width - 20, 460);
    g.font = `bold 15px ${FONT}`;
    const lines = text.split('\n').flatMap((s) => wrap(g, s, w - 28));
    const h = lines.length * 21 + 18;
    const x = (view.width - w) / 2;
    box(g, x, y, w, h, 'rgba(255,250,238,0.95)', '#b59a72', 13);
    lines.forEach((s, i) => write(g, s, view.width / 2, y + 20 + i * 21, 15, '#33261a'));
  }
}

function wrap(g: Ctx, s: string, max: number): string[] {
  const out: string[] = [];
  for (const word of s.split(' ')) {
    const last = out.at(-1);
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= max)
      out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

function bubble(
  g: Ctx,
  s: string,
  x: number,
  y: number,
  color: string,
  rect: { x: number; w: number },
) {
  g.font = `bold 15px ${FONT}`;
  const w = Math.min(rect.w - 12, g.measureText(s).width + 20);
  const at = Math.max(rect.x + w / 2 + 6, Math.min(rect.x + rect.w - w / 2 - 6, x));
  // 어두운 굴에서는 밝은 글이라 바탕도 어둡게
  box(g, at - w / 2, y - 15, w, 30, color === '#ffe0a0' ? '#4a3323' : 'rgba(255,252,244,0.95)');
  write(g, s, at, y, 15, color, 'center', true, w - 12);
}

export const wayMinigame = defineMinigame<WayPlan, WayResult>('way', createWayScene, { pad: true });
