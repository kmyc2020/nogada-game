/**
 * 전투 (PLAN §4.9, M5-01): 캐릭터를 직접 움직여 한 마리와 싸우는 30초~1분짜리 판.
 *
 * - 규칙은 코어(`core/duel`)가 하고, 여기서는 입력을 조작으로 바꾸고 그린다.
 * - 폰: 왼쪽 스틱으로 이동, 오른쪽 단추로 공격·구르기·던지기·사용(주먹밥). 두 손가락을 함께 쓴다.
 * - PC: 방향키·WASD 이동, Space 공격, Shift 구르기, Q 던지기, E 사용. 마을과 자리·글쇠가 같다.
 */
import { isCalm } from '../../gfx/comfort';
import {
  BURST_RISE,
  ARENA,
  chargeRatio,
  duelEnemy,
  duelResult,
  duelWeapon,
  bodyTip,
  isCovered,
  foeIsAway,
  isSwallowed,
  ghostAt,
  FLAME_RADIUS,
  foeIsCrusted,
  foeIsCurled,
  foeIsOpen,
  isMounted,
  foeMove,
  foeStage,
  nextFood,
  QUAKE_RADIUS,
  RING_WIDTH,
  stagesOf,
  startDuel,
  stepDuel,
  threats,
  trickOn,
  webLinks,
  type DuelEvent,
  type DuelPlan,
  type DuelResult,
  type DuelState,
  type Spot,
  type Threat,
  type Tile,
} from '../../core/duel';
import { shadow } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { defineMinigame } from '../engine/host';
import { AWE_MS, type MateDef } from '../../core/duelMate';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { cue } from '../../audio/cue';
import { Controls } from './controls';
import { createCrewArt } from './crewArt';
import { drawFoeBody, hasBody } from './foeBody';
import { createMateShow, feelOf, hearMate, popped, type MateShowOptions } from './mateArt';
import { carryLift, drawBurst, drawBurstBack, type BurstShot } from './petBurst';
import { drawAfter, drawBlessing, drawPetShow } from './petShow';
import { drawFling, drawSweat, drawTwinkle } from '../pack/bigArt';
import { FROZEN_SKIN } from '../pack/ultArt';
import { hearDuel } from './sound';
import { createSoulShow } from './soulShow';
import { createEvoShow, isEvoEvent } from './evoShow';
import { drawBodied, drawFumes, drawTrails, showBody } from '../eat/bodyShow';
import { createFx } from '../horde/fx';
import {
  bar,
  disc,
  drawAir,
  drawField,
  drawArrow,
  drawHero,
  drawRim,
  drawBolt,
  drawCrow,
  drawEel,
  drawFog,
  drawLump,
  drawImugi,
  drawImugiBody,
  drawMoth,
  drawDusk,
  drawLamp,
  drawOrb,
  drawSky,
  drawSilk,
  drawSpider,
  drawTails,
  drawTiger,
  drawPillar,
  dragonSkin,
  emojiAt,
  foeAt,
  textAt,
  type Theme,
} from './draw';
import { drawAim, toField } from './aim';

/** 뒤따라오는 내 그림자의 빛깔 */
const DARK = '#1f1838';

const OVER_MS = 1500;
/** 맞는 순간 잠깐 멈추는 시간: 손맛 */
const STOP_LIGHT_MS = 35;
const STOP_HEAVY_MS = 90;
const NOTE_MS = 800;
const TAU = Math.PI * 2;
const TRICK_COLOR = '#4f9f5f';

type Phase = 'ready' | 'fight' | 'over';

interface Note {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  at: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
  life: number;
  color: string;
}

/** 별이 되기까지 날아가는 시간 */
const FLING_MS = 650;

export interface DuelSceneOptions {
  theme?: Theme;
  vary?: number;
  /** '누르면 시작' 없이 바로 싸운다(탐험) */
  autoStart?: boolean;
  /** 이어 쓸 조작(탐험에서 누르던 스틱이 끊기지 않게) */
  controls?: Controls;
  /** 승부가 난 뒤 끝나기까지 */
  overMs?: number;
  /** 펫 여럿을 내보내는 싸움(M9-70)의 단추 */
  mates?: MateShowOptions;
  /** 크게 이기는 싸움: 터지는 소리와 함께 하얗게 번쩍인다. quiet면 그 뒤로 이긴 가락이 없다 */
  grand?: boolean | 'quiet';
  /** 다 자란 전설이 나선 싸움을 이기면 적이 하늘로 날아가 별이 된다(약한 적에게만) */
  star?: boolean;
  /** 땅 바로 위, 싸움 밑에 그릴 것(갈라진 땅) */
  ground?(g: CanvasRenderingContext2D): void;
  /** 이겨도 쓰러지지 않는다: 소리도 글자도 없이 바로 끝난다(M9-72) */
  soft?: boolean;
  /** 단추를 부르는 쪽에서 정한다 */
  buttons?(): Parameters<Controls['draw']>[1];
  /** 아직 빈손이다 */
  bare?(): boolean;
}

export type DuelScene = Scene<DuelResult> & {
  readonly state: DuelState;
  /** 싸움은 멈춰 둔 채 그림의 시각만 흐른다 */
  idle(at: number): void;
  /** 땅을 뺀 싸움(적·나·위험한 자리·글자). 필드가 숲 위의 그 자리에 옮겨 그린다 */
  paintFight(g: CanvasRenderingContext2D): void;
  /** 체력 막대와 단추, 승부 글자 */
  paintHud(g: CanvasRenderingContext2D, view: StageView): void;
};

