/** 대장간 장면(M9-104 §2.2·2.3): 넋을 쇠받침에 박게 하고 두들겨 칼에 밀어 넣는다 */
import { createRng } from '../../core/rng';
import type { HandId, SoulId } from '../../core/souls';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { Controls, type ButtonId, type ButtonLook } from '../duel/controls';
import { disc, textAt } from '../duel/draw';
import type { InputFrame, PadKey, Scene, SceneContext, StageView } from '../engine/types';
import { createFx, shout } from '../horde/fx';
import {
  alarm,
  drawAnvil,
  drawDoor,
  drawFloor,
  drawHammer,
  drawHearth,
  drawKnead,
  drawMoru,
  drawPath,
  drawPuddle,
  drawRoof,
  drawShelf,
  drawTool,
  drawTub,
  drawWindow,
  talk,
  tallOf,
} from './forgeArt';
import { drawGhost, drawLash, drawPancake, drawPour } from './ghostArt';
import {
  FORGE,
  GHOST,
  KNEAD,
  lureOf,
  ME,
  push,
  SPOTS,
  startKnead,
  startSmithy,
  stepKnead,
  stepSmithy,
  type ForgeEvent,
  type Knead,
  type Smithy,
} from './smithy';

export interface ForgeResult {
  /** 문이 뚫려 다시 한 수 */
  losses: number;
  /** 무기에 다 밀어 넣었나 */
  won: boolean;
}
export interface SmithyPlan {
  seed: string;
  /** 누구의 넋을 어느 무기에. 없으면 엄니를 칼에 */
  soul?: SoulId;
  hand?: HandId;
}
const ROOF_MS = 3000;
const DONE_MS = 1700;
const TITLE_MS = 1700;
const KEYS: readonly PadKey[] = ['up', 'down', 'right'];
const ARROWS = ['↑', '↓', '→'];

