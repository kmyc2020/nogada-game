/**
 * 나루 낚시 미니게임 (PLAN §4.3 ①): 던지기 → 입질 기다리기 → 챔질 → 릴 감기.
 * 조작은 '누르기·떼기' 하나(마우스 왼쪽 버튼 / 화면 터치 / Space).
 * 한 판 = 미끼 N개. 실시간 제한이 없고, 마지막 미끼의 결과가 나와야 판이 끝난다.
 *
 * 판 계획(어종·입질 대기·건드림·고기 힘 무늬)은 코어가 정하고, 여기서는 플레이해서 성과만 만든다.
 * 판정 수치는 계획(plan.params·plan.rod)에서 읽는다. 여기 있는 상수는 연출용이다.
 */
import { cue, setOverPlace } from '../../audio/cue';
import { isGreat } from '../../core/rarity';
import {
  biteWaitSec,
  biteFor,
  canChum,
  castAt,
  EMPTY_FISHING_RESULT,
  landAt,
  herded,
  shadowsOf,
  type FishingCatchOption,
  type FishingPlan,
  type FishingResult,
} from '../../core/jobs/fishing';
import type { MishapEnd } from '../../core/jobs/mishap';
import { createRng, type Rng } from '../../core/rng';
import { drawFigure, HERO, shadow } from '../../gfx/figure';
import { drawGlow } from '../../gfx/glow';
import { fitFont } from '../../gfx/words';
import { textAt } from '../duel/draw';
import { inRect, type Rect } from '../engine/grid';
import { defineMinigame } from '../engine/host';
import { palActor } from '../engine/pal';
import { palUses } from '../../core/jobs/pal';
import { createMishapScene, type MishapResult } from '../mishap';
import {
  DARK_MS,
  drawMoored,
  drawPassing,
  drawTroubled,
  drawVisit,
  drawYank,
  GONE_MS,
  LET_MS,
  NOTICE_MS,
  VISIT_MS,
  YANK_MS,
} from './trouble';
import type { InputEvent, InputFrame, Scene, SceneContext, StageView } from '../engine/types';

/** 끌려가는 판에서 이만큼 뒤집히면 진다 */
const LIVES = 3;
/** 나루의 소리(MinigamePlayer의 GROUNDS와 같다) */
const SHORE = { ground: 'shore', sea: 1 } as const;

/** 연출 시간(ms) */
const FLY_MS = 450;
const NIBBLE_MS = 280;
const OUTCOME_MS = 1200;
/** 너무 일찍 당겼을 때 안내를 보여 주는 시간(ms) */
const EARLY_NOTE_MS = 1000;
/** 힘이 모자란 고기를 건 뒤 줄이 끊어지기까지(ms) */
const TOO_STRONG_MS = 1500;

/** 화면 배치(논리 px) */
const SEA_TOP = 210;
const SHORE_Y = 520;
const ROD_TIP = { x: 92, y: 470 };
/** 밑밥 버튼(이름난 어부) */
export const CHUM_BUTTON: Rect = { x: 196, y: 556, w: 148, h: 52 };
const CHUM_MS = 900;
/** 줄 놓아주기 버튼(이름난 어부 2단). 감는 동안 밑밥 버튼 자리에 뜬다 */
export const SLACK_BUTTON: Rect = CHUM_BUTTON;

/** fetched = 놓쳤는데 펫이 물어 옴(M8-08e) */
type Outcome = 'caught' | 'fetched' | 'missed' | 'broke' | 'escaped' | 'tooStrong';

type Phase =
  | { kind: 'ready' }
  /** 밑밥을 뿌리는 중(M8-07d) */
  | { kind: 'chumming'; start: number }
  | { kind: 'charging'; start: number }
  | { kind: 'flying'; start: number }
  | { kind: 'waiting'; biteAt: number; nibbles: number[] }
  | { kind: 'bite'; biteAt: number }
  | {
      kind: 'reeling';
      fish: FishingCatchOption;
      tooStrong: boolean;
      since: number;
      tension: number;
      progress: number;
      slackMs: number;
      surging: boolean;
      nextSwitch: number;
      rng: Rng;
      /** 에픽의 고비(M8-07a): 지난 고비 수, 이번 고비가 시작·끝나는 시각 */
      rushes: number;
      rushAt: number;
      rushEnd: number;
      /** 줄 놓아주기를 썼는지(한 마리에 한 번) */
      gave: boolean;
      /** 버튼을 누른 손가락은 줄을 감지 않는다 */
      onButton: boolean;
    }
  | { kind: 'outcome'; outcome: Outcome; until: number; fish?: FishingCatchOption };

/** 감던 줄을 멈춰 두고 일어나는 사고(M9-83) */
interface Trouble {
  kind: 'dark' | 'gone' | 'visit' | 'yank';
  since: number;
  /** 손을 떼고 있은 시간 */
  loose: number;
  /** 놓아준 때의 어두움 0~1 */
  deep: number;
}
/** 고기가 이만큼 끌려오면 물이 검어진다. 너무 센 고기는 끌려오지 않으니 조금 뒤에 */
const DARK_AT = 0.3;
const DARK_STRONG_MS = 400;

