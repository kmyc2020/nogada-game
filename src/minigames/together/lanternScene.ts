/**
 * 업혀 내려오는 밤(M9-76d): 달래 등에 업혀 등불로 앞길과 다가오는 눈빛을 비춘다.
 * 규칙은 lantern.ts, 그림은 lanternArt.ts. 지시서는 docs/design/jobs/lantern.md
 */
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { noise } from '../../world/art';
import type { Point } from '../../world/walk';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createFx } from '../horde/fx';
import {
  LANTERN,
  known,
  litAt,
  pathX,
  startLantern,
  stepLantern,
  STONES,
  stoneAt,
  type LanternEvent,
  type Eyes,
} from './lantern';
import {
  drawBeast,
  drawEyes,
  drawFloor,
  drawGate,
  drawLying,
  drawMap,
  drawPair,
  drawStone,
  drawTree,
  glow,
  lampAt,
} from './lanternArt';

export interface LanternPlan {
  /** 두고 온 보따리가 없다 */
  empty?: boolean;
}
export interface LanternResult {
  ms: number;
  scared: number;
  falls: number;
  won: boolean;
}
const OPEN = ['open.1', 'open.2', 'open.3'] as const;
const CLOSE = ['close.1', 'close.2', 'close.3', 'close.4', 'close.5'] as const;
const EMPTY = ['close.1', 'close.2', 'close.3', 'close.empty'] as const;
const LINE_MS = 2600;
const DOWN = Math.PI / 2;
/** 위 칸과 아래 말 칸의 높이 */
const [TOP, FOOT] = [48, 56];

