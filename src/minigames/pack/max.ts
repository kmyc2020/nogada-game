/**
 * 다 키운 끝 첫 판(M9-70b): 다 자란 전설 넷 앞에 처음 애먹인 너구리, 다섯 번 졌던 숯덩이,
 * 그리고 제대로 된 놈이 차례로 나온다. 싸움은 duel 그대로이고 저장도 보상도 없다.
 */
import { cue } from '../../audio/cue';
import type { DuelPlan } from '../../core/duel';
import { MAX_MATES } from '../../core/duelMate';
import type { CombatConfig } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { drawCracks, drawFling, drawSay, drawSweat, drawTwinkle } from './bigArt';

export interface MaxPlan {
  seed: string;
  config: CombatConfig;
  /** 몇째 싸움부터(0~2) */
  from: number;
}
export interface MaxResult {
  ms: number;
  /** 숯덩이를 이기는 데 걸린 시간(안 싸웠으면 0) */
  lumpMs: number;
  /** 한꺼번에!의 횟수 / 한 번에 준 가장 큰 피해 / 가장 길게 이은 겹 */
  all: number;
  most: number;
  links: number;
}

/** 셋째 적: 숯덩이의 짓 그대로 크고 단단하게 */
const BIG_LUMP = { id: 'foe.max_lump', radius: 46, hp: 20000 } as const;
const FIGHTS = [
  { enemyId: 'foe.raccoon', hp: 0.65, damage: 1, boss: false },
  { enemyId: 'foe.charcoal', hp: 1, damage: 1, boss: true },
  { enemyId: BIG_LUMP.id, hp: 1, damage: 1.3, boss: true },
] as const;
const HP = 100;
const RICE = { emoji: '🍙', heal: 30 };
const TIGER = 3;
/** 너구리: 얼어붙음 → 날아감 → 별을 봄 */
const FREEZE_MS = 800;
const FLING_MS = 1200;
const STAR_MS = 900;
const STAR = { x: 312, y: 104 } as const;
/** 숯덩이: 들어옴 → 끝난 뒤 고요 → 걸린 시간 */
const ENTER_MS = 1500;
const HUSH_MS = 600;
const TIME_MS = 2400;
/** 땅이 갈라짐 → 두 배로 일어남 */
const CRACK_MS = 800;
const RISE_MS = 2000;
/** 금빛 줄이 단추 넷을 두 번 흐른다 */
const GUIDE_MS = 1100;

type Mode = 'scare' | 'freeze' | 'fling' | 'enter' | 'fight' | 'beaten' | 'rise';