/** 힘 게이지: 0에서 올라 1을 찍고 내려오는 삼각파 */
export function castGauge(elapsedMs: number, cycleSec: number): number {
  const p = (elapsedMs / (cycleSec * 1000)) % 1;
  return p < 0.5 ? p * 2 : 2 - p * 2;
}

export function createFishingScene(
  plan: FishingPlan,
  ctx: SceneContext<FishingResult>,
): Scene<FishingResult> {
  const { params, rod } = plan;
  const friendly = plan.mishap?.who === 'friend';
  const result: FishingResult = {
    ...EMPTY_FISHING_RESULT,
    catches: [],
    ...(plan.bait ? { bait: plan.bait } : {}),
  };
  let now = 0;
  let phase: Phase = { kind: 'ready' };
  let distance = 0;
  let castIndex = -1;
  let earlyUntil = -1;
  let finished = false;
  /** 밑밥으로 뿌린 차례들 */
  const chums: number[] = [];
  const castOf = (i: number) => castAt(plan, i, chums);
  const chumReady = () => phase.kind === 'ready' && canChum(plan, castIndex + 1, chums);
  const slackReady = () =>
    phase.kind === 'reeling' && !!plan.slack && !phase.gave && !phase.tooStrong;
  const isFind = (fish?: FishingCatchOption) => !!fish && fish.itemId === plan.find?.itemId;
  /** 귀한 고기를 낚았는지. 낚으면 더는 오지 않는다 */
  const taken = () => result.catches.some((c) => c.itemId === plan.find?.itemId);
  const baitLeft = () => plan.casts.length - (castIndex + 1);
  const pal = palActor(plan.pals);
  const label = (key: string, fish?: FishingCatchOption) =>
    (ctx.labels[key] ?? key)
      .replace('{fish}', fish ? `${fish.emoji} ${fish.name}` : '')
      .replace('{pal}', pal.who())
      .replace('{n}', String(result.catches.length))
      .replace('{bait}', String(baitLeft()));

  const snapshot = (): FishingResult => ({
    ...result,
    catches: result.catches.map((c) => ({ ...c })),
    ...(chums.length > 0 && { chums: [...chums] }),
    ...((trouble || inner) && { mishap: { end: mishapEnd()!, at: castIndex } }),
  });

  const end = (outcome: Outcome, at: number, fish?: FishingCatchOption) => {
    if (outcome === 'missed') result.missed += 1;
    else if (outcome === 'broke' || outcome === 'tooStrong') result.broke += 1;
    else if (outcome === 'escaped') result.escaped += 1;
    cue(outcome === 'caught' || outcome === 'fetched' ? (isFind(fish) ? 'great' : 'good') : 'snap');
    phase = fish
      ? { kind: 'outcome', outcome, until: at + OUTCOME_MS, fish }
      : { kind: 'outcome', outcome, until: at + OUTCOME_MS };
  };

  let trouble: Trouble | null = null;
  /** 줄을 멈춘 때 */
  let darkFrom = 0;
  /** 끌려가는 판. 그동안 낚시는 멈춰 있다 */
  let inner: { scene: Scene<MishapResult>; from: number; over: MishapResult | null } | null = null;

  /** 사고의 끝을 적는다. 도중에 판을 끝내면 줄을 놓은 것 */
  const mishapEnd = (): MishapEnd | null => {
    if (inner) {
      const r = inner.over ?? inner.scene.currentResult();
      return r.won ? 'won' : r.lost ? 'lost' : 'let';
    }
    if (!trouble) return null;
    return plan.mishap!.who === 'friend' ? 'visit' : 'let';
  };

  /** 물이 검어질 때인지 */
  const startTrouble = () => {
    const m = plan.mishap;
    if (!m || trouble || inner || result.mishap || castIndex < m.cast) return;
    // 귀한 고기를 감는 중에는 끼어들지 않는다
    if (phase.kind !== 'reeling' || isFind(phase.fish)) return;
    if (phase.tooStrong ? now - phase.since < DARK_STRONG_MS : phase.progress < DARK_AT) return;
    trouble = { kind: 'dark', since: now, loose: 0, deep: 0 };
    darkFrom = now;
    setOverPlace({ ground: 'cave', sea: 0 });
  };

  /** 멈춰 둔 고기를 이어 감는다. 장력은 가운데로 */
  const resume = (since: number) => {
    result.mishap = { end: mishapEnd()!, at: castIndex };
    trouble = null;
    setOverPlace(SHORE);
    if (phase.kind !== 'reeling') return;
    const gone = now - since;
    phase.since += gone;
    phase.nextSwitch += gone;
    phase.tension = (plan.safeLow + plan.safeHigh) / 2;
    phase.slackMs = 0;
    phase.onButton = false;
  };

  const dragOff = () => {
    const m = plan.mishap!;
    if (m.who === 'friend') return;
    trouble = null;
    const mine = Object.entries(ctx.labels).flatMap(([k, v]) =>
      k.startsWith('m.') ? [[k.slice(2), v] as const] : [],
    );
    const box: NonNullable<typeof inner> = { scene: null!, from: now, over: null };
    box.scene = createMishapScene(
      { seed: m.seed, from: 2, who: m.who, soft: m.soft, lives: LIVES, pet: m.pet },
      {
        finish: (r) => (box.over ??= r),
        ...(m.first && ctx.teach && { teach: ctx.teach }),
        labels: Object.fromEntries(mine),
      },
    );
    inner = box;
  };

  const updateTrouble = (dtMs: number, input: InputFrame) => {
    if (!trouble) return;
    const age = now - trouble.since;
    if (trouble.kind === 'dark') {
      if (plan.mishap!.who === 'friend') {
        if (age < DARK_MS / 2) return;
        trouble = { kind: 'visit', since: now, loose: 0, deep: 0 };
        setOverPlace(SHORE);
        cue('splash');
        return;
      }
      trouble.loose = input.isDown || age < NOTICE_MS ? 0 : trouble.loose + dtMs;
      if (trouble.loose > LET_MS)
        trouble = { kind: 'gone', since: now, loose: 0, deep: Math.min(1, age / DARK_MS) };
      else if (age > DARK_MS && trouble.loose === 0) {
        trouble = { kind: 'yank', since: now, loose: 0, deep: 1 };
        cue('swing');
      }
    } else if (trouble.kind === 'yank') {
      if (age > YANK_MS) dragOff();
    } else if (age > (trouble.kind === 'gone' ? GONE_MS : VISIT_MS)) resume(darkFrom);
  };

  const updateInner = (dtMs: number, input: InputFrame) => {
    if (!inner) return;
    inner.scene.update(dtMs, input, now - inner.from);
    if (!inner.over) return;
    const end = mishapEnd()!;
    result.mishap = { end, at: castIndex };
    inner = null;
    setOverPlace(SHORE);
    // 큰 놈이 삼켰으니 이 던지기는 빈손이고, 뒤집혔으면 판이 여기서 끝난다
    if (end === 'lost' || baitLeft() <= 0) {
      finished = true;
      ctx.finish(snapshot());
    } else phase = { kind: 'ready' };
  };

  let fetched = 0;
  let preyAt: number | null = null;
  /** 다 걸었다가 놓친 고기는 펫이 물어 온다. 에픽부터는 펫보다 크다 */
  const lose = (outcome: 'broke' | 'escaped', at: number, p: { fish: FishingCatchOption }) => {
    const big = isFind(p.fish) && plan.find?.grade !== 'rare';
    if (big || p.fish.power > rod.maxPower || fetched >= palUses(plan, 'fetch'))
      return end(outcome, at, p.fish);
    fetched += 1;
    pal.act(at, 'fetch', fetched);
    result.catches.push({ castIndex, distance, itemId: p.fish.itemId });
    end('fetched', at, p.fish);
  };

  const cast = (at: number, gauge: number) => {
    if (baitLeft() <= 0) return;
    castIndex += 1;
    result.casts += 1;
    distance = landAt(plan.casts[castIndex]!, gauge);
    phase = { kind: 'flying', start: at };
    cue('throw');
  };

  const chum = (at: number) => {
    castIndex += 1;
    result.casts += 1;
    chums.push(castIndex);
    phase = { kind: 'chumming', start: at };
    cue('splash');
  };

  const startWaiting = (at: number) => {
    cue('splash');
    const c = castOf(castIndex);
    const wait = biteWaitSec(plan, c, distance) * 1000;
    if (herded(plan, castOf(castIndex), taken())) pal.act(at, 'herd');
    phase = { kind: 'waiting', biteAt: at + wait, nibbles: c.nibbles.map((f) => at + f * wait) };
  };

  const hearBite = (biteAt: number) => {
    phase = { kind: 'bite', biteAt };
    cue('bite');
  };

  const hook = (at: number) => {
    const c = castOf(castIndex);
    const fish = biteFor(plan, c, distance, taken());
    const rng = createRng('fishing.pull', c.pullSeed);
    phase = {
      kind: 'reeling',
      fish,
      tooStrong: fish.power > rod.maxPower,
      since: at,
      tension: (plan.safeLow + plan.safeHigh) / 2,
      progress: 0,
      slackMs: 0,
      surging: false,
      nextSwitch: at + rng.range(params.pullCalmSec[0], params.pullCalmSec[1]) * 1000,
      rng,
      rushes: 0,
      rushAt: Infinity,
      rushEnd: Infinity,
      gave: false,
      onButton: false,
    };
  };

  /** 줄 놓아주기: 거리를 조금 내주고 장력을 가운데로. 버티던 고비도 넘긴다 */
  const giveLine = (at: number) => {
    if (phase.kind !== 'reeling') return;
    phase.gave = true;
    phase.tension = (plan.safeLow + plan.safeHigh) / 2;
    phase.slackMs = 0;
    phase.progress = Math.max(0, phase.progress - params.slackBack);
    if (phase.rushAt !== Infinity) phase.rushEnd = at;
  };

  /** 이번 간격의 입력 하나를 처리한다 */
  const onEvent = (e: InputEvent) => {
    switch (phase.kind) {
      case 'ready':
        if (chumReady()) {
          if (e.type === 'command' && e.command === 'trick') return chum(e.t);
          if (e.type === 'press' && inRect(CHUM_BUTTON, e.x, e.y)) return chum(e.t);
        }
        if (e.type === 'press') phase = { kind: 'charging', start: e.t };
        break;
      case 'charging':
        if (e.type === 'release') {
          if (e.cancelled) phase = { kind: 'ready' };
          else cast(e.t, castGauge(e.t - phase.start, params.castCycleSec));
        }
        break;
      case 'waiting':
        // 진짜 입질 전에 당기면 고기가 잠깐 경계한다: 입질이 조금 늦어질 뿐 미끼는 그대로
        if (e.type === 'press') {
          const delay = params.earlyPressDelaySec * 1000;
          phase.biteAt += delay;
          phase.nibbles = phase.nibbles.filter((n) => n > e.t).map((n) => n + delay);
          earlyUntil = e.t + EARLY_NOTE_MS;
        }
        break;
      case 'bite':
        if (e.type === 'press') {
          if (e.t <= phase.biteAt + rod.hookWindowMs) hook(e.t);
          else end('missed', e.t);
        }
        break;
      case 'reeling':
        if (e.type === 'command' && e.command === 'trick' && slackReady()) giveLine(e.t);
        if (e.type === 'press' && slackReady() && inRect(SLACK_BUTTON, e.x, e.y)) {
          giveLine(e.t);
          phase.onButton = true;
        }
        if (e.type === 'release') phase.onButton = false;
        break;
      default:
        break;
    }
  };

  const updateReel = (dtMs: number, input: InputFrame) => {
    if (phase.kind !== 'reeling') return;
    const p = phase;
    const dt = dtMs / 1000;
    if (p.tooStrong) {
      p.tension = Math.min(rod.tensionMax, p.tension + params.tensionRisePerSec * dt);
      if (now - p.since >= TOO_STRONG_MS) end('tooStrong', now, p.fish);
      return;
    }
    if (now >= p.nextSwitch) {
      p.surging = !p.surging;
      const [lo, hi] = p.surging ? params.pullSurgeSec : params.pullCalmSec;
      p.nextSwitch = now + p.rng.range(lo, hi) * 1000;
    }
    // 에픽은 두 번, 전설은 세 번 크게 버틴다. 예고가 뜬 뒤 손을 떼고 버티면 된다
    const { warnSec, holdSec, pull: rushPull, slip } = plan.rush;
    const at = isGreat(plan.find?.grade) ? plan.rush.legendAt : plan.rush.at;
    if (isFind(p.fish) && plan.find?.grade !== 'rare') {
      if (p.rushAt === Infinity && p.progress >= (at[p.rushes] ?? Infinity)) {
        p.rushAt = now + warnSec * 1000;
        p.rushEnd = p.rushAt + holdSec * 1000;
      } else if (now >= p.rushEnd) {
        p.rushes += 1;
        p.rushAt = p.rushEnd = Infinity;
      }
    }
    const rushing = now >= p.rushAt;
    if (rushing) p.progress = Math.max(0, p.progress - slip * dt);
    const surge = p.surging ? params.pullPerPowerPerSec * p.fish.power : 0;
    const pull = rushing ? rushPull : surge;
    const reel = input.isDown && !p.onButton ? params.tensionRisePerSec : -params.tensionFallPerSec;
    p.tension = Math.max(0, p.tension + (reel + pull) * dt);
    if (reel > 0) cue('reel');
    if (p.tension >= rod.tensionMax) {
      lose('broke', now, p);
      return;
    }
    if (p.tension < plan.safeLow) {
      p.slackMs += dtMs;
      if (p.slackMs >= params.slackEscapeSec * 1000) {
        lose('escaped', now, p);
        return;
      }
    } else {
      p.slackMs = 0;
      if (p.tension <= plan.safeHigh && !rushing) {
        const slow = 1 + params.progressSlowPerPower * (p.fish.power - 1);
        p.progress += ((params.reelProgressPerSec * rod.reelSpeed) / slow) * dt;
      }
    }
    if (p.progress >= 1) {
      result.catches.push({ castIndex, distance, itemId: p.fish.itemId });
      end('caught', now, p.fish);
    }
  };

  return {
    update(dtMs, input, t) {
      now = t;
      if (finished) return;
      if (inner) return updateInner(dtMs, input);
      if (trouble) return updateTrouble(dtMs, input);
      for (const e of input.events) onEvent(e);
      if (phase.kind === 'chumming' && now - phase.start >= CHUM_MS) phase = { kind: 'ready' };
      if (phase.kind === 'flying' && now - phase.start >= FLY_MS)
        startWaiting(phase.start + FLY_MS);
      if (phase.kind === 'waiting' && now >= phase.biteAt) hearBite(phase.biteAt);
      if (phase.kind === 'bite' && now > phase.biteAt + rod.hookWindowMs) end('missed', now);
      updateReel(dtMs, input);
      startTrouble();
      if (phase.kind === 'outcome' && now >= phase.until) {
        if (baitLeft() > 0) phase = { kind: 'ready' };
        else if (!finished) {
          finished = true;
          ctx.finish(snapshot());
        }
      }
    },

    render(g, view) {
      if (inner) return inner.scene.render(g, view);
      drawScene(g, view);
      if (trouble) drawTrouble(g, view, trouble);
      drawHud(g, view);
    },

    currentResult: snapshot,

    inspect: () => ({
      phase: inner ? 'mishap' : (trouble?.kind ?? phase.kind),
      inner: inner?.scene.inspect?.() ?? null,
      now,
      castIndex,
      distance,
      gauge: phase.kind === 'charging' ? castGauge(now - phase.start, params.castCycleSec) : null,
      tension: phase.kind === 'reeling' ? phase.tension : null,
      progress: phase.kind === 'reeling' ? phase.progress : null,
      rush: rushState(),
      gust: windNow(),
      glow: shadowsNow().find((s) => s.itemId === plan.find?.itemId)?.distance ?? null,
      outcome: phase.kind === 'outcome' ? phase.outcome : null,
      caught: result.catches.length,
      fetched,
      chumReady: chumReady(),
      slackReady: slackReady(),
      omen: plan.omen?.legendId ?? null,
      shadows: shadowsNow().map((s) => s.distance),
      baitLeft: baitLeft(),
      biteAt: phase.kind === 'waiting' || phase.kind === 'bite' ? phase.biteAt : null,
    }),
  };

  function rushState(): 'warn' | 'on' | null {
    if (phase.kind !== 'reeling' || phase.rushAt === Infinity) return null;
    return now >= phase.rushAt ? 'on' : 'warn';
  }

  // ── 그리기 ────────────────────────────────────────

  function bobberPos(at = distance) {
    return { x: 130 + at * 190, y: SHORE_Y - 40 - at * 230 };
  }

  /** 아직 던지지 않았다 */
  function isBefore() {
    return ['ready', 'charging', 'chumming'].includes(phase.kind);
  }

  /** 던지기 전과 던진 자리에 보이는 고기 떼 그림자(M8-01) */
  function shadowsNow() {
    const before = isBefore();
    if (!before && phase.kind !== 'flying' && phase.kind !== 'waiting') return [];
    const i = before ? castIndex + 1 : castIndex;
    return plan.casts[i] ? shadowsOf(plan, castOf(i), taken()) : [];
  }

  /** 지금 던질 찌가 바람에 밀리는 정도(+ 멀리, - 가까이). 바람이 없으면 0 */
  function windNow(): number {
    return plan.casts[isBefore() ? castIndex + 1 : castIndex]?.gust ?? 0;
  }

  function drawTrouble(g: CanvasRenderingContext2D, view: StageView, t: Trouble) {
    const spot = bobberPos();
    const age = now - t.since;
    if (t.kind === 'visit') return drawVisit(g, age, now, SHORE_Y, label('visitSay'));
    const k =
      t.kind === 'dark'
        ? Math.min(1, age / DARK_MS)
        : t.kind === 'yank'
          ? 1
          : Math.max(0, t.deep - age / 1500);
    drawTroubled(g, spot, k, t.loose / LET_MS, now, view.width, view.height, SHORE_Y);
    if (t.kind === 'gone') drawPassing(g, spot, age, now, SHORE_Y);
    if (t.kind === 'yank') return drawYank(g, spot, age, now, SHORE_Y);
    if (t.kind === 'dark') textAt(g, label('strange'), view.width / 2, 122, 28, '#ffffff', false);
  }

  /** 바람결과 깃발: 깃발이 날리는 쪽으로, 길게 날릴수록 많이 밀린다 */
  function drawWind(g: CanvasRenderingContext2D, view: StageView) {
    const gust = windNow();
    if (gust === 0) return;
    const dir = Math.sign(gust);
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const len = 40 + Math.abs(gust) * 260;
      const run = ((now / 5 + i * 137) % (view.width + len * 2)) - len;
      const x = dir > 0 ? run : view.width - run;
      const y = SEA_TOP + 30 + ((i * 53) % (SHORE_Y - SEA_TOP - 60));
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (dir * len) / 2, y - 8, x + dir * len, y - 2);
      g.stroke();
    }
    const px = view.width - 78;
    const py = SHORE_Y + 6;
    g.strokeStyle = '#5b4028';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px, py - 84);
    g.stroke();
    const reach = 18 + Math.abs(gust) * 230;
    const wave = Math.sin(now / 130) * 4;
    g.fillStyle = '#e0563a';
    g.beginPath();
    g.moveTo(px, py - 84);
    g.quadraticCurveTo(px + (dir * reach) / 2, py - 92 + wave, px + dir * reach, py - 74 - wave);
    g.lineTo(px, py - 60);
    g.fill();
  }

  /** 안개 띠 */
  function drawFog(g: CanvasRenderingContext2D, view: StageView) {
    if (!plan.haze) return;
    for (let i = 0; i < 4; i++) {
      const y = SEA_TOP + 20 + i * 74;
      const x = view.width / 2 + Math.sin(now / 2600 + i * 1.9) * 70;
      const fog = g.createRadialGradient(x, y, 10, x, y, 190);
      fog.addColorStop(0, 'rgba(236,240,244,0.42)');
      fog.addColorStop(1, 'rgba(236,240,244,0)');
      g.fillStyle = fog;
      g.fillRect(0, y - 190, view.width, 380);
    }
  }

  /** 전설의 징조: 커다란 그림자가 물 밑을 천천히 가로지른다 */
  function drawOmen(g: CanvasRenderingContext2D, view: StageView) {
    if (!plan.omen) return;
    const run = (now % 9000) / 5200;
    if (run > 1) return;
    const x = -120 + run * (view.width + 240);
    const y = SEA_TOP + 88 + Math.sin(run * 5) * 16;
    drawGlow(g, x, y, 46, plan.omen.color, now);
    g.save();
    g.translate(x, y);
    g.fillStyle = 'rgba(10,30,46,0.6)';
    g.beginPath();
    g.ellipse(0, 0, 74, 24, 0, 0, Math.PI * 2);
    g.moveTo(-60, 0);
    g.lineTo(-108, -26 + Math.sin(now / 200) * 6);
    g.lineTo(-96, 2);
    g.lineTo(-108, 26 + Math.sin(now / 200) * 6);
    g.moveTo(-8, -18);
    g.lineTo(-26, -40);
    g.lineTo(18, -20);
    g.fill();
    g.restore();
  }

  function drawSchool(g: CanvasRenderingContext2D) {
    // 새끼 이무기가 가장 귀한 그림자를 찌 앞으로 몰아온다(M8-06c)
    const prey = phase.kind === 'waiting' ? herded(plan, castOf(castIndex), taken()) : undefined;
    if (!prey) preyAt = null;
    for (const [i, s] of shadowsNow().entries()) {
      const from = bobberPos(s.distance);
      let { x, y } = from;
      if (prey && s.distance === prey.distance && s.itemId === prey.itemId) {
        preyAt ??= now;
        const k = Math.min(1, (now - preyAt) / 900);
        const to = bobberPos();
        x += (to.x - x) * k;
        y += (to.y + 16 - y) * k;
      }
      const glow = s.itemId === plan.find?.itemId;
      const power = plan.catches.find((o) => o.itemId === s.itemId)?.power ?? 1;
      const size = glow ? 22 : 10 + power * 5;
      const sway = Math.sin(now / 420 + i * 2) * 6;
      if (glow) drawGlow(g, x + sway, y, 26, plan.find!.color, now);
      g.save();
      g.translate(x + sway, y);
      g.rotate(-0.2 + Math.sin(now / 600 + i) * 0.12);
      // 안개 낀 날에는 그림자가 흐릿하다
      g.fillStyle = `rgba(14,44,62,${plan.haze ? 0.2 + 0.1 * Math.sin(now / 900 + i) : 0.55})`;
      g.beginPath();
      g.ellipse(0, 0, size, size * 0.42, 0, 0, Math.PI * 2);
      g.moveTo(-size * 0.8, 0);
      g.lineTo(-size * 1.5, -size * 0.45 + Math.sin(now / 130) * 2);
      g.lineTo(-size * 1.5, size * 0.45 + Math.sin(now / 130) * 2);
      g.fill();
      g.restore();
    }
    // 떼면 찌가 떨어질 자리
    if (phase.kind !== 'charging' || shadowsNow().length === 0) return;
    const aim = bobberPos(castGauge(now - phase.start, params.castCycleSec));
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(aim.x, aim.y, 15, 8, 0, 0, Math.PI * 2);
    g.stroke();
  }

  function drawScene(g: CanvasRenderingContext2D, view: StageView) {
    // 하늘·바다·나루
    const { night } = plan;
    g.fillStyle = night ? '#1d2b4a' : '#d7ebf2';
    g.fillRect(0, 0, view.width, SEA_TOP);
    if (night) {
      // 달과 별, 물에 비친 등불
      g.fillStyle = '#f7ecc0';
      g.beginPath();
      g.arc(view.width - 60, SEA_TOP * 0.42, 15, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 14; i++)
        g.fillRect((i * 97) % view.width, (i * 41) % (SEA_TOP - 12), 2, 2);
    }
    const sea = g.createLinearGradient(0, SEA_TOP, 0, SHORE_Y);
    sea.addColorStop(0, night ? '#1f3f5e' : '#3f7f9e');
    sea.addColorStop(1, night ? '#45708c' : '#79b2c8');
    g.fillStyle = sea;
    g.fillRect(0, SEA_TOP, view.width, SHORE_Y - SEA_TOP);
    g.fillStyle = '#8a6a4a';
    g.fillRect(0, SHORE_Y, view.width, view.height - SHORE_Y);
    g.fillStyle = '#6f5238';
    for (let x = 0; x < view.width; x += 40) g.fillRect(x, SHORE_Y, 3, view.height - SHORE_Y);

    if (night) {
      const glow = g.createRadialGradient(92, SHORE_Y - 34, 4, 92, SHORE_Y - 34, 120);
      glow.addColorStop(0, 'rgba(255,214,120,0.75)');
      glow.addColorStop(1, 'rgba(255,214,120,0)');
      g.fillStyle = glow;
      g.fillRect(0, SHORE_Y - 154, 220, 240);
      g.font = '22px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('🏮', 92, SHORE_Y - 22);
      g.textAlign = 'start';
    }

    // 낚시하는 주인공
    const flung = trouble?.kind === 'yank';
    if (!flung) {
      drawMoored(g, SHORE_Y, now);
      shadow(g, 50, SHORE_Y + 8, 24);
      g.save();
      g.translate(50, SHORE_Y - 26);
      g.scale(2.3, 2.3);
      drawFigure(g, HERO, { look: 1 });
      g.restore();
      g.strokeStyle = '#5a4630';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(66, SHORE_Y - 22);
      g.lineTo(ROD_TIP.x, ROD_TIP.y);
      g.stroke();
    }

    pal.draw(
      g,
      now,
      {
        x: pal.count > 1 ? 178 : 150,
        y: SHORE_Y + 4,
        size: 32,
        to: pal.acting(now) ? bobberPos() : undefined,
      },
      { fetch: fetched },
    );
    drawOmen(g, view);
    drawSchool(g);
    drawFog(g, view);
    drawWind(g, view);
    const k = phase.kind;
    if (k === 'chumming') drawChum(g, (now - phase.start) / CHUM_MS);
    if (isBefore() || flung) return;
    // 줄과 찌
    let { x, y } = bobberPos();
    if (k === 'flying') {
      const f = Math.min(1, (now - phase.start) / FLY_MS);
      x = ROD_TIP.x + (x - ROD_TIP.x) * f;
      y = ROD_TIP.y + (y - ROD_TIP.y) * f - Math.sin(f * Math.PI) * 80;
    }
    let sink = 0;
    if (k === 'waiting' && phase.nibbles.some((t) => now >= t && now < t + NIBBLE_MS)) {
      y += Math.sin(now / 25) * 3;
    }
    if (k === 'bite') sink = 7;
    if (k === 'reeling') {
      const f = Math.min(1, phase.progress);
      x += (ROD_TIP.x + 30 - x) * f;
      y += (SHORE_Y - 10 - y) * f;
      sink = 7 + Math.sin(now / 60) * 2;
    }
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(ROD_TIP.x, ROD_TIP.y);
    g.lineTo(x, y + sink);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(x, y + sink, 7, 0, Math.PI * 2);
    g.fill();
    if (sink < 5) {
      g.fillStyle = '#d0402b';
      g.beginPath();
      g.arc(x, y, 7, Math.PI, Math.PI * 2);
      g.fill();
    }
    if (k === 'bite') {
      // 물결이 퍼지고 큰 '!'가 뜬다: 곁눈으로도 알아볼 수 있게
      const f = ((now - phase.biteAt) % 600) / 600;
      g.strokeStyle = `rgba(255,255,255,${1 - f})`;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(x, y + sink, 10 + f * 34, 4 + f * 12, 0, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#c0402b';
      g.font = 'bold 44px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('!', x, y - 22);
      g.textAlign = 'start';
    }
    if (k === 'reeling') {
      if (isFind(phase.fish)) {
        const splash = rushState() === 'on' ? 1.5 : 1;
        drawGlow(g, x, y + 26, 20 * splash, plan.find!.color, now * splash);
      }
      g.font = '24px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(phase.fish.emoji || '🐟', x, y + 34);
      g.textAlign = 'start';
    }
  }

  /** 밑밥이 흩뿌려지고 잔물결이 인다 */
  function drawChum(g: CanvasRenderingContext2D, k: number) {
    for (let i = 0; i < 16; i++) {
      const f = Math.min(1, k * 1.6 - (i % 5) * 0.08);
      if (f <= 0) continue;
      const to = bobberPos(0.18 + ((i * 7) % 16) / 19);
      const x = ROD_TIP.x + (to.x - ROD_TIP.x) * f;
      const y = ROD_TIP.y + (to.y - ROD_TIP.y) * f - Math.sin(f * Math.PI) * 60;
      if (f < 1) {
        g.fillStyle = '#e6b566';
        g.beginPath();
        g.arc(x, y, 4, 0, Math.PI * 2);
        g.fill();
      } else {
        g.strokeStyle = `rgba(255,255,255,${Math.max(0, 1 - k) * 2})`;
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(x, y, 5 + k * 14, 2 + k * 6, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
  }

  function drawHud(g: CanvasRenderingContext2D, view: StageView) {
    const w = view.width;
    // 남은 미끼: 채운 동그라미 = 남은 것
    g.textBaseline = 'middle';
    g.fillStyle = plan.night ? '#f4ecd8' : '#2b2b2b';
    g.font = '14px system-ui, sans-serif';
    g.textAlign = 'end';
    g.fillText(label('bait'), w - 16 - plan.casts.length * 18, 20);
    g.textAlign = 'start';
    plan.casts.forEach((_, i) => {
      const x = w - 16 - (plan.casts.length - 1 - i) * 18 - 7;
      g.beginPath();
      g.arc(x, 20, 6, 0, Math.PI * 2);
      if (i > castIndex) {
        g.fillStyle = '#c0582b';
        g.fill();
      } else {
        g.strokeStyle = '#6b6457';
        g.lineWidth = 1.5;
        g.stroke();
      }
    });

    // 바구니
    g.fillStyle = plan.night ? '#f4ecd8' : '#2b2b2b';
    g.font = '16px system-ui, sans-serif';
    g.textBaseline = 'top';
    g.fillText(label('basket'), 16, 10);
    const emojis = result.catches
      .slice(-8)
      .map((c) => plan.catches.find((o) => o.itemId === c.itemId)?.emoji ?? '🐟')
      .join('');
    g.fillText(emojis, 16, 32);

    // 장력·진행
    if (phase.kind === 'reeling' && !trouble) {
      const p = phase;
      const barX = 16;
      const barW = w - 32;
      const scale = barW / rod.tensionMax;
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(barX, 90, barW, 18);
      g.fillStyle = '#9ccf9a';
      g.fillRect(barX + plan.safeLow * scale, 90, (plan.safeHigh - plan.safeLow) * scale, 18);
      g.fillStyle = p.tension > plan.safeHigh ? '#c0402b' : '#2b2b2b';
      g.fillRect(barX + Math.min(rod.tensionMax, p.tension) * scale - 2, 86, 4, 26);
      g.fillStyle = '#2b2b2b';
      g.font = '13px system-ui, sans-serif';
      g.fillText(label('tension'), barX, 114);
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(barX, 136, barW, 10);
      g.fillStyle = '#c0582b';
      g.fillRect(barX, 136, barW * Math.min(1, p.progress), 10);
    }

    // 힘 게이지
    if (phase.kind === 'charging') {
      const gauge = castGauge(now - phase.start, params.castCycleSec);
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.fillRect(40, 580, w - 80, 16);
      // 고기 떼: 이 칸에서 떼면 그림자에 닿는다
      for (const s of shadowsNow().reverse()) {
        const glow = s.itemId === plan.find?.itemId;
        g.fillStyle = glow ? plan.find!.color : 'rgba(14,44,62,0.45)';
        g.fillRect(40 + (w - 80) * (s.distance - s.reach), 572, (w - 80) * s.reach * 2, 32);
      }
      g.fillStyle = '#c0582b';
      g.fillRect(40, 580, (w - 80) * gauge, 16);
      g.fillRect(40 + (w - 80) * gauge - 2, 570, 4, 36);
      g.fillStyle = '#ffffff';
      g.font = '13px system-ui, sans-serif';
      g.fillText(label('near'), 40, 600);
      g.textAlign = 'end';
      g.fillText(label('far'), w - 40, 600);
      g.textAlign = 'start';
    }

    // 밑밥 뿌리기: 미끼 하나를 써서 고기를 모은다
    const button = trouble ? null : chumReady() ? 'chum' : slackReady() ? 'slack' : null;
    if (button) {
      const b = CHUM_BUTTON;
      g.fillStyle = '#fff3d6';
      g.fillRect(b.x, b.y, b.w, b.h);
      g.strokeStyle = '#5b4028';
      g.lineWidth = 2;
      g.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
      g.fillStyle = '#2b2b2b';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'bold 16px system-ui, sans-serif';
      g.fillText(label(button), b.x + b.w / 2, b.y + 18);
      g.font = '13px system-ui, sans-serif';
      g.fillText(label(`${button}Cost`), b.x + b.w / 2, b.y + 38);
      g.textAlign = 'start';
      g.textBaseline = 'alphabetic';
    }

    // 안내 문구
    const message = messageFor();
    if (message) {
      const width = fitFont(g, message, w - 44, 18) + 28;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const y = 172;
      g.fillStyle = 'rgba(255,250,240,0.92)';
      g.fillRect((w - width) / 2, y - 18, width, 36);
      g.fillStyle = phase.kind === 'bite' || rushState() ? '#c0402b' : '#2b2b2b';
      g.fillText(message, w / 2, y);
      g.textAlign = 'start';
      g.textBaseline = 'alphabetic';
    }
  }

  function messageFor(): string {
    if (trouble) return label(trouble.kind === 'dark' && friendly ? 'darkFriend' : trouble.kind);
    switch (phase.kind) {
      case 'chumming':
        return label('chumming');
      case 'ready':
        if (shadowsNow().some((s) => s.itemId === plan.find?.itemId))
          return label(isGreat(plan.find?.grade) ? 'legend' : 'glow');
        if (plan.omen && castIndex < 1) return plan.omen.text;
        if (shadowsNow().length > 0)
          return label(chums.includes(castIndex) ? 'gathered' : 'school');
        return label(windNow() === 0 ? 'ready' : 'wind');
      case 'charging':
        return label('charging');
      case 'flying':
        return label('waiting');
      case 'waiting':
        return now < earlyUntil ? label('tooEarly') : label('waiting');
      case 'bite':
        return label('bite');
      case 'reeling':
        if (rushState()) return label(rushState() === 'on' ? 'rush' : 'rushWarn');
        return label(phase.tooStrong ? 'tooStrongHold' : 'reeling');
      case 'outcome':
        if (phase.outcome === 'caught' && isFind(phase.fish)) return label('found', phase.fish);
        return label(phase.outcome, phase.fish);
    }
  }
}

export const fishingMinigame = defineMinigame('job.fishing', createFishingScene, { pad: true });
