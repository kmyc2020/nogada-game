/**
 * 눈사태 썰매(M9-63 첫 판): 고요한 고개 → 우르릉 → 솔숲·언 개울·둔덕·벼랑을 쏟아져 내려감 → 떨어짐 → 고요.
 * 규칙과 길은 run.ts, 그림은 art.ts. 지시서는 docs/design/jobs/sled.md
 */
import { setOverPlace } from '../../audio/cue';
import type { Pup } from '../../core/duelMate';
import type { HatKind } from '../../data/sled';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { drawBubble } from '../../world/art';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createFx } from '../horde/fx';
import {
  drawBuried,
  drawEdge,
  drawFlanks,
  drawLanding,
  drawPass,
  drawRamps,
  drawRider,
  drawRow,
  drawSleeper,
  drawSlidingBear,
  drawSlope,
  drawSnowman,
  drawTrail,
  drawUnderFish,
  drawWall,
  drawWoods,
  type Cam,
} from './art';
import {
  BEAR,
  BURY_MS,
  EDGE,
  halfAt,
  heightOf,
  inAir,
  partAt,
  PARTS,
  RAMPS,
  ROWS,
  safeSide,
  startRun,
  stepRun,
  AIR,
  type Part,
} from './run';

export interface SledPlan {
  /** 몇째 고비부터 */
  from: Part;
  /** 앞자리에 탄 강아지의 지금 모습. 안 적으면 어린 강아지 */
  pup?: Pup;
}
export interface SledResult {
  ms: number;
  bumps: number;
  buried: number;
  hats: HatKind[];
  /** 끝까지 내려갔나 */
  landed: boolean;
}
type Phase = 'calm' | 'run' | 'fall' | 'white' | 'lie';

const CALM = { boom: 1500, wall: 3000, go: 3700 } as const;
const FALL_MS = 1900;
const WHITE_MS = 1600;
/** 벼랑 앞의 마지막 이만큼은 느리게 */
const LAST = 190;
const SLOW = { first: 0.55, last: 0.35 } as const;
/** 얼음 밑 물고기가 나란히 가는 데 */
const FISH = { from: PARTS[1] + 700, see: PARTS[1] + 2200, to: PARTS[1] + 3700 } as const;
/** 곰이 옆으로 와서 나를 보고, 손을 흔들고, 앞질러 간다 */
const PAL = { from: PARTS[3] + 500, see: PARTS[3] + 1250, wave: PARTS[3] + 1900, off: EDGE - 700 };

