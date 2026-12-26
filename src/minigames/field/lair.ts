/**
 * 숲의 주인이 사는 필드(M9-98): 첫 판(`minigames/wild`)의 대나무·산삼·멧돼지를 진짜 숲에 얹는다.
 * 걷기·칼·돌·다른 적은 필드(index.ts)가 맡고, 껴안고 날고 뽑고 타는 동안만 여기서 나를 움직인다.
 */
import { cue } from '../../audio/cue';
import type { Action } from '../../core/actions';
import { bigPay } from '../../core/wild';
import type { LordPlan } from '../../core/wildPlan';
import type { FieldDef } from '../../data/schema';
import type { Ctx } from '../../gfx/figure';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { standNear } from '../wild/leap';
import { textAt } from '../duel/draw';
import type { ButtonId, ButtonLook } from '../duel/controls';
import type { InputFrame, StageView } from '../engine/types';
import { drawFelled, drawGate, drawNest, drawPrint } from '../wild/art';
import { MOUTH_Y, NEST, STOPS } from '../wild/forest';
import { frameAll } from '../wild/frame';
import { isHunting, LORD, LOUD, makeLord, setMode, type Lord } from '../wild/lord';
import {
  aimed,
  dismount,
  dropOne,
  dropping,
  hostWild,
  inWhip,
  load,
  PICK,
  slash,
  step,
  useOf,
  type Host,
  type PlayInput,
  type Root,
} from '../wild/play';
import { createShow, type Item } from '../wild/show';

/** 형님 대접을 받으면 이만큼 앞에서, 무서워하는 놈은 이만큼 앞에서 알아챈다 */
const NOTICE = { 3: 340, 4: 230 } as const;
/** 이만큼 안에 멧돼지가 있으면 다른 적은 달아난다 */
const DREAD = 340;
/** 어귀에서 기다리는 자리와 물고 온 산삼 */
const WAIT: Point = { x: 566, y: 1290 };
const GIFT: Point = { x: 466, y: 1304 };
/** 새 떼가 날아오르는 선 */
const DEEP_IN = 1000;
const GATE = { sec: 6.4, pick: 2.6, tap: 1.5 } as const;
const TOP_TIP = 84;
const COLORS = {
  pull: '#4f8a2f',
  pick: '#8a6237',
  rub: '#c2255c',
  mount: '#c2255c',
} as const;

export interface Walker extends Point {
  dir: number;
  moving: boolean;
}
/** 앞장서 멧돼지를 모는 펫 */
export interface Herder extends Point {
  face: number;
  moving: boolean;
}
export type Lair = ReturnType<typeof createLair>;