export function createLanternScene(
  { empty = false }: LanternPlan,
  ctx: SceneContext<LanternResult>,
): Scene<LanternResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const ending = empty ? EMPTY : CLOSE;
  const fx = createFx();
  const s = startLantern();
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let phase: 'open' | 'walk' | 'close' = 'open';
  let line = -1;
  let lineAt = 0;
  let said = '';
  let saidUntil = 0;
  let shake = { at: -1e9, k: 0 };
  let hopAt = -1e9;
  let tripAt = -1e9;
  let walked = 0;
  let stepN = 0;
  let pawAt = 0;
  let mouse = '';
  let done = false;
  const once = new Set<string>();

  const result = (): LanternResult => ({
    ms: Math.round(s.t),
    scared: s.scared,
    falls: s.falls,
    won: s.phase === 'end',
  });
  const speak = (key: string, ms = 2400) => {
    said = L(`say.${key}`);
    saidUntil = now + ms;
  };
  const speakOnce = (key: string, ms?: number) => {
    if (once.has(key)) return;
    once.add(key);
    speak(key, ms);
  };
  const jolt = (k: number) => (shake = { at: now, k });

  // 어느 쪽에서 오든 늘 화면 안에 보이게 가로세로를 따로 줄인다
  const frame = () => {
    const high = view.height - TOP - FOOT;
    const y = TOP + high * 0.45 + 14;
    const k = Math.max(0.86, Math.min(1.35, Math.min(view.width / 360, high / 470)));
    return {
      x: view.width / 2,
      y,
      k,
      rx: Math.min(view.width / 2 - 26, 330) / LANTERN.from,
      up: (y - TOP - 22) / LANTERN.from,
      down: (view.height - FOOT - y - 8) / LANTERN.from,
    };
  };
  /** 나한테서 (x, y)만큼 떨어진 곳이 화면 어디인가 */
  const seen = (x: number, y: number): Point => {
    const f = frame();
    return { x: f.x + x * f.rx, y: f.y + y * (y < 0 ? f.up : f.down) };
  };
  const eyeAt = (e: Eyes): Point => seen(Math.cos(e.dir) * e.far, Math.sin(e.dir) * e.far);
  const toward = (x: number, y: number): number | null => {
    const f = frame();
    const [dx, dy] = [(x - f.x) / f.rx, (y - (f.y - 30 * f.k)) / (y < f.y ? f.up : f.down)];
    return Math.hypot(dx, dy) < 14 ? null : Math.atan2(dy, dx);
  };

  function aimOf(input: InputFrame): number | null {
    const pad = input.pad;
    if (!pad) return null;
    const { keys, cursor } = pad;
    const x = Number(keys.has('right')) - Number(keys.has('left'));
    const y = Number(keys.has('down')) - Number(keys.has('up'));
    if (x || y) return Math.atan2(y, x);
    const touch = pad.pointers.at(-1);
    if (touch) return toward(touch.x, touch.y);
    // 마우스는 움직였을 때만 따라간다(방향키를 쓰는 동안 가만있는 마우스가 뺏지 않게)
    if (!cursor) return null;
    const at = `${Math.round(cursor.x)},${Math.round(cursor.y)}`;
    if (at === mouse) return null;
    mouse = at;
    held = toward(cursor.x, cursor.y);
    return held;
  }
  /** 등불이 따라 도는 동안 기억하는 쪽 */
  let held: number | null = null;

  function hear(e: LanternEvent) {
    const f = frame();
    const me = { x: f.x, y: f.y - 30 * f.k };
    switch (e.type) {
      case 'eyes':
        if (e.kind === 'boar') {
          fx.ring('roar', -8);
          speak('boar', 3600);
          jolt(6);
        } else {
          fx.ring('nibble', e.kind === 'owl' ? 4 : -4);
          speakOnce('eyes');
        }
        break;
      case 'flee': {
        const p = seen(Math.cos(e.dir) * 150, Math.sin(e.dir) * 150);
        if (e.kind === 'pup') {
          fx.ring('great', 4);
          speak('pup', 3000);
          break;
        }
        fx.ring(e.kind === 'owl' ? 'bow' : 'good', Math.min(8, s.scared));
        fx.cloud(p, 26);
        fx.word(p, L(`run.${e.kind}`), 24, '#ffffff', 26);
        speakOnce(`flee.${e.kind}`);
        break;
      }
      case 'dodge':
        fx.ring('dash', 4);
        speakOnce('dodge');
        break;
      case 'freeze':
        fx.ring('thud', -3);
        break;
      case 'spot':
        fx.ring('tap', 5);
        fx.word(
          seen(pathX(STONES[e.i]!) - pathX(s.y), STONES[e.i]! - s.y),
          L('spot'),
          20,
          '#ffe066',
          18,
        );
        break;
      case 'hop':
        hopAt = now;
        fx.ring('swing', 3);
        break;
      case 'trip':
        tripAt = now;
        fx.ring('knock', -3);
        jolt(13);
        fx.burst(seen(0, 14), '#a8adb8', 9, 190, 5);
        fx.word(me, L('trip'), 30, '#ffc9c9', 50);
        speak('trip');
        break;
      case 'bite':
        tripAt = now;
        fx.ring('hurt');
        jolt(16);
        fx.burst(me, '#ff8787', 12, 240, 6);
        fx.word(me, L('bite'), 32, '#ff8787', 50);
        speak(e.kind === 'boar' ? 'bite.boar' : 'bite');
        break;
      case 'leg':
        fx.ring('bell', e.n * 2);
        speak(`leg.${e.n}`, 2800);
        break;
      case 'down':
        fx.ring('thud', -6);
        speak('down', LANTERN.down);
        break;
      case 'again':
        speak('again');
        break;
      case 'end':
        phase = 'close';
        line = 0;
        lineAt = now;
        fx.ring('great', 5);
    }
  }
  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    const pad = input.pad;
    const skip =
      !!pad &&
      (pad.pressed.length > 0 || pad.keyPressed.some((k) => k === 'attack' || k === 'item'));
    if (phase !== 'walk') return talk(skip, dt);
    const direct = aimOf(input);
    if (direct !== null) held = direct;
    const keyed = !!pad && ['left', 'right', 'up', 'down'].some((k) => pad.keys.has(k as 'up'));
    const aim = direct ?? held;
    for (const e of stepLantern(s, aim, dt)) hear(e);
    if (!keyed && !pad?.pointers.length && direct === null && held !== null)
      if (Math.abs(held - s.beam) < 0.01) held = null;
    walked += s.speed * (dt / 1000);
    if (walked > 34) {
      walked = 0;
      stepN++;
      fx.ring('tap', stepN % 2 ? -12 : -14);
    }
    // 다가올수록 잦아지는 발소리
    const close = s.eyes
      .filter((e) => e.gone === null && !e.lit && e.kind !== 'owl' && e.kind !== 'pup')
      .reduce((m, e) => Math.min(m, e.far), 999);
    if (close < 190 && now > pawAt) {
      pawAt = now + 130 + close * 1.6;
      fx.ring('dig', -Math.round(close / 20));
    }
    if (s.y > 70) speakOnce('walk');
  }
  function talk(skip: boolean, dt: number) {
    const list = phase === 'open' ? OPEN : ending;
    if (line < 0) {
      // 멀리서 등불 하나가 다가온다
      if (now > 2600 || (skip && now > 300)) {
        line = 0;
        lineAt = now;
        fx.ring('tap');
      }
      return;
    }
    if (phase === 'close') s.beam += (DOWN - s.beam) * Math.min(1, dt / 200);
    const age = now - lineAt;
    const long = phase === 'close' && !empty && line === 3 ? 3200 : LINE_MS;
    if (age < long && !(skip && age > 350)) return;
    if (phase === 'close' && line === list.length - 1) {
      done = true;
      ctx.finish(result());
      return;
    }
    line++;
    lineAt = now;
    if (phase === 'close' && line === 2) {
      fx.ring('dash', -4);
      fx.ring('roar', 8);
    } else fx.ring('tap', line);
    if (line < list.length) return;
    phase = 'walk';
    line = -1;
  }

  // ── 그리기 ──────────────────────────────────────
  function beamPath(g: Ctx, from: Point, wide: number) {
    g.beginPath();
    g.moveTo(from.x, from.y);
    for (let i = 0; i <= 14; i++) {
      const a = s.beam - wide + (i / 14) * wide * 2;
      const p = seen(Math.cos(a) * 275, Math.sin(a) * 275);
      g.lineTo(p.x, p.y);
    }
    g.closePath();
  }
  function wood(g: Ctx, lit: boolean) {
    const f = frame();
    const here = pathX(s.y);
    const path: Point[] = [];
    for (let d = -340; d <= 340; d += 20) path.push(seen(pathX(s.y + d) - here, d));
    drawFloor(g, view.width, view.height, path, lit);
    const first = Math.floor((s.y - 360) / 46);
    const half = view.width / 2 / f.rx + 40;
    for (let n = first; n < first + 17; n++)
      for (const side of [-1, 1])
        for (let row = 0; row * 92 < half; row++) {
          const id = n * 31 + side * 7 + row * 131;
          const y = n * 46 + noise(id, 1) * 34;
          const x = side * (96 + row * 92 + noise(id, 2) * 40) - here;
          const p = seen(x, y - s.y);
          drawTree(g, p.x, p.y, id, f.k, lit);
        }
    for (let i = s.passed - 2; i < STONES.length; i++) {
      if (i < 0) continue;
      const d = STONES[i]! - s.y;
      if (Math.abs(d) > 340) continue;
      const p = seen(pathX(STONES[i]!) - here, d);
      const far = Math.abs(d);
      drawStone(g, p.x, p.y, f.k, {
        lit,
        see: far < 130 ? 0.3 + (1 - far / 130) * 0.5 : 0.16,
        known: known(s, i) && i >= s.passed,
      });
    }
  }
  function beasts(g: Ctx, lit: boolean) {
    const f = frame();
    for (const e of s.eyes) {
      const p = eyeAt(e);
      const age = now - e.at;
      if (e.gone !== null) {
        if (e.kind === 'pup' || !lit) continue;
        const q = (s.t - e.gone) / 900;
        const far = e.far + q * 260;
        const r = seen(Math.cos(e.dir) * far, Math.sin(e.dir) * far);
        g.globalAlpha = Math.max(0, 1 - q);
        drawBeast(g, e.kind, r.x, r.y - (e.kind === 'owl' ? q * 90 : 0), f.k, {
          face: Math.cos(e.dir),
          fear: 0,
          run: true,
          now,
        });
        g.globalAlpha = 1;
        continue;
      }
      const near = Math.max(0, Math.min(1, 1 - (e.far - LANTERN.near) / 200));
      const open = Math.min(1, age / 300) * ((now + e.id * 631) % 2300 < 120 ? 0.1 : 1);
      if (!lit || !e.lit) {
        if (!lit && !e.lit) drawEyes(g, e.kind, p.x, p.y, f.k, near, open);
        continue;
      }
      if (e.kind === 'pup')
        drawPup(g, 'pup', p.x, p.y, now, {
          face: -Math.cos(e.dir) || 1,
          moving: true,
          k: BUILD.pup.k * 1.35 * f.k,
        });
      else
        drawBeast(g, e.kind, p.x, p.y, f.k, {
          face: -Math.cos(e.dir),
          fear: e.kind === 'boar' ? 0.2 : Math.min(1, e.fear / 560),
          run: false,
          now,
        });
    }
  }
  function render(g: Ctx, v: StageView) {
    view = v;
    const f = frame();
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 300);
    if (phase === 'close' && !empty && line >= 3) {
      const age = now - lineAt;
      drawMap(g, v.width, v.height, line > 3 ? 1 : Math.min(1, age / 2200), L('here'));
      said = L(CLOSE[line]!);
      return foot(g);
    }
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    const me = { x: f.x, y: f.y };
    const opening = phase === 'open';
    // 처음에는 달래가 위에서 등불을 들고 내려온다
    const come = opening && line < 0 ? ease(now / 2600) : 1;
    const her = opening ? { ...seen(0, -235 * (1 - come) - 34) } : me;
    const lamp = lampAt(her, s.beam, f.k);
    const gate = seen(-pathX(s.y) + pathX(LANTERN.ends[2]), LANTERN.ends[2] + 78 - s.y);
    wood(g, false);
    g.save();
    if (opening) {
      g.beginPath();
      g.arc(lamp.x, lamp.y + 20, (60 + come * 50) * f.k, 0, 7);
    } else {
      beamPath(g, lamp, LANTERN.half);
      g.moveTo(f.x + 54 * f.k, f.y - 16 * f.k);
      g.arc(f.x, f.y - 16 * f.k, 54 * f.k, 0, 7);
    }
    g.clip('nonzero');
    wood(g, true);
    glow(g, lamp, opening ? 120 * f.k : 275 * Math.max(f.rx, f.down), 1);
    g.restore();
    if (!opening) {
      g.fillStyle = 'rgba(255,215,130,0.09)';
      beamPath(g, lamp, LANTERN.half * 1.35);
      g.fill();
    }
    if (gate.y < v.height + 120) drawGate(g, gate.x, gate.y, f.k, now);
    if (phase === 'walk') {
      beasts(g, false);
      beasts(g, true);
    }
    if (phase === 'close') boar(g);
    if (opening) drawLying(g, { x: me.x, y: me.y + 6 }, f.k);
    const since = now - tripAt;
    const hop = (now - hopAt) / 380;
    const fell = s.phase === 'down';
    const going = phase === 'walk' && s.speed > 8;
    drawPair(g, her, f.k, {
      step: going || (opening && line < 0) ? Math.sin(now / (s.speed > 65 ? 75 : 110)) : 0,
      tilt: fell
        ? 1.6
        : since < LANTERN.stop
          ? Math.sin(since / 70) * (1 - since / LANTERN.stop)
          : 0,
      hop: hop < 1 ? Math.sin(Math.max(0, hop) * Math.PI) * 16 * f.k : 0,
      beam: opening ? 0.9 : s.beam,
      back: phase === 'close' && line >= 1,
      now,
      alone: opening,
    });
    if (s.pup) dog(g);
    fx.over(g);
    g.restore();
    if (fell) {
      g.fillStyle = `rgba(8,12,20,${Math.min(0.85, (s.t - s.downAt) / 1100)})`;
      g.fillRect(-20, -20, v.width + 40, v.height + 40);
    }
    if (opening || phase === 'close') said = line < 0 ? '' : L((opening ? OPEN : ending)[line]!);
    else {
      if (now > saidUntil) said = '';
      hud(g);
    }
    foot(g);
  }
  /** 끝에서도 따라오던 큰 눈. 달래가 한마디 하면 달아난다 */
  function boar(g: Ctx) {
    const f = frame();
    const gone = line >= 2 ? (now - lineAt) / 900 : 0;
    if (gone > 1) return;
    const p = seen(0, -120 - gone * 170);
    g.globalAlpha = 1 - gone;
    drawBeast(g, 'boar', p.x, p.y, f.k, {
      face: gone ? 1 : -1,
      fear: 0.3,
      run: gone > 0,
      now,
    });
    g.globalAlpha = 1;
  }
  function dog(g: Ctx) {
    const f = frame();
    const bad = s.eyes
      .filter((e) => e.gone === null && e.kind !== 'owl' && e.kind !== 'pup')
      .sort((a, b) => a.far - b.far)[0];
    const p = seen(52, 34);
    const side = bad ? Math.sign(Math.cos(bad.dir)) || 1 : 1;
    drawPup(g, 'pup', p.x, p.y, now, {
      face: side,
      moving: s.speed > 8 && phase === 'walk',
      k: BUILD.pup.k * 1.25 * f.k,
    });
  }
  function foot(g: Ctx) {
    if (!said) return;
    const w = Math.min(view.width - 16, 460);
    const [x, y] = [view.width / 2, view.height - FOOT / 2 - 3];
    g.fillStyle = '#fffdf6';
    g.strokeStyle = '#8d6b45';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(x - w / 2, y - 21, w, 42, 12);
    g.fill();
    g.stroke();
    let size = 15;
    g.font = `800 ${size}px system-ui, sans-serif`;
    const wide = g.measureText(said).width;
    if (wide > w - 20) size = Math.max(11, (size * (w - 20)) / wide);
    textAt(g, said, x, y + 1, size, '#3b2a1e', false);
  }
  function hud(g: Ctx) {
    const w = Math.min(view.width - 76, 330);
    const x = 8;
    g.fillStyle = 'rgba(16,22,34,0.88)';
    g.beginPath();
    g.roundRect(x, 6, w, 38, 14);
    g.fill();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '17px system-ui, sans-serif';
    for (let i = 0; i < LANTERN.hearts; i++) {
      g.globalAlpha = i < s.hearts ? 1 : 0.22;
      g.fillText('❤️', x + 20 + i * 21, 26);
    }
    g.globalAlpha = 1;
    // 마을까지 남은 길. 금은 쉬어 가는 곳(쓰러지면 여기부터)
    const [from, to] = [x + 84, x + w - 30];
    const end = LANTERN.ends[2];
    const at = (y: number) => from + ((to - from) * Math.min(end, y)) / end;
    g.fillStyle = 'rgba(255,255,255,0.2)';
    g.fillRect(from, 22, to - from, 7);
    g.fillStyle = '#ffd43b';
    g.fillRect(from, 22, at(s.y) - from, 7);
    g.fillStyle = '#ffffff';
    for (const y of LANTERN.ends.slice(0, 2)) g.fillRect(at(y) - 1.5, 17, 3, 17);
    g.fillText('🏮', at(s.y), 24);
    g.fillText('🏠', to + 14, 24);
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => {
      const f = frame();
      const bad = s.eyes
        .filter((e) => e.gone === null && e.kind !== 'owl')
        .sort((a, b) => a.far - b.far)[0];
      const i = s.passed;
      const stone = i < STONES.length && !known(s, i) ? stoneAt(s, i) : null;
      const near = !!stone && stone.far < 130 && (!bad || bad.far > 90);
      return {
        ...result(),
        phase: phase === 'walk' ? s.phase : phase,
        line,
        y: Math.round(s.y),
        leg: s.leg,
        hearts: s.hearts,
        kinds: s.eyes.filter((e) => e.gone === null).map((e) => e.kind),
        pup: s.pup,
        view: { w: view.width, h: view.height },
        front: litAt(s, DOWN, 90),
        /** 봇이 비출 곳 */
        look: near || !bad ? { x: f.x, y: f.y + 120 * f.down } : eyeAt(bad),
      };
    },
  };
}
export const lanternMinigame = defineMinigame<LanternPlan, LanternResult>(
  'lantern',
  createLanternScene,
  {
    pad: true,
  },
);