export function createForgeScene(
  plan: SmithyPlan,
  ctx: SceneContext<ForgeResult>,
): Scene<ForgeResult> {
  const calm = isCalm();
  const kind = plan.soul ?? 'tusk';
  const hand = plan.hand ?? 'sword';
  /** 넋마다 다른 글이 있으면 그것 */
  const own = (key: string) => (ctx.labels[`${key}.${kind}`] ? `${key}.${kind}` : key);
  const label = (key: string) => ctx.labels[own(key)] ?? key;
  const lure = lureOf(kind);
  const rng = createRng(plan.seed, 1);
  const controls = new Controls();
  controls.strides = true;
  controls.strip = false;
  controls.only = ['attack', 'dash', 'eat', 'run'];
  const fx = createFx();
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let s: Smithy = startSmithy(0, kind);
  let losses = 0;
  let mode: 'forge' | 'roof' | 'knead' = 'forge';
  let modeAt = 0;
  let knead: Knead | null = null;
  let done = false;
  let stopUntil = 0;
  let shake = { at: -1e9, k: 0 };
  let word: { text: string; who: 'moru' | 'soul'; until: number } | null = null;
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();
  /** 쇠받침이 튄 때, 문에 박힌 때 */
  let hopAt = -1e9;
  let bumpAt = -1e9;
  let finishedAt: number | null = null;
  let stepAt = 0;
  let scratchAt = 0;
  const frames: number[] = [];

  const wide = () => view.width > view.height;
  /** 싸움터를 화면 가운데에. 가로 화면은 높이가 480이다 */
  const at0 = () => ({
    x: view.width / 2 - 180,
    y: mode === 'knead' ? view.height / 2 - 300 : wide() ? view.height / 2 - 237 : 0,
  });
  const jolt = (k: number) => {
    if (now - shake.at > 160 || k >= shake.k) shake = { at: now, k };
  };
  const stop = (ms: number) => (stopUntil = Math.max(stopUntil, now + ms));
  const say = (key: string, who: 'moru' | 'soul' = 'moru', ms = 1700) =>
    (word = { text: label(key), who, until: now + ms });
  const onView = (p: { x: number; y: number }) => ({ x: at0().x + p.x, y: at0().y + p.y });
  const hint = (key: string, ms = 2500, at?: { x: number; y: number }) => {
    if (told.has(key)) return;
    told.add(key);
    tip = { text: label(key), until: now + ms };
    ctx.teach?.(key.replace('Key', ''), at && { ...onView(at), r: 44 });
  };
  const turn = (next: typeof mode) => {
    mode = next;
    modeAt = now;
    controls.take();
  };

  function see(e: ForgeEvent) {
    switch (e.type) {
      case 'hail':
        say('moru.hail', 'moru', 2300);
        ctx.teach?.(kind === 'tusk' ? 'hail' : `hail.${kind}`, { ...onView(lure), r: 48 });
        fx.ring('good', -3);
        break;
      case 'tell':
        fx.ring(e.what === 'charge' ? 'roar' : 'hurt', e.what === 'charge' ? 6 : -4);
        if (e.what === 'charge') word = { text: label('soul.oink'), who: 'soul', until: now + 700 };
        break;
      case 'snort':
        say('soul.snort', 'soul', 1300);
        fx.ring('no', -5);
        fx.cloud({ x: e.x + 14, y: e.y }, 9);
        break;
      case 'huff':
        fx.ring('no', 2);
        break;
      case 'what':
        say('soul.what', 'soul', 800);
        fx.ring('no', 6);
        stop(40);
        break;
      case 'clang':
        stop(120);
        jolt(12);
        if (kind === 'scale') fx.ring('splash', -2);
        else {
          hopAt = now;
          fx.ring('bell', -2);
        }
        fx.ring('crack', 2);
        fx.wave(lure, 74, '#ffe066', 9);
        fx.burst(e, '#ffd43b', 12, 250, 7, true);
        hint('tip.hit', 2500, s.soul);
        break;
      case 'lash':
        fx.ring('throw', 5);
        break;
      case 'burnt':
        stop(60);
        jolt(6);
        fx.ring('sizzle', 4);
        say('soul.burnt', 'soul', 1100);
        fx.burst(e, '#ff922b', 10, 200, 5);
        break;
      case 'pour':
        fx.ring('splash', 4);
        break;
      case 'steam':
        fx.ring('sizzle', -2);
        say('soul.steam', 'soul', 1000);
        for (const i of [-1, 0, 1]) fx.cloud({ x: e.x + i * 16, y: e.y - 8 }, 18);
        break;
      case 'slip':
        fx.ring('bubble', -2);
        fx.splash(e, 0.8);
        say('moru.slip', 'moru', 2000);
        break;
      case 'dent':
        stop(e.heavy ? 70 : 20);
        jolt(e.heavy ? 8 : 2);
        fx.ring(e.heavy ? 'heavy' : 'knock', e.heavy ? 0 : e.n);
        fx.burst(e, '#d8f1ff', e.heavy ? 9 : 4, e.heavy ? 230 : 150, 4);
        if (e.heavy) fx.wave(e, 46, '#ffffff', 7);
        break;
      case 'bonk':
        fx.ring('bubble', 3);
        fx.wave(e, 26, 'rgba(127,212,255,0.8)', 4);
        break;
      case 'flat':
        stop(90);
        jolt(9);
        fx.ring('snap', -4 + e.level * 3);
        fx.word(e, label(`flat.${e.level}`), 26, '#ffe066', 40);
        break;
      case 'pan':
        fx.ring('great');
        hint('tip.lift', 6000, s.soul);
        break;
      case 'lift':
        fx.ring('grab');
        hint('tip.anvil', 5000, FORGE.anvil);
        break;
      case 'door':
        bumpAt = now;
        stop(80);
        jolt(10);
        fx.ring('crack', -3);
        fx.burst({ x: e.x, y: e.y - 20 }, '#c79a63', 11, 210, 6);
        if (e.n < FORGE.door.most) {
          say('moru.door');
          hint('tip.door', 3200);
        }
        break;
      case 'tip':
        jolt(6);
        fx.ring(e.id === 'tub' ? 'splash' : 'crack', e.id === 'tub' ? -3 : 4);
        if (e.id === 'tub') fx.splash(e, 1.6);
        else fx.burst(e, '#aeb6c0', 8, 190, 5);
        break;
      case 'fire':
        jolt(5);
        fx.ring('sizzle');
        fx.flame(e, s.soul.dir + Math.PI);
        break;
      case 'kick':
        fx.ring('knock', 7);
        break;
      case 'spit':
        fx.ring('throw');
        break;
      case 'hurt':
        stop(50);
        jolt(5);
        fx.ring('hurt');
        fx.burst(e, '#ffe066', 6, 170, 5, true);
        break;
      case 'thump':
        jolt(4);
        fx.ring('thud');
        fx.cloud(e, 16);
        break;
      case 'swing':
        fx.ring('swing');
        break;
      case 'roll':
        fx.ring('dash');
        break;
      case 'lost':
        fx.ring('lost');
        fx.burst(e, '#ffe9b0', 14, 280, 7);
        break;
      case 'won':
        stop(60);
        jolt(8);
        fx.ring('sizzle', 3);
        fx.ring('bell', 4);
        fx.wave(FORGE.anvil, 110, '#ffffff', 12);
        break;
      default:
    }
  }

  function updateForge(input: InputFrame, dt: number) {
    controls.only =
      s.soul.does === 'flap' ? ['attack', 'dash', 'eat', 'run'] : ['attack', 'dash', 'run'];
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    if (now < stopUntil) return;
    const k = controls.take();
    stepSmithy(
      s,
      {
        x: k.moveX,
        y: k.moveY,
        run: controls.running,
        attack: k.attackPressed,
        held: k.attackHeld,
        dash: k.dash,
        pick: k.eat,
      },
      rng,
      dt,
    );
    for (const e of s.events.splice(0)) see(e);
    // 누르는 쪽을 바라본다
    if (controls.cursor && !s.me.moving && !s.me.dash) {
      const o = at0();
      s.me.dir = Math.atan2(controls.cursor.y - o.y - s.me.y, controls.cursor.x - o.x - s.me.x);
    }
    if (s.me.moving && now - stepAt > 300) {
      stepAt = now;
      fx.cloud({ x: s.me.x, y: s.me.y + 14 }, 6);
    }
    // 덤비기 전에 발을 긁는다
    if (s.soul.does === 'aim' && now - scratchAt > 150) {
      scratchAt = now;
      fx.cloud({ x: s.soul.x - Math.cos(s.soul.dir) * 20, y: s.soul.y + 15 }, 7);
    }
    if (s.over && s.t === s.overAt) modeAt = now;
    if (s.over === 'won' && now - modeAt > 700) {
      knead = startKnead(rng);
      fx.clear();
      turn('knead');
      hint(controls.touch ? 'tip.push' : 'tip.pushKey', 5000);
    } else if (s.over === 'lost' && now - modeAt > 650) {
      fx.clear();
      turn('roof');
    }
    if (s.over) s.t += dt;
  }
  function updateKnead(input: InputFrame, dt: number) {
    const k = knead!;
    if (finishedAt !== null) {
      if (now - finishedAt > DONE_MS && !done) {
        done = true;
        ctx.finish({ losses, won: true });
      }
      return;
    }
    if (now < stopUntil) return;
    stepKnead(k, rng, dt);
    const o = at0();
    let hit: number | null = null;
    for (const p of input.pad?.pressed ?? []) {
      const near = SPOTS.map((q, i) => ({
        i,
        d: Math.hypot(p.x - o.x - q.x, p.y - o.y - q.y),
      })).sort((a, b) => a.d - b.d)[0]!;
      if (near.d < KNEAD.near) hit = near.i;
    }
    for (const key of input.pad?.keyPressed ?? []) {
      controls.touch = false;
      const i = KEYS.indexOf(key);
      if (i >= 0) hit = i;
    }
    if (hit === null) return;
    if (!push(k, hit, rng)) {
      fx.ring('no', 2);
      return;
    }
    const p = SPOTS[hit]!;
    stop(40);
    jolt(4);
    fx.ring('knock', [0, 4, 7][k.done - 1]!);
    fx.wave(p, 44, '#ffe066', 8);
    fx.burst(p, '#ffa94d', 8, 210, 5);
    if (k.done >= KNEAD.need) {
      finishedAt = now;
      tip = null;
      fx.ring('great');
      fx.wave({ x: 180, y: 300 }, 190, '#ffffff', 14);
      fx.burst({ x: 180, y: 300 }, '#fff3bf', 18, 330, 8, true);
    }
  }

  // ── 그리기 ─────────────────────────────────────────

  function drawMe(g: Ctx) {
    const { me } = s;
    const dizzy = s.t < me.star;
    shadow(g, me.x, me.y + 14, 13);
    const q = me.charge === null || !controls.attackHeld ? 0 : (s.t - me.charge) / ME.heavyMs;
    if (q > 0.25) {
      g.strokeStyle = q >= 1 ? '#ffe066' : 'rgba(255,255,255,0.75)';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(me.x, me.y, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, q));
      g.stroke();
    }
    g.save();
    g.translate(me.x, me.y);
    if (me.dash) g.rotate(((s.t - me.dash.at) / ME.dash.ms) * Math.PI * 2);
    drawFigure(g, HERO, {
      look: Math.cos(me.dir),
      step: me.moving ? Math.sin(now / (me.running ? 55 : 80)) : 0,
      back: Math.sin(me.dir) < -0.8 && !me.swing,
      blink: dizzy,
    });
    if (!me.hold && !me.dash) {
      const w = me.swing ? (s.t - me.swing.at) / 170 : 2;
      drawHammer(
        g,
        me.swing && w < 1.6 ? me.swing.dir : me.dir,
        w < 1.6 ? Math.min(1, w) : null,
        Math.min(1, q),
        !!me.swing?.heavy && w < 1.6,
      );
    }
    g.restore();
    if (dizzy) shout(g, '★', me.x + Math.cos(now / 90) * 14, me.y - 24, 15, '#ffe066');
  }
  function drawSoul(g: Ctx) {
    const { soul } = s;
    if (s.over === 'lost') return;
    if (soul.does === 'flap' || soul.does === 'held') {
      const hop = soul.does === 'flap' ? Math.abs(Math.sin(now / 130)) * 8 : 0;
      if (soul.does === 'flap') {
        shadow(g, soul.x, soul.y + 14, 30);
        disc(g, soul.x, soul.y + 6, 38 + Math.sin(now / 120) * 4, 'rgba(255,224,102,0.28)');
      }
      drawPancake(g, soul.x, soul.y + 6 - hop, now, kind);
      return;
    }
    const fast = ['charge', 'zip', 'tipGo', 'doorGo'].includes(soul.does);
    const aims = ['aim', 'tipAim', 'doorAim'].includes(soul.does);
    const q = aims ? (s.t - soul.at) / (soul.until - soul.at) : 0;
    // 두꺼비는 폴짝폴짝 다닌다
    const leap =
      kind === 'tongue' && ['roam', 'sidle', 'tipWalk', 'doorWalk'].includes(soul.does)
        ? Math.abs(Math.sin(now / 150)) * 11
        : 0;
    if (s.lash)
      drawLash(
        g,
        s.lash,
        { x: soul.x + Math.cos(soul.dir) * 12, y: soul.y + 2 },
        now,
        soul.does === 'zip',
      );
    drawGhost(g, soul.x, soul.y - leap - (soul.does === 'stuck' ? 6 : 0), now, {
      kind,
      tall: tallOf(soul.flat),
      dir: soul.does === 'stuck' && Math.sin(now / 70) > 0 ? Math.PI - soul.dir : soul.dir,
      mood:
        soul.does === 'dizzy'
          ? 'dizzy'
          : soul.does === 'what'
            ? 'what'
            : soul.does === 'sidle'
              ? 'puff'
              : soul.does.startsWith('door')
                ? 'door'
                : 'mad',
      burning: s.t < soul.burning,
      shiver: calm ? 0 : soul.does === 'stuck' ? 1 : q,
      fast,
      hit: s.t - soul.flinch,
    });
  }

  const hailing = () =>
    word?.who === 'moru' && word.text === label('moru.hail') && now < word.until;
  function drawForge(g: Ctx) {
    const { soul } = s;
    drawFloor(g);
    drawDoor(g, s.cracks, s.over === 'lost');
    drawWindow(g, now, ['aim', 'charge', 'lash', 'pour'].includes(soul.does));
    drawPuddle(g, s.wet - s.t, now);
    if (soul.does === 'aim') drawPath(g, s, Math.min(1, (s.t - soul.at) / (soul.until - soul.at)));
    if (soul.does === 'doorAim') drawPath(g, s, Math.min(1, (s.t - soul.at) / GHOST.tell.door));
    if (s.pour) drawPour(g, s.pour, s.t, now);
    fx.under(g);
    const call = hailing() || !told.has('tip.hit');
    drawHearth(g, now, call && kind === 'scale');
    drawTub(g, s.tipped.has('tub'));
    drawShelf(g, s.tipped.has('rack'));
    const hq = (now - hopAt) / 420;
    const rows = [
      {
        y: FORGE.anvil.y,
        draw: () =>
          drawAnvil(g, now, hq < 1 ? Math.sin(hq * Math.PI) * 30 : 0, call && kind !== 'scale'),
      },
      { y: soul.y, draw: () => drawSoul(g) },
      { y: s.me.y, draw: () => drawMe(g) },
    ].sort((a, b) => a.y - b.y);
    if (s.over !== 'lost') {
      const b = Math.max(0, 1 - (now - bumpAt) / 300);
      drawMoru(g, now, b, hailing());
    }
    for (const t of s.tools) drawTool(g, t);
    for (const r of rows) r.draw();
    if (s.me.hold) drawSoul(g);
    if (soul.does === 'doorAim' || soul.does === 'doorWalk') alarm(g, FORGE.door.x, 26, now);
    fx.over(g);
    if (word && now < word.until) {
      if (word.who === 'moru') talk(g, word.text, FORGE.door.x, FORGE.top - 20);
      else talk(g, word.text, soul.x, soul.y - 28);
    }
  }
  function buttons(): Partial<Record<ButtonId, ButtonLook>> {
    const { me } = s;
    const q = me.charge === null || !controls.attackHeld ? 0 : (s.t - me.charge) / ME.heavyMs;
    return {
      attack: { on: !me.hold, title: label('hit'), ...(q > 0.25 && { energy: Math.min(1, q) }) },
      dash: { on: s.t >= me.dashReady && !me.hold, title: label('roll') },
      ...(s.soul.does === 'flap' && {
        eat: {
          on: true,
          title: label('lift'),
          color: '#e59a00',
          beat: 1.05 + Math.sin(now / 120) * 0.05,
        },
      }),
      run: {
        on: controls.running,
        title: label('run'),
        ...(controls.running && { color: '#2f8f5b' }),
      },
    };
  }
  function pill(g: Ctx, str: string, y: number) {
    g.font = '800 15px system-ui, sans-serif';
    const w = g.measureText(str).width + 28;
    g.fillStyle = 'rgba(20,16,26,0.88)';
    g.beginPath();
    g.roundRect(view.width / 2 - w / 2, y - 16, w, 32, 11);
    g.fill();
    textAt(g, str, view.width / 2, y + 1, 15, '#ffffff', false);
  }

  return {
    update(dt: number, input: InputFrame, at: number) {
      if (done) return;
      now = at;
      fx.tick(now);
      if (mode === 'forge') updateForge(input, dt);
      else if (mode === 'knead') updateKnead(input, dt);
      else {
        controls.read(input, { bomb: false, pet: false, aim: true }, now);
        const skip = controls.started && now - modeAt > 900;
        controls.take();
        if (now - modeAt > ROOF_MS || skip) {
          losses++;
          s = startSmithy(losses, kind);
          s.hailed = true;
          turn('forge');
          say('moru.again', 'moru', 2600);
        }
      }
    },
    render(g: Ctx, stageView: StageView) {
      view = stageView;
      controls.place(view.width, view.height);
      const t = performance.now();
      frames.push(t);
      while (frames.length > 1 && t - frames[0]! > 1000) frames.shift();
      g.fillStyle = '#1b1418';
      g.fillRect(0, 0, view.width, view.height);
      if (mode === 'roof') {
        drawRoof(g, view.width, view.height, now - modeAt, now, kind);
        return;
      }
      const o = at0();
      const q = 1 - (now - shake.at) / 260;
      const k = q > 0 && !calm ? shake.k * q : 0;
      g.save();
      g.translate(o.x + Math.sin(now / 13) * k, o.y + Math.cos(now / 11) * k * 0.7);
      if (mode === 'forge') drawForge(g);
      else {
        const end = finishedAt === null ? 0 : Math.min(1, (now - finishedAt) / DONE_MS + 0.01);
        drawKnead(g, knead!, now, end, controls.touch ? null : ARROWS[knead!.spot]!, hand);
        fx.over(g);
        if (end > 0) {
          shout(g, label('forged'), 180, 200, 30, '#ffe8a3');
          talk(g, label('moru.won'), 180, 408, 16);
        }
      }
      g.restore();
      if (mode === 'forge' && !s.over) controls.draw(g, buttons());
      // 쇠받침에 올린 뒤 하얗게 번지며 칼로 당겨진다
      const white =
        s.over === 'won' && mode === 'forge'
          ? (now - modeAt - 350) / 350
          : mode === 'knead'
            ? 1 - (now - modeAt) / 350
            : 0;
      if (white > 0) {
        g.fillStyle = `rgba(255,246,224,${Math.min(1, white).toFixed(2)})`;
        g.fillRect(0, 0, view.width, view.height);
      }
      if (tip && now < tip.until)
        pill(g, tip.text, wide() ? view.height - 26 : mode === 'knead' ? 470 : 500);
      if (mode === 'forge' && now < TITLE_MS && losses === 0) {
        g.globalAlpha = Math.max(0, Math.min(1, now / 200, (TITLE_MS - now) / 350));
        shout(g, label('forge'), view.width / 2, view.height * 0.4, 38, '#fff6df');
        shout(g, label('forge.sub'), view.width / 2, view.height * 0.4 + 38, 16, '#ffe8b0');
        g.globalAlpha = 1;
      }
    },
    currentResult: () => ({ losses, won: finishedAt !== null }),
    inspect: () => ({
      mode,
      t: s.t,
      over: s.over,
      losses,
      cracks: s.cracks,
      me: { ...s.me },
      soul: { ...s.soul },
      tools: s.tools.length,
      kind,
      lash: s.lash && { ...s.lash },
      pour: s.pour && { ...s.pour },
      knead: knead && {
        spot: knead.spot,
        done: knead.done,
        x: SPOTS[knead.spot]!.x + at0().x,
        y: SPOTS[knead.spot]!.y + at0().y,
      },
      fps: frames.length,
    }),
  };
}
