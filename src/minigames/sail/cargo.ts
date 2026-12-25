/**
 * 뱃길 장사(M9-60a, IDEAS 38나): 짐 다섯 상자를 싣고 섬까지 간다. 바다 지도에 물살과 풍랑과 물도깨비가 다 보이니
 * 길을 골라 돌아가도 되고 뚫고 가도 된다. 마지막 한 상자는 잃지 않는다.
 */
import { createRng } from '../../core/rng';
import { cue } from '../../audio/cue';
import type { CargoHurt, CargoKind } from '../../data/sail';
import type { Ctx } from '../../gfx/figure';
import { disc, emojiAt, textAt } from '../duel/draw';

export interface CargoPlan {
  to: string;
  kind: CargoKind;
  boxes: number;
  /** 온전한 상자 수(1부터)마다 받을 삯 */
  pay: readonly string[];
}
type Point = { x: number; y: number };
interface Boat extends Point {
  vx: number;
  vy: number;
}
interface Tools {
  label(key: string): string;
  say(text: string, x: number, y: number, color?: string): void;
}

export const STORM_R = 270;
/** 파도가 온다고 알린 뒤 닿을 때까지, 다음 파도까지 */
const WARN_MS = 1900;
const REST_MS = 1500;
const IMP_SIGHT = 330;
const IMP_SPEED = 150;
/** 이만큼 붙어 있어야 상자를 빼앗긴다. 닿자마자는 아니다 */
const GRAB_MS = 900;
const HURT_REST = 1600;

interface Imp extends Point {
  home: Point;
  /** 이때까지 물속에 숨어 있다 */
  awayUntil: number;
  held: number;
  seen: boolean;
}

export class Cargo {
  left: number;
  readonly storms: Point[];
  readonly imps: Imp[];
  private hurtAt = -1e9;
  private wave: { dir: number; at: number } | null = null;
  private nextWave = 0;
  private flash = -1e9;

