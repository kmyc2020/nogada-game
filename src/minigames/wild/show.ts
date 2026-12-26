/**
 * 숲의 주인(M9-96)의 손맛: 일어난 일에 맞춘 소리·흔들림·글자와, 멧돼지·나·대나무·산삼의 그림.
 * 첫 판(index.ts)과 진짜 대숲(field/lair.ts)이 함께 쓴다.
 */
import { cue, setOverPlace } from '../../audio/cue';
import type { FieldDef } from '../../data/schema';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { drawAim as drawReach } from '../duel/aim';
import { disc, emojiAt, textAt } from '../duel/draw';
import type { StageView } from '../engine/types';
import {
  drawBird,
  drawBoar,
  drawFelled,
  drawPole,
  drawPrint,
  drawRider,
  drawRoot,
  drawStump,
  drawTarget,
  type RootLook,
} from './art';
import { edgeOf } from './frame';
import { isHunting } from './lord';
import {
  aimed,
  carrying,
  dropping,
  load,
  PICK,
  RUB_SEC,
  SWORD,
  type PlayEvent,
  type World,
} from './play';

interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
  color: string;
  r: number;
  leaf: boolean;
}
interface Word {
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  at: number;
}

const TIP_MS = 3800;
const SAY_MS = 2600;