export function createMaxScene(plan: MaxPlan, ctx: SceneContext<MaxResult>): Scene<MaxResult> {
  const label = (key: string) => ctx.labels[key] ?? key;
  const calm = isCalm();
  const controls = new Controls();
  const lump = plan.config.enemies.find((e) => e.id === 'foe.charcoal')!;
  const giant: typeof lump = { ...lump, ...BIG_LUMP, name: label('giant') };
  const config: CombatConfig = {
    ...plan.config,
    enemies: [...plan.config.enemies.filter((e) => e.id !== giant.id), giant],
  };
  const sum: MaxResult = { ms: 0, lumpMs: 0, all: 0, most: 0, links: 0 };
  let now = 0;
  let step = plan.from;
  let mode: Mode = 'fight';
  let modeAt = 0;
  let duel: DuelScene;
  /** 적이 서 있을 자리 */
  let home = { x: 0, y: 0 };
  let starAt: number | null = null;
  let coined = false;
  /** 처음 내보낸 때(싸움의 시각) */
  let sentAt: number | null = null;
  let guideAt: number | null = null;

  const go = (next: Mode) => {
    mode = next;
    modeAt = now;
  };

  function begin(at: number, scene: boolean) {
    // 승부가 난 뒤에 누른 것은 다음 싸움으로 넘기지 않는다
    controls.take();
    step = at;
    const f = FIGHTS[at]!;
    giant.radius = BIG_LUMP.radius;
    const duelPlan: DuelPlan = {
      config,
      seed: `${plan.seed}:${at}:${Math.round(now)}`,
      enemyId: f.enemyId,
      weaponId: 'style.sword',
      gearId: '',
      foe: { hp: f.hp, damage: f.damage },
      kit: {
        hp: HP,
        maxHp: HP,
        attackMul: 1,
        bombs: 0,
        foods: [RICE, RICE],
        pack: {
          mates: MAX_MATES.map((def) => ({ def, hp: def.maxHp, down: false })),
          sweep: false,
          // 넷을 다 키운 사람이면 조련도 높다: 죽지 않고 후퇴한다
          retreat: true,
          boss: f.boss,
        },
      },
    };
    duel = createDuelScene(
      duelPlan,
      { labels: at === 1 ? { ...ctx.labels, won: '' } : ctx.labels, finish: () => endFight() },
      {
        autoStart: true,
        controls,
        // 숯덩이는 이긴 뒤의 고요를 여기서 이끈다
        overMs: at === 1 ? Infinity : 1500,
        vary: 2,
        grand: at === 0 ? false : at === 1 ? 'quiet' : true,
        ground: (g) => {
          if (step !== 2) return;
          const rising = mode === 'rise';
          const heat = rising ? 1 : Math.max(0, 1 - age() / 3000);
          drawCracks(g, home.x, home.y + 10, rising ? age() / CRACK_MS : 1, heat);
        },
      },
    );
    const { foe } = duel.state;
    home = { x: foe.x, y: foe.y };
    sentAt = null;
    coined = false;
    guideAt = null;
    go(at === 0 ? 'scare' : !scene ? 'fight' : at === 1 ? 'enter' : 'rise');
    if (mode === 'enter') cue('roar', -3);
    if (mode === 'rise') cue('crack');
    duel.idle(now);
  }
  const age = () => now - modeAt;

  function endFight() {
    const s = duel.state;
    sum.ms += Math.round(s.t);
    if (s.outcome !== 'won') {
      begin(step, false);
      return;
    }
    const { tally } = s.pack!;
    sum.all += tally.all;
    sum.most = Math.max(sum.most, tally.most);
    sum.links = Math.max(sum.links, tally.links);
    if (step < 2) begin(step + 1, true);
    else ctx.finish({ ...sum });
  }

  // ── 갱신 ────────────────────────────────────────────

  /** 싸움은 멈춰 두고 누른 것만 모은다 */
  function hold(input: InputFrame) {
    const s = duel.state;
    controls.mates = s.pack!.mates.map((m) => ({
      out: m.mode === 'rush' || m.mode === 'stand',
      can: m.mode === 'home' && s.t >= m.readyAt,
    }));
    controls.read(input, { bomb: false, pet: false }, now);
    duel.idle(now);
  }

  /** 너구리는 아무 짓도 못 하고 서 있다. 넷이 다 나가면 얼어붙는다 */
  function scare(dtMs: number, input: InputFrame, at: number) {
    const s = duel.state;
    const { foe } = s;
    const mates = s.pack!.mates;
    foe.from += dtMs;
    foe.until += dtMs;
    foe.hp = foe.maxHp;
    for (const m of mates) {
      m.trickLeft = 1e9;
      m.biteAt = s.t + 1e9;
    }
    duel.update(dtMs, input, at);
    foe.x = home.x;
    foe.y = home.y;
    if (mates.some((m) => m.mode !== 'stand')) return;
    cue('heavy', -7);
    cue('thud');
    go('freeze');
  }

  function freeze(input: InputFrame) {
    const s = duel.state;
    hold(input);
    s.foe.x = home.x + (calm ? 0 : Math.sin(now * 0.12) * 2.5);
    const tiger = s.pack!.mates[TIGER]!;
    // 마지막에 산군이 덥석 문다
    const k = Math.max(0, (age() - FREEZE_MS + 160) / 160);
    if (k > 0) {
      tiger.x += (home.x - tiger.x) * Math.min(1, k * 0.5);
      tiger.y += (home.y + 14 - tiger.y) * Math.min(1, k * 0.5);
    }
    if (age() < FREEZE_MS) return;
    // 그림만 하늘로 날린다. 싸움터의 몸은 별 쪽 화면 밖으로 치운다
    s.foe.x = STAR.x;
    s.foe.y = -400;
    s.foe.hp = 0;
    cue('heavy');
    cue('swing', 7);
    go('fling');
  }

  function fling(input: InputFrame) {
    hold(input);
    if (starAt === null && age() >= FLING_MS) {
      starAt = now;
      cue('bell', 12);
    }
    if (age() >= FLING_MS + STAR_MS) begin(1, true);
  }

  function beaten(dtMs: number, input: InputFrame, at: number) {
    duel.update(dtMs, input, at);
    if (!coined && age() >= HUSH_MS) {
      coined = true;
      cue('coin');
    }
    if (age() >= HUSH_MS + TIME_MS) endFight();
  }

  function rise(input: InputFrame) {
    const before = giant.radius;
    const k = Math.max(0, Math.min(1, (age() - CRACK_MS) / 600));
    // 불쑥 솟았다가 제 크기로 가라앉는다
    giant.radius = BIG_LUMP.radius * (k <= 0 ? 0.01 : k + Math.sin(k * Math.PI) * 0.25);
    if (before < 1 && giant.radius >= 1) {
      cue('roar', -5);
      cue('blast', -4);
    }
    hold(input);
    if (age() < RISE_MS) return;
    giant.radius = BIG_LUMP.radius;
    go('fight');
  }

  function fight(dtMs: number, input: InputFrame, at: number) {
    duel.update(dtMs, input, at);
    const s = duel.state;
    const pack = s.pack!;
    if (sentAt === null && pack.count > 0) sentAt = s.t;
    if (step === 1 && s.outcome === 'won') {
      sum.lumpMs = Math.max(1, Math.round(s.t - (sentAt ?? 0)));
      go('beaten');
      return;
    }
    if (guideAt === null && !pack.all && pack.mates.every((m) => m.zeal >= 1)) guideAt = now;
    if (pack.all && guideAt !== null) guideAt = -1e9;
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    if (mode === 'scare') scare(dtMs, input, at);
    else if (mode === 'freeze') freeze(input);
    else if (mode === 'fling') fling(input);
    else if (mode === 'beaten') beaten(dtMs, input, at);
    else if (mode === 'rise') rise(input);
    else if (mode === 'fight') fight(dtMs, input, at);
    else {
      const k = Math.min(1, age() / 900);
      duel.state.foe.y = home.y - 150 * (1 - k) ** 2;
      hold(input);
      if (age() >= ENTER_MS) go('fight');
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  function tipAt(g: Ctx, text: string, y: number) {
    g.font = '800 15px system-ui, sans-serif';
    const w = g.measureText(text).width + 32;
    g.fillStyle = 'rgba(30,24,16,0.78)';
    g.beginPath();
    g.roundRect(180 - w / 2, y - 15, w, 30, 15);
    g.fill();
    textAt(g, text, 180, y, 15, '#fff', false);
  }

  /** 손가락은 위에서 아래의 단추를 가리킨다 */
  function finger(g: Ctx, x: number, y: number) {
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI);
    g.font = '26px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillText('👆', 0, 0);
    g.restore();
  }

  /** 넷이 처음 다 찼다: 단추 넷을 잇는 금빛 줄 위를 손가락이 긋는다 */
  function drawGuide(g: Ctx) {
    const since = now - guideAt!;
    if (since > GUIDE_MS * 5) return;
    tipAt(g, label('tip.all'), 396);
    const spots = MAX_MATES.map((_, i) => controls.mateSpot(i));
    const at = Math.min(1, (since % GUIDE_MS) / (GUIDE_MS * 0.8)) * (spots.length - 1);
    const i = Math.min(spots.length - 2, Math.floor(at));
    const [a, b] = [spots[i]!, spots[i + 1]!];
    const tip = { x: a.x + (b.x - a.x) * (at - i), y: a.y + (b.y - a.y) * (at - i) };
    if (since < GUIDE_MS * 2) {
      g.lineCap = g.lineJoin = 'round';
      for (const [w, color] of [
        [12, 'rgba(255,196,0,0.45)'],
        [5, '#fff3bf'],
      ] as const) {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(spots[0]!.x, spots[0]!.y);
        for (const p of spots.slice(1, i + 1)) g.lineTo(p.x, p.y);
        g.lineTo(tip.x, tip.y);
        g.stroke();
      }
    }
    finger(g, tip.x, tip.y - 30);
  }

  function render(g: Ctx, view: StageView) {
    const jolt =
      calm || (mode !== 'freeze' && mode !== 'rise')
        ? 0
        : mode === 'freeze'
          ? 10 * Math.max(0, 1 - age() / 300)
          : age() < CRACK_MS
            ? 4
            : 6 * Math.max(0, 1 - (age() - CRACK_MS) / 600);
    g.save();
    g.translate(Math.sin(now * 0.9) * jolt, Math.cos(now * 1.1) * jolt);
    duel.render(g, view);
    g.restore();
    if (starAt !== null) drawTwinkle(g, STAR, now, Math.max(0, 1 - (now - starAt) / 500));
    const { foe, pack, outcome } = duel.state;
    if (mode === 'scare') {
      tipAt(g, label('tip.max'), 446);
      const i = pack!.mates.findIndex((m) => m.mode === 'home');
      if (i >= 0) {
        const b = controls.mateSpot(i);
        finger(g, b.x, b.y - b.r - 16 - (calm ? 0 : Math.abs(Math.sin(now / 220)) * 8));
      }
    } else if (mode === 'freeze') drawSweat(g, home.x + 20, home.y - 26, age() / FREEZE_MS);
    else if (mode === 'fling') {
      const raccoon = config.enemies.find((e) => e.id === 'foe.raccoon')!;
      if (age() < FLING_MS) drawFling(g, raccoon.emoji, home, STAR, age() / FLING_MS);
    } else if (mode === 'enter') textAt(g, lump.name, 180, 300, 44, '#c92a2a');
    else if (mode === 'rise' && age() > CRACK_MS + 200)
      textAt(g, giant.name, 180, 330, 36, '#c92a2a');
    else if (mode === 'fight' && outcome === 'playing') {
      if (step === 1 && (sentAt === null || duel.state.t - sentAt < 250))
        drawSay(g, label('huh'), foe.x, foe.y - 62);
      if (guideAt !== null) drawGuide(g);
    } else if (mode === 'beaten' && coined) {
      const k = Math.min(1, (age() - HUSH_MS) / 160);
      const size = 40 * (calm ? 1 : 1.5 - 0.5 * k);
      textAt(
        g,
        label('took').replace('{s}', (sum.lumpMs / 1000).toFixed(1)),
        180,
        250,
        size,
        '#e8590c',
      );
    }
  }

  begin(step, true);

  return {
    update,
    render,
    currentResult: () => ({ ...sum }),
    inspect: () => {
      const s = duel.state;
      const pack = s.pack!;
      return {
        step,
        mode,
        outcome: s.outcome,
        t: s.t,
        foe: { ...s.foe },
        me: { ...s.me },
        mates: pack.mates.map((m) => ({ mode: m.mode, hp: m.hp, x: m.x, y: m.y, zeal: m.zeal })),
        spots: pack.mates.map((_, i) => controls.mateSpot(i)),
        opening: pack.opening && { ...pack.opening },
        all: pack.all && { ...pack.all },
        star: starAt !== null,
        tally: { ...pack.tally },
        sum: { ...sum },
      };
    },
  };
}

export const packMaxMinigame = defineMinigame<MaxPlan, MaxResult>('pack.max', createMaxScene, {
  pad: true,
});
