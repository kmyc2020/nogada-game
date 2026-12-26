/**
 * 자라는 강아지 첫 판(M9-71): 강아지 → 길동무개 → 문지기개나 눈썰매개. 자랄 때마다 바로 싸움 하나.
 * 진짜 게임(M9-75)에서는 `real`을 주어 솥 앞에 앉거나 그림자를 고르는 데만 쓴다.
 * 싸움은 duel, 싸움법은 core/duelMate, 네 모습은 core/pups와 gfx/pupArt에 있다. 저장도 보상도 없다.
 */
import { cue } from '../../audio/cue';
import { ARENA, type DuelPlan } from '../../core/duel';
import type { Pup } from '../../core/duelMate';
import { PUP_FORMS } from '../../core/pups';
import type { CombatConfig } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup, PUPS } from '../../gfx/pupArt';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls } from '../duel/controls';
import { disc, drawField, drawRim, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { BLOOM_MS, bloomSounds, drawBloom, FLASH_AT, ME_OFF, type Bloom } from './bloom';
import { BOWL, DALLAE, drawDusk, drawYard, POST, type YardLook } from './yard';

export type Branch = 'guard' | 'sled';
export interface GrowPlan {
  seed: string;
  config: CombatConfig;
  /** 처음부터(1), 갈래를 고르는 데부터(4) */
  from: 1 | 4;
  /** 지난번에 고른 갈래. 그 그림자는 흐리다 */
  tried: Branch | null;
  /** 진짜 게임: 지금 모습에서 될 수 있는 것만 고르고, 자라면 바로 끝난다 */
  real?: { now: Pup; open: readonly Pup[] };
}
export interface GrowResult {
  /** 이번에 거친 모습 */
  forms: Pup[];
  ms: number;
}

const FIGHTS = [
  { enemyId: 'foe.rooster', foe: { hp: 0.5, damage: 1.1 }, cry: 'crack', name: null },
  { enemyId: 'foe.rooster', foe: { hp: 0.75, damage: 1.4 }, cry: 'crack', name: 'rooster2' },
  { enemyId: 'foe.boar', foe: { hp: 1.35, damage: 1.3 }, cry: 'roar', name: null },
] as const;
const HP = 100;
const RICE = { emoji: '🍙', heal: 30 };
const WALK = 150;
const REACH = 38;
/** 처음 마당을 걸어 보는 시간 */
const STROLL_MS = 3200;
const LEAP_MS = 750;
const ENTER_MS = 1050;
const TIP_MS = 2500;
const MARK_MS = 300;
const END_MS = 5200;
const SHADES: readonly { form: Branch; x: number; y: number }[] = [
  { form: 'guard', x: 92, y: 296 },
  { form: 'sled', x: 268, y: 296 },
];
const SHADE_K = 0.42;

/** 마당: 걷기 / 솥으로 가기 / 갈래 고르기 / 금 긋기를 기다림 */
type Chapter = 'stroll' | 'pot' | 'pick' | 'mark';
type Mode = 'yard' | 'sit' | 'bloom' | 'enter' | 'fight' | 'end';
interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
}