export function shout(g: Ctx, str: string, x: number, y: number, size: number, color: string) {
  g.font = `900 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(4, size / 5);
  g.strokeStyle = 'rgba(38,28,14,0.88)';
  g.strokeText(str, x, y);
  g.fillStyle = color;
  g.fillText(str, x, y);
}

export interface Item extends Point {
  lean?: boolean;
  paint(): void;
}
export type Show = ReturnType<typeof createShow>;

export function createShow(first: World, label: (key: string) => string) {
  let w = first;
  let now = 0;
  let specks: Speck[] = [];
  let words: Word[] = [];
  let rings: { x: number; y: number; at: number; big: number }[] = [];
  let birds: { x: number; y: number; at: number }[] = [];
  const fx = {
    stopUntil: 0,
    shake: { at: -1e9, k: 0 },
    said: null as { who: 'root' | 'boar'; text: string; until: number } | null,
    tip: null as { text: string; until: number } | null,
    told: new Set<string>(),
    /** 넘어간 대나무와 발자국: 땅 그림에 구워 넣고, 다시 구울 때를 위해 적어 둔다 */
    felled: new Map<number, number>(),
    prints: [] as { x: number; y: number; dir: number; wet: boolean }[],
    stumps: new Map<number, { at: number; dir: number }>(),
    flipAt: -1e9,
    screamAt: -1e9,
    gotRoots: 0,
    /** 화면 가운데의 땅 자리와 배율 */
    cam: { x: 480, y: 1350, z: 1 },
    view: { width: 360, height: 640 } as StageView,
  };
  /** 새 장면: 남은 먼지와 말을 지운다 */
  function reset(next: World) {
    w = next;
    specks = [];
    words = [];
    rings = [];
    birds = [];
    fx.said = null;
    fx.tip = null;
    fx.felled = new Map();
    fx.prints = [];
    fx.stumps.clear();
    fx.gotRoots = 0;
  }
  const tick = (at: number) => void (now = at);
  const once = (key: string) => !fx.told.has(key) && !!fx.told.add(key);

  const jolt = (k: number) => {
    if (now - fx.shake.at > 160 || k >= fx.shake.k) fx.shake = { at: now, k };
  };
  const stop = (ms: number) => (fx.stopUntil = Math.max(fx.stopUntil, now + ms));
  const word = (p: Point, text: string, size: number, color: string, up = 40) =>
    words.push({ x: p.x, y: p.y - up, text, size, color, at: now });
  function burst(p: Point, color: string, n: number, speed: number, r: number, leaf = false) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + i;
      const v = speed * (0.6 + ((i * 37) % 10) / 16);
      specks.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.7 - (leaf ? 60 : 30),
        at: now,
        color,
        r,
        leaf,
      });
    }
  }
  const hint = (key: string, ms = TIP_MS) => {
    if (fx.told.has(key)) return;
    fx.told.add(key);
    fx.tip = { text: label(`tip.${key}`), until: now + ms };
  };
  const say = (who: 'root' | 'boar', key: string, ms = SAY_MS) => {
    fx.said = { who, text: label(key), until: now + ms };
  };
  const away = () => (w.lord ? Math.hypot(w.lord.x - w.me.x, w.lord.y - w.me.y) : 1e9);

  function see(e: PlayEvent) {
    const { me, lord } = w;
    switch (e.type) {
      case 'hug':
        cue('grab');
        break;
      case 'bend':
        cue('knock', (w.creak - 1) * 3);
        break;
      case 'leap':
        cue('swing', (e.chain - 1) * 2);
        jolt(5);
        burst(w.poles[w.move.mode === 'air' ? w.move.pole : 0]!, '#7fae50', 6, 130, 5, true);
        if (e.chain > 1) word(e.at, `${e.chain}`, 26 + Math.min(16, e.chain * 3), '#ffe066', 60);
        break;
      case 'land':
        stop(30);
        jolt(4);
        cue(e.caught ? 'grab' : 'thud', e.caught ? 5 : 0);
        rings.push({ ...e.at, at: now, big: e.caught ? 26 : 38 });
        burst(e.at, e.caught ? '#9ccc65' : '#d6c08a', 8, 90, 4, e.caught);
        break;
      case 'step': {
        const d = w.move.mode === 'ride' ? 0 : away();
        if (d < 520) {
          jolt(d < 260 ? 3 : d < 400 ? 2 : 1);
          cue('heavy', -16);
        }
        break;
      }
      case 'huh':
        word(lord!, '?', 34, '#fff3bf', 74);
        cue('nibble', -5);
        break;
      case 'scrape':
        word(lord!, '!', 40, '#ff6b5e', 74);
        cue('roar', 2);
        break;
      case 'lost':
        word(lord!, '…', 32, '#ffffff', 74);
        break;
      case 'crash': {
        stop(100);
        jolt(14);
        cue('crack');
        cue('thud');
        if (e.pole !== null) fx.stumps.set(e.pole, { at: now, dir: lord!.dir });
        burst(e.pole === null ? lord! : w.poles[e.pole]!, '#9ccc65', 12, 200, 6, true);
        word(lord!, label('crash'), 24, '#ffe066', 70);
        break;
      }
      case 'gore':
        stop(70);
        jolt(12);
        cue('hurt');
        word(me, label('gore'), 26, '#ff8787', 44);
        word(lord!, label('huff'), 22, '#ffffff', 78);
        burst(me, '#ffffff', 9, 170, 4);
        break;
      case 'whip':
        cue('swing', 5);
        cue(e.hit ? 'crack' : 'dash');
        jolt(6);
        rings.push({
          x: e.at.x + Math.cos(e.aim) * 80,
          y: e.at.y + Math.sin(e.aim) * 80,
          at: now,
          big: 44,
        });
        burst(e.at, '#7fae50', 10, 220, 6, true);
        break;
      case 'flip':
        stop(180);
        jolt(16);
        cue('heavy', 4);
        fx.flipAt = now;
        word(e.at, label('whack'), 34, '#ffd43b', 84);
        burst(e.at, '#fff3bf', 14, 260, 5);
        break;
      case 'stomp':
        stop(40);
        jolt(8);
        cue('thud', -4);
        word(e.at, label('stomp'), 22, '#ffe066');
        break;
      case 'stone':
        cue('knock', -4);
        rings.push({ ...e.at, at: now, big: 60 });
        break;
      case 'hit':
        stop(e.by > 60 ? 70 : 35);
        jolt(e.by > 60 ? 9 : 5);
        cue(e.by > 40 ? 'heavy' : 'hit');
        if (e.by > 1) word(e.at, `${e.by}`, e.by > 60 ? 30 : 22, '#ffffff', 60 + ((now * 7) % 20));
        else word(e.at, label('tink'), 18, '#dee2e6', 60);
        burst(e.at, '#ffe8cc', 6, 150, 4);
        break;
      case 'swing':
        cue('swing');
        break;
      case 'bowl':
        stop(20);
        jolt(3);
        cue('hit', Math.min(14, e.n));
        burst(e.at, '#ffe066', 5, 150, 4);
        break;
      case 'pluck':
        cue('dig');
        jolt(2);
        burst(me, '#8a6237', 4, 80, 3.5);
        break;
      case 'scream':
        fx.screamAt = now;
        setOverPlace({ ground: 'under', sea: 0 });
        cue('roar', 12);
        jolt(6);
        break;
      case 'drop':
        cue('no');
        break;
      case 'cross':
        for (let i = 0; i < 11; i++)
          birds.push({
            x: me.x - 90 + ((i * 53) % 230),
            y: me.y - 300 - ((i * 31) % 60),
            at: now + i * 45,
          });
        cue('dash', 7);
        jolt(1);
        break;
      case 'hat':
        cue('dash', -6);
        break;
      case 'nohome':
        word(lord!, label('limp'), 20, '#d0ebff', 80);
        hint('nest', 5000);
        break;
      case 'notice':
        cue('roar');
        jolt(5);
        break;
      case 'freeze':
        setOverPlace({ ground: 'under', sea: 0 });
        cue('bubble', -8);
        break;
      case 'bolt':
        setOverPlace(null);
        cue('dash', 6);
        word(lord!, label('eek'), 28, '#d0ebff', 78);
        hint('block');
        break;
      case 'blocked':
        stop(60);
        jolt(9);
        cue('block');
        rings.push({ x: me.x, y: me.y, at: now, big: 54 });
        burst(lord!, '#d6c08a', 12, 180, 6);
        word(lord!, `${lord!.blocked}`, 38, '#ffe066', 78);
        break;
      case 'belly':
        fx.flipAt = now;
        cue('thud');
        jolt(8);
        hint('belly', 6000);
        break;
      case 'mount':
        cue('great');
        hint('ride');
        break;
      case 'root':
        fx.gotRoots += 1;
        cue('roar', 12 + fx.gotRoots * 2);
        say('root', `root.${fx.gotRoots}`);
        burst(e.at, '#8a6237', 7, 130, 4);
        break;
      case 'saved':
        cue('good');
        break;
      case 'gate':
        cue('great');
        break;
      default:
    }
  }

  function leanOf(id: number): Point {
    const m = w.move;
    if (m.mode === 'hug' && m.pole === id && !m.wait) {
      const p = w.poles[id]!;
      return { x: w.me.x - p.x, y: w.me.y - p.y };
    }
    const s = w.sway.filter((o) => o.pole === id).at(-1);
    if (!s) {
      const l = w.lord;
      const near =
        l &&
        l.mode === 'busy' &&
        l.stop === 2 &&
        l.stay > 0 &&
        Math.hypot(l.x - w.poles[id]!.x, l.y - w.poles[id]!.y) < 210;
      return near ? { x: Math.sin(now / 90) * 16, y: 0 } : { x: 0, y: 0 };
    }
    const t = w.t - s.at;
    const k = -Math.cos(t * 17) * Math.exp(-t * 3) * 78 * s.k;
    return { x: Math.cos(s.aim) * k, y: Math.sin(s.aim) * k * 0.8 };
  }

  /** 지금 땅에서 뜬 높이 */
  function heightOf(): number {
    const m = w.move;
    if (m.mode === 'air') return Math.sin(Math.min(1, m.t / m.sec) * Math.PI) * m.high;
    if (m.mode === 'knock') return Math.sin(Math.min(1, m.t / 0.42) * Math.PI) * 34;
    if (m.mode === 'hop') return Math.sin(Math.min(1, m.t / 0.2) * Math.PI) * 12;
    if (m.mode === 'hug' && m.wait) return 34;
    return 0;
  }

  /** 등에 진 산삼이 몸 뒤로 가는가 */
  const isBehind = () => Math.sin(w.me.dir) > -0.2;
  /** 등에 진 산삼들 */
  function drawPack(g: Ctx, high = 0) {
    const { me } = w;
    const packed = w.roots.filter((r) => r.at === 'back');
    const x = me.x - (Math.cos(me.dir) < 0 ? -1 : 1) * 9;
    for (const [i, r] of packed.entries())
      drawRoot(
        g,
        x + (i % 2 ? -7 : 5) * (packed.length > 1 ? 1 : 0),
        me.y - 12 - high - i * 7,
        now + r.id * 700,
        rootLook(),
      );
  }

  function drawMe(g: Ctx) {
    const { aim } = w;
    if (aim !== null && w.act !== 3 && w.move.mode === 'walk' && !carrying(w))
      drawReach(g, w.me, aim, SWORD.reach, SWORD.arc);
    const { me, move: m } = w;
    if (m.mode === 'ride') {
      drawRider(g, me.x, me.y, now, w.host ? load(w) : fx.gotRoots, 1, me.dir, me.moving);
      return;
    }
    const high = heightOf();
    shadow(g, me.x, me.y + 1, 11 * (1 - Math.min(0.5, high / 200)));
    if (m.mode === 'air') {
      // 바람 줄 셋
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = 3;
      g.lineCap = 'round';
      const a = Math.atan2(m.to.y - m.from.y, m.to.x - m.from.x);
      for (const s of [-1, 0, 1]) {
        const [bx, by] = [me.x - Math.sin(a) * s * 11, me.y - 16 - high + Math.cos(a) * s * 11];
        g.beginPath();
        g.moveTo(bx - Math.cos(a) * 20, by - Math.sin(a) * 20);
        g.lineTo(bx - Math.cos(a) * (44 + (s ? 0 : 18)), by - Math.sin(a) * (44 + (s ? 0 : 18)));
        g.stroke();
      }
    }
    const fast = me.running ? 55 : 75;
    const behind = isBehind();
    const back = { x: me.x - (Math.cos(me.dir) < 0 ? -1 : 1) * 9, y: me.y - 12 - high };
    const pack = () => {
      drawPack(g, high);
      if (w.act === 1 && (m.mode === 'air' || m.mode === 'hug'))
        drawPup(g, 'pup', back.x, back.y + 4, now, {
          face: Math.cos(me.dir) || 1,
          bare: true,
          k: 0.2,
        });
    };
    if (behind) pack();
    g.save();
    g.translate(me.x, me.y - 14 - high);
    if (m.mode === 'air')
      g.rotate((Math.cos(m.aim) < 0 ? -1 : 1) * 0.5 * Math.cos((m.t / m.sec) * Math.PI));
    else if (m.mode === 'knock') g.rotate((m.t / 0.42) * Math.PI * 2);
    else if (m.mode === 'roll') g.rotate((m.t / 0.19) * Math.PI * 2);
    else if (m.mode === 'dizzy') g.rotate(m.t < 0.55 ? Math.PI / 2 : 0);
    else if (m.mode === 'hug' && !m.wait) g.rotate(-Math.cos(m.aim) * 0.35);
    const capless = w.hat !== null && w.t - w.hat < 1.2;
    drawFigure(g, capless ? { ...HERO, hat: 'none' } : HERO, {
      step:
        m.mode === 'hug' && !m.wait
          ? Math.sin(now / 45) * 0.5
          : me.moving
            ? Math.sin(now / fast)
            : 0,
      look: Math.cos(me.dir),
      back: Math.sin(me.dir) < -0.75 && m.mode !== 'hug',
    });
    g.restore();
    if (capless) {
      // 모자가 콧김에 날아갔다 제자리로
      const q = (w.t - w.hat!) / 1.2;
      const far = Math.sin(q * Math.PI) * 42;
      g.save();
      g.translate(me.x + far, me.y - 33 - far * 0.7);
      g.rotate(q * Math.PI * 2);
      g.fillStyle = '#e0b04b';
      g.beginPath();
      g.ellipse(0, 0, 14, 4.5, 0, 0, Math.PI * 2);
      g.arc(0, -1, 7, Math.PI, 0);
      g.fill();
      g.restore();
    }
    if (!behind) pack();
    if (m.mode === 'dizzy')
      for (let i = 0; i < 3; i++) {
        const a = now / 160 + (i * Math.PI * 2) / 3;
        textAt(g, '★', me.x + Math.cos(a) * 16, me.y - 38 + Math.sin(a) * 5, 14, '#f5b301');
      }
    drawSwing(g);
  }

  function drawSwing(g: Ctx) {
    const { me, swing } = w;
    const age = swing ? (w.t - swing.at) / 0.2 : 1;
    if (swing && age < 1) {
      const r = swing.heavy ? 54 : 42;
      const half = swing.heavy ? Math.PI : (65 * Math.PI) / 180;
      g.globalAlpha = 1 - age * age;
      g.strokeStyle = '#ffffff';
      g.lineWidth = swing.heavy ? 13 : 9;
      g.lineCap = 'round';
      g.beginPath();
      const from = swing.dir - half;
      g.arc(me.x, me.y - 14, r, from, from + half * 2 * Math.min(1, age * 2.4));
      g.stroke();
      g.globalAlpha = 1;
    }
    const charge = w.charge === null ? 0 : Math.min(1, (w.t - w.charge) / 0.55);
    if (charge < 0.3) return;
    g.strokeStyle = charge >= 1 ? '#f59f00' : 'rgba(255,255,255,0.9)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(me.x, me.y - 16, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    g.stroke();
  }

  const rootLook = (): RootLook => {
    if (now - fx.screamAt < 900) return 'yell';
    if (w.end !== null) return 'tongue';
    const d = away();
    return d < 180 ? 'shut' : d < 420 ? 'wide' : 'hum';
  };

  function drawLord(g: Ctx) {
    const l = w.lord;
    if (!l || w.move.mode === 'ride') return;
    const lying = l.mode === 'flip' || l.mode === 'belly';
    const over = lying ? Math.min(1, (now - fx.flipAt) / 480) : 0;
    const resting = l.mode === 'busy' && l.stay > 0;
    const kind = resting ? (['eat', 'mud', 'rub', 'nap'] as const)[l.stop]! : null;
    const y = l.y + (kind === 'nap' ? 5 : 0);
    if (kind === 'mud') {
      g.fillStyle = 'rgba(94,70,44,0.75)';
      g.beginPath();
      g.ellipse(l.x, l.y + 2, 50, 20, 0, 0, Math.PI * 2);
      g.fill();
    }
    const rubbing = w.move.mode === 'rub' ? w.move.t : 0;
    drawBoar(g, l.x + (kind === 'rub' ? Math.sin(now / 90) * 7 : 0), y, now, {
      dir: kind === 'mud' ? now / 500 : l.dir,
      moving: l.moving,
      scrape: l.mode === 'scrape' || l.mode === 'freeze',
      shock: l.mode === 'freeze',
      over: kind === 'mud' ? (Math.floor(now / 1400) % 2 ? 1 : 0) : over,
      kick: lying || kind === 'mud' ? (l.mode === 'belly' ? (rubbing ? 1.6 : 0.25) : 1) : 0,
    });
    const top = l.y - 66;
    if (kind === 'nap' || l.mode === 'home')
      for (let i = 0; i < 3; i++) {
        const q = (now / 1800 + i / 3) % 1;
        g.globalAlpha = 1 - q;
        textAt(
          g,
          l.mode === 'home' ? '💧' : 'Z',
          l.x + 20 + q * 18,
          top + 22 - q * 30,
          13 + q * 9,
          '#fff',
        );
        g.globalAlpha = 1;
      }
    if (l.mode === 'huh') shout(g, '?', l.x, top - 2, 30, '#fff3bf');
    if (['scrape', 'pant', 'stalk', 'guard', 'rush', 'charge'].includes(l.mode))
      emojiAt(g, '💢', l.x + 26, top + 8, 19);
    if (['scrape', 'pant'].includes(l.mode) || (w.end !== null && w.act === 1)) {
      // 콧김 셋
      const q = (now % 270) / 270;
      for (const s of [-1, 1])
        disc(
          g,
          l.x + Math.cos(l.dir) * (34 + q * 26) - Math.sin(l.dir) * 8 * s,
          l.y - 20 + Math.sin(l.dir) * (22 + q * 26) + Math.cos(l.dir) * 8 * s,
          4 + q * 7,
          `rgba(255,255,255,${(0.8 * (1 - q)).toFixed(2)})`,
        );
    }
    if (l.mode === 'dazed' || (l.mode === 'flip' && over >= 1))
      for (let i = 0; i < 4; i++) {
        const a = now / 170 + (i * Math.PI) / 2;
        textAt(g, '★', l.x + Math.cos(a) * 30, top + 6 + Math.sin(a) * 8, 17, '#f5b301');
      }
    if (['bolt', 'skid', 'yield'].includes(l.mode)) {
      emojiAt(g, '💦', l.x - Math.cos(l.dir) * 34, top + 12, 21);
      if (l.mode === 'yield') shout(g, '…!', l.x, top - 6, 24, '#d0ebff');
    }
    if (l.mode === 'belly' && !w.rubbed) {
      const q = rubbing / RUB_SEC;
      if (q > 0) {
        g.strokeStyle = '#ffd43b';
        g.lineWidth = 6;
        g.beginPath();
        g.arc(l.x, l.y - 22, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * q);
        g.stroke();
        emojiAt(g, '❤️', l.x + Math.sin(now / 200) * 20, top - 10 - q * 14, 17);
      }
    }
    if (w.rubbed) emojiAt(g, '❤️', l.x, top - 8 - Math.abs(Math.sin(now / 240)) * 8, 24);
  }

  function pill(g: Ctx, text: string, y: number) {
    g.font = '800 15px system-ui, sans-serif';
    const wide = Math.min(fx.view.width - 16, g.measureText(text).width + 32);
    g.fillStyle = 'rgba(30,24,16,0.8)';
    g.beginPath();
    g.roundRect(fx.view.width / 2 - wide / 2, y - 16, wide, 32, 16);
    g.fill();
    textAt(g, text, fx.view.width / 2, y, 15, '#fff', false);
  }

  function drawAim(g: Ctx) {
    const at = aimed(w);
    if (at) {
      const kind = at.catch !== null ? 'catch' : at.bad ? 'bad' : 'ok';
      drawTarget(g, { x: w.me.x, y: w.me.y - 14 }, at.to, { kind, ready: at.ready, now, high: 60 });
      return;
    }
    const down = dropping(w);
    if (!down) return;
    const color = down.catch !== null ? '#ffd43b' : down.bad ? '#ff6b5e' : '#ffffff';
    g.fillStyle = 'rgba(24,30,14,0.4)';
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(down.to.x, down.to.y, 17, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  /** 먼지·잎·글자·새·말 */
  function drawBits(g: Ctx, box: { x: number; y: number; w: number; h: number }) {
    rings = rings.filter((r) => now - r.at < 420);
    for (const r of rings) {
      const q = (now - r.at) / 420;
      g.globalAlpha = 1 - q;
      g.strokeStyle = '#f3e6c0';
      g.lineWidth = 6 * (1 - q) + 1;
      g.beginPath();
      g.ellipse(
        r.x,
        r.y,
        r.big * (0.3 + q * 0.7),
        r.big * (0.3 + q * 0.7) * 0.6,
        0,
        0,
        Math.PI * 2,
      );
      g.stroke();
    }
    specks = specks.filter((s) => now - s.at < 620);
    for (const s of specks) {
      const t = (now - s.at) / 1000;
      g.globalAlpha = 1 - t / 0.62;
      const [x, y] = [s.x + s.vx * t, s.y + s.vy * t + 190 * t * t];
      if (s.leaf) {
        g.fillStyle = s.color;
        g.beginPath();
        g.ellipse(x, y, s.r * 1.7, s.r * 0.55, t * 9 + s.vx, 0, Math.PI * 2);
        g.fill();
      } else disc(g, x, y, s.r, s.color);
    }
    g.globalAlpha = 1;
    birds = birds.filter((b) => now - b.at < 2300);
    for (const [i, b] of birds.entries()) {
      const t = (now - b.at) / 1000;
      if (t < 0) continue;
      drawBird(g, b.x + (i % 2 ? 1 : -1) * t * 70, b.y + 120 - t * 190, now, i);
    }
    words = words.filter((o) => now - o.at < 850);
    for (const o of words) {
      const t = (now - o.at) / 850;
      const pop = t < 0.18 ? t * 7 : 1.26 - Math.min(0.26, (t - 0.18) * 1.4);
      g.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      shout(g, o.text, o.x, o.y - t * 26, o.size * pop, o.color);
    }
    g.globalAlpha = 1;
    if (now - fx.screamAt < 950 && (w.act === 1 || w.host)) {
      const t = (now - fx.screamAt) / 950;
      shout(
        g,
        label('scream'),
        w.me.x + Math.sin(now / 18) * 3,
        w.me.y - 74 - t * 16,
        26,
        '#ff6b5e',
      );
    }
    if (fx.said && now < fx.said.until) {
      const at = fx.said.who === 'boar' && w.lord ? w.lord : w.me;
      drawBubble(g, fx.said.text, at.x, at.y - (w.move.mode === 'ride' ? 108 : 62) - heightOf(), {
        ...box,
        y: box.y + 40,
      });
    }
  }

  /** 멧돼지가 화면 밖이면 가장자리에 있는 쪽을 알려 준다. 첫 장면은 쫓길 때만 */
  function drawWhere(g: Ctx) {
    const l = w.lord;
    if (
      !l ||
      w.move.mode === 'ride' ||
      ((w.act === 1 || w.host) && !isHunting(l) && !['bolt', 'skid'].includes(l.mode))
    )
      return;
    const at = edgeOf(
      {
        x: (l.x - fx.cam.x) * fx.cam.z + fx.view.width / 2,
        y: (l.y - fx.cam.y) * fx.cam.z + fx.view.height / 2,
      },
      fx.view,
    );
    if (!at) return;
    const color = isHunting(l) ? '#d43d3d' : '#6b4a2f';
    g.save();
    g.translate(at.x, at.y);
    g.rotate(at.dir);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(31, 0);
    g.lineTo(17, -11);
    g.lineTo(17, 11);
    g.fill();
    g.restore();
    disc(g, at.x, at.y, 21, color);
    disc(g, at.x, at.y, 17, '#fff6e0');
    emojiAt(g, '🐗', at.x, at.y, 22);
  }

  /** 멧돼지가 지나간 자리: 발자국과 쓰러진 대나무 */
  function trail(map: Pick<FieldDef, 'props'>, onto: Ctx | null) {
    const l = w.lord;
    if (!l) return;
    const last = fx.prints.at(-1);
    if (l.moving && (!last || Math.hypot(last.x - l.x, last.y - l.y) > 24)) {
      const p = { x: l.x, y: l.y, dir: l.dir, wet: l.mode === 'limp' };
      fx.prints.push(p);
      if (onto) drawPrint(onto, p.x, p.y, p.dir, p.wet);
    }
    if (!l.moving) return;
    for (const [i, p] of map.props.entries()) {
      if (p.kind !== 'bamboo' || fx.felled.has(i) || Math.hypot(p.x - l.x, p.y - l.y) > 26)
        continue;
      const dir = l.dir + (((i * 13) % 10) / 10 - 0.5) * 0.9;
      fx.felled.set(i, dir);
      if (onto) drawFelled(onto, p.x, p.y, dir);
      burst(p, '#7fae50', 4, 110, 5, true);
      if (away() < 420) cue('snap', -4 + (i % 5));
    }
  }

  /** 굵은 대나무와 산삼. busy = 싸움터가 떠 있어 나를 가리는지 볼 일이 없다 */
  function standing(g: Ctx, seen: (p: Point, up?: number) => boolean, busy: boolean): Item[] {
    const list: Item[] = [];
    const { me } = w;
    for (const p of w.poles) {
      if (!seen(p, 240)) continue;
      const s = fx.stumps.get(p.id);
      list.push({
        x: p.x,
        y: p.y - (w.move.mode === 'hug' && w.move.pole === p.id ? 0.5 : 0),
        lean: true,
        paint: () => {
          if (p.broken) return drawStump(g, p.x, p.y, s?.dir ?? 0, s ? (now - s.at) / 900 : 1);
          const was = g.globalAlpha;
          if (!busy && Math.abs(p.x - me.x) < 16 && p.y > me.y + 2 && p.y < me.y + 120)
            g.globalAlpha = was * 0.55;
          drawPole(g, p.x, p.y, leanOf(p.id), now);
          g.globalAlpha = was;
        },
      });
    }
    for (const r of w.roots) {
      if (r.at === 'back' || r.at === 'gone' || !seen(r, 60)) continue;
      const pull =
        w.move.mode === 'pick' && w.move.root === r.id && r.at === 'in' ? w.move.t / PICK.sec : 0;
      list.push({
        x: r.x,
        y: r.y,
        paint: () => {
          if (r.at === 'in') {
            // 멀리서도 눈에 띄게 붉은 빛이 숨쉰다
            const glow = 22 + Math.sin(now / 360) * 4;
            disc(g, r.x, r.y - 8, glow, 'rgba(255,212,120,0.28)');
          }
          drawRoot(g, r.x, r.y, now, r.at === 'in' ? 'in' : away() < 180 ? 'shut' : 'wide', pull);
        },
      });
    }
    return list;
  }

  return {
    fx,
    reset,
    tick,
    once,
    trail,
    standing,
    jolt,
    stop,
    word,
    burst,
    hint,
    say,
    away,
    see,
    leanOf,
    heightOf,
    drawMe,
    drawPack,
    isBehind,
    drawSwing,
    rootLook,
    drawLord,
    pill,
    drawAim,
    drawBits,
    drawWhere,
  };
}
