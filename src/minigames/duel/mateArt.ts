/** 내보낸 펫들의 그림과 손맛(M9-70): 저마다 다른 몸짓, 펫 단추, 적의 눈, 큰 글자, 소리 */
import { cue } from '../../audio/cue';
import { ARENA, type DuelEvent, type DuelState, type Spot } from '../../core/duel';
import {
  GLOW_MS,
  isBehind,
  lookedAt,
  NOTICE_WARN,
  type Mate,
  type MateDef,
} from '../../core/duelMate';
import type { Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { drawBound, drawHush, drawPass, drawRipple } from '../pack/bigArt';
import {
  createBreathShow,
  drawDragonHead,
  drawStrike,
  feelBreath,
  hearBreath,
  STRIKE_MS,
} from '../pack/breathArt';
import {
  createHoldShow,
  drawMoonFace,
  drawMoonRabbit,
  drawPinned,
  feelHold,
  hearHold,
} from '../pack/ultArt';
import type { Controls } from './controls';
import { disc, textAt } from './draw';
import { drawHole, drawKit, drawMound, KIT } from '../../gfx/kitArt';
import { drawFacing } from './foeBody';

const TAU = Math.PI * 2;
const WORD_MS = 650;
/** 이보다 닳으면 빨강 */
const LOW = 0.3;
const FALL_MS = 500;
/** 흰 담비가 적 발밑에서 솟아 제 자리로 내려앉기까지. 적도 그동안 떠 있다(M9-62e) */
export const POP_MS = 560;
/** 담비가 솟아 띄운 적의 높이 */
export const popped = (s: DuelState): number => {
  const down = s.pack?.opening;
  if (down?.kind !== 'fall' || s.pack!.mates[down.by]?.def.emoji !== KIT) return 0;
  const k = (s.t - down.from) / POP_MS;
  return k < 1 ? Math.sin(Math.max(0, k) * Math.PI) * 84 : 0;
};
/** 최종진화한 달 토끼는 제 모습을 따로 그린다 */
const isMoon = (d: MateDef) => d.id === 'pet.moon_rabbit' && d.form === 4;
/** 튀는 털의 빛깔 */
const TUFT: Record<string, string> = {
  '🐶': '#d9a066',
  [KIT]: '#ffffff',
  '🐐': '#f1f3f5',
  '🐖': '#ff922b',
  '🕷️': '#b7a6dc',
  '🐍': '#74c0fc',
  '🐯': '#dfe4f2',
};

/** 초전설은 한 입도 크게 보인다. 최종진화는 더 */
const mighty = (d: MateDef | null | undefined): 0 | 1 | 2 =>
  !d || d.rank < 4 ? 0 : d.form === 4 ? 2 : 1;

/** 일어난 일마다 멈칫(ms)과 흔들림. 여기 없는 일은 싸움이 하던 대로. who: 그 일을 한 펫 */
export function feelOf(
  e: DuelEvent,
  who: MateDef | null = null,
): { stop: number; shake: number } | null {
  switch (e.type) {
    case 'mateBite':
    case 'mateTrick': {
      const might = mighty(who);
      if (!might) return null;
      const more = e.type === 'mateTrick' ? 2 : 0;
      return { stop: 15 + 15 * might, shake: 2 + 2 * might + more };
    }
    case 'hit':
      return e.heavy
        ? { stop: 60, shake: 7 }
        : e.back
          ? { stop: 35, shake: 3 }
          : { stop: 0, shake: 0 };
    case 'hurt':
      return { stop: 70, shake: 9 };
    case 'mateIn':
      return { stop: 40, shake: 4 };
    case 'team':
      return { stop: 120, shake: 12 };
    case 'opening':
      return e.links > 0 ? { stop: 80 + 20 * e.links, shake: 8 + 2 * e.links } : null;
    case 'mateBack':
      return e.clean ? { stop: 90, shake: 4 } : null;
    case 'notice':
      return e.level === 'turn' ? { stop: 60, shake: 4 } : null;
    case 'mateHurt':
      return { stop: 30, shake: 3 };
    case 'sweep':
      return { stop: 60, shake: 9 };
    case 'bump':
      return { stop: 90, shake: 10 };
    case 'mateDown':
      return { stop: 250, shake: 10 };
    case 'mateFlee':
      return { stop: 90, shake: 4 };
    case 'mateSnap':
      return { stop: 25, shake: 3 };
    case 'guarded':
      return { stop: 70, shake: 7 };
    case 'dashed':
      return { stop: 40, shake: 5 };
    case 'allHit':
      return { stop: 60, shake: 8 };
    case 'allEnd':
      return { stop: 200, shake: 15 };
    default:
      return feelHold(e) ?? feelBreath(e, mighty(who) === 2);
  }
}

/** 소리를 냈으면 true. 아니면 싸움의 소리표로 */
export function hearMate(e: DuelEvent, who: MateDef | null, held = false): boolean {
  if (hearHold(e, held) || hearBreath(e, who?.form)) return true;
  switch (e.type) {
    case 'hit':
      if (e.burn) return false;
      if (e.heavy) cue('heavy');
      else cue('hit', e.back ? 1 : 0);
      return true;
    case 'mateIn':
      if (who?.sound === '사사삭!') for (let i = 0; i < 4; i++) cue('tap', i * 2);
      else if (who && who.rank >= 3) cue('roar');
      else cue('tap', -4);
      return true;
    case 'mateBite':
    case 'mateTrick':
      if (!mighty(who)) return false;
      cue('heavy', (who?.breath ? -5 : 1) + (e.type === 'mateTrick' ? 3 : 0));
      return true;
    case 'team':
      cue('heavy');
      cue('bell');
      return true;
    case 'opening':
      if (e.links > 0) cue('bell', 2 * e.links);
      return true;
    case 'mateBack':
      if (e.clean) {
        cue('dash');
        cue('good');
      }
      return true;
    case 'notice':
      if (e.level === 'warn') cue('tap', -5);
      else cue('crack');
      return true;
    case 'mateHurt':
      cue('hurt', 2);
      return true;
    case 'sweep':
      cue('heavy', -4);
      return true;
    case 'bump':
      cue('thud');
      return true;
    case 'mateDown':
      cue('hurt', -5);
      return true;
    case 'mateFlee':
      cue('dash');
      return true;
    case 'mateSnap':
      cue('hit', 4);
      return true;
    case 'guardUp':
      cue('dash', -3);
      return true;
    case 'guarded':
      cue('block', -4);
      return true;
    case 'dashed':
      cue('dash', 3);
      cue('hit');
      return true;
    case 'zealFull':
      cue('good');
      return true;
    case 'allHit':
      cue('heavy', 2 * (e.n - 1));
      return true;
    case 'allEnd':
      cue('blast');
      cue('great');
      return true;
    default:
      return false;
  }
}

/** 한 마리의 몸짓을 그리려고 적어 두는 것 */
interface Act {
  biteAt: number;
  teamAt: number;
  hurtAt: number;
  sayAt: number;
  /** 쓰러진 때와 그 자리 */
  downAt: number;
  fell: { x: number; y: number };
  /** 딱 맞춰 뺀 때와 지나온 자리 */
  cleanAt: number;
  trail: { x: number; y: number; at: number }[];
  puffAt: number;
  /** 되문 때 / 막아선 때와 막은 때(M9-71) */
  snapAt: number;
  guardAt: number;
  blockAt: number;
  /** 솟은 때와 그 구멍(흰 담비) */
  popAt: number;
  hole: { x: number; y: number };
}

export interface MateShowOptions {
  /** 이 싸움에서 새로 온 펫(단추가 튀어나온다) */
  fresh?: number | null;
  /** 단추 아래에 '내보내기'·'불러들이기'를 적는다 */
  teach?: boolean;
  /** 참인 동안 단추를 아직 안 보인다. 거짓이 되면 튀어나온다(M9-72) */
  wait?(): boolean;
}

type Burst = (x: number, y: number, color: string, count: number, speed: number) => void;

export function createMateShow(
  s: DuelState,
  r: number,
  controls: Controls,
  label: (key: string) => string,
  burst: Burst,
  calm: boolean,
  opts: MateShowOptions = {},
) {
  const pack = s.pack!;
  let now = 0;
  let bornAt: number | null = null;
  let word = { at: -1e9, text: '', size: 0, color: '' };
  let teamAt = -1e9;
  let links = { at: -1e9, n: 0 };
  let sweptAt = { at: -1e9, x: 0, y: 0, r: 1 };
  let alertAt = -1e9;
  let turnedAt = -1e9;
  let hurtAt = -1e9;
  let emberAt = 0;
  let numbers: { x: number; y: number; text: string; color: string; at: number; size: number }[] =
    [];
  /** 초전설이 문 자국 */
  let strikes: { x: number; y: number; at: number; i: number; side: number }[] = [];
  let flees: { i: number; at: number }[] = [];
  /** 펫 머리 위의 짧은 말: 되물기, 막았다 */
  let shouts: { i: number; at: number; key: string; size: number; color: string }[] = [];
  let dashed = { at: -1e9, dx: 1, dy: 0 };
  let warns: { i: number; at: number }[] = [];
  /** 한꺼번에!(M9-70b): 가로지르는 것들, 합한 숫자, 어두워진 정도, 땅의 고리 */
  let passes: { i: number; at: number; hitAt: number | null }[] = [];
  let total = { at: -1e9, n: 0, x: 0, y: 0, size: 44, color: '#e8590c' };
  /** 멈춘 8초(M9-80b) */
  const held = pack.mates.some((m) => m.def.hold) ? createHoldShow(s, r, calm) : null;
  /** 용의 숨결(M9-80b) */
  const breath = pack.breath ? createBreathShow(s, r, calm) : null;
  const top = pack.breath !== null && mighty(pack.mates[pack.breath.i]!.def) === 2;
  let hush = 0;
  let ripples: { x: number; y: number; at: number; color: string }[] = [];
  const acts: Act[] = pack.mates.map(() => ({
    biteAt: -1e9,
    teamAt: -1e9,
    hurtAt: -1e9,
    sayAt: -1e9,
    downAt: -1e9,
    fell: { x: 0, y: 0 },
    cleanAt: -1e9,
    trail: [],
    puffAt: 0,
    snapAt: -1e9,
    guardAt: -1e9,
    blockAt: -1e9,
    popAt: -1e9,
    hole: { x: 0, y: 0 },
  }));
  const out = () => pack.mates.some((m) => m.mode === 'stand' || m.mode === 'rush');
  const low = (m: Mate) => m.mode !== 'down' && m.hp < m.def.maxHp * LOW;
  const say = (key: string, size: number, color: string) => {
    word = { at: now, text: label(key), size, color };
  };
  const number = (x: number, y: number, n: number, color: string, size = 14) =>
    numbers.push({ x, y, text: String(Math.max(1, Math.round(n))), color, at: now, size });
  const bitten = (e: { i: number; x: number; amount: number }) => {
    const { x, y } = s.foe;
    const side = e.x < x ? -1 : 1;
    const { def } = pack.mates[e.i]!;
    const might = mighty(def);
    acts[e.i]!.biteAt = now;
    if (!might) return number(x + side * (r + 12), y + 8, e.amount, '#8a6a49');
    strikes.push({ x, y, at: now, i: e.i, side });
    burst(x + side * r * 0.5, y, def.breath ? '#63e6be' : '#bac8ff', 5 + might * 4, 200);
    const at = Math.max(46, Math.min(314, x + side * (r + 16)));
    number(at, y - 6, e.amount, def.breath ? '#087f5b' : '#364fc7', 15 + might * 6);
  };

  function see(e: DuelEvent): void {
    const f = s.foe;
    held?.see(e);
    breath?.see(e);
    switch (e.type) {
      case 'breathEnd': {
        const joint = e.with !== null;
        const [small, color] = joint ? ([54, '#364fc7'] as const) : ([44, '#0b7a5c'] as const);
        const size = small + (top ? 14 : 0);
        total = { at: now, n: e.amount, x: e.x, y: e.y, size, color };
        burst(e.x, e.y, joint ? '#bac8ff' : '#96f2d7', 24, 300);
        break;
      }
      case 'holdEnd':
        total = { at: now, n: e.amount, x: e.x, y: e.y, size: 48, color: '#364fc7' };
        burst(e.x, e.y, '#bac8ff', 24, 320);
        break;
      case 'hurt':
        hurtAt = now;
        break;
      case 'mateOut': {
        const m = pack.mates[e.i]!;
        if (m.def.grown)
          ripples.push({ x: m.x, y: m.y + 12, at: now, color: m.def.glow ?? '#ffffff' });
        break;
      }
      case 'allGo':
        passes.push({ i: e.i, at: now, hitAt: null });
        break;
      case 'allHit': {
        const last = passes[passes.length - 1];
        if (last) last.hitAt = now;
        burst(e.x, e.y, '#fff3bf', 12, 240);
        break;
      }
      case 'allEnd':
        total = { ...total, at: now, n: e.amount, x: e.x, y: e.y };
        if (e.n > 1) say(`all.${e.n}`, 26 + e.n * 3, '#e59a00');
        burst(e.x, e.y, '#ffd43b', 24, 300);
        break;
      case 'mateIn':
        alertAt = now;
        acts[e.i]!.sayAt = now;
        burst(e.x, e.y + 8, '#ffffff', 6, 110);
        break;
      case 'mateBite':
        bitten(e);
        break;
      case 'mateTrick':
        bitten(e);
        if (pack.mates[e.i]!.def.emoji === KIT) {
          Object.assign(acts[e.i]!, { popAt: now, hole: { x: f.x, y: f.y + r * 0.7 } });
          burst(f.x, f.y + r * 0.7, '#8a6448', 16, 260);
        }
        burst(f.x, f.y, '#ffe066', 9, 170);
        break;
      case 'opening':
        if (e.links === 0) break;
        links = { at: now, n: e.links };
        say(`link.${e.links}`, [0, 26, 32, 38, 38][e.links]!, '#e59a00');
        break;
      case 'team':
        teamAt = now;
        for (const [i, m] of pack.mates.entries()) if (m.mode === 'stand') acts[i]!.teamAt = now;
        say('team', 30, '#e8590c');
        if (e.by !== undefined) number(e.x, e.y - r - 6, e.amount, '#e8590c');
        burst(e.x, e.y, '#ffd43b', 12, 240);
        break;
      case 'mateBack':
        if (e.clean) acts[e.i]!.cleanAt = now;
        break;
      case 'whiff':
        say('whiff', 28, '#d43d3d');
        break;
      case 'topple':
        say('topple', 30, '#d43d3d');
        break;
      case 'notice':
        if (e.level === 'turn') turnedAt = now;
        break;
      case 'mateHurt': {
        const m = pack.mates[e.i]!;
        acts[e.i]!.hurtAt = now;
        number(e.x, e.y - 20, -e.amount, '#c92a2a');
        burst(e.x, e.y, TUFT[m.def.emoji] ?? '#d9a066', 6, 120);
        // 스스로 물러날 줄 알면 재촉하지 않는다
        if (!pack.retreat && low(m) && m.hp + e.amount >= m.def.maxHp * LOW)
          warns.push({ i: e.i, at: now });
        break;
      }
      case 'mateDown': {
        const m = pack.mates[e.i]!;
        acts[e.i]!.downAt = now;
        acts[e.i]!.fell = { x: m.x, y: m.y };
        break;
      }
      case 'mateFlee': {
        const m = pack.mates[e.i]!;
        flees.push({ i: e.i, at: now });
        burst(m.x, m.y + 8, '#ffffff', 8, 130);
        break;
      }
      case 'mateSnap':
        acts[e.i]!.snapAt = now;
        shouts.push({ i: e.i, at: now, key: 'snap', size: 14, color: '#e8590c' });
        number(f.x + (e.x < f.x ? -1 : 1) * (r + 14), f.y - 6, e.amount, '#e8590c');
        burst(f.x, f.y, '#ffd8a8', 5, 130);
        break;
      case 'guardUp': {
        const m = pack.mates[e.i]!;
        acts[e.i]!.guardAt = now;
        burst(m.x, m.y + 10, '#c9b38c', 7, 110);
        break;
      }
      case 'guarded':
        acts[e.i]!.blockAt = now;
        shouts.push({ i: e.i, at: now, key: 'guarded', size: 18, color: '#2f8f45' });
        burst(e.x, e.y + 8, '#c9b38c', 8, 140);
        break;
      case 'dashed': {
        const m = pack.mates[e.i]!;
        const run = m.dashing;
        dashed = { at: now, dx: run?.dx ?? 1, dy: run?.dy ?? 0 };
        number(f.x, f.y - r - 6, m.def.bite, '#1d6fb8');
        burst(e.x, e.y, '#e8f3fb', 9, 190);
        break;
      }
      case 'sweep':
        sweptAt = { at: now, x: e.x, y: e.y, r: e.r };
        burst(e.x, e.y, '#d8c7a3', 12, 220);
        break;
      case 'bump':
        burst(e.x, e.y, '#c9b38c', 12, 170);
        break;
    }
  }

  function tick(at: number): void {
    held?.tick(at);
    breath?.tick(at);
    hush = Math.max(0, Math.min(1, hush + ((pack.all ? 1 : -1) * (at - now)) / 200));
    now = at;
    passes = passes.filter((p) => p.hitAt === null || now - p.hitAt < 420);
    ripples = ripples.filter((p) => now - p.at < 400);
    if (!opts.wait?.()) bornAt ??= at;
    numbers = numbers.filter((n) => now - n.at < 600);
    strikes = strikes.filter((v) => now - v.at < STRIKE_MS);
    shouts = shouts.filter((w) => now - w.at < WORD_MS);
    flees = flees.filter((w) => now - w.at < WORD_MS);
    warns = warns.filter((w) => now - w.at < WORD_MS);
    for (const [i, m] of pack.mates.entries()) {
      const act = acts[i]!;
      act.trail = act.trail.filter((t) => now - t.at < 200);
      act.trail.push({ x: m.x, y: m.y, at: now });
      if (m.mode === 'rush' && now - act.puffAt > 45) {
        act.puffAt = now;
        burst(m.x, m.y + 8, '#ffffff', 2, 40);
      }
      if (m.def.rank >= 3 && m.mode === 'stand' && now - emberAt > 200) {
        emberAt = now;
        burst(m.x, m.y - 6, m.def.grown ? m.def.glow! : '#ff8c2b', 1, 60);
      }
    }
  }

  /** 발밑: 앞과 등의 고리, 겹의 고리, 휩쓴 자리 */
  function under(g: Ctx): void {
    const f = s.foe;
    held?.drawSky(g);
    breath?.under(g);
    for (const a of acts) {
      const age = now - a.popAt;
      if (age < 1700) drawHole(g, a.hole.x, a.hole.y, Math.min(1, (1700 - age) / 300), r * 0.8);
    }
    for (const p of ripples) drawRipple(g, p.x, p.y, (now - p.at) / 400, p.color);
    if (s.outcome === 'playing')
      for (const m of pack.mates) {
        if (m.zeal < 1 || m.mode === 'down') continue;
        g.globalAlpha = calm ? 0.8 : 0.65 + 0.3 * Math.sin(now / 160);
        g.strokeStyle = m.def.hold ? '#ffffff' : '#ffc400';
        g.lineWidth = 4;
        g.beginPath();
        g.ellipse(m.x, m.y + m.def.size * 0.4, 25, 11, 0, 0, TAU);
        g.stroke();
        g.globalAlpha = 1;
      }
    if (s.outcome === 'playing' && out()) drawFacing(g, f.x, f.y, r, pack.face, isBehind(s));
    const age = now - links.at;
    if (age < 420)
      for (let i = 0; i <= links.n; i++) {
        g.globalAlpha = 0.9 * (1 - age / 420);
        g.strokeStyle = '#ffd43b';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(f.x, f.y, r + 8 + i * 12 + age / 9, 0, TAU);
        g.stroke();
      }
    drawHush(g, f, hush);
    const swept = (now - sweptAt.at) / 360;
    if (swept < 1) {
      g.globalAlpha = 0.8 * (1 - swept);
      g.strokeStyle = '#a47148';
      g.lineWidth = 7;
      g.beginPath();
      g.arc(sweptAt.x, sweptAt.y, sweptAt.r * (0.5 + swept * 0.6), 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** 물 때 공이로 찧는다 */
  const slamOf = (m: Mate) => {
    const k = (now - acts[pack.mates.indexOf(m)]!.biteAt) / 260;
    return k < 1 ? Math.sin(k * Math.PI) : 0;
  };
  const pet = (g: Ctx, m: Mate, x: number, y: number, face: number, moving: boolean, puff = 1) => {
    if (m.def.pup) {
      drawPup(g, m.def.pup, x, y + 10, calm && !moving ? 0 : now, { face, moving, puff });
      return;
    }
    if (m.def.breath) return breath!.drawDragon(g, m, { x, y: y + 16 }, face, moving);
    if (isMoon(m.def)) {
      drawMoonRabbit(g, x, y + 16, now, { face, moving, slam: slamOf(m) });
      return;
    }
    const form = m.def.form ?? 0;
    drawPet(g, m.def.emoji, x, y, now, {
      size: m.def.size / (1 + form * 0.08),
      form,
      glow: m.def.glow,
      coat: m.def.coat ?? null,
      ribbon: m.def.ribbon ?? null,
      rank: m.def.rank,
      face,
      moving,
    });
  };

  /** 내 앞을 막아선다: 달려와 갈기를 부풀리고, 막으면 조금 밀리며 부챗살이 튄다 */
  function drawGuard(g: Ctx, m: Mate, act: Act): void {
    const a = Math.atan2(s.foe.y - s.me.y, s.foe.x - s.me.x);
    const hit = now - act.blockAt;
    const back = hit < 160 ? 5 * Math.sin((hit / 160) * Math.PI) : 0;
    const [x, y] = [m.x - Math.cos(a) * back, m.y - Math.sin(a) * back];
    pet(g, m, x, y, Math.cos(a), now - act.guardAt < 200, 1.15);
    if (hit >= 180) return;
    g.strokeStyle = `rgba(255,255,255,${1 - hit / 180})`;
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      const b = a + i * 0.42;
      const from = 22 + hit / 14;
      g.moveTo(x + Math.cos(b) * from, y + Math.sin(b) * from);
      g.lineTo(x + Math.cos(b) * (from + 15), y + Math.sin(b) * (from + 15));
    }
    g.stroke();
  }

  /** 스쳐 지나가는 중: 잔상 셋과 흰 줄 */
  function drawDash(g: Ctx, m: Mate, act: Act): void {
    const run = m.dashing!;
    if (!calm) {
      for (const [k, t] of act.trail.slice(-7).entries()) {
        if (k % 2) continue;
        g.globalAlpha = 0.14 + k * 0.05;
        pet(g, m, t.x, t.y, run.dx, true);
      }
      g.globalAlpha = 0.8;
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.beginPath();
      for (const off of [-10, 0, 10]) {
        const [x, y] = [m.x - run.dy * off - run.dx * 24, m.y + run.dx * off - run.dy * 24];
        g.moveTo(x, y);
        g.lineTo(x - run.dx * 34, y - run.dy * 34);
      }
      g.stroke();
      g.globalAlpha = 1;
    }
    pet(g, m, m.x, m.y, run.dx, true);
  }

  /** 흰 담비: 나가면 바로 땅속으로 들어가 흙더미로 달리고, 재주가 터지면 적 발밑에서 솟는다 */
  function drawBurrow(g: Ctx, m: Mate, act: Act): boolean {
    const face = s.foe.x - m.x;
    if (m.mode === 'rush') {
      const k = (s.t - m.from) / 90;
      if (k >= 1) drawMound(g, m.x, m.y + 8, calm ? 0 : now, m.def.size * 0.62);
      else pet(g, m, m.x, m.y - Math.sin(k * Math.PI) * 14, face, true);
      return true;
    }
    if (m.glowUntil !== null && m.glowUntil - s.t < 330) {
      // 스스로 쓸 때는 적 밑으로 파고든다
      const k = 1 - Math.max(0, m.glowUntil - s.t) / 330;
      const y = m.y + 8 + (s.foe.y + r * 0.7 - m.y - 8) * k;
      drawMound(g, m.x + (s.foe.x - m.x) * k, y, calm ? 0 : now, m.def.size * 0.62);
      return true;
    }
    const k = (now - act.popAt) / POP_MS;
    if (k >= 1) return false;
    const x = act.hole.x + (m.x - act.hole.x) * k;
    const y = act.hole.y + (m.y - act.hole.y) * k - Math.sin(k * Math.PI) * 74;
    g.save();
    g.translate(x, y);
    g.rotate(calm ? 0 : (face > 0 ? 1 : -1) * k * TAU);
    pet(g, m, 0, 0, face, true, 1.15);
    g.restore();
    return true;
  }

  function drawOne(g: Ctx, i: number): void {
    const m = pack.mates[i]!;
    const act = acts[i]!;
    const f = s.foe;
    const d = Math.max(1, Math.hypot(f.x - m.x, f.y - m.y));
    const [ux, uy] = [(f.x - m.x) / d, (f.y - m.y) / d];
    const face = f.x - m.x;
    if (s.hold?.i === i) return held!.drawRabbit(g, m.x, m.y + 16, m.going);
    if (m.mode === 'down') {
      // 굴러와 등에 업힌다. 먼저 쓰러진 놈 위에 다음 놈
      const under = pack.mates.slice(0, i).filter((x) => x.mode === 'down').length;
      const k = Math.min(1, (now - act.downAt) / FALL_MS);
      g.save();
      g.translate(
        act.fell.x + (s.me.x - act.fell.x) * k,
        act.fell.y + (s.me.y - 16 - under * 11 - act.fell.y) * k,
      );
      g.rotate(k < 1 ? k * TAU * 1.25 : Math.PI / 2);
      g.scale(0.8, 0.8);
      if (m.def.pup) drawPup(g, m.def.pup, 0, m.def.size / 2, 0, { bare: true });
      else if (m.def.emoji === KIT)
        drawKit(g, 0, { moving: false, face: 1, k: (m.def.size / 22) * 0.56 });
      else {
        g.font = `${m.def.size}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#000';
        g.fillText(m.def.emoji, 0, 0);
      }
      g.restore();
      return;
    }
    if (s.t < m.guardUntil) return drawGuard(g, m, act);
    if (m.dashing) return drawDash(g, m, act);
    if (m.mode === 'home' || m.mode === 'back') {
      if (now - act.cleanAt < 400 && !calm)
        for (const [k, t] of act.trail
          .filter((_, j) => j % 4 === 0)
          .slice(0, 3)
          .entries()) {
          g.globalAlpha = 0.2 + k * 0.12;
          pet(g, m, t.x, t.y, s.me.x - m.x, true);
        }
      g.globalAlpha = 1;
      const first = act.trail[0];
      // 용이 부르면 폴짝인다
      const walks = breath?.called(i) || (!!first && Math.hypot(first.x - m.x, first.y - m.y) > 3);
      pet(g, m, m.x, m.y, m.mode === 'back' ? s.me.x - m.x : face, m.mode === 'back' || walks);
      return;
    }
    if (m.def.emoji === KIT && drawBurrow(g, m, act)) return;
    if (m.mode === 'rush') {
      const low = s.t - m.from < 60;
      g.save();
      g.translate(m.x, m.y + (low ? 6 : 0));
      g.scale(1, low ? 0.7 : 1);
      pet(g, m, 0, 0, face, !low);
      g.restore();
      return;
    }
    // 자리를 지킴: 셋이 저마다 다르게
    let [x, y, tilt] = [m.x, m.y, 0];
    const wave = (ms: number) => (calm ? 0 : Math.sin(now / ms));
    const { opening } = pack;
    if (m.def.open === 'turn') {
      if (opening?.kind === 'turn') {
        // 다리를 물고 늘어진다
        // 큰 개는 적을 덮지 않게 덜 파고든다
        const near = r * (m.def.size > 28 ? 0.05 : 0.7);
        x += ux * near + wave(45) * 2.5;
        y += uy * near + (m.def.pup ? 0 : 6);
        tilt = wave(45) * (m.def.size > 28 ? 0.08 : 0.2);
      } else if (m.def.grown) {
        // 산군은 낮게 깔고 천천히 어슬렁거린다
        x += -uy * wave(420) * 7;
        y += ux * wave(420) * 7;
      } else if (m.def.guard) {
        // 문지기개는 가만히 버티고 선다
      } else {
        x += -uy * wave(140) * 6;
        y += ux * wave(140) * 6 - Math.abs(wave(140)) * 4;
        if (now % 1200 < 300)
          textAt(g, label('yap'), x, y - Math.max(20, m.def.size * 0.95), 12, '#5c4632');
      }
    } else if (m.def.open === 'bind') {
      // 거미는 팽팽한 실 한 가닥으로 적을 붙잡고 있다
      y -= Math.abs(wave(260)) * 4;
      if (f.y > 0 && m.def.emoji !== '🐇') {
        g.strokeStyle = 'rgba(225,232,255,0.85)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(f.x - ux * r * 0.6, f.y - uy * r * 0.6);
        g.stroke();
      }
    } else if (m.def.grown && m.def.open === 'slip') {
      // 이무기는 구름을 타고 떠서 넘실거린다
      y -= 5 + wave(230) * 4;
      tilt = wave(300) * 0.12;
    } else if (m.def.open === 'slip') {
      tilt = (face > 0 ? 1 : -1) * (0.22 + Math.max(0, wave(160)) * 0.1);
      if (m.glowUntil !== null) {
        const k = 1 - Math.max(0, m.glowUntil - s.t) / GLOW_MS;
        const off = 40 * (k < 0.75 ? k / 0.75 : (1 - k) / 0.25);
        x -= ux * off;
        y -= uy * off;
      }
    } else {
      const near = 9 + wave(200) * 3;
      x += ux * near;
      y += uy * near;
    }
    const lunge = (at: number, ms: number, far: number) => {
      const k = (now - at) / ms;
      if (k >= 1) return;
      x += ux * far * Math.sin(k * Math.PI);
      y += uy * far * Math.sin(k * Math.PI);
    };
    // 되물기: 옆으로 비켰다가 바로 뛰어든다
    const snap = now - act.snapAt;
    if (snap < 120) {
      x += -uy * 18 * Math.sin((snap / 120) * Math.PI);
      y += ux * 18 * Math.sin((snap / 120) * Math.PI);
    } else lunge(act.snapAt + 120, 140, 26);
    lunge(act.biteAt, 140, 16);
    lunge(act.teamAt, 200, 28);
    lunge(act.hurtAt, 200, -14);
    if (m.glowUntil !== null) {
      g.globalAlpha = 0.65 + 0.25 * wave(70);
      disc(g, x, y, m.def.size * 0.85, '#ffe066');
      g.globalAlpha = 1;
    }
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    pet(g, m, 0, 0, face, m.going);
    g.restore();
    if (now - act.sayAt < 500) textAt(g, m.def.sound, x, y - m.def.size * 0.9, 14, '#2f6f3f');
  }

  /** 적보다 위(뒤)에 선 큰 개는 적 뒤에 그린다. 적을 덮지 않게(M9-71) */
  const hides = (m: Mate) =>
    !!m.def.pup && m.def.size > 28 && m.mode === 'stand' && !m.dashing && m.y < s.foe.y - 12;

  function drawMates(g: Ctx, back: boolean): void {
    const { opening } = pack;
    if (!back && opening?.kind === 'bind' && s.outcome === 'playing') {
      const k = (s.t - opening.from) / 200;
      if (pack.mates[opening.by]?.def.emoji === '🐇') drawPinned(g, s.foe.x, s.foe.y, r, k);
      else drawBound(g, s.foe.x, s.foe.y, r, k, calm ? 0 : now);
    }
    // 한꺼번에!가 도는 동안 나가 있던 펫은 가로지르러 갔다
    if (hush > 0.5 && out()) return;
    const order = [...pack.mates.keys()].sort((a, b) => pack.mates[a]!.y - pack.mates[b]!.y);
    for (const i of order) if (i !== pack.riding && hides(pack.mates[i]!) === back) drawOne(g, i);
  }

  /** 나를 태운 펫. 등에 앉은 나보다 먼저 그린다 */
  function drawMount(g: Ctx): void {
    const m = pack.mates[pack.riding];
    if (!m) return;
    const { emoji, glow, rank, form = 0, coat = null, ribbon = null } = m.def;
    drawPet(g, emoji, s.me.x, s.me.y + 6, now, {
      ...{ glow, rank, form, coat, ribbon },
      whole: true,
      size: 46,
      face: s.foe.x - s.me.x,
      moving: s.me.moving,
    });
  }

  /** 적의 눈: 보는 쪽으로 눈동자가 가고, 흰자가 아래에서부터 주황으로 차오른다(눈치) */
  function drawEye(g: Ctx, lift: number): void {
    if (s.outcome !== 'playing' || !out() || pack.all || s.hold || s.foe.y < 0) return;
    const f = s.foe;
    const x = Math.max(ARENA.left + 16, Math.min(ARENA.right - 16, f.x));
    const y = Math.max(ARENA.top + 4, f.y - lift - r - 26);
    const big = now - turnedAt < 200;
    const red = pack.onMe || big;
    g.save();
    g.translate(x, y);
    if (big) g.scale(1.5, 1.5);
    g.beginPath();
    g.moveTo(-13, 0);
    g.quadraticCurveTo(0, -13, 13, 0);
    g.quadraticCurveTo(0, 13, -13, 0);
    g.closePath();
    g.fillStyle = '#fff';
    g.fill();
    g.save();
    g.clip();
    const full = red ? 1 : pack.notice;
    g.fillStyle = red ? '#d43d3d' : '#f08c1a';
    g.fillRect(-13, 6.5 - 13 * full, 26, 13 * full);
    g.restore();
    g.strokeStyle = '#3b2a1e';
    g.lineWidth = 2;
    g.stroke();
    const looked = pack.mates[lookedAt(pack)];
    const glance = pack.notice >= NOTICE_WARN && now % 600 < 260;
    const at = glance || !looked ? s.me : looked;
    const a = Math.atan2(at.y - f.y, at.x - f.x);
    disc(g, Math.cos(a) * 5, Math.sin(a) * 2.5, 3.6, '#1f1712');
    g.restore();
    if (now - alertAt < 300) textAt(g, '❗', x + 26, y, 20, '#d43d3d');
  }

  /** 어두운 싸움터를 하나씩 가로지르고, 끝에 합한 숫자 하나 */
  function drawAll(g: Ctx): void {
    held?.drawOver(g);
    for (const v of strikes) {
      const { def } = pack.mates[v.i]!;
      drawStrike(
        g,
        v,
        r,
        (now - v.at) / STRIKE_MS,
        def.breath ? 'claw' : 'moon',
        mighty(def) === 2,
      );
    }
    breath?.over(g);
    const at = { me: s.me, foe: s.foe, calm, now };
    for (const p of passes)
      drawPass(g, pack.mates[p.i]!.def, p.hitAt === null ? now - p.at - 200 : now - p.hitAt, at);
    const age = now - total.at;
    if (age < 120 && !calm) {
      g.fillStyle = `rgba(255,255,255,${0.8 * (1 - age / 120)})`;
      g.beginPath();
      g.roundRect(
        ARENA.left - 6,
        ARENA.top - 6,
        ARENA.right - ARENA.left + 12,
        ARENA.bottom - ARENA.top + 12,
        30,
      );
      g.fill();
    }
    if (age >= 1100) return;
    const grow = calm || age > 160 ? 1 : 1.5 - (age / 160) * 0.5;
    g.globalAlpha = Math.min(1, (1100 - age) / 250);
    const text = total.n.toLocaleString('ko-KR');
    // 다섯 자리도 화면 밖으로 잘리지 않게
    const half = Math.min(174, text.length * total.size * grow * 0.3 + 8);
    const x = Math.max(half, Math.min(360 - half, total.x));
    // '이겼다!'(260)와 겹치면 그 위로
    const y = Math.max(178, total.y + 8);
    const clash = s.outcome === 'won' && Math.abs(y - 260) < 56;
    textAt(g, text, x, (clash ? 204 : y) - age / 60, total.size * grow, total.color);
    g.globalAlpha = 1;
  }

  /** 큰 글자는 한 번에 하나 */
  function drawWords(g: Ctx): void {
    for (const n of numbers) {
      const k = (now - n.at) / 600;
      g.globalAlpha = Math.min(1, 2 - k * 2);
      const pop = calm || n.size < 20 ? 1 : 1 + 0.5 * Math.max(0, 1 - k * 5);
      textAt(g, n.text, n.x, n.y - k * 20, n.size * pop, n.color);
    }
    g.globalAlpha = 1;
    for (const w of warns) {
      const m = pack.mates[w.i]!;
      if (m.mode === 'stand') textAt(g, label('pull'), m.x, m.y - 26, 22, '#d43d3d');
    }
    // 함께 물러나도 글자가 겹치지 않게 저마다 펫을 따라간다
    for (const w of flees) {
      const m = pack.mates[w.i]!;
      textAt(g, label('flee'), m.x, m.y - 22, 14, '#2b7fb0');
    }
    for (const w of shouts) {
      const m = pack.mates[w.i]!;
      const up = (now - w.at) / 40;
      textAt(g, label(w.key), m.x, m.y - m.def.size * 0.9 - up, w.size, w.color);
    }
    const k = (now - word.at) / WORD_MS;
    if (k >= 1) return;
    const f = s.foe;
    const grow = calm ? 1 : k < 0.12 ? (k / 0.12) * 1.2 : k < 0.25 ? 1.2 - (k - 0.12) * 1.5 : 1;
    g.globalAlpha = Math.min(1, (1 - k) * 4);
    textAt(
      g,
      word.text,
      Math.max(80, Math.min(280, f.x)),
      Math.max(ARENA.top + 18, f.y - r - 40 - k * 10),
      Math.max(1, word.size * grow),
      word.color,
    );
    g.globalAlpha = 1;
  }

  /** 지금 큰 글자가 떠 있으면 적 이름표는 비킨다 */
  const talking = () => now - word.at < WORD_MS;

  /** place: 싸움터의 자리를 단추를 그리는 자리로 */
  function drawButtons(g: Ctx, place: (p: Spot) => Spot = (p) => p): void {
    if (opts.wait?.()) return;
    for (const [i, m] of pack.mates.entries()) {
      const b = controls.mateSpot(i);
      const born = opts.fresh === i && bornAt !== null ? (now - bornAt) / 300 : 1;
      const pop = born >= 1 ? 1 : born < 0.6 ? (born / 0.6) * 1.3 : 1.3 - (born - 0.6) * 0.75;
      const gone = m.mode === 'down';
      const isOut = m.mode === 'stand' || m.mode === 'rush';
      const red = low(m);
      const gold = m.zeal >= 1 && !gone;
      const beat =
        (red || gold) && !calm ? 1 + 0.08 * Math.max(0, Math.sin((now / 1200) * TAU * 2)) : 1;
      const hidden = [s.me, s.foe]
        .map(place)
        .some((v) => Math.hypot(v.x - b.x, v.y - b.y) < b.r + 14);
      g.save();
      g.translate(b.x, b.y);
      g.scale(pop * beat, pop * beat);
      const waits = m.mode !== 'down' && !isOut && s.t < m.readyAt;
      g.globalAlpha = hidden || waits ? 0.5 : isOut || gone ? 1 : 0.85;
      disc(
        g,
        0,
        0,
        b.r,
        gone
          ? '#adb5bd'
          : gold
            ? m.def.hold
              ? '#ffffff'
              : '#ffd43b'
            : red
              ? '#ffd9d2'
              : isOut
                ? '#fff3bf'
                : '#fff6e0',
      );
      if (gone) {
        textAt(g, '✕ ✕', 0, 0, 14, '#495057', false);
        g.restore();
        g.globalAlpha = 1;
        continue;
      }
      g.lineCap = 'butt';
      const arc = (radius: number, width: number, k: number, color: string) => {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.arc(0, 0, radius, -Math.PI / 2, -Math.PI / 2 + TAU * k);
        g.stroke();
      };
      arc(b.r - 2, 5, 1, 'rgba(60,45,30,0.25)');
      arc(b.r - 2, 5, m.hp / m.def.maxHp, red ? '#e5533d' : '#4fae5a');
      // 빛나는 펫은 제 모습 그대로(이모지만으로는 다른 짐승으로 보인다)
      if (m.def.pup) {
        const { k, tall, wide } = BUILD[m.def.pup];
        const size = 28 / Math.max(tall, wide);
        drawPup(g, m.def.pup, 0, (tall * size) / 2, 0, { k: k * size, bare: true });
      } else if (isMoon(m.def)) drawMoonFace(g, calm ? 0 : now);
      else if (m.def.breath && (m.def.form ?? 0) >= 3) {
        g.save();
        g.translate(-3, 3);
        g.scale(0.92, 0.92);
        drawDragonHead(g, calm ? 0 : now, {}, true);
        g.restore();
      } else if (m.def.emoji === KIT) {
        g.save();
        g.translate(1, 11);
        drawKit(g, 0, { moving: false, face: 1, k: 0.7 });
        g.restore();
      } else if (m.def.rank >= 3)
        drawPet(g, m.def.emoji, 0, 1, now, {
          size: 24,
          glow: m.def.glow,
          coat: m.def.coat ?? null,
        });
      else {
        g.font = `26px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#000';
        g.fillText(m.def.emoji, 0, 1);
      }
      if (gold) {
        // 꾹 누르라고 빛살이 돈다
        g.strokeStyle = m.def.hold ? '#ffffff' : '#fff3bf';
        g.lineWidth = 3;
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * TAU + (calm ? 0 : now / 500);
          g.moveTo(Math.cos(a) * (b.r + 2), Math.sin(a) * (b.r + 2));
          g.lineTo(Math.cos(a) * (b.r + 7), Math.sin(a) * (b.r + 7));
        }
        g.stroke();
      } else if (m.zeal > 0) arc(b.r + 2, 3, m.zeal, m.def.hold ? '#ffffff' : '#ffc400');
      if (m.def.breath) arc(b.r + 2, 4, Math.max(0, 1 - m.trickLeft / m.def.trickMs), '#20c997');
      else if (m.trickLeft > 0) arc(b.r - 7, 3, 1 - m.trickLeft / m.def.trickMs, '#ffffff');
      else {
        disc(g, b.r * 0.72, -b.r * 0.72, 5.5, '#ffffff');
        disc(g, b.r * 0.72, -b.r * 0.72, 4, '#f5b301');
      }
      g.restore();
      g.globalAlpha = 1;
      if (!controls.touch) {
        disc(g, b.x - b.r * 0.8, b.y - b.r * 0.6, 8, '#3b2a1e');
        textAt(g, String(i + 1), b.x - b.r * 0.8, b.y - b.r * 0.6, 12, '#fff', false);
      }
      // 위의 단추들은 아래 단추에 글이 덮여서 맨 아래 것에만 적는다
      if (opts.teach && i === 0)
        textAt(g, label(isOut ? 'callBack' : 'sendOut'), b.x, b.y + b.r + 9, 12, '#fff', false);
    }
    // 용의 눈은 옆 단추에 가리지 않게 맨 위에
    for (const i of pack.mates.keys()) breath?.drawWink(g, i, controls.mateSpot(i));
  }

  /** 맞으면 가장자리가 붉다 */
  function drawEdge(g: Ctx, width = 360, height = 640): void {
    const k = 1 - (now - hurtAt) / 250;
    if (k <= 0) return;
    g.strokeStyle = `rgba(212,61,61,${0.55 * k})`;
    g.lineWidth = 16;
    g.strokeRect(0, 0, width, height);
  }

  return {
    see,
    tick,
    under,
    drawMates,
    drawMount,
    drawEye,
    drawAll,
    drawWords,
    drawButtons,
    drawEdge,
    talking,
    out,
    /** 스쳐 지나간 쪽으로 적이 잠깐 납작해진다 */
    squash: (): [number, number] => {
      const k = 1 - (now - dashed.at) / 120;
      if (k <= 0 || calm) return [1, 1];
      const flat = Math.abs(dashed.dx) > Math.abs(dashed.dy);
      return flat ? [1 - 0.28 * k, 1 + 0.2 * k] : [1 + 0.2 * k, 1 - 0.28 * k];
    },
    /** 합이 터지면 화면이 잠깐 당겨진다 */
    zoom: () => (calm ? 1 : 1 + 0.04 * Math.max(0, 1 - (now - teamAt) / 200)),
  };
}
export type MateShow = ReturnType<typeof createMateShow>;