  constructor(
    readonly plan: CargoPlan,
    seed: string,
    goal: Point,
    from: Point,
    private tools: Tools,
  ) {
    this.left = plan.boxes;
    const rng = createRng(seed, 'sail.cargo.sea', plan.to);
    // 하나는 나루와 섬 사이 길목에, 나머지는 바다 아무 데나
    const clear = (p: Point, d: number, others: readonly Point[]) =>
      [...others, goal, from].every((o) => Math.hypot(o.x - p.x, o.y - p.y) > d);
    const spread = (count: number, gap: number, others: () => readonly Point[], apart = gap) => {
      const out: Point[] = [];
      for (let i = 0; i < 400 && out.length < count; i++) {
        const t = rng.range(0.35, 0.65);
        const p =
          out.length === 0 && i < 60
            ? {
                x: from.x + (goal.x - from.x) * t + rng.range(-90, 90),
                y: from.y + (goal.y - from.y) * t + rng.range(-90, 90),
              }
            : { x: rng.range(350, 2450), y: rng.range(450, 2250) };
        if (clear(p, gap, others()) && out.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > apart))
          out.push(p);
      }
      return out;
    };
    this.storms = spread(2, 330, () => [], STORM_R * 2);
    this.imps = spread(3, 260, () => this.storms).map((p) => ({
      ...p,
      home: p,
      awayUntil: 0,
      held: 0,
      seen: false,
    }));
  }

  /** 상자를 잃는다. 약한 것이면 두 상자. 하나는 늘 남는다 */
  hurt(why: CargoHurt, now: number, at: Point) {
    if (now - this.hurtAt < HURT_REST) return;
    this.hurtAt = now;
    const { weak, emoji } = this.plan.kind;
    const lost = Math.min(this.left - 1, weak === why ? 2 : 1);
    if (lost <= 0) {
      this.tools.say(this.tools.label('last'), at.x, at.y - 104);
      return;
    }
    this.left -= lost;
    this.flash = now;
    cue('hurt');
    this.tools.say(
      `${emoji} -${lost} ${this.tools.label(`lost-${why}`)}`,
      at.x,
      at.y - 104,
      '#c92a2a',
    );
  }

  update(dt: number, now: number, me: Boat) {
    this.waves(now, me);
    for (const imp of this.imps) this.chase(imp, dt, now, me);
  }

  /** 지금 풍랑 속인지 */
  inStorm = (p: Point) => this.storms.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < STORM_R);

  private waves(now: number, me: Boat) {
    if (!this.inStorm(me)) {
      this.wave = null;
      this.nextWave = Math.max(this.nextWave, now + 500);
      return;
    }
    if (!this.wave) {
      if (now < this.nextWave) return;
      // 배가 가는 쪽과 비스듬히 온다. 파도마다 방향이 다르다
      const dir = (Math.round((Math.sin(now * 12.9) + 1) * 3.99) % 8) * (Math.PI / 4);
      this.wave = { dir, at: now + WARN_MS };
      cue('knock');
      return;
    }
    if (now < this.wave.at) return;
    const { dir } = this.wave;
    this.wave = null;
    this.nextWave = now + REST_MS;
    const speed = Math.hypot(me.vx, me.vy);
    // 파도가 오는 쪽으로 뱃머리를 두면 타고 넘는다
    const face = speed > 25 ? -(me.vx * Math.cos(dir) + me.vy * Math.sin(dir)) / speed : 0;
    if (face > 0.55) {
      cue('good');
      this.tools.say(this.tools.label('ridden'), me.x, me.y - 80, '#2b8a3e');
      return;
    }
    me.vx += Math.cos(dir) * 300;
    me.vy += Math.sin(dir) * 300;
    cue('splash');
    this.hurt('wave', now, me);
  }

  private chase(imp: Imp, dt: number, now: number, me: Boat) {
    if (now < imp.awayUntil) return;
    const d = Math.hypot(me.x - imp.x, me.y - imp.y);
    const far = Math.hypot(me.x - imp.home.x, me.y - imp.home.y) > IMP_SIGHT * 1.7;
    const hunting = !far && d < IMP_SIGHT;
    if (hunting && !imp.seen) {
      imp.seen = true;
      cue('bell');
      this.tools.say(this.tools.label('imp'), imp.x, imp.y - 46, '#5f3dc4');
    }
    const to = hunting ? me : imp.home;
    const gap = Math.hypot(to.x - imp.x, to.y - imp.y);
    if (gap > 4) {
      const step = Math.min(gap, (hunting ? IMP_SPEED : 70) * dt);
      imp.x += ((to.x - imp.x) / gap) * step;
      imp.y += ((to.y - imp.y) / gap) * step;
    }
    imp.held = d < 58 ? imp.held + dt * 1000 : Math.max(0, imp.held - dt * 1600);
    if (imp.held < GRAB_MS) return;
    this.hurt('imp', now, me);
    Object.assign(imp, { ...imp.home, held: 0, seen: false, awayUntil: now + 14_000 });
  }

  // ── 그림 ────────────────────────────────────────────

  /** 바다 위에 깔리는 것: 먹구름 그늘과 물도깨비 */
  draw(g: Ctx, now: number, still: boolean, me: Boat, goal: Point) {
    const t = still ? 0 : now;
    for (const s of this.storms) {
      disc(g, s.x, s.y, STORM_R, 'rgba(22,44,74,0.34)');
      g.lineWidth = 4;
      g.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4;
        const r = 50 + ((i * 53) % 190);
        const [x, y] = [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r + Math.sin(t / 300 + i) * 7];
        g.strokeStyle = 'rgba(255,255,255,0.65)';
        g.beginPath();
        g.arc(x, y, 15, 3.4, 6);
        g.arc(x + 26, y, 15, 3.4, 6);
        g.stroke();
      }
      emojiAt(g, '⛈️', s.x, s.y - 60 + Math.sin(t / 700) * 6, 54);
    }
    for (const imp of this.imps) {
      if (now < imp.awayUntil) continue;
      this.drawImp(g, imp, t);
    }
    const a = Math.atan2(goal.y - me.y, goal.x - me.x);
    if (Math.hypot(goal.x - me.x, goal.y - me.y) > 260) {
      // 갈 섬 쪽
      g.save();
      g.translate(me.x + Math.cos(a) * 96, me.y + Math.sin(a) * 96);
      g.rotate(a);
      arrow(g, '#ffd43b', 13);
      g.restore();
    }
    if (this.wave) {
      const { dir, at } = this.wave;
      const q = 1 - (at - now) / WARN_MS;
      // 파도 등성이가 다가온다. 화살표는 뱃머리를 둘 쪽
      const far = 210 * (1 - q);
      g.save();
      g.translate(me.x, me.y);
      g.rotate(dir);
      g.strokeStyle = `rgba(255,255,255,${(0.35 + q * 0.6).toFixed(2)})`;
      for (let i = 0; i < 3; i++) {
        g.lineWidth = 9 - i * 2.5;
        g.beginPath();
        g.arc(-far - 330 - i * 20, 0, 300, -0.42, 0.42);
        g.stroke();
      }
      g.translate(-62, 0);
      g.rotate(Math.PI);
      arrow(g, '#ffffff', 17 + Math.sin(now / 90) * 2);
      g.restore();
    }
  }

  private drawImp(g: Ctx, imp: Imp, t: number) {
    g.save();
    g.translate(imp.x, imp.y + Math.sin(t / 260 + imp.home.x) * 3);
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath();
    g.ellipse(0, 12, 30, 9, 0, 0, 7);
    g.fill();
    impFace(g);
    if (imp.held > 0) {
      g.fillStyle = 'rgba(20,30,40,0.55)';
      g.fillRect(-24, 20, 48, 7);
      g.fillStyle = '#ffa94d';
      g.fillRect(-24, 20, 48 * Math.min(1, imp.held / GRAB_MS), 7);
    }
    g.restore();
  }

  /** 지도 위: 풍랑과 물도깨비가 사는 자리 */
  drawMap(g: Ctx, x: number, y: number, k: number, big: boolean) {
    for (const s of this.storms) {
      disc(g, x + s.x * k, y + s.y * k, STORM_R * k, 'rgba(22,44,74,0.42)');
      if (big) emojiAt(g, '⛈️', x + s.x * k, y + s.y * k, 22);
    }
    for (const { home } of this.imps)
      if (big) {
        g.save();
        g.translate(x + home.x * k, y + home.y * k);
        g.scale(0.55, 0.55);
        impFace(g);
        g.restore();
      } else disc(g, x + home.x * k, y + home.y * k, 2.5, '#7048e8');
  }

  drawHud(g: Ctx, name: string, now: number) {
    const { boxes, kind } = this.plan;
    const wide = boxes * 24 + 16;
    g.fillStyle = now - this.flash < 400 ? 'rgba(180,40,40,0.8)' : 'rgba(24,52,78,0.72)';
    g.beginPath();
    g.roundRect(10, 48, wide, 54, 14);
    g.fill();
    for (let i = 0; i < boxes; i++) {
      g.globalAlpha = i < this.left ? 1 : 0.22;
      emojiAt(g, kind.emoji, 30 + i * 24, 63, 20);
    }
    g.globalAlpha = 1;
    textAt(g, `→ ${name}`, 10 + wide / 2, 89, 14, '#ffe8a3', false);
  }

  inspect() {
    return {
      left: this.left,
      to: this.plan.to,
      storms: this.storms,
      imps: this.imps.map(({ x, y, home }) => ({ x, y, home })),
      wave: this.wave,
    };
  }
}

function arrow(g: Ctx, color: string, s: number) {
  g.fillStyle = color;
  g.strokeStyle = 'rgba(20,50,80,0.8)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(s, 0);
  g.lineTo(-s * 0.7, -s * 0.85);
  g.lineTo(-s * 0.25, 0);
  g.lineTo(-s * 0.7, s * 0.85);
  g.closePath();
  g.stroke();
  g.fill();
}

/** 물풀 머리에 동그란 눈, 외뿔 */
function impFace(g: Ctx) {
  g.fillStyle = '#4f9d8f';
  g.beginPath();
  g.arc(0, 0, 21, Math.PI, 0);
  g.lineTo(21, 11);
  g.lineTo(-21, 11);
  g.fill();
  g.fillStyle = '#ffd8a8';
  g.beginPath();
  g.moveTo(-5, -19);
  g.lineTo(0, -36);
  g.lineTo(5, -19);
  g.fill();
  g.strokeStyle = '#2f6f4f';
  g.lineWidth = 5;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 9, -18);
    g.quadraticCurveTo(s * 25, -20, s * 25, -2);
    g.stroke();
    disc(g, s * 8, -3, 6, '#ffffff');
    disc(g, s * 8 + 1, -2, 3, '#2b2b33');
  }
}
