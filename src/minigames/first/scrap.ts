/**
 * 첫 싸움(M9-72): 장닭 하나를 세 판으로 나눈다. 때리기 → 구르기 → 강아지 내보내기.
 * 판이 바뀌어도 자리·체력·보는 쪽을 이어받아 끊기지 않는다. 지는 일은 없다(`kit.floor`).
 */
import { cue } from '../../audio/cue';
import { ARENA, type DuelPlan } from '../../core/duel';
import { PUP_FORMS } from '../../core/pups';
import type { CombatConfig } from '../../data/schema';
import { shadow, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import type { Point } from '../../world/walk';
import { createDuelScene, type DuelScene } from '../duel';
import type { ButtonId, ButtonLook } from '../duel/controls';
import { disc, drawField, drawRim, textAt } from '../duel/draw';
import type { InputFrame, StageView } from '../engine/types';
import type { Kit, Part } from './kit';
import { drawBundle } from './town';

type Enemy = CombatConfig['enemies'][number];
type Round = 1 | 2 | 3;
/**
 * peek 강아지만 노리는 적에게 다가간다 / fight 싸움 / rage 쓰러지지 않고 화를 낸다 /
 * hide 강아지가 내 뒤로 숨는다
 */
type Mode = 'peek' | 'fight' | 'rage' | 'hide';

const HP = 100;
const WALK = 150;
const STICK: Point = { x: 180, y: 430 };
const START: Point = { x: 180, y: 462 };
const FOE: Point = { x: 226, y: 172 };
/** 강아지가 몰린 구석 */
export const NOOK: Point = { x: 312, y: 128 };
const NOTICE = 90;
const RAGE_MS = 1000;
const HIDE_MS = 700;
const GROWL_MS = 2000;
const ALONE_MS = 15_000;
const STOP_MS = 200;
const TIP_MS = 2500;
const SLOW = { ms: 300, by: 0.3 } as const;
/** 둘째 판: 이만큼 덮쳤는데 맞지도 구르지도 않았으면 넘어간다 */
const LEAPS = 3;

/** 사나운 장닭을 베껴 세 판의 적을 만든다 */
export function firstFoes(config: CombatConfig): CombatConfig {
  const base = config.enemies.find((e) => e.id === 'foe.rooster')!;
  const moves = (hits: Record<string, { windup?: number; damage: number }>): Enemy['moves'] =>
    base.moves.map((m) => (hits[m.id] ? ({ ...m, ...hits[m.id] } as typeof m) : m));
  const make = (id: string, more: Partial<Enemy>): Enemy => ({ ...base, id, ...more });
  const PECK = { windup: 700, damage: 6 };
  const LEAP = { windup: 760, damage: 8 };
  return {
    ...config,
    weapons: config.weapons.map((w) => (w.id === 'style.sword' ? { ...w, emoji: '🪵' } : w)),
    enemies: [
      ...config.enemies,
      make('foe.first1', {
        hp: 16,
        moves: moves({ 'move.peck': PECK }),
        phrases: [{ weight: 1, moves: ['move.peck', 'move.crow'] }],
      }),
      make('foe.first2', {
        hp: 48,
        moves: moves({ 'move.flutter': LEAP }),
        phrases: [{ weight: 1, moves: ['move.flutter', 'move.crow'] }],
      }),
      make('foe.first3', {
        hp: 48,
        speed: 110,
        moves: moves({
          'move.peck': PECK,
          'move.flutter': LEAP,
          'move.flutter_last': { windup: 620, damage: 8 },
        }),
      }),
    ],
  };
}

export interface ScrapEnd {
  me: Point;
  /** 장닭이 달걀을 두고 간 자리 */
  egg: Point;
  dog: Point;
}

interface Feather {
  a: number;
  far: number;
}
const FEATHERS: Feather[] = Array.from({ length: 12 }, (_, i) => ({
  a: (i / 12) * Math.PI * 2 + (i % 3) * 0.2,
  far: 46 + ((i * 29) % 40),
}));

export function createScrap(
  kit: Kit,
  config: CombatConfig,
  seed: string,
  done: (end: ScrapEnd) => void,
): Part {
  const { controls, label, calm } = kit;
  const foes = firstFoes(config);
  let round: Round = 1;
  let mode: Mode = 'peek';
  let modeAt = kit.now();
  /** 싸움의 시계. 멈칫하고 느려지는 것은 여기서만 */
  let clock = kit.now();
  let stopUntil = -1e9;
  let armed = false;
  let struck = false;
  let rolled = false;
  let shooAt = -1e9;
  let duel: DuelScene;
  /** 둘째 판: 맞은 수, 덮친 수, 마지막으로 구른 때 */
  const seen = { hurt: 0, leaps: 0, rolledAt: -1e9 };
  let growlAt: number | null = null;
  let sentAt: number | null = null;
  let flashAt = -1e9;
  let wonAt: number | null = null;
  let gone: Point = FOE;
  const dog = { ...NOOK, from: { ...NOOK }, to: { ...NOOK }, of: { ...NOOK } };

  const go = (next: Mode) => {
    mode = next;
    modeAt = kit.now();
  };
  const since = () => kit.now() - modeAt;

  function buttons(): Partial<Record<ButtonId, ButtonLook>> {
    const fresh = (key: string, done: boolean) => (done ? 1 : kit.beat(key));
    const s = duel.state;
    return {
      attack: {
        on: armed,
        title: label('hit'),
        beat: armed ? fresh('attack', struck) : 1,
        ...(controls.attackHeld && armed && { color: '#a8481f' }),
      },
      ...(round > 1 && {
        dash: {
          on: s.t >= s.me.dashReadyAt,
          title: label('roll'),
          beat: fresh('roll', rolled),
        },
      }),
    };
  }

  function begin(next: Round) {
    const was = round === next ? null : duel.state;
    round = next;
    const plan: DuelPlan = {
      config: foes,
      seed: `${seed}:${next}`,
      enemyId: `foe.first${next}`,
      weaponId: 'style.sword',
      gearId: '',
      // 손에 든 것은 막대기다
      blade: '#a06a35',
      kit: {
        hp: was?.me.hp ?? HP,
        maxHp: HP,
        attackMul: 0.7,
        bombs: 0,
        foods: [],
        floor: next === 3 ? 40 : 1,
        x: was?.me.x ?? START.x,
        y: was?.me.y ?? START.y,
        ...(next === 3 && {
          pack: {
            mates: [{ def: PUP_FORMS.pup, hp: PUP_FORMS.pup.maxHp, down: false }],
            sweep: false,
          },
        }),
      },
    };
    duel = createDuelScene(
      plan,
      { labels: kit.labels, finish: () => finish() },
      {
        autoStart: true,
        controls,
        overMs: 1100,
        soft: next === 1,
        grand: next === 3,
        bare: () => !armed,
        buttons,
        mates: { fresh: 0, wait: () => growlAt === null },
      },
    );
    const s = duel.state;
    s.foe.x = was?.foe.x ?? FOE.x;
    s.foe.y = was?.foe.y ?? FOE.y;
    s.foe.dir = was?.foe.dir ?? Math.atan2(NOOK.y - FOE.y, NOOK.x - FOE.x);
    s.foe.until = 500;
    s.me.dir = was?.me.dir ?? s.me.dir;
    s.me.moving = was?.me.moving ?? false;
    duel.idle(clock);
  }

  function finish() {
    if (round === 1) {
      begin(2);
      seen.hurt = 0;
      duel.state.foe.hp = 1;
      cue('crack');
      kit.shake(5);
      go('rage');
      return;
    }
    const s = duel.state;
    const pup = s.pack!.mates[0]!;
    done({
      me: { x: s.me.x, y: s.me.y },
      egg: gone,
      dog: pup.mode === 'down' ? { x: s.me.x - 24, y: s.me.y + 10 } : { x: pup.x, y: pup.y },
    });
  }

  /** 싸움이 멈춘 동안에도 나는 걷는다 */
  function stroll(dtMs: number, input: InputFrame) {
    controls.mates = [];
    controls.read(input, { bomb: false, pet: false });
    const k = controls.take();
    const { me, foe } = duel.state;
    const len = Math.hypot(k.moveX, k.moveY);
    me.moving = len > 0.1;
    if (me.moving) {
      const pace = (WALK * dtMs) / 1000 / Math.max(1, len);
      me.dir = Math.atan2(k.moveY, k.moveX);
      me.x += k.moveX * pace;
      me.y += k.moveY * pace;
    }
    const d = Math.hypot(me.x - foe.x, me.y - foe.y);
    // 빈손으로 다가가면 날갯짓에 밀려난다
    if (!armed && d < 58) {
      const a = Math.atan2(me.y - foe.y, me.x - foe.x);
      me.x += Math.cos(a) * 24;
      me.y += Math.sin(a) * 24;
      shooAt = kit.now();
      cue('dash', -3);
      kit.shake(3);
    }
    me.x = Math.max(ARENA.left + 14, Math.min(ARENA.right - 14, me.x));
    me.y = Math.max(ARENA.top + 14, Math.min(ARENA.bottom - 14, me.y));
    if (!armed && Math.hypot(me.x - STICK.x, me.y + 8 - STICK.y) < 24) {
      armed = true;
      cue('grab');
    }
    return d;
  }

  /** 강아지만 노리고 쪼는 시늉을 한다 */
  function menace() {
    const { foe } = duel.state;
    const t = (kit.now() - modeAt) % 1100;
    const k = t < 220 ? Math.sin((t / 220) * Math.PI) : 0;
    const a = Math.atan2(NOOK.y - FOE.y, NOOK.x - FOE.x);
    foe.dir = a;
    foe.x = FOE.x + Math.cos(a) * 26 * k;
    foe.y = FOE.y + Math.sin(a) * 26 * k;
    if (t < 20) cue('nibble');
    // 강아지는 벽에 붙어 움찔거린다
    dog.x = NOOK.x + 7 * k + (calm ? 0 : Math.sin(kit.now() / 38) * 0.9);
    dog.y = NOOK.y - 3 * k;
  }

  function watch() {
    const s = duel.state;
    for (const e of s.events) {
      if (e.type === 'swing') struck = true;
      if (e.type === 'dash') {
        rolled = true;
        seen.rolledAt = s.t;
      }
      if (e.type === 'hurt') seen.hurt += 1;
      if (e.type === 'land') seen.leaps += 1;
      if (e.type === 'mateIn' && sentAt === null) {
        sentAt = kit.now();
        stopUntil = kit.now() + STOP_MS;
        kit.shake(8);
        cue('heavy');
        cue('tap', 5);
        kit.later(130, () => cue('tap', 5));
      }
    }
    if (round === 2) {
      // 골이 잔뜩 나서 때려도 꿈쩍 않는다. 피하는 판이다
      s.foe.hp = s.foe.maxHp;
      const hit = s.events.some((e) => e.type === 'hurt');
      const landed = s.events.some((e) => e.type === 'land');
      const dodged = landed && !hit && s.t - seen.rolledAt < 1000;
      if (dodged || seen.hurt >= 2 || seen.leaps >= LEAPS) third();
      return;
    }
    if (round !== 3) return;
    if (growlAt === null && s.t >= GROWL_MS) {
      growlAt = kit.now();
      cue('bell');
    }
    const pup = s.pack!.mates[0]!;
    if (growlAt !== null && sentAt === null && s.t >= GROWL_MS + ALONE_MS && pup.mode === 'home') {
      controls.order(0, true);
      flashAt = kit.now();
    }
    if (s.outcome === 'won' && wonAt === null) {
      wonAt = kit.now();
      gone = { x: s.foe.x, y: s.foe.y };
    }
  }

  function third() {
    begin(3);
    seen.hurt = 0;
    const pup = duel.state.pack!.mates[0]!;
    dog.from = { x: dog.x, y: dog.y };
    dog.to = { x: pup.x, y: pup.y };
    dog.of = { x: duel.state.me.x, y: duel.state.me.y };
    cue('dash', 4);
    go('hide');
  }

  function update(dtMs: number, input: InputFrame) {
    controls.roaming = controls.strides = false;
    controls.strip = true;
    controls.stickless = false;
    controls.only = [
      ...(armed ? (['attack'] as const) : []),
      ...(round > 1 ? (['dash'] as const) : []),
    ];
    const slow = wonAt !== null && kit.now() - wonAt < SLOW.ms ? SLOW.by : 1;
    if (mode === 'fight') {
      if (round < 3) {
        const shy = calm ? 0 : Math.sin(kit.now() / 38) * 0.9;
        dog.x = NOOK.x + shy;
        dog.y = NOOK.y;
      }
      if (kit.now() < stopUntil) {
        controls.read(input, { bomb: false, pet: false });
        return;
      }
      clock += dtMs * slow;
      const now = duel;
      const was = now.state.t;
      duel.update(dtMs * slow, input, clock);
      // 이긴 순간 다음 판으로 바뀌었으면 그 판은 아직 시작 전이다.
      // 멈칫하는 동안에는 지난 일이 그대로 남아 있어 두 번 세지 않는다
      if (now === duel && now.state.t > was) watch();
      return;
    }
    clock += dtMs;
    if (mode === 'peek') {
      menace();
      const d = stroll(dtMs, input);
      if (armed && d < NOTICE) {
        duel.state.foe.dir = Math.atan2(
          duel.state.me.y - duel.state.foe.y,
          duel.state.me.x - duel.state.foe.x,
        );
        go('fight');
      }
    } else if (mode === 'rage') {
      stroll(dtMs, input);
      const { foe, me } = duel.state;
      foe.dir = Math.atan2(me.y - foe.y, me.x - foe.x);
      foe.hp = Math.max(1, Math.round(foe.maxHp * Math.min(1, since() / 600)));
      if (since() >= RAGE_MS) go('fight');
    } else {
      stroll(dtMs, input);
      const { me, pack } = duel.state;
      const pup = pack!.mates[0]!;
      const k = Math.min(1, since() / HIDE_MS);
      // 내가 걸으면 숨을 자리도 함께 옮겨 간다
      const to = { x: dog.to.x + me.x - dog.of.x, y: dog.to.y + me.y - dog.of.y };
      pup.x = dog.from.x + (to.x - dog.from.x) * k;
      pup.y = dog.from.y + (to.y - dog.from.y) * k - Math.sin(k * Math.PI * 4) ** 2 * 5;
      if (k >= 1) go('fight');
    }
    duel.idle(clock);
  }

  // ── 그리기 ──────────────────────────────────────────

  function pill(g: Ctx, text: string, y: number) {
    g.font = '800 15px system-ui, sans-serif';
    const w = g.measureText(text).width + 32;
    g.fillStyle = 'rgba(30,24,16,0.78)';
    g.beginPath();
    g.roundRect(180 - w / 2, y - 15, w, 30, 15);
    g.fill();
    textAt(g, text, 180, y, 15, '#fff', false);
  }

  function drawStick(g: Ctx) {
    const beat = calm ? 0 : Math.sin(kit.now() / 180) * 2;
    disc(g, STICK.x, STICK.y, 21 + beat, 'rgba(255,212,59,0.35)');
    shadow(g, STICK.x, STICK.y + 3, 15);
    g.save();
    g.translate(STICK.x, STICK.y);
    g.rotate(-0.5);
    g.strokeStyle = '#a06a35';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-17, 0);
    g.lineTo(17, 0);
    g.moveTo(5, 0);
    g.lineTo(11, -7);
    g.stroke();
    g.restore();
  }

  function finger(g: Ctx) {
    const b = controls.mateSpot(0);
    const bob = calm ? 0 : Math.abs(Math.sin(kit.now() / 220)) * 8;
    g.save();
    g.translate(b.x, b.y - b.r - 16 - bob);
    g.rotate(Math.PI);
    g.font = '26px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillText('👆', 0, 0);
    g.restore();
  }

  function render(g: Ctx, view: StageView) {
    const s = duel.state;
    drawField(g, view, 'wood', 5);
    drawRim(g);
    if (!armed) drawStick(g);
    if (round < 3) {
      drawBundle(g, NOOK.x + 14, NOOK.y + 26, 0.9);
      drawPup(g, 'pup', dog.x, dog.y + 14, calm ? 0 : kit.now(), { face: -1 });
    } else drawBundle(g, NOOK.x + 14, NOOK.y + 26, 0.9);
    duel.paintFight(g);
    if (mode === 'peek') controls.draw(g, buttons());
    else duel.paintHud(g, view);
    const t = kit.now();
    if (mode === 'peek' && t - modeAt < 1500)
      textAt(g, label('whine'), dog.x - 6, dog.y - 16, 13, '#3b2a1e');
    if (t - shooAt < 500) textAt(g, label('bonk'), s.me.x, s.me.y - 32, 16, '#3b2a1e');
    if (mode === 'rage') {
      const k = Math.min(1, since() / 160);
      textAt(g, label('foe.angry'), s.foe.x, s.foe.y - 48, 14 + 12 * k, '#d43d3d');
    }
    if (wonAt !== null) drawFeathers(g, (t - wonAt) / 900);
    if (round !== 3 || s.outcome !== 'playing' || growlAt === null) return;
    const pup = s.pack!.mates[0]!;
    if (t - growlAt < 1400) textAt(g, label('growl'), pup.x, pup.y - 24, 14, '#8a3b12');
    if (sentAt === null) finger(g);
    else if (t - sentAt < 900) {
      const k = Math.min(1, (t - sentAt) / 140);
      textAt(
        g,
        label('send'),
        Math.max(90, Math.min(270, pup.x)),
        pup.y - 56,
        14 + 12 * k,
        '#e8590c',
      );
    } else if (t - sentAt < 900 + TIP_MS) pill(g, label('tip.back'), s.foe.y < 215 ? 446 : 118);
    if (t - flashAt < 260) {
      const b = controls.mateSpot(0);
      disc(g, b.x, b.y, b.r + 8, `rgba(255,255,255,${0.8 * (1 - (t - flashAt) / 260)})`);
    }
  }

  function drawFeathers(g: Ctx, k: number) {
    if (k >= 1) return;
    g.globalAlpha = Math.min(1, 2 - k * 2);
    for (const [i, f] of FEATHERS.entries()) {
      const out = 1 - (1 - k) ** 2;
      g.save();
      g.translate(
        gone.x + Math.cos(f.a) * f.far * out,
        gone.y + Math.sin(f.a) * f.far * 0.7 * out - 20 * Math.sin(k * Math.PI) + 26 * k * k,
      );
      g.rotate(f.a + (calm ? 0 : Math.sin(k * 9 + i) * 0.8));
      g.fillStyle = i % 3 === 0 ? '#c0392b' : i % 3 === 1 ? '#fff6e6' : '#b5702f';
      g.beginPath();
      g.ellipse(0, 0, 8, 2.8, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.globalAlpha = 1;
  }

  begin(1);

  return {
    update,
    render,
    inspect: () => {
      const s = duel.state;
      return {
        round,
        part: mode,
        armed,
        me: { x: s.me.x, y: s.me.y, hp: s.me.hp },
        foe: { x: s.foe.x, y: s.foe.y, hp: s.foe.hp, phase: s.foe.phase, until: s.foe.until },
        t: s.t,
        outcome: s.outcome,
        growl: growlAt !== null,
        sent: sentAt !== null,
        ...(s.pack && {
          mate: { ...s.pack.mates[0]!, def: undefined },
          face: s.pack.face,
        }),
      };
    },
  };
}