export function createLair(
  plan: LordPlan,
  map: FieldDef,
  label: (key: string) => string,
  tell: (action: Action) => boolean,
  /** 이때까지는 필드의 첫 안내가 떠 있어 말을 아낀다 */
  hush: () => boolean = () => false,
) {
  const { def, rank } = plan;
  const bold = rank >= 3;
  const roots: Omit<Root, 'id'>[] = def.roots.map(([x, y], i) => ({
    x,
    y,
    at: plan.ready[i] ? 'in' : 'gone',
  }));
  function begin(): Lord | null {
    if (plan.at !== 'here') return null;
    if (rank === 5) {
      const gift = roots.find((r) => r.at === 'in');
      if (gift) Object.assign(gift, GIFT, { at: 'ground' });
      return { ...makeLord(WAIT, 2), mode: 'belly', dir: Math.PI };
    }
    const hp = LORD.max * (1 - plan.hurt);
    const l = { ...makeLord(STOPS[bold ? 2 : 1], bold ? 2 : 1), hp };
    if (!bold && hp <= LORD.max * LORD.limpAt)
      Object.assign(l, NEST, { mode: 'home', hp: Math.max(hp, LORD.max * LORD.floor) });
    return l;
  }
  const host: Host = { hold: plan.hold, away: bold || plan.at === 'none', said: [] };
  const w = hostWild(map, bold ? 3 : 2, host, begin(), roots);
  if (rank === 5) w.rubbed = true;
  const show = createShow(w, label);
  const { fx, once, hint, say, see, away } = show;
  let now = 0;
  /** 싸우는 동안 숲에서 사라져 있는 멧돼지 */
  let held: Lord | null = null;
  let told = LORD.max * (1 - plan.hurt);
  let gateAt: number | null = null;
  let greeted = false;
  const teach = plan.teach;
  const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

  const riding = () => w.move.mode === 'ride';
  const busy = () => w.move.mode !== 'walk';
  const aloft = () => ['hug', 'air', 'hop', 'knock'].includes(w.move.mode);
  /** 화면에 둘 다 담아야 하는 때 */
  function facing(): boolean {
    const l = w.lord;
    if (!l || riding() || bold) return false;
    const on = isHunting(l) || l.mode === 'flip' || l.mode === 'dazed';
    return away() < (on ? 620 : aloft() ? 420 : 0);
  }

  /** 펫이 멧돼지를 몰고 있나 */
  const herds = () =>
    bold && !riding() && ['meet', 'freeze', 'bolt', 'skid'].includes(w.lord?.mode ?? '');

  function meet() {
    const l = w.lord;
    if (!l || l.mode !== 'busy' || !bold || rank === 5 || w.move.mode === 'air') return;
    if (away() > NOTICE[rank as 3 | 4]) return;
    if (rank === 4) setMode(l, 'yield');
    else if (plan.fresh) {
      setMode(l, 'meet');
      see({ type: 'notice' });
    } else {
      // 전에 겪어 봤다. 보자마자 튄다
      setMode(l, 'freeze');
      l.t = LORD.freeze;
    }
  }

  /** 때가 되면 한 번씩만 하는 말과 안내 */
  function talk() {
    const { me, lord: l } = w;
    if (fx.screamAt > 0 && now - fx.screamAt > 950 && once('scream')) {
      cue('thud', -8);
      show.jolt(6);
    }
    if (!l && plan.at === 'sign' && me.y < DEEP_IN && once('cross')) {
      see({ type: 'cross' });
      cue('heavy', -16);
      hint('sign', 5000);
    }
    const n = load(w);
    if (n > 0 && l && now - fx.screamAt > 1600) {
      if (away() < 190 && once('shut')) say('root', 'root.shut');
      else if (away() < 430 && once('wide')) say('root', 'root.wide');
      if (isHunting(l)) hint('flee', 3500);
    }
    if (n >= w.host!.hold && w.roots.some((r) => r.at === 'in' && gap(r, me) < PICK.reach + 20))
      hint('full', 4000);
    if (l?.mode === 'home' && away() < 190) hint('den', 5000);
    if (!teach) return;
    if (w.leaps === 0 && useOf(w) === 'pull' && w.move.mode === 'walk') hint('pull', 5000);
    if (w.move.mode === 'hug' && w.leaps === 0) hint('back', 5000);
    if (w.roots.some((r) => r.at === 'in' && gap(r, me) < 110)) hint('root', 4500);
    if (!l || bold) return;
    if (!isHunting(l) && l.mode === 'busy' && away() < 330) hint('still', 4500);
    if (isHunting(l) && away() < 420) hint('whip', 5000);
    if (w.move.mode === 'hug' && w.creak > 0 && away() < 300) hint('snap', 4000);
    if (l.mode === 'flip') hint('beat', 2600);
  }

  /** 한 걸음. me는 발밑이고, 내가 나를 움직였으면 고쳐 준다. pet은 멧돼지를 몰 펫 */
  function tick(dt: number, at: number, me: Walker, input: PlayInput, pet: Herder | null) {
    now = at;
    show.tick(at);
    if (!greeted) {
      greeted = true;
      tell({ type: 'field/lord', ...(plan.at === 'here' && !bold && { rank }) });
    }
    const was = busy();
    if (!was) Object.assign(w.me, { x: me.x, y: me.y, dir: me.dir, moving: me.moving });

    if (!pet) w.pals = [];
    else if (!herds() || !w.pals[0])
      w.pals = [{ kind: 'tiger', x: pet.x, y: pet.y, face: 1, moving: false, scared: false }];
    if (riding() && input.tapUse) {
      // 산삼 곁이면 그 옆으로 뛰어내려, 누르던 채로 뽑는다
      const root = byRoot();
      dismount(w);
      if (root) Object.assign(w.me, standNear(w.walk, { x: root.x - 16, y: root.y + 12 }));
    } else {
      meet();
      step(w, input, dt);
    }
    for (const e of w.events) {
      see(e);
      if (e.type === 'gore') tell({ type: 'field/lord', gored: true });
      if (e.type === 'bolt' || e.type === 'belly') tell({ type: 'field/lord', rank });
    }
    if (!hush()) talk();
    if (was || busy()) {
      me.x = w.me.x;
      me.y = w.me.y;
      me.dir = w.me.dir;
      me.moving = w.me.moving;
    }
    if (pet && herds() && w.pals[0]) {
      const { x, y, face, moving } = w.pals[0];
      Object.assign(pet, { x, y, face, moving });
    }
    const hp = w.lord?.hp ?? told;
    if (hp < told) tell({ type: 'field/lord', hurt: Math.min(1, 1 - hp / LORD.max) });
    told = Math.min(told, hp);
  }

  /** 볼 곳(화면 가운데)과 배율. 여느 걷기면 null */
  function look(view: StageView): (Point & { z: number; speed: number }) | null {
    const { me, move, lord: l } = w;
    const narrow = view.width < 520;
    if (l?.mode === 'freeze' && plan.fresh)
      return { x: (l.x + me.x) / 2, y: (l.y + me.y) / 2, z: 1.3, speed: 5.6 };
    if (l?.mode === 'meet')
      return { x: (l.x + me.x) / 2, y: (l.y + me.y) / 2 + 20, z: 0.86, speed: 4.4 };
    if (l && facing()) {
      const to = move.mode === 'air' ? dropping(w)!.to : null;
      return { ...frameAll(me, to ? [l, to] : [l], view), speed: 6.4 };
    }
    const mid = (to: Point) => (to.y > me.y ? 0.38 : 0.55);
    const at = aimed(w);
    const to = at?.to ?? dropping(w)?.to;
    if (to)
      return {
        x: me.x + (to.x - me.x) * 0.5,
        y: me.y + (to.y - me.y) * mid(to) + 30,
        z: at ? 1 - Math.max(0, at.pull) * (narrow ? 0.3 : 0.16) : fx.cam.z,
        speed: 6,
      };
    if (move.mode === 'ride')
      return {
        x: me.x + Math.cos(me.dir) * 50,
        y: me.y + Math.sin(me.dir) * 90,
        z: 0.9,
        speed: 5,
      };
    return null;
  }

  /** 땅에 구워 넣는 것: 둥지, 발자국, 쓰러진 대나무 */
  function bake(g: Ctx) {
    drawNest(g, NEST.x, NEST.y);
    for (const p of fx.prints) drawPrint(g, p.x, p.y, p.dir, p.wet);
    for (const [i, dir] of fx.felled) drawFelled(g, map.props[i]!.x, map.props[i]!.y, dir);
  }

  function hpBar(g: Ctx) {
    const l = w.lord;
    if (!l || bold || l.hp >= LORD.max || ['home', 'limp'].includes(l.mode)) return;
    const [x, y, wide] = [l.x - 34, l.y + 16, 68];
    g.fillStyle = 'rgba(30,24,16,0.75)';
    g.fillRect(x - 2, y - 2, wide + 4, 10);
    g.fillStyle = '#d43d3d';
    g.fillRect(x, y, wide * (l.hp / LORD.max), 6);
    // 여기까지 깎으면 둥지로 물러난다
    g.fillStyle = '#ffe066';
    g.fillRect(x + wide * LORD.limpAt - 1, y - 2, 2, 10);
  }
  function items(g: Ctx, seen: (p: Point, up?: number) => boolean, fighting: boolean): Item[] {
    const list = show.standing(g, seen, fighting);
    const l = w.lord;
    if (l && !riding() && seen(l))
      list.push({
        x: l.x,
        y: l.y,
        lean: true,
        paint: () => {
          show.drawLord(g);
          hpBar(g);
        },
      });
    return list;
  }

  /** 어두운 가장자리(비명과 눈싸움), 화면 밖 멧돼지, 안내 */
  function over(g: Ctx, view: StageView) {
    const { width: vw, height: vh } = view;
    const hush = now - fx.screamAt < 1000 ? 1 - Math.max(0, (now - fx.screamAt - 800) / 200) : 0;
    const stare = plan.fresh && w.lord?.mode === 'freeze' ? Math.min(1, w.lord.t / 0.15) : 0;
    const dark = Math.max(hush, stare) * 0.6;
    if (dark > 0) {
      const v = g.createRadialGradient(vw / 2, vh * 0.48, vw * 0.24, vw / 2, vh * 0.48, vh * 0.62);
      v.addColorStop(0, 'rgba(12,10,20,0)');
      v.addColorStop(1, `rgba(12,10,20,${dark.toFixed(2)})`);
      g.fillStyle = v;
      g.fillRect(0, 0, vw, vh);
    }
    show.drawWhere(g);
    if (fx.tip && now < fx.tip.until) show.pill(g, fx.tip.text, TOP_TIP);
  }

  /** 지금 단추가 하는 일. 필드의 일이 먼저면 부르지 않는다 */
  /** 타고 가다 닿은 산삼 */
  const byRoot = () =>
    load(w) < w.host!.hold && w.roots.find((r) => r.at === 'in' && gap(r, w.me) < PICK.reach + 30);

  function buttons(drops: boolean): Partial<Record<ButtonId, ButtonLook>> {
    const use = useOf(w);
    const beat = 1 + Math.max(0, Math.sin(now / 120)) * 0.1;
    const { move } = w;
    if (move.mode === 'ride')
      return byRoot()
        ? { eat: { on: true, title: label('use.pick'), color: COLORS.pick, beat } }
        : { eat: { on: true, title: label('use.off'), color: '#6b6257' } };
    const bent = move.mode === 'hug' && w.creak > 0 && !bold;
    const hit = inWhip(w);
    return {
      ...(use && {
        eat: {
          on: true,
          title: label(`use.${use}`),
          color: COLORS[use],
          ...(move.mode === 'walk' && { beat }),
          ...(move.mode === 'pick' && { left: 1 - move.t / PICK.sec }),
        },
      }),
      ...(bent && {
        dash: {
          on: true,
          title: label('snap'),
          color: hit ? '#d6336c' : '#e8a317',
          beat: hit ? beat * 1.12 : 1,
        },
      }),
      ...(drops && load(w) > 0 && { attack: { on: true, title: label('drop') } }),
    };
  }

  // ── 마을 어귀: 산삼을 지고 들어선다 ─────────────────

  const boxes = ({ width: vw, height: vh }: StageView) => {
    const wide = Math.min(vw - 24, 420);
    const each = (wide - 12) / 2;
    const x = (vw - wide) / 2;
    return (['sell', 'brew'] as const).map((how, i) => ({
      how,
      x: x + i * (each + 12),
      y: vh - 104,
      w: each,
      h: 78,
    }));
  };
  function enterGate() {
    gateAt = now;
    cue('won');
  }
  /** 다 봤으면 고른 것을 돌려준다 */
  function gate(at: number, input: InputFrame, view: StageView): 'sell' | 'brew' | 'none' | null {
    const was = now;
    now = at;
    show.tick(at);
    const t = (at - gateAt!) / 1000;
    const before = (was - gateAt!) / 1000;
    if (Math.floor(t / 0.32) !== Math.floor(before / 0.32) && t < 5) cue('heavy', -16);
    const { pad } = input;
    if (load(w) === 0)
      return t > GATE.sec || (t > GATE.tap && (pad?.pressed.length || pad?.keyPressed.length))
        ? 'none'
        : null;
    if (t < GATE.pick) return null;
    const hit = pad?.pressed.map((p) =>
      boxes(view).find((b) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h),
    );
    const key = pad?.keyPressed.find((k) => k === 'attack' || k === 'item');
    const how = hit?.find((b) => b)?.how ?? (key ? (key === 'attack' ? 'sell' : 'brew') : null);
    if (how) cue('great');
    return how;
  }
  function paintGate(g: Ctx, view: StageView, keys: boolean) {
    const t = (now - gateAt!) / 1000;
    const n = load(w);
    const at = drawGate(g, view.width, view.height, t, now, n, riding());
    const pad = { x: 0, y: 30, w: view.width, h: view.height };
    if (n > 0 && t > 1.9) drawBubble(g, label('neoksal'), at.x, at.y, pad);
    if (n > 0 && t >= GATE.pick)
      for (const b of boxes(view)) {
        const sell = b.how === 'sell';
        g.fillStyle = sell ? '#c0582b' : '#2b6777';
        g.strokeStyle = '#fff6e0';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(b.x, b.y, b.w, b.h, 16);
        g.fill();
        g.stroke();
        const x = b.x + b.w / 2;
        textAt(g, label(`gate.${b.how}`), x, b.y + 25, 16, '#fff', false);
        const got = sell
          ? `💰 ${bigPay(def, n).toLocaleString('ko-KR')}냥`
          : `🏺 ${label('gate.cure')} ${def.brew.qty * n}`;
        textAt(g, got, x, b.y + 49, 15, '#ffe8b0', false);
        if (keys) textAt(g, sell ? 'Space' : 'E', x, b.y + 68, 11, '#fff', false);
      }
    if (t < 0.4) {
      g.fillStyle = `rgba(22,26,14,${(1 - t / 0.4).toFixed(3)})`;
      g.fillRect(0, 0, view.width, view.height);
    }
  }

  return {
    world: w,
    fx,
    tick,
    look,
    bake,
    items,
    over,
    buttons,
    trail: (g: Ctx | null) => show.trail(map, g),
    herds,
    drawMe: show.drawMe,
    drawPack: show.drawPack,
    isBehind: show.isBehind,
    drawAim: show.drawAim,
    drawBits: show.drawBits,
    view: (view: StageView, cam: { x: number; y: number; z: number }) => {
      fx.view = view;
      Object.assign(fx.cam, cam);
    },
    /** 시험과 봇이 들여다보는 것 */
    peek: () => ({
      rank,
      act: w.act,
      move: { ...w.move },
      use: useOf(w),
      aimed: aimed(w),
      lord: w.lord && { ...w.lord, path: null },
      poles: w.poles.map((p) => ({ ...p })),
      roots: w.roots.map((r) => ({ ...r })),
      leaps: w.leaps,
      rubbed: w.rubbed,
      felled: fx.felled.size,
      tip: fx.tip?.text ?? null,
    }),
    riding,
    busy,
    aloft,
    use: () => useOf(w),
    load: () => load(w),
    spots: () => w.roots.filter((r) => r.at === 'back').map((r) => r.id),
    /** 마우스로 겨누고 눌러서 칠 때: 대나무를 껴안았거나 멧돼지와 붙었을 때 */
    aims: () => w.move.mode === 'hug' || (facing() && away() < 240),
    still: (at: number) => at < fx.stopUntil,
    shake: (at: number) => fx.shake.k * Math.max(0, 1 - (at - fx.shake.at) / 260),
    noise: (kind: keyof typeof LOUD, at: Point) => {
      if (at.y <= MOUTH_Y)
        w.host!.said.push({ x: at.x, y: at.y, reach: LOUD[kind] + load(w) * 40 });
    },
    /** 빗나간 돌이 떨어진 자리 */
    stone: (at: Point) => {
      see({ type: 'stone', at: { x: at.x, y: at.y } });
      if (at.y <= MOUTH_Y) w.host!.said.push({ x: at.x, y: at.y, reach: LOUD.stone });
    },
    /** 가려진 대나무를 비쳐 보이게 할 자리 */
    at: () => (w.lord && !riding() ? w.lord : null),
    drop: () => {
      dropOne(w);
      see({ type: 'drop' });
    },
    /** 칼이 닿는 멧돼지. 무서워 달아나는 놈은 치지 않는다 */
    prey: (): Point | null => {
      const l = w.lord;
      if (!l || bold || busy() || load(w) > 0 || ['limp', 'home'].includes(l.mode)) return null;
      return { x: l.x, y: l.y - 18 };
    },
    hit: (damage: number) => {
      const from = w.events.length;
      slash(w, (damage / plan.hp) * LORD.max);
      for (const e of w.events.slice(from)) see(e);
      w.host!.said.push({ x: w.me.x, y: w.me.y, reach: LOUD.hit });
    },
    /** 다른 적이 이 자리에서 무서워하는 것 */
    dread: (p: Point): Point | null => {
      const l = w.lord;
      if (!l || bold || ['limp', 'home', 'flip'].includes(l.mode) || gap(l, p) > DREAD) return null;
      return l;
    },
    /** 멧돼지가 나를 알아챈 채 가까이 있다. 이때는 다른 적과 싸움이 붙지 않는다 */
    near: (p: Point): boolean =>
      !!w.lord && !['busy', 'limp', 'home'].includes(w.lord.mode) && gap(w.lord, p) < DREAD,
    /** 이 자리의 적을 날려 보내는 쪽 */
    fling: (p: Point): number | null => {
      const l = w.lord;
      const from = riding() ? w.me : l?.mode === 'charge' || l?.mode === 'bolt' ? l : null;
      if (!from || gap(from, p) > 38) return null;
      return Math.atan2(p.y - from.y, p.x - from.x);
    },
    /** 이 문의 싸움을 시작할 때 남은 체력의 몫. 돌아다니던 놈은 불려 갔다 */
    call: (door: string): number => {
      if (door !== def.door) return 1;
      const left = held ?? w.lord;
      held = w.lord;
      w.lord = null;
      return Math.max(def.start, left ? left.hp / LORD.max : 1 - plan.hurt);
    },
    back: (door: string, won: boolean) => {
      if (door !== def.door) return;
      if (won) w.host!.away = true;
      else w.lord ??= held;
      held = null;
    },
    /** 이 산삼은 다른 숲으로 안 간다 */
    refuse: () => {
      say('root', 'root.no');
      cue('no');
    },
    /** 필드가 나를 밀어 옮겼다 */
    put: (me: Point) => void Object.assign(w.me, { x: me.x, y: me.y }),
    gating: () => gateAt !== null,
    enterGate,
    gate,
    paintGate,
    endGate: () => (gateAt = null),
  };
}