export function createGrowScene(plan: GrowPlan, ctx: SceneContext<GrowResult>): Scene<GrowResult> {
  const label = (key: string) => ctx.labels[key] ?? key;
  const calm = isCalm();
  const controls = new Controls();
  let now = 0;
  let spent = 0;
  let mode: Mode = 'yard';
  let modeAt = 0;
  const { real } = plan;
  let form: Pup = real?.now ?? (plan.from === 4 ? 'friend' : 'pup');
  let chapter: Chapter = form !== 'pup' ? 'pick' : real ? 'pot' : 'stroll';
  const marks: Pup[] = ['pup', 'friend', form].filter(
    (f, i, all): f is Pup => (f !== 'friend' || form !== 'pup') && all.indexOf(f) === i,
  );
  const shades = SHADES.filter((s) => s.form !== form);
  const isOpen = (to: Pup) => !real || real.open.includes(to);
  const forms: Pup[] = [form];
  let markAt = -1e9;
  let fight = plan.from === 4 ? 1 : 0;
  const me = { x: 150, y: 330, look: 1, step: 0 };
  const pet = { x: 122, y: 346, face: 1, moving: false };
  /** 누른 곳으로 걸어간다 */
  let goal: { x: number; y: number } | null = null;
  const dallae = { x: DALLAE.x as number, y: DALLAE.y as number, step: 0, look: 1 };
  let bloom: Bloom | null = null;
  let bloomMs = 0;
  let duel: DuelScene | null = null;
  let landing = { x: 0, y: 0 };
  let landed = false;
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();
  let specks: Speck[] = [];
  let jolt = { at: -1e9, by: 0 };
  let own = 0;

  const show = (key: string) => {
    if (told.has(key)) return;
    told.add(key);
    tip = { text: label(`tip.${key}`), until: now + TIP_MS };
  };
  const go = (next: Mode) => {
    mode = next;
    modeAt = now;
    controls.take();
    goal = null;
  };

  if (real && chapter === 'pot') show('sit');

  // ── 싸움 ────────────────────────────────────────────

  function begin(at: number, leap: boolean) {
    fight = at;
    const f = FIGHTS[at]!;
    const { name } = f;
    const config = name
      ? {
          ...plan.config,
          enemies: plan.config.enemies.map((e) =>
            e.id === f.enemyId ? { ...e, name: label(name) } : e,
          ),
        }
      : plan.config;
    const def = PUP_FORMS[form];
    const duelPlan: DuelPlan = {
      config,
      seed: `${plan.seed}:${at}:${Math.round(now)}`,
      enemyId: f.enemyId,
      weaponId: 'style.sword',
      gearId: '',
      foe: f.foe,
      kit: {
        hp: HP,
        maxHp: HP,
        attackMul: 1,
        bombs: 0,
        foods: [RICE, RICE],
        pack: { mates: [{ def, hp: def.maxHp, down: false }], sweep: false },
      },
    };
    duel = createDuelScene(
      duelPlan,
      { labels: ctx.labels, finish: () => endFight() },
      {
        autoStart: true,
        controls,
        overMs: 1100,
        grand: at === 2,
        mates: { fresh: at > 0 && leap ? 0 : null, teach: at === 0 },
      },
    );
    tip = null;
    landing = { x: duel.state.foe.x, y: duel.state.foe.y };
    landed = false;
    go(leap ? 'enter' : 'fight');
    if (leap) duel.state.foe.y = -60;
    if (leap) cue(f.cry);
    duel.idle(now);
  }

  function endFight() {
    const s = duel!.state;
    spent += Math.round(s.t);
    if (s.outcome !== 'won') return begin(fight, false);
    own = s.pack!.tally.own;
    duel = null;
    me.x = 150;
    me.y = 330;
    pet.x = 122;
    pet.y = 346;
    if (fight === 2) {
      go('end');
      cue('great');
      return;
    }
    chapter = fight === 0 ? 'pot' : 'pick';
    go('yard');
    if (fight === 0) show('sit');
  }

  function guide() {
    const s = duel!.state;
    if (s.outcome !== 'playing') return;
    if (s.pack!.count > 0) told.add('send');
    if (fight === 1 && s.pack!.count > 0) show('snap');
    if (fight === 2 && s.t > 500) show(form);
  }

  function enter(input: InputFrame) {
    const { state } = duel!;
    const t = now - modeAt;
    const k = Math.min(1, t / LEAP_MS);
    state.foe.x = landing.x + (1 - k) * 90;
    state.foe.y = -60 + (landing.y + 60) * k - Math.sin(k * Math.PI) * 30;
    controls.mates = [{ out: false, can: true }];
    controls.read(input, { bomb: false, pet: false });
    if (k >= 1 && !landed) {
      landed = true;
      cue('thud');
      jolt = { at: now, by: 6 };
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + (i / 8) * Math.PI;
        specks.push({
          x: landing.x,
          y: landing.y + 18,
          vx: Math.cos(a) * 130,
          vy: Math.sin(a) * 70,
          at: now,
        });
      }
    }
    duel!.idle(now);
    if (t < ENTER_MS) return;
    mode = 'fight';
    modeAt = now;
  }

  // ── 마당 ────────────────────────────────────────────

  /** 지금 단추로 할 수 있는 것 */
  function near(): 'pot' | Branch | null {
    const by = (p: { x: number; y: number }, r = REACH) =>
      Math.hypot(me.x - p.x, me.y + 14 - p.y) <= r;
    if (chapter === 'pot') return by(BOWL) ? 'pot' : null;
    if (chapter !== 'pick') return null;
    return shades.find((s) => isOpen(s.form) && by(s))?.form ?? null;
  }

  function startSit(to: Pup) {
    bloom = {
      from: form,
      to,
      name: PUP_FORMS[to].name,
      sound: PUP_FORMS[to].sound,
      lines: [label(`bloom.${to}.1`), label(`bloom.${to}.2`)],
    };
    tip = null;
    cue('tap');
    go('sit');
  }

  function yard(dtMs: number, input: InputFrame) {
    controls.mates = [];
    controls.only = ['attack'];
    controls.roaming = true;
    controls.read(input, { bomb: false, pet: false });
    const { tap } = controls;
    const k = controls.take();
    const dt = dtMs / 1000;
    let [vx, vy] = [k.moveX, k.moveY];
    if (Math.hypot(vx, vy) > 0.1) goal = null;
    else if (tap) goal = { x: tap.x, y: tap.y - 14 };
    if (goal) {
      const d = Math.hypot(goal.x - me.x, goal.y - me.y);
      if (d < 4) goal = null;
      else [vx, vy] = [(goal.x - me.x) / d, (goal.y - me.y) / d];
    }
    const len = Math.max(1, Math.hypot(vx, vy));
    const moving = Math.hypot(vx, vy) > 0.1;
    const was = { x: me.x, y: me.y };
    me.x = Math.max(ARENA.left + 14, Math.min(ARENA.right - 14, me.x + (vx / len) * WALK * dt));
    // 솥과 기둥은 위쪽 울타리에 붙어 있어 그 아래로만 걷는다
    me.y = Math.max(184, Math.min(ARENA.bottom - 18, me.y + (vy / len) * WALK * dt));
    if (goal && Math.hypot(me.x - was.x, me.y - was.y) < 0.2) goal = null;
    me.step = moving ? Math.sin(now / 80) : 0;
    if (Math.abs(vx) > 0.2) me.look = Math.sign(vx);
    follow(dt);

    // 달래: 금을 그으러 기둥에 다녀온다
    const wants = chapter === 'mark' && markAt < 0;
    const to = wants ? POST.x - 26 : DALLAE.x;
    const far = to - dallae.x;
    dallae.step = Math.abs(far) > 2 ? Math.sin(now / 70) : 0;
    dallae.look = Math.abs(far) > 2 ? Math.sign(far) : 1;
    dallae.x += Math.sign(far) * Math.min(Math.abs(far), 190 * dt);
    dallae.y =
      DALLAE.y +
      (Math.abs(dallae.x - 180) < 44 ? 26 : 0) * Math.cos(((dallae.x - 180) / 44) * (Math.PI / 2));
    if (wants && Math.abs(far) < 2) {
      markAt = now;
      cue('tap');
    }

    if (chapter === 'stroll' && now - modeAt >= STROLL_MS) return begin(0, true);
    if (chapter === 'mark' && markAt > 0 && now - markAt > (real ? 1500 : 900))
      return real ? ctx.finish({ forms: [...forms], ms: spent }) : begin(fight + 1, true);
    const what = near();
    if (!k.attackPressed || !what) return;
    startSit(what === 'pot' ? 'friend' : what);
  }

  /** 강아지는 내 뒤 28px를 따라다닌다 */
  function follow(dt: number, to?: { x: number; y: number }) {
    const at = to ?? { x: me.x, y: me.y + 14 };
    const d = Math.hypot(at.x - pet.x, at.y - pet.y);
    const keep = to ? 0 : 28 + BUILD[form].wide / 4;
    pet.moving = d > keep + 1.5;
    if (!pet.moving) return;
    const go = Math.min(d - keep, Math.max(WALK, (d - keep) * 5) * PUP_FORMS[form].pace * dt);
    if (Math.abs(at.x - pet.x) > 2) pet.face = Math.sign(at.x - pet.x);
    pet.x += ((at.x - pet.x) / d) * go;
    pet.y += ((at.y - pet.y) / d) * go;
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    specks = specks.filter((p) => now - p.at < 420);
    const pressed = (input.pad?.pressed.length ?? 0) + (input.pad?.keyPressed.length ?? 0) > 0;
    switch (mode) {
      case 'yard':
        yard(dtMs, input);
        return;
      case 'sit':
        follow(dtMs / 1000, BOWL);
        me.step = 0;
        if (Math.hypot(pet.x - BOWL.x, pet.y - BOWL.y) > 1.5 && now - modeAt < 1500) return;
        bloomMs = 0;
        go('bloom');
        return;
      case 'bloom': {
        const was = bloomMs;
        bloomMs += dtMs;
        if (pressed && bloomMs < FLASH_AT) {
          // 소리도 건너뛴 만큼은 내지 않는다
          bloomSounds(bloom!, FLASH_AT - 1, FLASH_AT);
          bloomMs = FLASH_AT;
          return;
        }
        if (pressed && bloomMs > FLASH_AT + 1500) bloomMs = Math.max(bloomMs, 11_200);
        bloomSounds(bloom!, was, bloomMs);
        if (bloomMs < BLOOM_MS) return;
        form = bloom!.to;
        forms.push(form);
        marks.push(form);
        markAt = -1e9;
        me.x = BOWL.x + ME_OFF.x;
        me.y = BOWL.y + ME_OFF.y - 14;
        me.look = 1;
        pet.x = BOWL.x;
        pet.y = BOWL.y;
        pet.face = -1;
        chapter = 'mark';
        go('yard');
        return;
      }
      case 'enter':
        enter(input);
        return;
      case 'fight':
        controls.roaming = false;
        controls.only = null;
        guide();
        duel!.update(dtMs, input, at);
        return;
      case 'end':
        if (now - modeAt >= END_MS || (pressed && now - modeAt > 1500))
          ctx.finish({ forms: [...forms], ms: spent });
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  const yardLook = (): YardLook => ({
    now,
    calm,
    marks,
    fresh: chapter !== 'mark' ? 1 : markAt < 0 ? 0 : Math.min(1, (now - markAt) / MARK_MS),
    dallae,
    fire: 1,
  });

  function pill(g: Ctx, text: string, y: number) {
    g.font = '800 15px system-ui, sans-serif';
    const w = g.measureText(text).width + 32;
    g.fillStyle = 'rgba(30,24,16,0.78)';
    g.beginPath();
    g.roundRect(180 - w / 2, y - 15, w, 30, 15);
    g.fill();
    textAt(g, text, 180, y, 15, '#fff', false);
  }

  /** 갈래의 그림자. 다가가면 제 짓을 되풀이한다 */
  function drawShades(g: Ctx) {
    for (const { form: f, x, y } of shades) {
      const open = isOpen(f);
      const close = open && Math.hypot(me.x - x, me.y + 14 - y) <= 60;
      const glow = g.createRadialGradient(x, y - 14, 4, x, y - 14, 58);
      const warm = close ? 0.75 : 0.45;
      glow.addColorStop(0, `rgba(255,217,138,${warm})`);
      glow.addColorStop(1, 'rgba(255,217,138,0)');
      g.fillStyle = glow;
      g.fillRect(x - 60, y - 74, 120, 120);
      const guards = f === 'guard';
      const wave = Math.sin(now / (guards ? 260 : 170));
      const off = close && !calm ? (guards ? Math.abs(wave) * 10 : wave * 30) : 0;
      const toMe = me.x >= x ? 1 : -1;
      const face = close ? (guards ? toMe : Math.cos(now / 170) > 0 ? 1 : -1) : guards ? 1 : -1;
      g.globalAlpha = plan.tried === f || !open ? 0.55 : 1;
      drawPup(g, f, x + (guards ? off * toMe : off), y, now, {
        ink: '#241a30',
        k: SHADE_K,
        face,
        moving: close && !guards,
        puff: close && guards ? 1.12 : 1,
      });
      g.globalAlpha = 1;
      textAt(g, PUP_FORMS[f].name, x, y - 90, 17, close ? '#d9480f' : '#3b2a1e');
      textAt(g, label(`way.${f}`), x, y - 71, 12.5, '#3b2a1e');
      if (plan.tried === f) textAt(g, label('been'), x, y + 22, 12, '#5c4632');
      if (!open) textAt(g, `🔒 ${label(`need.${f}`)}`, x, y + 22, 12.5, '#5c4632');
    }
  }

  function drawYardScene(g: Ctx, view: StageView) {
    drawYard(g, view, yardLook());
    drawDusk(g, view);
    if (chapter === 'pick') drawShades(g);
    if (chapter === 'pot') {
      // 앉을 자리
      const beat = calm ? 0 : Math.sin(now / 200) * 2;
      g.strokeStyle = '#ffd43b';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(BOWL.x, BOWL.y, 22 + beat, 10 + beat * 0.5, 0, 0, Math.PI * 2);
      g.stroke();
    }
    const drawPet = () =>
      drawPup(g, form, pet.x, pet.y, calm && !pet.moving ? 0 : now, {
        face: pet.face,
        moving: pet.moving,
      });
    const drawHero = () => {
      shadow(g, me.x, me.y + 14, 12);
      g.save();
      g.translate(me.x, me.y);
      drawFigure(g, HERO, { look: me.look, step: me.step });
      g.restore();
    };
    if (pet.y > me.y + 14) {
      drawHero();
      drawPet();
    } else {
      drawPet();
      drawHero();
    }
    if (mode !== 'yard') return;
    const what = near();
    controls.draw(g, {
      attack: {
        on: what !== null,
        title: label(chapter === 'pick' ? 'choose' : 'sitDown'),
        ...(what && { energy: 1, color: '#e8590c' }),
      },
    });
    if (chapter === 'stroll' && now - modeAt < STROLL_MS) {
      textAt(g, label('yard'), 180, 250, 26, '#3b2a1e');
      textAt(g, label('yardSub'), 180, 278, 15, '#6b4520');
    }
    if (chapter === 'pick') pill(g, label('later'), 440);
    else if (tip && now < tip.until) pill(g, tip.text, 440);
  }

  function drawFight(g: Ctx, view: StageView) {
    drawField(g, view, 'wood', 3);
    drawRim(g);
    g.fillStyle = 'rgba(40,30,70,0.14)';
    g.fillRect(0, 0, view.width, view.height);
    duel!.paintFight(g);
    for (const p of specks) {
      const k = (now - p.at) / 420;
      g.globalAlpha = 1 - k;
      disc(g, p.x + p.vx * k, p.y + p.vy * k * (1.4 - k), 4, '#c9b38c');
    }
    g.globalAlpha = 1;
    duel!.paintHud(g, view);
    const s = duel!.state;
    if (s.outcome !== 'playing' || mode !== 'fight') return;
    const text =
      fight === 0 && !told.has('send')
        ? label('tip.send')
        : tip && now < tip.until
          ? tip.text
          : null;
    if (text) pill(g, text, s.foe.y < 215 ? 446 : 118);
  }

  /** 해 지는 언덕을 네 모습이 나란히 달린다 */
  function drawEnd(g: Ctx, view: StageView) {
    const t = now - modeAt;
    const sky = g.createLinearGradient(0, 0, 0, view.height);
    sky.addColorStop(0, '#5b3a78');
    sky.addColorStop(0.62, '#ff9a5a');
    g.fillStyle = sky;
    g.fillRect(0, 0, view.width, view.height);
    disc(g, 180, 380, 74, 'rgba(255,240,190,0.35)');
    disc(g, 180, 380, 54, '#ffe9ad');
    const hill = (base: number, tall: number, speed: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, view.height);
      for (let x = 0; x <= view.width; x += 6)
        g.lineTo(x, base - Math.sin((x + (calm ? 0 : t * speed)) / 74) * tall);
      g.lineTo(view.width, view.height);
      g.fill();
    };
    hill(410, 16, 0.03, '#7a4a6b');
    hill(452, 5, 0.09, '#2a1c33');
    const spots = [38, 112, 205, 304];
    for (const [i, f] of PUPS.entries()) {
      const come = Math.min(1, Math.max(0, t - i * 160) / 700);
      const x = spots[i]! - (1 - come) ** 2 * 420;
      drawPup(g, f, x, 462, now + i * 40, { face: 1, moving: true, k: BUILD[f].k * 2, bare: true });
      textAt(g, PUP_FORMS[f].name, spots[i]!, 492, 14, '#ffe9ad', false);
    }
    textAt(g, label('ended'), 180, 170, 30, '#fff', false);
  }

  function render(g: Ctx, view: StageView) {
    const quake = calm ? 0 : jolt.by * Math.max(0, 1 - (now - jolt.at) / 260);
    g.save();
    g.translate(Math.sin(now * 0.9) * quake, Math.cos(now * 1.1) * quake);
    if (mode === 'bloom') drawBloom(g, view, bloomMs, bloom!, yardLook(), me);
    else if (mode === 'end') drawEnd(g, view);
    else if (mode === 'enter' || mode === 'fight') drawFight(g, view);
    else drawYardScene(g, view);
    g.restore();
  }

  return {
    update,
    render,
    currentResult: () => ({ forms: [...forms], ms: spent }),
    inspect: () => {
      const s = duel?.state;
      return {
        mode,
        chapter,
        form,
        fight,
        bloomMs,
        near: near(),
        yardMe: { x: me.x, y: me.y },
        own: s ? s.pack!.tally.own : own,
        ...(s && {
          outcome: s.outcome,
          t: s.t,
          foe: { ...s.foe },
          me: { ...s.me },
          mates: s.pack!.mates.map((m) => ({ mode: m.mode, hp: m.hp, x: m.x, y: m.y })),
          opening: s.pack!.opening && { ...s.pack!.opening },
          face: s.pack!.face,
          onMe: s.pack!.onMe,
        }),
      };
    },
  };
}

export const growMinigame = defineMinigame<GrowPlan, GrowResult>('grow', createGrowScene, {
  pad: true,
});