export function createDuelScene(
  plan: DuelPlan,
  ctx: SceneContext<DuelResult>,
  opts: DuelSceneOptions = {},
): DuelScene {
  const s = startDuel(plan);
  const enemy = duelEnemy(plan);
  const weapon = duelWeapon(plan);
  const cfg = plan.config.player;
  const calm = isCalm();
  const label = (key: string) => ctx.labels[key] ?? key;
  /** 펫이 재주를 부린 때와 자리, 이어 때린 때와 자리(M9-04) */
  let shown = { at: -1e9, from: { x: 0, y: 0 } };
  let struck = { at: -1e9, x: 0, y: 0 };
  let crashAt = -1e9;

  /** 화약을 챙겨 왔으면 다 써도 단추 자리는 그대로 둔다 */
  const hasBombs = s.me.bombs > 0;
  const pet = plan.kit?.pet ?? null;
  /** 땅울림 방망이의 울림 */
  let tremor = { at: -1e9, x: 0, y: 0 };
  /** 딱 맞춰 막은 자리에서 퍼지는 고리 */
  let clang = { at: -1e9, x: 0, y: 0, big: false };
  let boom = { x: 0, y: 0, r: 0, at: -1e9 };
  let phase: Phase = opts.autoStart ? 'fight' : 'ready';
  let now = 0;
  let overAt = 0;
  let finished = false;
  /** 크게 이긴 소리를 냈다 */
  let rang = false;
  /** 전설 앞에서 얼어붙은 때와, 별이 되었는가 */
  let aweAt = -1e9;
  let starred = false;
  const flung = () =>
    !!opts.star && s.outcome === 'won' && !!s.pack?.mates.some((m) => m.def.grown && m.went);
  let stopUntil = 0;
  let shake = 0;
  let foeFlash = -1e9;
  let meFlash = -1e9;
  /** 마지막으로 온통 덮친 때와 고비에 들어선 때(그림) */
  let floodAt = -1e9;
  let stageAt = -1e9;
  /** 막 덮친 어둠과 그때 켜져 있던 등불 */
  let dusk: { at: number; spots: Spot[]; r: number } = { at: -1e9, spots: [], r: 0 };
  /** 안개의 짙기(천천히 바뀐다) */
  let fog = 0;
  /** 방금 튕긴 줄들 */
  /** 창끝에서 번진 번개 */
  let arc: { at: number; from: Spot; to: Spot[] } = { at: -1e9, from: { x: 0, y: 0 }, to: [] };
  /** 마지막으로 휩쓴 숨결 */
  let gale: { at: number; from: Spot; spots: Spot[]; r: number } = {
    at: -1e9,
    from: { x: 0, y: 0 },
    spots: [],
    r: 1,
  };
  /** 막 터진 바닥의 칸들 */
  let crumbled: { at: number; tile: Tile; emoji: string }[] = [];
  let snaps: { at: number; a: Spot; b: Spot }[] = [];
  /** 그물에 마지막으로 번개가 흐른 때와 그 구슬들 */
  let zap: { at: number; spots: Spot[] } = { at: -1e9, spots: [] };
  const dragon = enemy.aura === 'dragon' || enemy.aura === 'rage';
  /** 장어의 마디. 머리를 따라 끌려온다 */
  const coil = Array.from(
    { length: enemy.aura === 'eel' ? 15 : enemy.aura === 'imugi' ? 20 : dragon ? 22 : 0 },
    (_, i) => ({
      x: s.foe.x,
      y: s.foe.y - i * 8,
    }),
  );
  const controls = opts.controls ?? new Controls();
  const soul = s.soul ? createSoulShow(plan, s, label) : null;
  const evo = s.evo ? createEvoShow(plan, s, controls, label, calm) : null;
  /** 먹고 바뀐 몸(M9-107)이 튀기는 것과, 공이 마지막으로 튕긴 때 */
  const bodyFx = s.body ? createFx() : null;
  let bounce = { at: -1e9, dir: 0 };
  let notes: Note[] = [];
  let sparks: Spark[] = [];

  // ── 갱신 ────────────────────────────────────────────

  const note = (x: number, y: number, text: string, color: string, size = 18) =>
    notes.push({ x, y, text, color, size, at: now });

  function burst(x: number, y: number, color: string, count: number, speed: number) {
    if (calm) return;
    for (let i = 0; i < count; i++) {
      // 그림일 뿐이라 고르게 흩어지기만 하면 된다
      const a = (i / count) * Math.PI * 2 + now;
      const v = speed * (0.5 + ((i * 37) % 10) / 14);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, at: now, life: 380, color });
    }
  }

  const mates = s.pack
    ? createMateShow(s, enemy.radius, controls, label, burst, calm, opts.mates)
    : null;
  /** 적이 땅에서 뜬 높이. 눈이 따라간다 */
  let foeLift = 0;
  const crew = createCrewArt();
  /** 시간이 멎은 때(M9-80b) */
  let stillAt = 0;

  /** 그 일을 한 펫 */
  const doer = (e: DuelEvent): MateDef | null => {
    const pack = s.pack;
    if (!pack) return null;
    if (pack.breath && (e.type === 'breathOut' || e.type === 'breathHit' || e.type === 'breathEnd'))
      return pack.mates[pack.breath.i]!.def;
    return e.type === 'mateIn' || e.type === 'mateBite' || e.type === 'mateTrick'
      ? pack.mates[e.i]!.def
      : null;
  };

  function show(e: DuelEvent) {
    if (mates) {
      // 멈칫과 흔들림은 펫 싸움의 표를 따른다. 겹치면 긴 것 하나만
      const was = { stop: stopUntil, shake };
      showIt(e);
      mates.see(e);
      const feel = feelOf(e, doer(e));
      if (!feel) return;
      stopUntil = Math.max(was.stop, now + feel.stop);
      shake = Math.max(was.shake, feel.shake);
    } else showIt(e);
  }

  function showIt(e: DuelEvent) {
    if (isEvoEvent(e)) {
      const feel = evo!.see(e);
      stopUntil = Math.max(stopUntil, now + feel.stop);
      shake = Math.max(shake, feel.shake);
      if (e.type === 'read') note(e.x, e.y - 52, label('read'), '#1864ab', 26);
      if (e.type === 'moonHit' && e.both) burst(e.x, e.y, '#ffa94d', 8, 190);
      return;
    }
    switch (e.type) {
      case 'soul': {
        const feel = soul!.see(e.e, now);
        stopUntil = Math.max(stopUntil, now + feel.stop);
        shake = Math.max(shake, feel.shake);
        if (feel.burst) {
          const { x, y, color, count, speed } = feel.burst;
          burst(x, y, color, count, speed);
        }
        break;
      }
      case 'body': {
        if (e.e.type === 'bounce') bounce = { at: s.t, dir: e.e.dir };
        const feel = showBody(bodyFx!, e.e, s.body!.id);
        stopUntil = Math.max(stopUntil, now + feel.stop);
        shake = Math.max(shake, feel.shake);
        break;
      }
      case 'awe':
        aweAt = now;
        shake = Math.max(shake, 5);
        cue('heavy', -7);
        cue('thud');
        break;
      case 'hit':
        if (e.burn) {
          note(e.x - 18, e.y - 30, String(e.amount), '#f76707', 17);
          burst(e.x, e.y, '#ff922b', 6, 90);
          break;
        }
        if (e.spark) {
          note(e.x - 20, e.y - 34, '⚡', '#f08c00', 22);
          burst(e.x, e.y, '#ffe066', 12, 200);
        }
        foeFlash = now;
        if (e.silver) {
          // 칼의 숫자와 안 겹치게 왼쪽 위에
          note(e.x - 26, e.y - 30, String(e.amount), e.open ? '#d9480f' : '#1864ab', 30);
          burst(e.x, e.y, '#a5d8ff', 12, 230);
          stopUntil = Math.max(stopUntil, now + STOP_LIGHT_MS);
          shake = Math.max(shake, 4);
          break;
        }
        if (mates) {
          const color = e.back ? '#e59a00' : e.open ? '#d9480f' : '#3b3b3b';
          note(
            e.x + 16,
            e.y - 12,
            String(e.amount),
            color,
            (e.heavy ? 28 : 20) * (e.back ? 1.3 : 1),
          );
          burst(e.x, e.y, e.back ? '#ffd43b' : '#ffffff', e.heavy ? 9 : 4, e.heavy ? 190 : 120);
          break;
        }
        stopUntil = now + (e.heavy ? STOP_HEAVY_MS : STOP_LIGHT_MS);
        note(
          e.x + 16,
          e.y - 12,
          String(e.amount),
          e.open ? '#d9480f' : '#3b3b3b',
          e.heavy ? 28 : 20,
        );
        burst(e.x, e.y, e.open ? '#ffb703' : '#ffffff', e.heavy ? 14 : 7, e.heavy ? 190 : 120);
        if (e.heavy) shake = 7;
        break;
      case 'blocked':
        note(e.x, e.y - 44, label('blocked'), '#5c5c5c', 16);
        break;
      case 'hurt':
        meFlash = now;
        shake = 9;
        note(e.x, e.y - 26, `−${e.amount}`, '#c92a2a', 22);
        burst(e.x, e.y, '#ff8787', 8, 130);
        break;
      case 'wall':
        shake = 8;
        burst(e.x, e.y, '#c9b38c', 12, 150);
        break;
      case 'land':
        shake = Math.max(shake, 4);
        burst(e.x, e.y, '#d8c7a3', 10, 130);
        break;
      case 'interrupt':
        note(e.x, e.y - 48, label('stopped'), '#d9480f', 18);
        break;
      case 'eat':
        note(s.me.x, s.me.y - 28, `+${e.amount}`, '#2b8a3e', 20);
        break;
      case 'blast':
        boom = { x: e.x, y: e.y, r: e.r, at: now };
        shake = 10;
        burst(e.x, e.y, '#ff922b', 18, 220);
        break;
      case 'foeHeal':
        note(s.foe.x, s.foe.y - 36, `+${e.amount}`, '#2b8a3e', 16);
        break;
      case 'trick':
        note(s.pet!.x, s.pet!.y - 22, pet!.sound, '#2f6f3f', 18);
        shown = { at: now, from: { x: s.pet!.x, y: s.pet!.y } };
        if (pet!.rank >= 3) {
          note(s.foe.x, s.foe.y - enemy.radius - 40, pet!.trickName, pet!.glow ?? '#d9480f', 26);
          shake = 8 + pet!.form * 2;
          cue(pet!.rank > 3 ? 'great' : 'roar');
        }
        if (pet!.kind === 'splash') burst(s.foe.x, s.foe.y, '#4dabf7', 16, 170);
        if (pet!.kind === 'dig') burst(s.me.x, s.me.y + 12, '#8a6a49', 14, 120);
        break;
      case 'after':
        struck = { at: now, x: e.x, y: e.y };
        shake = 12;
        // 내보낸 펫도 이어 때린다. 그때 데리고 다니는 펫 하나(`pet`)는 없다
        burst(e.x, e.y, pet?.glow ?? '#ffd43b', 14 + (pet?.form ?? 2) * 6, 240);
        break;
      case 'brim':
        note(s.me.x, s.me.y - 46, label('brim'), '#e67700', 19);
        cue('good');
        break;
      case 'burst':
        shake = 10;
        cue('roar');
        break;
      case 'crash':
        crashAt = now;
        shake = 15;
        burst(e.x, e.y, pet!.glow ?? '#ffd43b', 16, 260);
        cue('great');
        break;
      case 'dodge':
        note(e.x, e.y - 28, label('dodged'), '#2f6f3f', 20);
        burst(e.x, e.y + 12, '#8a6a49', 14, 140);
        break;
      case 'rise':
        note(s.me.x, s.me.y - 34, label('rise'), '#d9480f', 24);
        burst(s.me.x, s.me.y, '#ffd43b', 18, 200);
        shake = 10;
        break;
      case 'revive':
        note(s.me.x, s.me.y - 34, label('revive'), '#f03e3e', 24);
        burst(s.me.x, s.me.y, '#ff922b', 30, 260);
        burst(s.me.x, s.me.y, '#ffd43b', 18, 180);
        shake = 14;
        break;
      case 'flow':
        note(e.x, e.y - 30, label('flow'), '#1971c2', 18);
        burst(e.x, e.y, '#74c0fc', 10, 150);
        break;
      case 'falter':
        note(e.x, e.y - 52, label('falter'), '#7a5a2b', 16);
        break;
      case 'trapped':
        note(e.x, e.y - 50, label('trapped'), '#2f6f3f', 22);
        burst(e.x, e.y, '#c9b38c', 14, 170);
        shake = 7;
        break;
      case 'spot':
        note(s.foe.x, s.foe.y - 66, label('spot'), '#a61e4d', 18);
        break;
      case 'vital':
        note(e.x, e.y - 50, label('vital'), '#a61e4d', 26);
        burst(e.x, e.y, '#f783ac', 18, 210);
        shake = 9;
        break;
      case 'rage':
        stageAt = now;
        if (!foeStage(plan, s)?.name)
          note(s.foe.x, s.foe.y - 48, label(e.last ? 'lastStand' : 'angry'), '#c92a2a', 22);
        burst(s.foe.x, s.foe.y, '#ff6b6b', 20, 230);
        shake = 10;
        break;
      case 'flood':
        floodAt = now;
        shake = 9;
        break;
      case 'chip':
        note(e.x + 14, e.y - 36, label('chip'), '#495057', 16);
        burst(e.x, e.y, '#adb5bd', 7, 170);
        break;
      case 'crack':
        note(e.x, e.y - 48, label('crack'), '#d9480f', 26);
        burst(e.x, e.y, '#adb5bd', 26, 260);
        shake = 12;
        break;
      case 'crew': {
        const { foe } = s;
        if (e.what === 'call') {
          note(foe.x, foe.y - 56, label('crewCall'), '#c92a2a', 26);
          shake = 12;
          cue('roar');
        } else if (e.what === 'lift') cue('throw', -8);
        else if (e.what === 'toss') cue('throw', -4);
        else if (e.what === 'stun') {
          note(foe.x, foe.y - 56, label('crewStun'), '#e67700', 28);
          shake = 13;
          stopUntil = Math.max(stopUntil, now + 90);
          cue('heavy', -5);
        } else if ('x' in e && e.what === 'back') {
          note(e.x, e.y - 26, label('crewBack'), '#e67700', 26);
          burst(e.x, e.y, '#ffe066', 22, 260);
          stopUntil = Math.max(stopUntil, now + 90);
          cue('bell');
        } else if ('x' in e && e.what === 'fly') {
          burst(e.x, e.y, '#ffffff', 5, 130);
          cue('hit', 4);
        } else if ('x' in e) {
          burst(e.x, e.y, e.what === 'land' ? '#d8c7a3' : '#a6d86a', 10, 170);
          shake = Math.max(shake, 5);
          cue('thud', e.what === 'land' ? 0 : 5);
        }
        break;
      }
      case 'snuff':
        note(e.x, e.y - 14, label(enemy.aura === 'spider' ? 'squash' : 'snuff'), '#1c7ed6', 14);
        burst(e.x, e.y, '#ced4da', 9, 120);
        break;
      case 'cut':
        burst(e.x, e.y, '#f1eefb', 12, 130);
        break;
      case 'snap':
        snaps = [...snaps.filter((v) => now - v.at < 220), { at: now, a: e.a, b: e.b }];
        shake = Math.max(shake, 4);
        break;
      case 'hook':
        note(s.me.x, s.me.y - 34, label('hook'), '#6741d9', 22);
        break;
      case 'free':
        note(s.me.x, s.me.y - 34, label('free'), '#2f6f3f', 20);
        burst(s.me.x, s.me.y, '#f1eefb', 12, 160);
        break;
      case 'fend':
        note(e.x, e.y - 30, label('fend'), '#5c6b78', 17);
        burst(e.x, e.y, '#ced4da', 8, 130);
        break;
      case 'parry':
        note(e.x, e.y - 40, label('parry'), '#e67700', 30);
        burst(e.x + Math.cos(s.me.dir) * 18, e.y + Math.sin(s.me.dir) * 18, '#ffe066', 26, 280);
        shake = 12;
        clang = { at: now, x: e.x, y: e.y, big: e.gong };
        break;
      case 'flurry':
        note(e.x, e.y - 34, label('flurry'), '#1c7ed6', 18);
        break;
      case 'tip':
        note(e.x, e.y - 50, label('tip'), '#d9480f', 20);
        break;
      case 'swat':
        note(e.x, e.y - 20, label('swat'), '#e67700', 20);
        burst(e.x, e.y, '#ffe066', 10, 180);
        break;
      case 'quake':
        tremor = { at: now, x: e.x, y: e.y };
        shake = 11;
        burst(e.x, e.y, '#c9a26b', 18, 230);
        break;
      case 'ward':
        note(e.x, e.y - 34, label('ward'), '#6741d9', 22);
        burst(e.x, e.y, '#d0bfff', 24, 210);
        break;
      case 'lit':
        note(e.x, e.y - 36, label(e.left > 0 ? 'lit' : 'allLit'), '#e67700', e.left > 0 ? 18 : 24);
        burst(e.x, e.y - 8, '#ffe066', 14, 170);
        break;
      case 'whistle':
        if (e.mates === 0) note(s.foe.x, s.foe.y - 58, label('nobody'), '#2b8a3e', 20);
        break;
      case 'crumble': {
        const { emoji } = enemy.moves.find((m) => m.kind === 'tiles') as { emoji: string };
        crumbled.push(...e.tiles.map((tile) => ({ at: now, tile, emoji })));
        shake = Math.max(shake, 8);
        break;
      }
      case 'dawn':
        floodAt = now;
        shake = 12;
        break;
      case 'dusk':
        dusk = { at: now, spots: e.spots, r: e.r };
        shake = 15;
        break;
      case 'swallow':
        note(s.me.x, s.me.y - 46, label('swallowed'), '#ffd43b', 22);
        shake = 14;
        break;
      case 'spit':
        note(e.x, e.y - 46, label('spit'), '#c92a2a', 20);
        shake = 12;
        break;
      case 'orbHit':
        note(e.x, e.y - 28, label('chip'), '#e67700', 16);
        burst(e.x, e.y, '#ffe066', 8, 160);
        break;
      case 'orbBreak':
        note(e.x, e.y - 34, label('crack'), '#d9480f', 26);
        burst(e.x, e.y, '#ffe066', 30, 280);
        shake = 13;
        break;
      case 'breath':
        gale = { at: now, from: e.from, spots: e.spots, r: e.r };
        shake = 14;
        break;
      case 'fang':
        note(e.x, e.y - 40, label('fang'), '#5f3dc4', 20);
        burst(e.x, e.y, '#dee2ff', 16, 220);
        break;
      case 'arc':
        arc = { at: now, from: e.from, to: e.to };
        break;
      case 'zap':
        zap = { at: now, spots: e.spots };
        shake = Math.max(shake, 4);
        break;
      case 'shock':
        note(e.x, e.y - 40, label('shock'), '#e67700', 24);
        burst(e.x, e.y, '#ffe066', 22, 240);
        shake = 10;
        break;
      case 'fake':
        note(e.x, e.y - 34, label('fake'), '#5c5c5c', 18);
        burst(e.x, e.y, '#ff922b', 12, 150);
        break;
      case 'unmask':
        note(e.x, e.y - 52, label(e.dive ? 'felled' : 'unmask'), '#d9480f', 24);
        burst(e.x, e.y, '#ffd43b', 20, 220);
        shake = 9;
        break;
      case 'drop':
        shake = Math.max(shake, 3);
        burst(e.x, e.y, '#d8c7a3', 8, 120);
        break;
    }
  }

  /** 화면과 싸움터를 그릴 때의 변환: 어느 장면에 얹혀도 마우스가 가리키는 곳을 안다 */
  let screen: DOMMatrix | null = null;
  let field: DOMMatrix | null = null;
  function aimDir(): number | null {
    if (!controls.cursor || !screen || !field) return null;
    const at = toField(controls.cursor, screen, field);
    return Math.atan2(at.y - s.me.y, at.x - s.me.x);
  }

  /** 싸움터의 자리가 화면의 어디인가 */
  function onScreen(p: Spot): Spot {
    if (!screen || !field) return p;
    const { x, y } = screen.inverse().multiply(field).transformPoint(new DOMPoint(p.x, p.y));
    return { x, y };
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    if (opts.mates?.wait?.()) controls.mates = [];
    else if (s.pack)
      controls.mates = s.pack.mates.map((m) => ({
        out: m.mode === 'rush' || m.mode === 'stand',
        can: m.mode === 'home' && s.t >= m.readyAt,
        gold: m.zeal >= 1 && m.mode !== 'down',
      }));
    controls.read(input, { bomb: hasBombs, pet: pet !== null, aim: true }, now);
    evo?.tick(now);
    mates?.tick(now);
    if (!s.hold) stillAt = now;
    const dt = dtMs / 1000;
    shake = Math.max(0, shake - dt * 30);
    notes = notes.filter((n) => now - n.at < NOTE_MS);
    sparks = sparks.filter((k) => now - k.at < k.life);
    for (const k of sparks) {
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.vx *= 0.93;
      k.vy *= 0.93;
    }
    if (phase === 'ready') {
      controls.take();
      if (controls.started) phase = 'fight';
      return;
    }
    if (phase === 'over') {
      if (!starred && flung() && now - overAt >= FLING_MS) {
        starred = true;
        cue('bell', 12);
      }
      if (opts.grand === true && !rang && s.outcome === 'won' && now - overAt >= 300) {
        rang = true;
        cue('won');
      }
      if (!finished && now - overAt >= (opts.overMs ?? OVER_MS)) {
        finished = true;
        ctx.finish(duelResult(s));
      }
      return;
    }
    if (now < stopUntil) return;
    const { dive, phase: act } = s.foe;
    const inside = isSwallowed(plan, s);
    const thick = inside
      ? 0
      : dive && !coil.length
        ? 1
        : foeStage(plan, s)?.fog && act !== 'stunned'
          ? 0.85
          : 0;
    fog += (thick - fog) * Math.min(1, dt * 5);
    // 싸움터 밖에 숨었으면 긴 몸은 머리 뒤로 곧게 늘어선다
    const hid = foeIsAway(s);
    for (const [i, v] of coil.entries()) {
      if (hid) {
        v.x = s.foe.x - s.foe.vx * i * 10;
        v.y = s.foe.y - s.foe.vy * i * 10;
        continue;
      }
      const to = i === 0 ? s.foe : coil[i - 1]!;
      const d = Math.hypot(to.x - v.x, to.y - v.y);
      const slack = i === 0 ? 0 : 8;
      if (d <= slack) continue;
      // 헤엄치듯 옆으로 조금씩 흔들린다
      const sway = calm || i === 0 || s.hold ? 0 : Math.sin(now / 120 - i * 0.7) * 0.7;
      const [ux, uy] = [(to.x - v.x) / d, (to.y - v.y) / d];
      v.x += ux * (d - slack) - uy * sway;
      v.y += uy * (d - slack) + ux * sway;
    }
    const aim = aimDir();
    stepDuel(plan, s, dtMs, { ...controls.take(), ...(aim !== null && { aim }) });
    // 멈춘 동안에는 내가 내는 소리만 난다
    const held = s.hold !== null;
    for (const e of s.events) {
      const who = doer(e);
      if (!mates || !hearMate(e, who, held)) hearDuel(e, weapon.bow !== undefined);
      show(e);
    }
    if (opts.soft && s.outcome === 'won') {
      phase = 'over';
      finished = true;
      ctx.finish(duelResult(s));
      return;
    }
    if (s.outcome !== 'playing') {
      if (opts.grand && s.outcome === 'won') {
        cue('blast');
        shake = 15;
      } else cue(s.outcome === 'won' ? 'won' : 'lost');
      if (flung()) cue('swing', 7);
      phase = 'over';
      overAt = now;
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  /** 퍼지는 고리: 틈은 비워 두고, 준비하는 동안에는 틈이 열릴 쪽을 푸르게 보여 준다 */
  function drawRing(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'ring' }>) {
    const arcs = [...th.gaps].map((a) => ((a % TAU) + TAU) % TAU).sort((a, b) => a - b);
    const { x, y, half } = th;
    g.save();
    g.beginPath();
    g.rect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
    g.clip();
    if (th.soon) {
      const far = th.r + 40 + 90 * th.progress;
      for (const a of arcs) {
        g.fillStyle = 'rgba(116,192,252,0.4)';
        g.beginPath();
        g.moveTo(x, y);
        g.arc(x, y, far, a - half, a + half);
        g.closePath();
        g.fill();
      }
    }
    const r = th.soon ? th.r + 6 : th.r;
    for (const [i, a] of arcs.entries()) {
      const to = arcs[i + 1] ?? arcs[0]! + TAU;
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,60,40,0.45)';
      g.lineWidth = RING_WIDTH;
      g.beginPath();
      g.arc(x, y, r, a + half, to - half);
      g.stroke();
      g.strokeStyle = 'rgba(201,42,42,0.9)';
      g.lineWidth = 2.5;
      g.stroke();
    }
    if (!th.soon) {
      g.font = '14px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#000';
      const n = Math.max(6, Math.min(20, Math.round((r * TAU) / 46)));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        if (arcs.some((c) => Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) < half))
          continue;
        g.fillText(th.emoji, x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
    }
    g.restore();
  }

  /** 밀려오는 장막: 틈만 비워 두고 줄지어 온다. 오기 전에는 틈이 날 자리만 푸르게 보인다 */
  function drawWall(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'wall' }>) {
    const flat = th.nx !== 0;
    const at = th.at * (flat ? th.nx : th.ny);
    const { left, top, right, bottom } = ARENA;
    const [lo, hi] = flat ? [top, bottom] : [left, right];
    g.save();
    g.beginPath();
    g.rect(left, top, right - left, bottom - top);
    g.clip();
    /** 가로지르는 쪽 c, 밀려오는 쪽 a → 화면 자리 */
    const spot = (c: number, a: number) => (flat ? { x: a, y: c } : { x: c, y: a });
    const box = (c0: number, c1: number, a0: number, a1: number, color: string) => {
      const [p, q] = [spot(c0, a0), spot(c1, a1)];
      g.fillStyle = color;
      g.fillRect(Math.min(p.x, q.x), Math.min(p.y, q.y), Math.abs(p.x - q.x), Math.abs(p.y - q.y));
    };
    const [g0, g1] = [th.gap - th.half, th.gap + th.half];
    const ahead = at + (flat ? th.nx : th.ny) * (th.soon ? 70 * th.progress : 46);
    box(g0, g1, at, ahead, 'rgba(116,192,252,0.4)');
    if (!th.soon) {
      for (const [c0, c1] of [
        [lo, g0],
        [g1, hi],
      ] as const)
        box(c0, c1, at - 9, at + 9, 'rgba(255,60,40,0.4)');
      const turn = flat ? (th.nx > 0 ? Math.PI / 2 : -Math.PI / 2) : th.ny > 0 ? Math.PI : 0;
      for (let c = lo + 8; c < hi; c += 25) {
        if (c > g0 - 4 && c < g1 + 4) continue;
        const v = spot(c, at);
        if (enemy.aura !== 'flock') emojiAt(g, th.emoji, v.x, v.y, 17);
        else {
          g.save();
          g.translate(v.x, v.y);
          g.rotate(turn);
          drawCrow(g, 9, { open: calm ? 0.8 : 0.7 + Math.sin(now / 60 + c) * 0.3, glow: true });
          g.restore();
        }
      }
    }
    g.restore();
  }

  /** 가장자리에서 조여 오는 불길. 잠길 너비를 먼저 붉게 보인다 */
  function drawEdge(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'edge' }>) {
    const { left, top, right, bottom } = ARENA;
    const [w, h] = [right - left, bottom - top];
    const band = (k: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(left - 4, top - 4, w + 8, h + 8, 14);
      g.roundRect(left + k, top + k, w - k * 2, h - k * 2, 10);
      g.fill('evenodd');
    };
    band(th.to, `rgba(255,60,40,${0.12 + th.progress * 0.16})`);
    if (th.inset < 4) return;
    band(th.inset, 'rgba(240,100,20,0.85)');
    band(th.inset * 0.66, 'rgba(201,42,42,0.75)');
    band(th.inset * 0.34, 'rgba(90,20,14,0.7)');
    // 안쪽 가장자리에서 불길이 넘실거린다
    const edge = th.inset - 3;
    const lick = (x: number, y: number, dx: number, dy: number, i: number) => {
      const tall = (calm ? 17 : 17 + Math.sin(now / 110 + i * 2.3) * 7) + (i % 3) * 4;
      const lean = calm ? 0 : Math.sin(now / 160 + i) * 5;
      for (const [k, wide, color] of [
        [1, 10, 'rgba(240,100,20,0.85)'],
        [0.55, 5.5, 'rgba(255,212,80,0.95)'],
      ] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x - dy * wide, y + dx * wide);
        g.lineTo(x + dx * tall * k + dy * lean, y + dy * tall * k + dx * lean);
        g.lineTo(x + dy * wide, y - dx * wide);
        g.fill();
      }
    };
    for (let x = left + edge + 10, i = 0; x < right - edge; x += 15, i++) {
      lick(x, top + edge, 0, 1, i);
      lick(x, bottom - edge, 0, -1, i + 5);
    }
    for (let y = top + edge + 10, i = 0; y < bottom - edge; y += 15, i++) {
      lick(left + edge, y, 1, 0, i + 2);
      lick(right - edge, y, -1, 0, i + 7);
    }
  }

  /** 숯덩이에게 기어 돌아가는 불씨. 돌아가는 길을 점으로 보인다 */
  function drawCoal(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'circle' }>) {
    const h = s.hazards.find((v) => v.id === th.hazard);
    const home = h?.kind === 'coal' && s.t >= h.until;
    if (home)
      for (let k = 0.15; k < 1; k += 0.15)
        disc(g, th.x + (s.foe.x - th.x) * k, th.y + (s.foe.y - th.y) * k, 1.8, '#2f9e44');
    const hop = calm || enemy.aura === 'spider' ? 0 : Math.abs(Math.sin(now / 110 + th.x)) * 5;
    shadow(g, th.x, th.y + th.r * 0.8, th.r * 0.9);
    g.save();
    g.translate(th.x, th.y - hop);
    if (enemy.aura === 'spider') {
      const way = home ? Math.atan2(s.foe.y - th.y, s.foe.x - th.x) : 0;
      g.rotate(way + Math.PI / 2);
      drawSpider(g, th.r * 0.95, { walk: now / 45, glow: true, tired: false, baby: true });
    } else
      drawLump(g, th.r, { heat: 0.7, crust: null, tired: false, glow: true, now: now + th.x * 9 });
    g.restore();
  }

  /** 심어 둔 구슬과 그 사이의 줄. 번개가 흐른 순간에는 번쩍인다 */
  function drawWeb(g: CanvasRenderingContext2D) {
    for (const h of s.hazards) {
      if (h.kind !== 'web') continue;
      g.strokeStyle = 'rgba(230,119,0,0.55)';
      g.lineWidth = 2;
      g.setLineDash([4, 6]);
      for (const [a, b] of webLinks(h.spots)) {
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
      g.setLineDash([]);
      const beat = calm ? 0 : Math.sin(now / 90) * 2;
      for (const v of h.spots) {
        shadow(g, v.x, v.y + h.r, h.r);
        disc(g, v.x, v.y, h.r + 5 + beat, 'rgba(255,224,102,0.4)');
        disc(g, v.x, v.y, h.r, '#f59f00');
        disc(g, v.x - 3, v.y - 3, h.r * 0.55, '#fff3bf');
        emojiAt(g, h.emoji, v.x, v.y, h.r * 1.3);
      }
    }
    const age = now - zap.at;
    if (age > 190 || s.outcome !== 'playing') return;
    g.globalAlpha = 1 - age / 240;
    for (const [a, b] of webLinks(zap.spots)) drawBolt(g, a, b, Math.floor(now / 45), 4);
    g.globalAlpha = 1;
  }

  /** 바닥의 거미줄 */
  function drawSilks(g: CanvasRenderingContext2D) {
    for (const h of s.hazards)
      if (h.kind === 'silk' && s.t >= h.born)
        drawSilk(g, h.x, h.y, h.r, (h.until - s.t) / (h.until - h.born));
  }

  /** 길을 막은 몸통과 떠 있는 여의주 */
  function drawSerpent(g: CanvasRenderingContext2D) {
    g.save();
    g.beginPath();
    g.rect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
    g.clip();
    for (const h of s.hazards)
      if (h.kind === 'body')
        drawImugiBody(g, h.a, bodyTip(s, h), h.half, {
          now: calm ? 0 : now,
          fade: Math.min(1, (h.until - s.t) / 260),
        });
    g.restore();
    for (const h of s.hazards) {
      if (h.kind !== 'orb') continue;
      shadow(g, h.x, h.y + h.r + 8, h.r * 0.8);
      g.save();
      g.translate(h.x, h.y + (calm ? 0 : Math.sin(now / 260) * 4));
      const charge = Math.max(0, Math.min(1, 1 - (h.at - s.t) / h.every));
      drawOrb(g, h.r, { crack: 1 - h.hp / h.shell, charge, now: calm ? 0 : now });
      g.restore();
    }
  }

  /** 범에게서 떨어져 나와 지나온 길을 되짚는 그림자 */
  function drawGhosts(g: CanvasRenderingContext2D) {
    for (const h of s.hazards) {
      if (h.kind !== 'ghost') continue;
      const { x, y } = ghostAt(s, h);
      const waits = s.t < h.at;
      g.save();
      g.globalAlpha = waits ? 0.55 : 0.9;
      g.translate(x, y);
      if (h.b.x > h.a.x) g.scale(-1, 1);
      const walk = waits || calm ? 0 : now / 45;
      const mate = h.mate && plan.config.enemies.find((e) => e.id === h.mate);
      if (mate) {
        g.globalAlpha = 1;
        foeAt(g, mate, 0, 0, mate.radius * 2.3, { step: Math.sin(walk), raise: waits ? 0 : 1 });
        g.restore();
        continue;
      }
      drawTiger(g, enemy.radius, { walk, glow: false, tired: false, ghost: true, now });
      g.restore();
    }
  }

  /** 달빛 한 자리만 남기고 덮는 어둠. 깔리기 전에는 옅다 */
  function drawMoonlight(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'flood' }>) {
    const { left, top, right, bottom } = ARENA;
    const { x, y } = th.spots[0]!;
    g.save();
    g.fillStyle = `rgba(18,10,48,${0.16 + 0.5 * th.progress ** 2})`;
    g.beginPath();
    g.roundRect(left - 6, top - 6, right - left + 12, bottom - top + 12, 18);
    g.moveTo(x + th.r, y);
    g.arc(x, y, th.r, 0, TAU);
    g.fill('evenodd');
    g.beginPath();
    g.roundRect(left - 6, top - 6, right - left + 12, bottom - top + 12, 18);
    g.clip();
    const glow = g.createRadialGradient(x, y, th.r * 0.2, x, y, th.r);
    glow.addColorStop(0, 'rgba(255,249,219,0.6)');
    glow.addColorStop(1, 'rgba(255,236,153,0.25)');
    disc(g, x, y, th.r, 'rgba(255,255,255,0)');
    g.fillStyle = glow;
    g.fill();
    g.strokeStyle = '#ffe066';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, th.r, 0, TAU);
    g.stroke();
    if (th.progress < 1) {
      ring(g, x, y, th.r, 1 - th.progress, '#1971c2');
      textAt(g, '⬇', x, y - 14 + (calm ? 0 : Math.sin(now / 110) * 4), 24, '#1971c2');
    }
    g.restore();
  }

  /** 소용돌이(M8-06e): 온 물이 한가운데로 감겨 든다. 돌기 전에는 옅게 돌고, 한가운데 붉은 테가 다치는 자리다 */
  function drawWhirl(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'circle' }>) {
    const { left, top, right, bottom } = ARENA;
    const spin = calm ? 0 : now / 420;
    g.save();
    g.beginPath();
    g.rect(left, top, right - left, bottom - top);
    g.clip();
    g.lineCap = 'round';
    const strong = 0.2 + 0.55 * th.progress ** 2;
    for (let arm = 0; arm < 6; arm++)
      for (let k = 0; k < 16; k++) {
        const flow = (k + (calm ? 0 : (now / 260) % 1)) / 16;
        const at = (v: number) => {
          const a = (arm / 6) * TAU + spin + v * 3.4;
          const d = th.r * 0.6 + (1 - v) * 300;
          return [th.x + Math.cos(a) * d, th.y + Math.sin(a) * d] as const;
        };
        g.strokeStyle = `rgba(${k % 2 ? '231,245,255' : '116,192,252'},${strong * (0.35 + flow * 0.65)})`;
        g.lineWidth = 2 + flow * 4;
        g.beginPath();
        g.moveTo(...at(flow));
        g.lineTo(...at(Math.min(1, flow + 0.05)));
        g.stroke();
      }
    disc(g, th.x, th.y, th.r, `rgba(11,49,66,${0.35 + 0.5 * th.progress})`);
    disc(g, th.x, th.y, th.r * 0.55, `rgba(4,16,28,${0.4 + 0.5 * th.progress})`);
    g.strokeStyle = `rgba(255,107,107,${0.35 + 0.6 * th.progress})`;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(th.x, th.y, th.r, 0, TAU);
    g.stroke();
    if (th.progress < 1) ring(g, th.x, th.y, th.r + 5, 1 - th.progress, '#ff6b6b');
    g.restore();
  }

  /** 숨결이 닿는 곳을 칠한다. 기둥 뒤로 길게 뻗은 그늘(shade)은 따로 칠한다 */
  function paintBreath(
    g: CanvasRenderingContext2D,
    from: Spot,
    spots: readonly Spot[],
    r: number,
    color: string,
    shade?: string,
  ) {
    const { left, top, right, bottom } = ARENA;
    const [w, h] = [right - left, bottom - top];
    const lane = (v: Spot) => {
      const a = Math.atan2(v.y - from.y, v.x - from.x);
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      [
        [-r * 0.3, -r],
        [700, -r],
        [700, r],
        [-r * 0.3, r],
      ].forEach(([along, across], i) => {
        const x = v.x + dx * along! - dy * across!;
        const y = v.y + dy * along! + dx * across!;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.closePath();
    };
    g.save();
    g.beginPath();
    g.roundRect(left - 6, top - 6, w + 12, h + 12, 18);
    g.clip();
    if (shade)
      for (const v of spots) {
        g.fillStyle = shade;
        g.beginPath();
        lane(v);
        g.fill();
      }
    // 그늘을 하나씩 도려낸 나머지에 칠한다
    for (const v of spots) {
      g.beginPath();
      g.rect(left - 6, top - 6, w + 12, h + 12);
      lane(v);
      g.clip('evenodd');
    }
    g.fillStyle = color;
    g.fillRect(left - 6, top - 6, w + 12, h + 12);
    g.restore();
  }

  /** 어둠이 차오르는 싸움터. 켜진 등불 둘레만 환하다 */
  function paintDusk(
    g: CanvasRenderingContext2D,
    spots: readonly Spot[],
    r: number,
    color: string,
    lit: number,
  ) {
    const { left, top, right, bottom } = ARENA;
    g.save();
    g.beginPath();
    g.roundRect(left - 6, top - 6, right - left + 12, bottom - top + 12, 18);
    g.clip();
    for (const v of spots) {
      const glow = g.createRadialGradient(v.x, v.y, r * 0.2, v.x, v.y, r);
      glow.addColorStop(0, `rgba(255,224,102,${0.55 * lit})`);
      glow.addColorStop(1, `rgba(255,224,102,${0.18 * lit})`);
      g.fillStyle = glow;
      g.beginPath();
      g.arc(v.x, v.y, r, 0, TAU);
      g.fill();
      ring(g, v.x, v.y, r, 1, '#ffe066');
    }
    for (const v of spots) {
      g.beginPath();
      g.rect(left - 6, top - 6, right - left + 12, bottom - top + 12);
      g.moveTo(v.x + r, v.y);
      g.arc(v.x, v.y, r, 0, TAU);
      g.clip('evenodd');
    }
    g.fillStyle = color;
    g.fillRect(left - 6, top - 6, right - left + 12, bottom - top + 12);
    g.restore();
  }

  /** 등불들. 꺼진 것 위에는 '켜요!'가 뜨고, 남은 시간은 테두리로 보인다 */
  function drawLamps(g: CanvasRenderingContext2D) {
    for (const h of s.hazards) {
      if (h.kind !== 'lamps') continue;
      const left = Math.max(0, 1 - (s.t - h.born) / (h.at - h.born));
      for (const v of h.lamps) {
        g.save();
        g.translate(v.x, v.y);
        drawLamp(g, v.lit, calm ? 0 : now);
        g.restore();
        if (v.lit) continue;
        ring(g, v.x, v.y - 4, 25, left, '#ffe066');
        const bob = calm ? 0 : Math.sin(now / 130) * 3;
        textAt(g, label('light'), v.x, v.y - 42 + bob, 14, '#e67700');
      }
    }
  }

  /** 배 속: 벌겋게 울렁이는 벽 */
  function drawBelly(g: CanvasRenderingContext2D) {
    const { left, top, right, bottom } = ARENA;
    const [cx, cy] = [(left + right) / 2, (top + bottom) / 2];
    const beat = calm ? 0 : Math.sin(now / 260);
    g.save();
    g.beginPath();
    g.roundRect(left - 6, top - 6, right - left + 12, bottom - top + 12, 18);
    g.clip();
    const wall = g.createRadialGradient(cx, cy, 20, cx, cy, 270 + beat * 14);
    wall.addColorStop(0, 'rgba(120,48,60,0.94)');
    wall.addColorStop(0.6, 'rgba(66,20,52,0.96)');
    wall.addColorStop(1, 'rgba(16,8,26,0.99)');
    g.fillStyle = wall;
    g.fillRect(left - 6, top - 6, right - left + 12, bottom - top + 12);
    g.strokeStyle = 'rgba(214,110,130,0.22)';
    g.lineWidth = 7;
    for (let i = 0; i < 5; i++) {
      const k = 80 + i * 46 + beat * 6;
      g.beginPath();
      g.ellipse(cx, cy, k * 0.82, k, 0, 0, TAU);
      g.stroke();
    }
    g.restore();
  }

  /** 기둥이 솟고 나머지가 차츰 붉어진다 */
  function drawBreath(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'breath' }>) {
    const red = `rgba(255,60,40,${0.12 + 0.36 * th.progress ** 2})`;
    paintBreath(g, th, th.spots, th.r, red, 'rgba(116,192,252,0.4)');
    // 머리 앞에 숨을 모은다
    ring(g, th.x, th.y, enemy.radius + 14, th.progress, '#ffffff');
  }

  function drawPillars(g: CanvasRenderingContext2D) {
    for (const h of s.hazards) {
      if (h.kind !== 'breath') continue;
      const grow = Math.min(1, (s.t - h.born) / 260);
      for (const { x, y } of [...h.spots].sort((a, b) => a.y - b.y)) {
        drawPillar(g, x, y, h.r, grow);
        const a = Math.atan2(y - h.y, x - h.x);
        const off = h.r + 14 + (calm ? 0 : Math.sin(now / 110) * 3);
        textAt(g, label('hide'), x + Math.cos(a) * off, y + Math.sin(a) * off, 13, '#1864ab');
      }
    }
  }

  /** 휩쓸고 지나가는 숨결 */
  function drawGale(g: CanvasRenderingContext2D) {
    const k = (now - gale.at) / 520;
    if (k >= 1) return;
    const { from, spots, r } = gale;
    paintBreath(g, from, spots, r, `rgba(231,245,255,${0.85 * (1 - k)})`);
    if (calm) return;
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4;
      const d = 40 + k * 420 + (i % 5) * 22;
      const at = { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d };
      if (at.x < ARENA.left || at.x > ARENA.right || at.y < ARENA.top || at.y > ARENA.bottom)
        continue;
      if (!isCovered(at, from, spots, r)) disc(g, at.x, at.y, 7 * (1 - k) + 2, '#ffffff');
    }
  }

  /** 창끝에서 번진 번개. 옮겨붙을 것이 없으면 둘레로 튄다 */
  function drawArc(g: CanvasRenderingContext2D) {
    const age = now - arc.at;
    if (age > 170 || s.outcome !== 'playing') return;
    const { x, y } = arc.from;
    const to = arc.to.length
      ? arc.to
      : [0, 1, 2].map((i) => {
          const a = arc.at + i * 2.1;
          return { x: x + Math.cos(a) * 46, y: y + Math.sin(a) * 46 };
        });
    g.globalAlpha = 1 - age / 200;
    for (const v of to) drawBolt(g, arc.from, v, Math.floor(now / 45), 2.6);
    g.globalAlpha = 1;
  }

  /** 매어 둔 줄과 방금 튕긴 줄, 나를 잡아당기는 실 */
  function drawStrands(g: CanvasRenderingContext2D) {
    const line = (a: Spot, b: Spot, width: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    };
    for (const h of s.hazards) {
      if (h.kind !== 'strand' || s.t < h.born || coil.length) continue;
      // 튕기기 직전에는 팽팽하게 떤다
      const taut = (s.t - h.born) / (h.at - h.born) > 0.7 && !calm;
      const d = taut ? Math.sin(now / 14) * 1.6 : 0;
      for (const [a, b] of h.lines)
        line({ x: a.x + d, y: a.y + d }, { x: b.x + d, y: b.y + d }, 2.4, '#ffffff');
    }
    for (const v of snaps) {
      const age = (now - v.at) / 220;
      if (age < 1 && coil.length) {
        g.globalAlpha = 1 - age;
        for (const k of [0, 5]) drawBolt(g, v.a, v.b, Math.floor(now / 45) + k, 7);
        g.globalAlpha = 1;
      } else if (age < 1) line(v.a, v.b, 14 * (1 - age), `rgba(255,255,255,${0.9 * (1 - age)})`);
    }
    const f = s.foe;
    if (f.phase === 'act' && foeMove(plan, s).kind === 'yank' && s.outcome === 'playing') {
      line(f, s.me, 5, 'rgba(103,65,217,0.45)');
      line(f, s.me, 2.4, '#ffffff');
    }
  }

  /** 뒤따라오는 내 그림자와, 곧 밟을 길 */
  function drawShade(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'circle' }>) {
    const h = s.hazards.find((v) => v.id === th.hazard);
    if (h?.kind === 'shade')
      for (let i = 6; i < h.path.length; i += 7) {
        const { x, y } = h.path[i]!;
        disc(g, x, y + 12, 2.6, 'rgba(48,30,92,0.45)');
      }
    const ready = th.progress >= 1;
    disc(g, th.x, th.y + 2, th.r, ready ? 'rgba(90,40,150,0.35)' : 'rgba(90,40,150,0.15)');
    ring(g, th.x, th.y + 2, th.r, th.progress, ready ? '#c92a2a' : '#6741d9');
    g.save();
    g.globalAlpha = ready ? 0.85 : 0.45;
    g.translate(th.x, th.y);
    const bob = calm ? 0 : Math.sin(now / 65);
    disc(g, 0, -10, 8, DARK);
    g.beginPath();
    g.roundRect(-9, -4, 18, 17, 5);
    g.rect(-6, 12, 4, 5 + bob * 2);
    g.rect(2, 12, 4, 5 - bob * 2);
    g.ellipse(0, -14, 14, 4.5, 0, 0, TAU);
    g.fill();
    for (const side of [-1, 1]) disc(g, side * 3, -9, 1.6, '#ff6b6b');
    g.restore();
  }

  /** 내 모아치기가 남긴 불길. 적의 붉은 원과 헷갈리지 않게 푸른 불로 그린다 */
  function drawFlames(g: CanvasRenderingContext2D) {
    for (const f of s.me.flames) {
      const left = Math.min(1, (f.until - s.t) / 500);
      disc(g, f.x, f.y, FLAME_RADIUS * 0.92, `rgba(77,171,247,${0.2 * left})`);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const d = Math.sqrt(i / 9) * FLAME_RADIUS * 0.8;
        const [x, y] = [f.x + Math.cos(a) * d, f.y + Math.sin(a) * d * 0.85];
        const tall = (calm ? 18 : 18 + Math.sin(now / 90 + i * 1.7) * 5) * left;
        for (const [k, color] of [
          [1, 'rgba(34,139,230,0.8)'],
          [0.55, 'rgba(208,235,255,0.95)'],
        ] as const) {
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(x - 7 * k, y);
          g.quadraticCurveTo(x - 6 * k, y - tall * 0.5 * k, x, y - tall * k);
          g.quadraticCurveTo(x + 6 * k, y - tall * 0.5 * k, x + 7 * k, y);
          g.fill();
        }
      }
    }
  }

  /** 온 둘레면 동그라미, 앞만 때리면 부채꼴(M9-70) */
  function slice(
    g: CanvasRenderingContext2D,
    th: { x: number; y: number; front?: number },
    r: number,
  ) {
    if (th.front === undefined) {
      g.arc(th.x, th.y, r, 0, TAU);
      return;
    }
    const half = ((evo?.mirror ? 60 : 100) * Math.PI) / 180;
    g.moveTo(th.x, th.y);
    g.arc(th.x, th.y, r, th.front - half, th.front + half);
    g.closePath();
  }

  function drawThreats(g: CanvasRenderingContext2D) {
    // 깨어나는 동안에는 아무것도 나를 치지 않는다
    if (s.evo?.wake && s.evo.wake.phase !== 'done') return;
    const list = threats(plan, s);
    drawCrumbled(g);
    // 어둠은 맨 밑에 깐다. 나중에 그리면 붉은 예고를 덮는다
    for (const th of list) if (th.kind === 'flood' && th.moon) drawMoonlight(g, th);
    for (const th of list) {
      if (th.kind === 'wall') {
        drawWall(g, th);
        continue;
      }
      if (th.kind === 'edge') {
        drawEdge(g, th);
        continue;
      }
      if (th.kind === 'lane' && th.body) continue;
      if (th.kind === 'circle' && th.coal) {
        drawCoal(g, th);
        continue;
      }
      if (th.kind === 'circle' && th.whirl) {
        drawWhirl(g, th);
        continue;
      }
      if (th.kind === 'circle' && th.shade) {
        drawShade(g, th);
        continue;
      }
      if (th.kind === 'ring') {
        drawRing(g, th);
        continue;
      }
      if (th.kind === 'tile') {
        drawTile(g, th);
        continue;
      }
      if (th.kind === 'breath') {
        drawBreath(g, th);
        continue;
      }
      if (th.kind === 'flood') {
        if (th.lamps)
          paintDusk(g, th.spots, th.r, `rgba(10,6,28,${0.12 + 0.62 * th.progress ** 2})`, 1);
        else if (!th.moon) drawFlood(g, th);
        continue;
      }
      if (th.kind === 'circle' && th.pool) {
        drawPool(g, th);
        continue;
      }
      const alpha = 0.3 + th.progress * 0.2;
      g.fillStyle = `rgba(255,60,40,${alpha})`;
      g.strokeStyle = 'rgba(201,42,42,0.85)';
      g.lineWidth = 2;
      if (th.kind === 'circle') {
        g.beginPath();
        slice(g, th, th.r);
        if (th.hole) {
          // 안쪽은 비워 둔다: 붙어 있으면 안 맞는다
          g.moveTo(th.x + th.hole, th.y);
          g.arc(th.x, th.y, th.hole, 0, TAU, true);
        }
        g.fill();
        g.stroke();
        // 안에서 차오르는 동그라미가 가득 차면 터진다
        g.beginPath();
        if (th.hole) {
          const r = th.hole + (th.r - th.hole) * th.progress;
          g.arc(th.x, th.y, r, 0, TAU);
          g.moveTo(th.x + th.hole, th.y);
          g.arc(th.x, th.y, th.hole, 0, TAU, true);
        } else slice(g, th, th.r * th.progress);
        g.fill();
        // 떨어지는 것은 위에서 내려온다
        // 멎은 것은 `ultArt`가 그린다
        const frozen = s.hold && s.hold.phase !== 'leap';
        if (th.emoji && !frozen)
          emojiAt(g, th.emoji, th.x, th.y - (1 - th.progress) ** 2 * 150, 26);
      } else {
        g.save();
        g.beginPath();
        g.rect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
        g.clip();
        g.translate(th.x, th.y);
        g.rotate(Math.atan2(th.dy, th.dx));
        g.fillRect(0, -th.half, th.length, th.half * 2);
        g.fillRect(0, -th.half, th.length * th.progress, th.half * 2);
        if (th.half > 10) {
          g.beginPath();
          for (let x = 40; x < th.length; x += 46) {
            g.moveTo(x - 7, -9);
            g.lineTo(x + 5, 0);
            g.lineTo(x - 7, 9);
          }
          g.stroke();
        }
        g.restore();
        if (th.emoji)
          for (let d = enemy.radius + 12; d < th.length; d += 24) {
            const [x, y] = [th.x + th.dx * d, th.y + th.dy * d];
            if (x > ARENA.left && x < ARENA.right && y > ARENA.top && y < ARENA.bottom)
              emojiAt(g, th.emoji, x, y, 17);
          }
      }
    }
  }

  /** 차례로 터질 칸: 몇 번째인지 숫자가 보이고, 다음 차례가 가장 붉다 */
  function drawTile(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'tile' }>) {
    const { x, y, w, h, turn } = th.tile;
    const beat = calm || !th.next ? 0 : Math.sin(now / 70) * 0.08;
    g.fillStyle = `rgba(255,60,40,${th.next ? 0.4 + beat : 0.1})`;
    g.fillRect(x + 2, y + 2, w - 4, h - 4);
    g.strokeStyle = th.next ? 'rgba(201,42,42,0.95)' : 'rgba(201,42,42,0.4)';
    g.lineWidth = th.next ? 3 : 1.5;
    g.strokeRect(x + 3, y + 3, w - 6, h - 6);
    textAt(
      g,
      String(turn),
      x + w / 2,
      y + h / 2,
      th.next ? 38 : 28,
      th.next ? '#c92a2a' : '#8a4a3a',
    );
  }

  /** 막 터진 칸: 바닥이 솟구치고 이내 식는다. 식은 칸은 멀쩡하다 */
  function drawCrumbled(g: CanvasRenderingContext2D) {
    crumbled = crumbled.filter((v) => now - v.at < 520);
    for (const v of crumbled) {
      const k = (now - v.at) / 520;
      const { x, y, w, h } = v.tile;
      g.fillStyle = `rgba(255,${Math.round(120 + 90 * k)},60,${0.75 * (1 - k)})`;
      g.fillRect(x + 2, y + 2, w - 4, h - 4);
      for (let i = 0; i < 5; i++) {
        const ex = x + w * (0.16 + 0.17 * i);
        const ey =
          y + h * (0.35 + 0.3 * ((i * 7) % 3) * 0.5) - (calm ? 0 : Math.sin(k * Math.PI) * 26);
        g.globalAlpha = 1 - k;
        emojiAt(g, v.emoji, ex, ey, 20);
        g.globalAlpha = 1;
      }
    }
  }

  /** 온통 덮치기: 멀쩡할 자리만 푸르게 비워 두고 나머지가 차츰 붉어진다 */
  function drawFlood(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'flood' }>) {
    const { left, top, right, bottom } = ARENA;
    const paint = (color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.rect(left, top, right - left, bottom - top);
      for (const v of th.spots) {
        g.moveTo(v.x + th.r, v.y);
        g.arc(v.x, v.y, th.r, 0, TAU);
      }
      g.fill('evenodd');
    };
    paint(`rgba(255,60,40,${0.14 + 0.36 * th.progress ** 2})`);
    for (const v of th.spots) {
      disc(g, v.x, v.y, th.r, 'rgba(116,192,252,0.35)');
      ring(g, v.x, v.y, th.r, 1 - th.progress, '#1971c2');
      const bob = calm ? 0 : Math.sin(now / 110) * 4;
      textAt(g, '⬇', v.x, v.y - 14 + bob, 24, '#1971c2');
    }
    // 불씨가 바닥 여기저기서 자란다
    for (let i = 0; i < 26; i++) {
      const x = left + 14 + ((i * 97) % (right - left - 28));
      const y = top + 16 + ((i * 151) % (bottom - top - 30));
      if (th.spots.some((v) => Math.hypot(x - v.x, y - v.y) < th.r + 8)) continue;
      emojiAt(g, th.emoji, x, y, 7 + 13 * th.progress);
    }
  }

  /** 바닥에 고인 것: 밟으면 다친다 */
  function drawPool(g: CanvasRenderingContext2D, th: Extract<Threat, { kind: 'circle' }>) {
    g.fillStyle = th.emoji === '🔥' ? 'rgba(255,120,30,0.45)' : 'rgba(70,45,70,0.5)';
    g.strokeStyle = 'rgba(201,42,42,0.8)';
    g.lineWidth = 2;
    g.setLineDash([6, 5]);
    g.beginPath();
    g.arc(th.x, th.y, th.r, 0, TAU);
    g.fill();
    g.stroke();
    g.setLineDash([]);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      emojiAt(g, th.emoji!, th.x + Math.cos(a) * th.r * 0.5, th.y + Math.sin(a) * th.r * 0.5, 15);
    }
  }

  /** 발밑의 덫과, 적 둘레에 빛나는 급소 쪽 */
  function drawCraft(g: CanvasRenderingContext2D) {
    if (s.trap) {
      disc(g, s.trap.x, s.trap.y + 6, cfg.trap.radius, 'rgba(60,45,25,0.35)');
      emojiAt(g, cfg.trap.emoji, s.trap.x, s.trap.y + 4, 24);
    }
    // 둔갑한 동안 급소를 보이면 어느 쪽이 진짜인지 드러난다
    if (!s.vital || s.foe.twins.length > 0 || foeIsAway(s)) return;
    const { dir, until } = s.vital;
    const { x, y } = s.foe;
    const half = (cfg.vital.arc * Math.PI) / 360;
    const far = enemy.radius + 34;
    // 곧 사라질 때는 깜빡인다
    g.globalAlpha = until - s.t < 1500 && Math.sin(now / 70) < 0 ? 0.35 : 0.8;
    g.fillStyle = 'rgba(247,131,172,0.45)';
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, far, dir - half, dir + half);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
    const beat = calm ? 0 : Math.sin(now / 90) * 2;
    emojiAt(g, '🎯', x + Math.cos(dir) * (far - 8), y + Math.sin(dir) * (far - 8), 22 + beat);
  }

  const tails = (g: CanvasRenderingContext2D, x: number, y: number, dir: number) =>
    drawTails(g, x, y, enemy.radius, {
      count: 3 + s.foe.stage * 3,
      back: Math.cos(dir) > 0.1 ? -1 : 1,
      now,
      calm,
    });

  /** 둔갑한 여럿 가운데 하나. 저마다 나를 바라본다 */
  function drawBody(g: CanvasRenderingContext2D, x: number, y: number, from: number) {
    const right = s.me.x > from + 4;
    if (enemy.aura === 'tiger') {
      g.save();
      g.translate(x, y);
      if (right) g.scale(-1, 1);
      const look = { walk: 0, glow: s.foe.enraged, tired: false, ghost: false };
      drawTiger(g, enemy.radius, { ...look, now: calm ? 0 : now });
      g.restore();
      return;
    }
    if (enemy.aura === 'fire') tails(g, x, y, right ? 0 : Math.PI);
    g.save();
    g.translate(x, y);
    if (right) g.scale(-1, 1);
    foeAt(g, enemy, 0, enemy.radius * 0.12, enemy.radius * 2.3);
    g.restore();
  }

  /** 성난 것의 몸에 감도는 붉은 기운(M9-20c). 고비마다 짙어진다 */
  function drawFury(g: CanvasRenderingContext2D, x: number, y: number) {
    const r = enemy.radius;
    const deep = 0.16 + s.foe.stage * 0.05;
    const beat = calm ? 0 : Math.sin(now / 170) * 3;
    if (enemy.aura === 'imugi')
      for (const [i, v] of coil.entries())
        if (i % 2 === 0) disc(g, v.x, v.y, r * 0.75, `rgba(224,49,49,${deep * 0.8})`);
    disc(g, x, y, r * 1.75 + beat, `rgba(224,49,49,${deep})`);
    disc(g, x, y, r * 1.4 - beat, `rgba(224,49,49,${deep})`);
    // 불티가 피어오른다
    for (let i = 0; i < 9; i++) {
      const k = (((calm ? i / 9 : now / 1100 + i * 0.37) % 1) + 1) % 1;
      const a = i * 2.4;
      const out = r * (1 + 0.45 * ((i * 5) % 3) * 0.5);
      disc(
        g,
        x + Math.cos(a) * out + Math.sin(k * 5 + i) * 4,
        y + Math.sin(a) * out * 0.8 - k * 34,
        3.4 * (1 - k) + 0.6,
        i % 3 === 0 ? '#ffd43b' : '#ff6b6b',
      );
    }
  }

  /** 숨은 나방은 안개 끝에서 두 눈만 빛난다 */
  function drawEyes(g: CanvasRenderingContext2D) {
    const { x, y, vx, vy } = s.foe;
    const beat = calm ? 1 : 0.75 + Math.sin(now / 90) * 0.25;
    for (const side of [-1, 1]) {
      const ex = x + vx * 34 - vy * side * 8;
      const ey = y + vy * 34 + vx * side * 8;
      disc(g, ex, ey, 9, `rgba(255,236,153,${0.6 * beat})`);
      disc(g, ex, ey, 5, '#2b2342');
      disc(g, ex, ey, 3.6, '#ffe066');
    }
  }

  /** 까마귀 떼: 우두머리 둘레를 작은 것들이 돈다. 고비마다 늘어난다 */
  function drawFlock(g: CanvasRenderingContext2D, x: number, y: number) {
    const many = 4 + s.foe.stage * 3;
    for (let i = 0; i < many; i++) {
      const a = (i / many) * TAU + (calm ? 0 : now / 900);
      const far = enemy.radius + 20 + (i % 3) * 9;
      g.save();
      g.translate(x + Math.cos(a) * far, y + Math.sin(a) * far * 0.8);
      g.rotate(a + Math.PI);
      drawCrow(g, 7, { open: calm ? 0.8 : 0.7 + Math.sin(now / 55 + i * 2) * 0.3, glow: false });
      g.restore();
    }
  }

  /** 큰 날개를 가진 적: 날개를 치고, 덮칠 때는 가는 쪽으로 몸을 눕힌다 */
  function drawWinged(g: CanvasRenderingContext2D) {
    const f = s.foe;
    const beat = f.phase === 'act' ? 45 : f.phase === 'windup' ? 70 : 130;
    const resting = foeIsOpen(plan, s);
    const open = resting ? 0.45 : calm ? 0.95 : 0.82 + Math.sin(now / beat) * 0.22;
    const draw = enemy.aura === 'flock' ? drawCrow : drawMoth;
    draw(g, enemy.radius, { open, glow: f.enraged });
  }

  /** 맞바람과 소용돌이: 적에게서 바깥으로, 또는 적에게로 달리는 줄기 */
  function drawWind(g: CanvasRenderingContext2D) {
    const f = s.foe;
    const move = foeMove(plan, s);
    if (move.kind !== 'gust' || (f.phase !== 'act' && f.phase !== 'windup')) return;
    g.save();
    g.beginPath();
    g.rect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
    g.clip();
    g.lineCap = 'round';
    g.lineWidth = 3;
    const strong = f.phase === 'act' ? 0.75 : 0.35;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + (i % 3) * 0.05;
      const flow = calm ? (i % 5) / 5 : (now / 620 + i * 0.37) % 1;
      // 끌어당기는 바람은 안쪽으로 흐른다
      const k = move.push < 0 ? 1 - flow : flow;
      const d = enemy.radius + 14 + k * 330;
      g.strokeStyle = `rgba(255,255,255,${strong * (1 - k)})`;
      g.beginPath();
      g.moveTo(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d);
      g.lineTo(f.x + Math.cos(a) * (d + 34), f.y + Math.sin(a) * (d + 34));
      g.stroke();
    }
    g.restore();
  }

  function drawFoe(g: CanvasRenderingContext2D) {
    if (evo?.mirror) return evo.drawFoe(g, now - foeFlash < 90);
    const f = s.foe;
    const r = enemy.radius;
    // 시간이 멎으면 적의 몸짓도 굳는다
    const beat = s.hold ? stillAt : now;
    const move = foeMove(plan, s);
    if (foeIsAway(s)) return;
    if (flung()) {
      const k = (now - overAt) / FLING_MS;
      const star = { x: f.x > 180 ? 60 : 300, y: ARENA.top + 26 };
      if (k < 1) drawFling(g, enemy.emoji, { x: f.x, y: f.y }, star, k);
      else drawTwinkle(g, star, now, Math.max(0, 1 - (now - overAt - FLING_MS) / 300));
      return;
    }
    const tiger = enemy.aura === 'tiger';
    let lift = 0;
    let rot = 0;
    let sx = 1;
    let sy = 1;
    let dx = 0;
    if (s.outcome === 'won') {
      if (opts.grand === 'quiet' && now - overAt > 560) return;
      const k = Math.min(1, (now - overAt) / 900);
      lift = Math.sin(k * Math.PI) * 60;
      dx = k * 120;
      rot = k * 9;
    } else if (f.phase === 'gap') {
      lift = Math.abs(Math.sin(beat / 110)) * 4;
    } else if (f.phase === 'windup') {
      const k = Math.min(1, (now - f.from) / 200);
      sy = 1 - 0.16 * k;
      sx = 1 + 0.12 * k;
      dx = calm ? 0 : Math.sin(beat / 18) * 1.8;
    } else if (f.phase === 'act' && move.kind === 'leap') {
      const k = Math.min(1, (s.t - f.from) / Math.max(1, move.air));
      lift = Math.sin(k * Math.PI) * 70;
      sy = 1.12;
    } else if (f.phase === 'act' && move.kind === 'charge') {
      if (move.bounces > 0 && !tiger) rot = beat / 55;
      else {
        rot = Math.sin(beat / 40) * 0.12;
        sx = 1.12;
        sy = 0.92;
      }
    } else if (f.phase === 'act' && move.kind === 'spin') {
      rot = Math.sin(beat / 60) * 0.3;
      sx = Math.cos(beat / 70) * 0.25 + 0.9;
    } else if (f.dive) {
      rot = tiger ? 0 : f.dir + Math.PI / 2;
      lift = 10;
    } else if (f.phase === 'stunned' && now - aweAt < AWE_MS) {
      // 전설 앞에서 바르르 떨기만 한다
      dx = calm ? 0 : Math.sin(now * 0.12) * 2.5;
      drawSweat(g, f.x + r * 0.8, f.y - r - 6, (now - aweAt) / AWE_MS);
    } else if (s.soul && s.t < s.soul.flipUntil) rot = Math.PI + Math.sin(beat / 70) * 0.16;
    else if (f.phase === 'stunned') rot = Math.sin(beat / 130) * 0.2;
    else if (f.phase === 'recover' && move.kind === 'rest') sy = 1 + Math.sin(beat / 90) * 0.06;
    const down = s.pack?.opening;
    if (down && s.outcome === 'playing')
      rot =
        down.kind === 'turn'
          ? Math.sin(beat / 40) * 0.08
          : down.kind === 'slip' || down.kind === 'bind'
            ? Math.sin(beat / 60) * (down.kind === 'bind' ? 0.1 : 0.35)
            : Math.PI * 0.9 * Math.min(1, (s.t - down.from) / 150);
    if (s.outcome === 'playing') lift = Math.max(lift, popped(s));
    foeLift = lift;

    // 둔갑: 가짜는 똑같이 생겼지만 그림자가 없다
    const hidden = f.phase === 'act' && move.kind === 'split' && s.outcome === 'playing';
    const float = (i: number) => (calm ? 0 : Math.sin(beat / 160 + i * 2) * 3);
    if (hidden) {
      lift = 4 + float(0);
      for (const [i, v] of f.twins.entries()) drawBody(g, v.x, v.y - 4 - float(i + 1), v.x);
    }
    shadow(g, f.x + dx, f.y + r * (hidden ? 0.95 : 0.8), r * (hidden ? 1.1 : 1 - lift / 160));
    if (hidden) {
      drawBody(g, f.x, f.y - lift, f.x);
      if (now - foeFlash < 90) disc(g, f.x, f.y - lift, r * 1.15, 'rgba(255,255,255,0.65)');
      return;
    }
    if (enemy.mad && s.outcome === 'playing') drawFury(g, f.x + dx, f.y - lift);
    if (enemy.aura === 'fire' && s.outcome === 'playing') tails(g, f.x + dx, f.y - lift, f.dir);
    const spider = enemy.aura === 'spider';
    // 거미는 늘 노리는 쪽으로 머리를 둔다
    if (spider && !f.dive) rot += f.dir + Math.PI / 2;
    // 덮치는 동안 지나온 자리에 잔상이 남는다
    if (f.dive && !calm && !dragon && enemy.aura !== 'imugi' && !tiger)
      for (const back of [52, 28]) {
        g.save();
        g.globalAlpha = 0.18 + (52 - back) / 160;
        g.translate(f.x - f.vx * back, f.y - f.vy * back - lift);
        g.rotate(rot);
        if (spider) drawSpider(g, r, { walk: 0, glow: true, tired: false, baby: false });
        else drawWinged(g);
        g.restore();
      }
    if (mates) {
      const [x, y] = mates.squash();
      sx *= x;
      sy *= y;
    }
    const winged = enemy.aura === 'wing' || enemy.aura === 'flock';
    if (enemy.aura === 'flock') {
      if (s.outcome === 'playing') drawFlock(g, f.x + dx, f.y - lift);
      // 까마귀는 늘 노리는 쪽으로 머리를 둔다
      rot += f.dir + Math.PI / 2;
    }
    if (enemy.aura === 'eel') {
      const rushing = f.phase === 'act' && move.kind === 'charge';
      const hot = s.outcome === 'playing' && (foeIsCurled(plan, s) || rushing);
      // 튕기면 가는 쪽으로 머리를 돌린다
      const dir = rushing ? Math.atan2(f.vy, f.vx) : f.dir;
      g.save();
      g.translate(dx, 0);
      if (s.outcome === 'won') g.globalAlpha = Math.max(0, 1 - (now - overAt) / 1100);
      drawEel(g, coil, r, { dir, hot, glow: f.enraged, now, lift });
      g.restore();
      if (hot && !calm)
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + Math.floor(beat / 70) * 1.7;
          const out = { x: f.x + Math.cos(a) * r * 1.9, y: f.y - lift + Math.sin(a) * r * 1.9 };
          drawBolt(g, { x: f.x, y: f.y - lift }, out, i + Math.floor(beat / 60), 2);
        }
    }
    if (enemy.aura === 'imugi' || dragon) {
      const moving = f.phase === 'act' && (move.kind === 'charge' || move.kind === 'veil');
      const dir = moving ? Math.atan2(f.vy, f.vx) : f.dir;
      g.save();
      g.translate(dx, 0);
      if (s.outcome === 'won') g.globalAlpha = Math.max(0, 1 - (now - overAt) / 1100);
      const hot =
        s.outcome === 'playing' &&
        (moving || (f.phase === 'act' && ['spin', 'breath'].includes(move.kind)));
      const tired = foeIsOpen(plan, s) || s.outcome === 'won';
      const look = { dir, hot, glow: f.enraged, tired, now: calm ? 0 : beat };
      const skin = s.hold
        ? FROZEN_SKIN
        : dragon
          ? dragonSkin(f.stage, enemy.aura === 'rage')
          : undefined;
      drawImugi(g, coil, r, look, skin);
      g.restore();
    }
    g.save();
    g.translate(f.x + dx, f.y - lift);
    g.rotate(rot);
    // 그림 문자는 대개 왼쪽을 본다 → 오른쪽을 볼 때 뒤집는다
    // 튕겨 달리거나 스쳐 가는 범은 가는 쪽을 본다
    const runs = tiger && f.phase === 'act' && (move.kind === 'charge' || !!f.dive);
    const looks = s.pack ? s.pack.face : f.dir;
    const bodied = s.pack !== null && hasBody(enemy.emoji);
    const right = !bodied && (runs ? f.vx : Math.cos(looks)) > 0.1;
    g.scale(
      !winged && !spider && enemy.aura !== 'lump' && enemy.aura !== 'dusk' && right ? -sx : sx,
      sy,
    );
    if (enemy.aura === 'eel' || enemy.aura === 'imugi' || dragon) {
      // 몸은 위에서 마디로 그렸다
    } else if (spider) {
      const still = f.phase === 'windup' || f.phase === 'recover' || calm;
      drawSpider(g, r, {
        walk: still ? 0 : beat / 60,
        glow: f.enraged,
        tired: foeIsOpen(plan, s) || s.outcome === 'won',
        baby: false,
      });
    } else if (tiger) {
      const walks = f.phase === 'gap' || runs;
      drawTiger(g, r, {
        walk: walks && !calm ? beat / (runs ? 45 : 110) : 0,
        glow: f.enraged,
        tired: foeIsOpen(plan, s) || s.outcome === 'won',
        ghost: false,
        now: calm ? 0 : beat,
      });
    } else if (enemy.aura === 'dusk') {
      const gulps = move.kind === 'leap' && !!move.swallow;
      const ready = f.phase === 'windup' ? (s.t - f.from) / (f.until - f.from) : 0;
      const bite = !gulps ? 0.15 : f.phase === 'act' ? 1 : ready;
      const tired = foeIsOpen(plan, s) || s.outcome === 'won';
      drawDusk(g, r, { stage: f.stage, bite, tired, now: calm ? 0 : beat });
    } else if (enemy.aura === 'lump') {
      const hard = foeIsCrusted(plan, s) && move.kind === 'crust';
      const ripe = hard ? (s.t - f.from) / move.hold : 0;
      drawLump(g, r, {
        heat: Math.min(1, 0.25 + f.stage * 0.2 + ripe * 0.6),
        crust: hard ? f.shell / move.shell : null,
        tired: foeIsOpen(plan, s) || s.outcome === 'won',
        glow: f.enraged,
        now,
      });
    } else if (foeIsCurled(plan, s)) {
      g.fillStyle = '#6b4f35';
      g.beginPath();
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const rr = i % 2 ? r * 0.95 : r * 1.35;
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath();
      g.fill();
      disc(g, 0, 0, r * 0.7, '#8a6a49');
    } else if (winged) drawWinged(g);
    else if (bodied) {
      const kick = down?.kind === 'fall' && !calm ? Math.sin(beat / 70) : 0;
      drawFoeBody(g, enemy.emoji, r, looks, kick);
    } else {
      const ready = f.phase === 'windup' ? (s.t - f.from) / Math.max(1, f.until - f.from) : 0;
      foeAt(g, enemy, 0, r * 0.12, r * 2.3, {
        step: f.phase === 'gap' && !calm ? Math.sin(beat / 110) : 0,
        raise: f.phase === 'act' ? 1 : ready,
      });
    }
    g.restore();
    if (now - foeFlash < 90) disc(g, f.x + dx, f.y - lift, r * 1.15, 'rgba(255,255,255,0.65)');
    if (s.outcome !== 'playing') return;

    if (mates?.talking() || s.hold) return;
    const eye = mates?.out() ? 26 : 0;
    const top = Math.max(ARENA.top + 8, f.y - lift - r - 20 - eye);
    if (foeIsCrusted(plan, s) && move.kind === 'crust') {
      // 껍질에 남은 단단함
      const x0 = clampX(f.x) - ((move.shell - 1) * 11) / 2;
      for (let i = 0; i < move.shell; i++) {
        disc(g, x0 + i * 11, top + 2, 4.6, '#343a40');
        disc(g, x0 + i * 11, top + 2, 3.2, i < f.shell ? '#f1f3f5' : '#5c636a');
      }
    } else if (f.phase === 'windup' && move.windup > 0) {
      textAt(g, `❗${move.name}`, clampX(f.x), top, 15, '#c92a2a');
    } else if (foeIsOpen(plan, s)) {
      for (let i = 0; i < 3; i++) {
        const a = beat / 260 + (i * Math.PI * 2) / 3;
        g.font = '15px system-ui, sans-serif';
        g.fillStyle = '#000';
        g.fillText('⭐', f.x + Math.cos(a) * r, f.y - r - 4 + Math.sin(a) * 5);
      }
      if (!s.pack?.all) textAt(g, label('open'), clampX(f.x), top - 6, 17, '#d9480f');
    } else if (f.phase === 'recover' && move.kind === 'rest') {
      textAt(g, move.name, clampX(f.x), top, 14, '#5c5c5c');
    } else if (f.enraged) {
      g.font = '16px system-ui, sans-serif';
      g.fillStyle = '#000';
      g.fillText('💢', f.x + r, f.y - r);
    }
  }

  const clampX = (x: number) => Math.max(ARENA.left + 50, Math.min(ARENA.right - 50, x));

  /** 탄 채로 싸울 때 내가 떠 있는 높이(M9-05 ③) */
  const saddle = () => 17 + (s.me.moving ? Math.abs(Math.sin(now / 85)) * 5 : 0);
  function drawMe(g: CanvasRenderingContext2D) {
    if (!isMounted(s)) return paintHero(g);
    mates?.drawMount(g);
    g.save();
    g.translate(0, -saddle());
    paintHero(g);
    g.restore();
  }
  function paintHero(g: CanvasRenderingContext2D) {
    evo?.tails(g);
    drawHero(g, {
      // 박은 보석과 깨운 무기의 빛이 먼저다
      glow: (evo?.mirror ? evo.glow() : null) ?? plan.glow ?? evo?.glow() ?? null,
      blade: plan.blade ?? null,
      bare: s.body?.move ? true : (opts.bare?.() ?? (soul !== null && !s.me.swing)),
      ...(s.body && {
        wear: (figure: () => void) =>
          drawBodied(
            g,
            {
              x: s.me.x,
              y: s.me.y,
              dir: s.me.dir,
              moving: s.me.moving,
              body: s.body!.id,
              move: s.body!.move,
              t: s.t,
              now,
              hurt: now - meFlash,
              bounce,
            },
            figure,
          ),
      }),
      shield: plan.shield ?? null,
      path: plan.config.path?.kind ?? null,
      me: soul?.rushing() ? { ...s.me, moving: true, safeUntil: 0 } : s.me,
      t: s.t,
      now,
      cfg,
      weapon,
      charge: soul ? 0 : chargeRatio(plan, s),
      charging: s.me.chargeAt !== null,
      hurt: now - meFlash < 120,
      down: s.outcome === 'lost',
    });
    if (!s.body?.move) soul?.over(g, now);
  }

  function drawFriend(g: CanvasRenderingContext2D) {
    if (!s.pet || !pet) return;
    const { x, y } = s.pet;
    if (isMounted(s))
      return drawPet(g, pet.emoji, x, y, now, {
        ...pet,
        size: 46,
        face: s.foe.x - x,
        moving: s.me.moving,
      });
    const swirl = trickOn(plan, s, 'swirl');
    const busy = s.pet.rushing || swirl || trickOn(plan, s, 'bark');
    const target = busy ? s.foe : s.me;
    const far = Math.hypot(s.me.x - x, s.me.y - y) > 34;
    drawPet(g, pet.emoji, x, y, now, {
      ...pet,
      face: target.x - x,
      moving: busy || far,
      ...(swirl && { lift: 14 }),
    });
    if (trickOn(plan, s, 'bark') && Math.sin(now / 90) > 0)
      textAt(g, '💢', x + 12, y - 16, 14, '#c92a2a', false);
  }

  /** 재주가 듣는 동안의 표시 */
  function drawTrick(g: CanvasRenderingContext2D) {
    if (!s.pet || !pet) return;
    const left = (s.pet.until - s.t) / pet.ms;
    if (left <= 0) return;
    if (pet.kind === 'dig') {
      g.fillStyle = 'rgba(80,55,30,0.75)';
      g.beginPath();
      g.ellipse(s.me.x, s.me.y + 14, 20, 8, 0, 0, Math.PI * 2);
      g.fill();
      ring(g, s.me.x, s.me.y + 14, 24, left, '#8a6a49');
    } else {
      const at = pet.kind === 'bark' ? s.pet : s.foe;
      ring(g, at.x, at.y + 6, pet.kind === 'bark' ? 18 : enemy.radius + 10, left, TRICK_COLOR);
      if (pet.kind === 'splash')
        for (let i = 0; i < 3; i++)
          textAt(
            g,
            '💧',
            s.foe.x + (i - 1) * 16,
            s.foe.y - enemy.radius + ((now / 9 + i * 13) % 34),
            13,
            '#4dabf7',
            false,
          );
    }
  }

  const ring = (
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    k: number,
    color: string,
  ) => {
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    g.stroke();
  };

  function drawControls(g: CanvasRenderingContext2D) {
    if (opts.buttons) return controls.draw(g, opts.buttons());
    const food = nextFood(plan, s);
    controls.draw(g, {
      attack: {
        on: true,
        title: label('attack'),
        ...(controls.attackHeld && { color: '#a8481f' }),
      },
      dash: {
        on: s.t >= s.me.dashReadyAt,
        title: label(isMounted(s) ? 'getOff' : 'dash'),
      },
      throw: {
        on: s.t >= s.me.throwReadyAt || s.me.guard !== null,
        title: label(plan.kit?.talents?.shield ? 'guard' : 'throw'),
        ...(plan.kit?.talents?.shield && { color: s.me.guard ? '#e0a92e' : '#3d6b8a' }),
      },
      // 진화 싸움에는 먹을 것이 없다
      ...(!evo?.mirror && {
        eat: {
          on: food !== null && s.me.hp < s.me.maxHp,
          title: `${food?.emoji ?? plan.config.food.emoji}${s.me.food}`,
        },
      }),
      ...(hasBombs && {
        bomb: { on: s.me.bombs > 0, title: `${cfg.bomb.emoji}${s.me.bombs}` },
      }),
      ...(pet && {
        pet: {
          on: s.t >= s.pet!.readyAt || s.pet!.energy >= 1,
          title: pet.emoji,
          left: Math.max(0, (s.pet!.readyAt - s.t) / pet.cooldownMs),
          ...(pet.bursts.length > 0 && { energy: s.pet!.energy }),
        },
      }),
    });
  }

  /** 고비마다 싸움터에 빛깔이 돌고 불티가 오른다. 고비의 이름은 크게 지나간다 */
  function drawMood(g: CanvasRenderingContext2D) {
    const { left, top, right, bottom } = ARENA;
    const mood = s.outcome === 'playing' ? foeStage(plan, s)?.mood : undefined;
    if (mood) {
      const k = Math.min(1, (now - stageAt) / 900);
      g.globalAlpha = 0.28 * k;
      g.fillStyle = mood;
      g.beginPath();
      g.roundRect(left - 6, top - 6, right - left + 12, bottom - top + 12, 18);
      g.fill();
      if (!calm)
        for (let i = 0; i < 9 * s.foe.stage; i++) {
          const life = (now / (2600 + (i % 5) * 420) + i * 0.37) % 1;
          g.globalAlpha = 0.8 * k * (1 - life);
          const x = left + 10 + ((i * 83) % (right - left - 20)) + Math.sin(now / 400 + i) * 8;
          disc(g, x, bottom - life * (bottom - top), 1.6 + (i % 3) * 0.7, '#ffd43b');
        }
      g.globalAlpha = 1;
    }
    const sky = s.outcome === 'playing' ? foeStage(plan, s)?.sky : undefined;
    if (sky) drawSky(g, sky, calm ? 0 : now);
    const dark = 1 - (now - dusk.at) / 620;
    if (dark > 0) paintDusk(g, dusk.spots, dusk.r, `rgba(6,3,18,${0.92 * dark})`, dark);
    const flash = 1 - (now - floodAt) / 320;
    if (flash <= 0) return;
    g.fillStyle = `rgba(255,150,40,${0.75 * flash})`;
    g.fillRect(left, top, right - left, bottom - top);
  }

  /** 고비의 이름 */
  function drawStageName(g: CanvasRenderingContext2D) {
    const name = foeStage(plan, s)?.name;
    const age = now - stageAt;
    if (!name || age > 1900) return;
    g.globalAlpha = Math.min(1, age / 200, (1900 - age) / 400);
    g.fillStyle = 'rgba(40,16,8,0.72)';
    g.fillRect(ARENA.left - 6, 120, ARENA.right - ARENA.left + 12, 44);
    textAt(g, name, 180, 142, 22, '#ffe8cc', false);
    g.globalAlpha = 1;
  }

  /** 터뜨리는 중인 큰 재주(M9-05) */
  function bigShot(): BurstShot | null {
    const on = s.pet?.burst;
    if (!on || !pet || s.outcome !== 'playing') return null;
    return {
      pet,
      big: pet.bursts[on.index]!,
      age: s.t - on.from,
      done: on.done,
      since: now - crashAt,
      me: s.me,
      foe: s.foe,
      calm,
    };
  }

  function paintBoth(g: CanvasRenderingContext2D) {
    if (s.pet && s.pet.y <= Math.max(s.me.y, s.foe.y)) drawFriend(g);
    // 아래에 있는 쪽을 나중에 그린다
    if (s.me.y < s.foe.y) {
      drawMe(g);
      drawFoe(g);
    } else {
      drawFoe(g);
      drawMe(g);
    }
    if (s.pet && s.pet.y > Math.max(s.me.y, s.foe.y)) drawFriend(g);
  }

  function paintFight(g: CanvasRenderingContext2D) {
    field = g.getTransform();
    g.save();
    if (shake > 0 && !calm)
      g.translate(Math.sin(now * 0.9) * shake * 0.6, Math.cos(now * 1.1) * shake * 0.6);
    const zoom = mates?.zoom() ?? 1;
    if (zoom > 1) {
      g.translate(s.foe.x, s.foe.y);
      g.scale(zoom, zoom);
      g.translate(-s.foe.x, -s.foe.y);
    }
    drawMood(g);
    const inside = isSwallowed(plan, s) && s.outcome === 'playing';
    if (inside) drawBelly(g);
    drawCraft(g);
    drawWind(g);
    drawWeb(g);
    // 안개가 짙으면 맞을 자리를 안개 위에 그린다
    const foggy = fog > 0.05 && s.outcome === 'playing';
    drawSilks(g);
    drawSerpent(g);
    drawFlames(g);
    mates?.under(g);
    soul?.under(g, now, aimDir(), controls.move);
    evo?.under(g);
    if (s.body) drawTrails(g, s.body.trails, s.t, now);
    if (controls.cursor && s.outcome === 'playing' && !s.hold) {
      const { reach, arc } = weapon.light;
      drawAim(g, s.me, s.me.dir, weapon.bow ? 120 : cfg.radius + reach, weapon.bow ? 0 : arc);
    }
    if (s.outcome === 'playing' && !foggy) {
      drawThreats(g);
      drawGhosts(g);
    }
    drawLamps(g);
    if (!foggy) {
      drawPillars(g);
      drawStrands(g);
    }
    drawTrick(g);
    mates?.drawMates(g, true);
    crew.draw(g, s, now, enemy.radius, false);
    const shot = bigShot();
    if (shot) drawBurstBack(g, shot);
    if (shot?.big.carry && shot.age < BURST_RISE) {
      // 나를 태우고 올랐다가 내리꽂힌다
      drawFoe(g);
      const k = shot.age / BURST_RISE;
      const slide = k < 0.7 ? 0 : (k - 0.7) / 0.3;
      g.save();
      g.translate((s.foe.x - s.me.x) * slide, (s.foe.y - s.me.y) * slide - carryLift(shot));
      drawPet(g, pet!.emoji, s.me.x, s.me.y + 6, now, {
        ...pet!,
        size: 46,
        moving: true,
        face: s.foe.x - s.me.x,
      });
      g.translate(0, -14);
      drawMe(g);
      g.restore();
    } else paintBoth(g);
    mates?.drawMates(g, false);
    crew.draw(g, s, now, enemy.radius, true);
    mates?.drawEye(g, foeLift);
    if (s.body) drawFumes(g, s.body.trails, s.t, now);
    bodyFx?.tick(now);
    bodyFx?.over(g);
    if (foggy) {
      drawFog(g, s.me, fog, now, foeStage(plan, s)?.fog);
      drawLamps(g);
      drawThreats(g);
      drawGhosts(g);
      drawPillars(g);
      drawStrands(g);
      if (foeIsAway(s)) drawEyes(g);
      else if (s.foe.dive) drawFoe(g);
      drawMe(g);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.font = '17px system-ui, sans-serif';
    for (const shot of s.shots) {
      shadow(g, shot.x, shot.y + 10, 6);
      if (shot.emoji === '🏹') {
        drawArrow(g, shot, { full: false, back: false, glow: '#ffa8a8' });
        g.textAlign = 'center';
        continue;
      }
      g.fillStyle = '#000';
      g.fillText(shot.emoji, shot.x, shot.y);
    }
    for (const rock of s.rocks) {
      shadow(g, rock.x, rock.y + 12, 5);
      if (rock.arrow) {
        const { heavy, echo } = rock.arrow;
        drawArrow(g, rock, { full: heavy, back: !!echo, glow: plan.glow ?? null });
        continue;
      }
      if (rock.wave) {
        g.save();
        g.translate(rock.x, rock.y);
        g.rotate(Math.atan2(rock.vy, rock.vx));
        g.strokeStyle = plan.glow ?? '#e7f5ff';
        g.shadowColor = plan.glow ?? '#74c0fc';
        g.shadowBlur = 10;
        g.lineCap = 'round';
        for (const [r, w] of [
          [26, 7],
          [18, 3],
        ] as const) {
          g.lineWidth = w;
          g.beginPath();
          g.arc(-r * 0.6, 0, r, -0.95, 0.95);
          g.stroke();
        }
        g.restore();
        continue;
      }
      g.save();
      g.translate(rock.x, rock.y);
      g.rotate(now / 60);
      g.fillStyle = '#000';
      g.font = '15px system-ui, sans-serif';
      g.fillText(rock.emoji, 0, 0);
      g.restore();
    }
    drawGale(g);
    drawArc(g);
    if (shot) drawBurst(g, shot);
    if (pet && s.pet) {
      drawPetShow(g, pet, now - shown.at, { me: s.me, foe: s.foe, from: shown.from });
      drawAfter(g, pet, now - struck.at, struck);
      drawBlessing(g, pet, now, s.me, s.t < s.pet.furyUntil, s.pet.shield > 0);
    }
    if (now - tremor.at < 360) {
      const k = (now - tremor.at) / 360;
      g.globalAlpha = 0.8 * (1 - k);
      for (const lag of [0, 0.25])
        if (k > lag)
          ring(g, tremor.x, tremor.y, QUAKE_RADIUS * Math.min(1, k * 1.4 - lag), 1, '#a47148');
      g.globalAlpha = 1;
    }
    if (now - clang.at < 420) {
      const k = (now - clang.at) / 420;
      g.globalAlpha = 1 - k;
      for (const more of clang.big ? [0, 26, 52] : [0])
        ring(g, clang.x, clang.y, 16 + more + k * (clang.big ? 170 : 62), 1, '#ffd43b');
      g.globalAlpha = 1;
    }
    if (now - boom.at < 260) {
      const k = (now - boom.at) / 260;
      disc(g, boom.x, boom.y, boom.r * (0.4 + k * 0.6), `rgba(255,180,60,${0.75 * (1 - k)})`);
    }
    for (const k of sparks) {
      g.globalAlpha = 1 - (now - k.at) / k.life;
      disc(g, k.x, k.y, 3, k.color);
    }
    for (const n of notes) {
      const k = (now - n.at) / NOTE_MS;
      g.globalAlpha = Math.min(1, 2 - k * 2);
      textAt(g, n.text, n.x, Math.max(ARENA.top, n.y - k * 26), n.size, n.color);
    }
    g.globalAlpha = 1;
    mates?.drawAll(g);
    mates?.drawWords(g);
    evo?.drawWake(g, () => drawMe(g));
    drawStageName(g);
    g.restore();
  }

  function render(g: CanvasRenderingContext2D, view: StageView) {
    drawField(g, view, opts.theme, opts.vary);
    drawRim(g);
    opts.ground?.(g);
    paintFight(g);
    drawAir(g, view, opts.theme, now);
    paintHud(g, view);
  }

  function paintHud(g: CanvasRenderingContext2D, view: StageView) {
    screen = g.getTransform();
    bar(g, 14, enemy.name, s.foe.hp, s.foe.maxHp, '#c0582b');
    // 다음 고비가 어디인지 막대에 금으로 보인다
    for (const next of stagesOf(enemy)) {
      if (!next.name) continue;
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(104 + 242 * next.below - 1, 14, 2, 16);
    }
    bar(g, 38, `${weapon.emoji} ${label('me')}`, s.me.hp, s.me.maxHp, '#2f9e6e');
    drawControls(g);
    mates?.drawButtons(g, onScreen);
    mates?.drawEdge(g, view.width, view.height);
    const won = opts.grand && !calm && s.outcome === 'won' ? 1 - (now - overAt) / 400 : 0;
    const flash = Math.max(0.85 * won, soul?.flash(now) ?? 0, evo?.flash() ?? 0);
    if (flash > 0) {
      g.fillStyle = `rgba(255,255,255,${flash})`;
      g.fillRect(0, 0, view.width, view.height);
    }

    if (phase === 'ready') {
      g.fillStyle = 'rgba(30,40,20,0.55)';
      g.fillRect(0, 230, view.width, 120);
      textAt(g, label('ready'), view.width / 2, 268, 26, '#fff', false);
      textAt(g, label('readyTouch'), view.width / 2, 302, 14, '#fff', false);
      textAt(g, label('readyKeys'), view.width / 2, 326, 14, '#fff', false);
    } else if (phase === 'over') {
      const won = s.outcome === 'won';
      textAt(g, label(won ? 'won' : 'lost'), view.width / 2, 260, 46, won ? '#d9480f' : '#495057');
    }
  }

  return {
    state: s,
    update,
    idle: (at) => {
      now = at;
      mates?.tick(at);
    },
    render,
    paintFight,
    paintHud,
    currentResult: () => duelResult(s),
    inspect: () => ({
      phase,
      t: s.t,
      me: { ...s.me },
      foe: { ...s.foe },
      trap: s.trap,
      vital: s.vital,
      crew: s.crew && { left: s.crew.left, mobs: s.crew.mobs.map((m) => ({ ...m })) },
      threats: threats(plan, s),
      open: foeIsOpen(plan, s),
      mates: s.pack?.mates.map((m) => ({
        id: m.def.id,
        mode: m.mode,
        hp: m.hp / m.def.maxHp,
        zeal: m.zeal,
      })),
    }),
  };
}

export const duelMinigame = defineMinigame<DuelPlan, DuelResult>(
  'duel.arena',
  (plan, ctx) => createDuelScene(plan, ctx),
  { pad: true },
);