export function createSledScene(plan: SledPlan, ctx: SceneContext<SledResult>): Scene<SledResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const controls = new Controls();
  controls.strip = false;
  controls.only = ['dash'];
  const r = startRun(plan.from);
  const pup = plan.pup ?? 'pup';
  let now = 0;
  /** 느려지는 시간 */
  let t = 0;
  let phase: Phase = plan.from === 0 ? 'calm' : 'run';
  let since = 0;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let done = false;
  let view: StageView = { width: 360, height: 640 };
  let jump = false;
  let parked: { x: number; y: number } | null = null;
  let boomed = 0;
  let rumbleAt = 0;
  let barked = -1;
  let bark = { at: -1e9, side: 0 };
  let bigs = 0;
  let huggedAt = -1;
  let palSide = 0;
  let plopped = false;
  let say: { text: string; until: number; who: 'me' | 'pal' } | null = null;
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();
  const trail: { x: number; y: number; up: boolean }[] = [];

  const enter = (next: Phase) => {
    phase = next;
    since = t;
  };
  const speak = (key: string, ms = 1700, who: 'me' | 'pal' = 'me') =>
    (say = { text: L(`say.${key}`), until: now + ms, who });
  const once = (key: string, run: () => void) => {
    if (told.has(key)) return;
    told.add(key);
    run();
  };
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  const riderY = () => Math.round(view.height * 0.36);
  const cam = (): Cam => ({
    w: view.width,
    h: view.height,
    cx: view.width / 2,
    sy: riderY(),
    at: r.y,
  });
  const me = () => ({ x: view.width / 2 + r.x, y: riderY() });
  const result = (): SledResult => ({
    ms: Math.round(r.t),
    bumps: r.bumps,
    buried: r.buried,
    hats: [...r.hats],
    landed: r.end,
  });
  const finish = () => {
    if (done) return;
    done = true;
    setOverPlace(null);
    ctx.finish(result());
  };

  function steerOf(input: InputFrame): number {
    const keys = input.pad?.keys;
    const byKey = (keys?.has('right') ? 1 : 0) - (keys?.has('left') ? 1 : 0);
    const at = input.pad?.cursor ?? null;
    if (byKey) {
      // 글쇠로 몬 뒤에는 마우스를 움직일 때까지 마우스를 안 따라간다
      parked = at ? { ...at } : { x: -999, y: 0 };
      return byKey;
    }
    if (controls.touch) return Math.abs(controls.move.x) < 0.15 ? 0 : controls.move.x;
    if (!at || (parked && Math.hypot(at.x - parked.x, at.y - parked.y) < 24)) return 0;
    parked = null;
    const off = at.x - me().x;
    return Math.abs(off) < 5 ? 0 : off / 30;
  }

  function quiet() {
    const age = t - since;
    if (age > 350) once('hush', () => speak('hush', 1000));
    if (age > CALM.boom && boomed === 0) {
      boomed = 1;
      fx.ring('roar', -12);
      shake = { at: now, k: 3 };
      setOverPlace({ ground: 'cave', sea: 0 });
      say = null;
    }
    if (age > CALM.boom + 550) once('no', () => speak('no', 900));
    if (age > CALM.wall && boomed === 1) {
      boomed = 2;
      fx.ring('blast', -5);
      fx.ring('roar', -6);
      shake = { at: now, k: 14 };
      say = null;
      speak('run', 1100);
    }
    if (age > CALM.go) {
      fx.ring('dash', -2);
      enter('run');
    }
  }

  /** 지금 흐르는 빠르기: 처음 크게 뜰 때와 벼랑 앞에서 느려진다 */
  function pace() {
    if (phase === 'fall') return 0.8;
    if (phase !== 'run') return 1;
    if (r.y > EDGE - LAST) return SLOW.last;
    return bigs === 1 && inAir(r) && r.downAt - r.upAt >= AIR.big ? SLOW.first : 1;
  }
  function slide(dt: number, input: InputFrame) {
    ctx.teach?.('steer');
    const ramp = RAMPS[r.ramps];
    if (ramp !== undefined && ramp - r.y < 230) ctx.teach?.('jump', controls.spot('dash'));
    const { x, y } = me();
    const digging = r.digUntil > 0;
    if (jump && r.y > EDGE - LAST * 1.6) huggedAt = r.t;
    const events = stepRun(r, { steer: steerOf(input), tuck: controls.move.y > 0.55, jump }, dt);
    jump = false;
    for (const e of events) {
      switch (e.type) {
        case 'bump': {
          const wet = e.kind === 'hole';
          jolt(wet ? 60 : 70, wet ? 9 : 12);
          fx.ring(wet ? 'splash' : 'thud');
          if (e.kind === 'rock') fx.ring('crack');
          if (wet) fx.splash({ x, y }, 1.3);
          else fx.burst({ x, y: y - 14 }, '#ffffff', 14, 210, 6);
          fx.word({ x, y }, L(wet ? 'splash' : 'bump'), 34, wet ? '#a5e0ff' : '#ff8787', 58);
          break;
        }
        case 'graze':
          fx.ring('swing', 5);
          fx.word({ x, y }, L('graze'), 22, '#e7f5ff', 44);
          break;
        case 'crouch':
          fx.ring('tap', -4);
          break;
        case 'hop':
          fx.ring('dash', 2);
          fx.burst({ x, y: y + 14 }, '#ffffff', 5, 110, 4);
          break;
        case 'big':
          bigs++;
          fx.ring('dash', 7);
          fx.ring('great', bigs);
          fx.burst({ x, y: y + 14 }, '#ffffff', 12, 170, 5);
          fx.word({ x, y }, L(`big${Math.min(4, bigs)}`), 36, '#ffd43b', 104);
          break;
        case 'land':
          fx.ring('heavy', -3);
          shake = { at: now, k: r.downAt - r.upAt >= AIR.big ? 10 : 4 };
          fx.burst({ x, y: y + 16 }, '#ffffff', 12, 190, 6);
          break;
        case 'snowman':
          told.add('snowman');
          fx.ring('thud', 4);
          fx.ring('good');
          fx.burst({ x, y: y - 10 }, '#ffffff', 16, 220, 7);
          fx.word({ x, y }, L('snowman'), 30, '#ffffff', 60);
          break;
        case 'swept':
          fx.ring('swing', -5);
          fx.burst({ x: x + Math.sign(r.x) * 12, y }, '#ffffff', 5, 120, 5);
          break;
        case 'buried':
          jolt(100, 14);
          fx.ring('blast', -3);
          fx.word({ x, y }, L('buried'), 40, '#ffffff', 80);
          say = tip = null;
          break;
        case 'dug':
          fx.ring('good', 2);
          speak(`dug${Math.min(3, r.buried)}`, 1300);
          break;
        case 'edge':
          fall();
          return;
        case 'pass':
          break;
      }
    }
    if (digging || r.digUntil > 0) return;
    trail.push({ x: r.x, y: r.y + 16, up: inAir(r) });
    if (trail.length > 90) trail.shift();
    // 강아지가 빈 쪽을 보고 짖는다. 화면에 나오기 전에
    const next = safeSide(r, view.height - riderY() + 210);
    if (next && barked !== next.row) {
      barked = next.row;
      const off = next.x - r.x;
      bark = { at: r.t, side: Math.abs(off) < 26 ? 0 : Math.sign(off) };
      if (bark.side) fx.ring('bite', 9);
    }
    const close = Math.max(0, 1 - r.dist / 210);
    if (now > rumbleAt) {
      rumbleAt = now + 900;
      fx.ring('roar', -14 + Math.round(close * 6));
    }
    if (r.dist < 90 && r.t > r.hurtUntil)
      once(
        'tuck',
        () => (tip = { text: L(controls.touch ? 'tip.tuck' : 'tip.tuck.pc'), until: now + 2600 }),
      );
    if (r.y > FISH.see) once('fish', () => fx.ring('bubble', 3));
    if (r.y > PAL.from && !palSide) palSide = r.x > 0 ? -1 : 1;
    if (r.y > PAL.see) once('pal', () => speak('pal', 1300, 'pal'));
    if (r.y > PAL.see + 420) once('pal2', () => speak('pal2', 1300));
    if (r.y > EDGE - 520) once('edge', () => speak('edge', 2600));
  }
  function fall() {
    enter('fall');
    say = tip = null;
    trail.length = 0;
    jolt(200, 0);
    fx.clear();
    setOverPlace({ ground: 'under', sea: 0 });
  }

  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    controls.place(view.width, view.height);
    controls.stickless = phase !== 'run';
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    const c = controls.take();
    // 클릭·Space도 뛰기다. 폰에서는 뛰기 단추만
    if (c.dash || (c.attackPressed && !controls.touch)) jump = true;
    if (now < frozen) return;
    const step = dt * pace();
    t += step;
    const age = t - since;
    switch (phase) {
      case 'calm':
        jump = false;
        return quiet();
      case 'run':
        return slide(step, input);
      case 'fall':
        if (age > FALL_MS) enter('white');
        return;
      case 'white':
        if (age > WHITE_MS) {
          enter('lie');
          jump = false;
          setOverPlace({ ground: 'snow', sea: 0 });
        }
        return;
      case 'lie':
        if (age > 1500) once('alive', () => speak('alive', 1500));
        if (age > 3900 && !plopped) {
          plopped = true;
          say = null;
          fx.ring('thud', -4);
          shake = { at: now, k: 4 };
        }
        if (age > 5400 || (age > 2200 && jump)) finish();
        jump = false;
    }
  }

  // ── 그리기 ──────────────────────────────────────

  function render(g: Ctx, v: StageView) {
    view = v;
    const c = cam();
    const near = phase === 'run' && !calm ? Math.max(0, 1 - r.dist / 170) * 3.5 : 0;
    const q = calm ? 0 : near + shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 320);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    if (phase === 'lie') lying(g);
    else if (phase === 'fall' || phase === 'white') falling(g, c);
    else hill(g, c);
    fx.over(g);
    g.restore();
    if (say && now < say.until) {
      const { x, y } = me();
      const lie = phase === 'lie';
      const pal = say.who === 'pal' && palSide !== 0;
      const at = lie
        ? { x: v.width / 2 - 60, y: v.height * 0.52 - 96 }
        : pal
          ? { x: palX(c), y: palY() - 56 }
          : { x: x + (x > v.width / 2 ? -84 : 84), y: y - 34 };
      drawBubble(g, say.text, at.x, at.y, { x: 0, y: 0, w: v.width, h: v.height });
    }
    if (tip && now < tip.until && phase === 'run')
      textAt(g, tip.text, v.width / 2, v.height * 0.36 + 118, 20, '#3b2a1e');
    if (phase === 'run')
      controls.draw(g, {
        dash: {
          on: !inAir(r) && !r.crouch && r.digUntil === 0,
          title: L('jump'),
          ...(nearRamp() && { beat: calm ? 1.12 : 1.12 + Math.sin(now / 90) * 0.08 }),
        },
      });
  }
  const nearRamp = () => {
    const ramp = RAMPS[r.ramps];
    return ramp !== undefined && ramp - r.y < 210 && !r.crouch;
  };
  const palX = (c: Cam) => c.cx + palSide * (halfAt(r.y) + 34);
  const palY = () => {
    const come = ease((r.y - PAL.from) / 600);
    const off = Math.max(0, (r.y - PAL.off) / 500);
    return riderY() - 150 + come * 168 + off * off * 460;
  };

  function hill(g: Ctx, c: Cam) {
    const age = t - since;
    drawSlope(g, c, now);
    if (phase === 'run') drawTrail(g, c, trail);
    drawEdge(g, c);
    if (r.y > FISH.from && r.y < FISH.to) {
      const k = (r.y - FISH.from) / (FISH.to - FISH.from);
      const look = Math.max(0, Math.min(1, (r.y - FISH.see) / 160, (FISH.to - 500 - r.y) / 160));
      const x = c.cx + Math.max(-95, Math.min(95, -r.x * 0.7)) + Math.sin(now / 700) * 12;
      drawUnderFish(g, x, c.h + 80 - ease(Math.min(1, k * 4)) * (c.h - c.sy - 40), now, look);
    }
    drawRamps(g, c, nearRamp());
    drawWoods(g, c);
    if (phase === 'calm') drawPass(g, c, now, boomed ? 1 : 0);
    drawSnowman(g, c, told.has('snowman'));
    drawSleeper(g, c, now, r.y > BEAR.y + 130);
    const riding = () => {
      const { x, y } = me();
      if (r.digUntil > 0)
        return drawBuried(g, x, y, 1 - (r.digUntil - r.t) / BURY_MS, r.hats, now, pup);
      const big = inAir(r) && r.downAt - r.upAt >= AIR.big;
      const barking = r.t - bark.at < 700 && r.t > 0;
      const look = nextLook();
      drawRider(
        g,
        {
          x,
          y,
          up: heightOf(r),
          lean: -r.vx / 640,
          dog: phase === 'calm' ? (boomed ? 1 : -1) : barking ? bark.side : look,
          bark: barking && bark.side !== 0,
          crouch: r.crouch,
          dangle: big,
          hurt: r.t < r.hurtUntil && r.t > 0,
          hats: r.hats,
          pup,
        },
        now,
      );
      if (barking && bark.side) {
        const at = Math.max(24, Math.min(c.w - 24, x + bark.side * 56));
        textAt(g, L('bark'), at, y + 22, 21, '#c2410c');
      }
    };
    // 위에 있는 것부터: 내 뒤의 나무, 나, 내 앞의 나무
    const from = Math.max(0, r.passed - 2);
    const shown = ROWS.slice(from, r.passed + 5);
    let drawn = false;
    // 바닥에 난 것은 썰매 밑에, 서 있는 것은 자리대로
    const flat = (kind: string) => kind === 'hole' || kind === 'crack';
    shown.forEach((row, i) => {
      if (flat(row.kind)) drawRow(g, c, row, from + i, now);
    });
    shown.forEach((row, i) => {
      if (!drawn && row.y > r.y) {
        riding();
        drawn = true;
      }
      const y = c.sy + row.y - r.y;
      if (!flat(row.kind) && y > -60 && y < c.h + 110) drawRow(g, c, row, from + i, now);
    });
    if (!drawn) riding();
    drawFlanks(g, c, now);
    if (palSide) {
      const see = r.y > PAL.see && r.y < PAL.off;
      const wave = r.y > PAL.wave && see ? 0.6 + Math.sin(now / 110) * 0.4 : 0;
      drawSlidingBear(g, palX(c), palY(), now, see ? -palSide : 0, wave);
    }
    // 하얀 벽은 무엇보다 앞에
    const front =
      phase === 'calm'
        ? -90 + ease((age - CALM.wall) / 700) * (c.sy - 40 - 210 * (c.sy / 230) + 90)
        : c.sy - 22 - r.dist * (c.sy / 230);
    if (phase !== 'calm' || age > CALM.wall)
      drawWall(
        g,
        c.w,
        r.digUntil > 0 ? c.sy - 60 - (1 - (r.digUntil - r.t) / BURY_MS) * 120 : front,
        now,
      );
  }
  /** 짖지 않을 때도 고개는 빈 쪽을 본다 */
  const nextLook = () => {
    const next = safeSide(r);
    return next && Math.abs(next.x - r.x) > 14 ? Math.sign(next.x - r.x) : 0;
  };

  function falling(g: Ctx, c: Cam) {
    const q = Math.min(1, phase === 'white' ? 1 : (t - since) / FALL_MS);
    const sky = g.createLinearGradient(0, 0, 0, c.h);
    sky.addColorStop(0, '#5d7ea9');
    sky.addColorStop(1, '#dbe7f3');
    g.fillStyle = sky;
    g.fillRect(-30, -30, c.w + 60, c.h + 60);
    // 위로 멀어지는 벼랑과 함께 떨어지는 눈덩이
    drawWall(g, c.w, c.h * 0.2 - q * c.h * 0.5, now);
    for (let i = 0; i < 26; i++) {
      const x = ((i * 137) % (c.w + 40)) - 20;
      const y = c.h + 40 - ((i * 91 + q * (500 + (i % 5) * 160)) % (c.h + 90));
      g.fillStyle = i % 3 ? '#ffffff' : '#eef5fc';
      g.beginPath();
      g.arc(x, y, 4 + (i % 4) * 4, 0, Math.PI * 2);
      g.fill();
    }
    g.save();
    g.translate(me().x + (c.cx - me().x) * q, c.sy + q * c.h * 0.16);
    g.rotate(calm ? 0 : Math.sin(q * 4) * 0.5);
    g.scale(1.25 - q * 0.5, 1.25 - q * 0.5);
    drawRider(
      g,
      {
        x: 0,
        y: 0,
        up: 0,
        lean: 0,
        dog: -1,
        bark: false,
        crouch: false,
        dangle: huggedAt < 0,
        hurt: false,
        hats: r.hats,
        hug: huggedAt >= 0,
        pup,
      },
      now,
    );
    g.restore();
    const white = phase === 'white' ? 1 : ease((q - 0.45) / 0.55);
    g.fillStyle = `rgba(255,255,255,${white})`;
    g.fillRect(-30, -30, c.w + 60, c.h + 60);
  }
  function lying(g: Ctx) {
    const age = t - since;
    drawLanding(g, view.width, view.height, now, {
      hats: r.hats,
      lick: age > 900 && age < 3700,
      plop: Math.max(0, (age - 3600) / 300),
      awake: age > 1300,
      pup,
    });
    if (age < 900) {
      g.fillStyle = `rgba(255,255,255,${1 - age / 900})`;
      g.fillRect(-30, -30, view.width + 60, view.height + 60);
    }
  }

  setOverPlace({ ground: 'snow', sea: 0 });
  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase,
      x: r.x,
      y: r.y,
      dist: r.dist,
      part: partAt(r.y),
      gap: ROWS[r.passed]?.gap ?? 0,
      ahead: (ROWS[r.passed]?.y ?? EDGE) - r.y,
      ramp: (RAMPS[r.ramps] ?? Infinity) - r.y,
      up: inAir(r),
    }),
  };
}
export const sledMinigame = defineMinigame<SledPlan, SledResult>('sled', createSledScene, {
  pad: true,
});
