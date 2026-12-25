/**
 * 펫 내보내기 첫 판(M9-70): 강아지 → 염소 → 숯돼지로 늘어나는 싸움 셋과 그 사이의 모닥불.
 * 싸움은 duel 그대로이고 규칙은 core/duelMate에 있다. 저장도 보상도 없다.
 */
import { cue } from '../../audio/cue';
import { ARENA, type DuelPlan } from '../../core/duel';
import { NOTICE_WARN, PACK_MATES, SWEEP_ID, type MateDef } from '../../core/duelMate';
import type { CombatConfig } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls } from '../duel/controls';
import { disc, drawField, drawRim, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { drawFire } from '../field/draw';

export interface PackPlan {
  seed: string;
  config: CombatConfig;
  /** 몇째 싸움부터(0~2) */
  from: number;
  /** 조련 고렙: 죽지 않고 체력 1로 후퇴한다 */
  retreat: boolean;
}
export interface PackResult {
  ms: number;
  /** 합 / 가장 길게 이은 겹 / 딱 맞춰 뺀 것 / 쓰러진 펫 / 살아서 후퇴한 것 */
  team: number;
  links: number;
  clean: number;
  down: number;
  fled: number;
}

const FIGHTS = [
  {
    enemyId: 'foe.raccoon',
    foe: { hp: 0.65, damage: 1.3 },
    mates: ['pet.puppy'],
    sweep: false,
  },
  {
    enemyId: 'foe.rooster',
    foe: { hp: 0.8334, damage: 1.4 },
    mates: ['pet.puppy', 'pet.goat'],
    sweep: false,
  },
  {
    enemyId: 'foe.boar',
    foe: { hp: 2.1154, damage: 1.3 },
    mates: ['pet.puppy', 'pet.goat', 'pet.charcoal_pig'],
    sweep: true,
  },
] as const;
/** 첫 싸움에서 다친 강아지는 둘째 싸움에 이만큼은 되어 나선다 */
const PUPPY_LEAST = 28;
const HP = 100;
const RICE = { emoji: '🍙', heal: 30 };
const ENTER_MS = 1400;
const RUN_IN_MS = 900;
const TIP_MS = 2500;
/** 첫 휩쓸기: 준비가 시작되고 이만큼 뒤에 멈춰 알려 준다 */
const FREEZE = { after: 150, ms: 1000 } as const;
const HEAL_MS = 1500;
const RISE_MS = 600;
const FIRE = { x: 180, y: 260 } as const;
const SEAT = { x: 110, y: 300 } as const;
const BUTTON = { x: 180, y: 440, w: 200, h: 56 } as const;

interface Kept {
  def: MateDef;
  hp: number;
  down: boolean;
}
type Mode = 'enter' | 'fight' | 'fire';

export function createPackScene(plan: PackPlan, ctx: SceneContext<PackResult>): Scene<PackResult> {
  const label = (key: string) => ctx.labels[key] ?? key;
  const calm = isCalm();
  const controls = new Controls();
  const sum = { ms: 0, team: 0, links: 0, clean: 0, down: 0, fled: 0 };
  let now = 0;
  let step = plan.from;
  let mode: Mode = 'fight';
  let modeAt = 0;
  let team: Kept[] = [];
  let duel: DuelScene;
  /** 새로 온 펫의 첫 자리와 끝 자리 */
  let guest: { i: number; to: { x: number; y: number } } | null = null;
  /** 알려 준 것(저마다 한 번만)과 지금 떠 있는 글 */
  const told = new Set<string>();
  let tip: { text: string; until: number } | null = null;
  /** '빼!'가 처음 뜬 펫과 손가락이 사라질 때 */
  let point: { i: number; until: number } | null = null;
  let frozenUntil = 0;
  /** 모닥불: 앉을 때의 체력, 일으킨 때 */
  let rest: { from: number; risenAt: number | null; rang: boolean }[] = [];

  function fresh(at: number): Kept[] {
    return FIGHTS[at]!.mates.map(
      (id, i) => team[i] ?? { def: PACK_MATES[id], hp: PACK_MATES[id].maxHp, down: false },
    );
  }

  function begin(at: number, newcomer: boolean) {
    // 승부가 난 뒤에 누른 것은 다음 싸움으로 넘기지 않는다
    controls.take();
    step = at;
    const f = FIGHTS[at]!;
    team = fresh(at);
    const last = team.length - 1;
    const duelPlan: DuelPlan = {
      config: plan.config,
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
        pack: { mates: team, sweep: f.sweep, retreat: plan.retreat },
      },
    };
    duel = createDuelScene(
      duelPlan,
      { labels: ctx.labels, finish: () => endFight() },
      {
        autoStart: true,
        controls,
        overMs: 1100,
        vary: at,
        grand: at === FIGHTS.length - 1,
        mates: { fresh: newcomer ? last : null, teach: at === 0 },
      },
    );
    tip = null;
    point = null;
    modeAt = now;
    if (newcomer) {
      const m = duel.state.pack!.mates[last]!;
      guest = { i: last, to: { x: m.x, y: m.y } };
      m.x = -30;
      mode = 'enter';
      if (team[last]!.def.rank >= 3) cue('roar');
    } else {
      guest = null;
      mode = 'fight';
    }
    duel.idle(now);
  }

  function endFight() {
    const s = duel.state;
    sum.ms += Math.round(s.t);
    if (s.outcome !== 'won') {
      // 그 싸움부터 다시. 펫의 체력도 그때 것(team은 싸움을 이겨야 바뀐다)
      begin(step, false);
      return;
    }
    const { tally, mates } = s.pack!;
    sum.team += tally.team;
    sum.links = Math.max(sum.links, tally.links);
    sum.clean += tally.clean;
    sum.down += tally.down;
    sum.fled += tally.fled;
    if (step === FIGHTS.length - 1) {
      ctx.finish({ ...sum });
      return;
    }
    team = mates.map((m) => ({ def: m.def, hp: m.hp, down: m.mode === 'down' }));
    if (step === 0) {
      const p = team[0]!;
      team[0] = { ...p, hp: Math.max(p.hp, PUPPY_LEAST), down: false };
      begin(1, true);
      return;
    }
    rest = team.map((m) => ({ from: m.hp, risenAt: null, rang: false }));
    mode = 'fire';
    modeAt = now;
  }

  // ── 안내 ────────────────────────────────────────────

  function tell(key: string): boolean {
    if (told.has(key)) return false;
    told.add(key);
    return true;
  }
  const show = (key: string) => {
    if (tell(key)) tip = { text: label(`tip.${key}`), until: now + TIP_MS };
  };

  function guide() {
    const s = duel.state;
    const pack = s.pack!;
    if (s.outcome !== 'playing') return;
    if (pack.count > 0) {
      told.add('send');
      show('back');
    }
    if (pack.notice >= NOTICE_WARN) show('notice');
    if (pack.tally.fled > 0) show('flee');
    if (!pack.retreat)
      for (const [i, m] of pack.mates.entries())
        if (m.mode === 'stand' && m.hp < m.def.maxHp * 0.3 && tell('pull'))
          point = { i, until: now + TIP_MS };
    if (point && (now > point.until || pack.mates[point.i]!.mode !== 'stand')) point = null;
    const { foe } = s;
    if (
      foe.phase === 'windup' &&
      foe.queue[0] === SWEEP_ID &&
      foe.until - s.t <= 1000 - FREEZE.after &&
      tell('sweep')
    ) {
      frozenUntil = now + FREEZE.ms;
      tip = { text: label('tip.sweep'), until: frozenUntil + 600 };
    }
  }

  // ── 갱신 ────────────────────────────────────────────

  /** 싸움은 멈춰 두고 누른 것만 모은다 */
  function hold(input: InputFrame) {
    controls.mates = duel.state.pack!.mates.map((m) => ({
      out: m.mode === 'rush' || m.mode === 'stand',
      can: m.mode === 'home' && duel.state.t >= m.readyAt,
    }));
    controls.read(input, { bomb: false, pet: false });
    duel.idle(now);
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    if (mode === 'enter') {
      const m = duel.state.pack!.mates[guest!.i]!;
      const k = Math.min(1, (now - modeAt) / RUN_IN_MS);
      m.x = -30 + (guest!.to.x + 30) * (1 - (1 - k) ** 2);
      hold(input);
      if (now - modeAt >= ENTER_MS) {
        mode = 'fight';
        modeAt = now;
      }
      return;
    }
    if (mode === 'fire') {
      camp(input);
      return;
    }
    if (now < frozenUntil) {
      hold(input);
      return;
    }
    guide();
    duel.update(dtMs, input, at);
  }

  const lying = () => team.findIndex((m, i) => m.down && rest[i]!.risenAt === null);
  const rising = () => rest.some((r) => r.risenAt !== null && now - r.risenAt < RISE_MS);
  const healed = () => now - modeAt >= HEAL_MS;
  const button = (): 'tonic' | 'go' | null =>
    lying() >= 0 ? 'tonic' : healed() && !rising() ? 'go' : null;

  function camp(input: InputFrame) {
    controls.mates = [];
    controls.read(input, { bomb: false, pet: false });
    controls.take();
    for (const r of rest)
      if (r.risenAt !== null && !r.rang && now - r.risenAt >= 400) {
        r.rang = true;
        cue('great');
      }
    const pad = input.pad;
    const hit =
      pad?.keyPressed.includes('attack') ||
      pad?.pressed.some(
        (p) => Math.abs(p.x - BUTTON.x) <= BUTTON.w / 2 && Math.abs(p.y - BUTTON.y) <= BUTTON.h / 2,
      );
    if (!hit) return;
    const what = button();
    if (what === 'tonic') {
      rest[lying()]!.risenAt = now;
      cue('bubble');
    } else if (what === 'go') {
      cue('tap');
      team = team.map((m) => ({ def: m.def, hp: m.def.maxHp, down: false }));
      begin(2, true);
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  function drawTip(g: Ctx) {
    const s = duel.state;
    const first = step === 0 && !told.has('send') && s.outcome === 'playing';
    const text = first ? label('tip.send') : tip && now < tip.until ? tip.text : null;
    if (text) {
      g.font = '800 15px system-ui, sans-serif';
      const w = g.measureText(text).width + 32;
      // 적이 위쪽에 있으면 눈을 가리지 않게 아래로
      const y = s.foe.y < 215 ? 446 : 118;
      g.fillStyle = 'rgba(30,24,16,0.78)';
      g.beginPath();
      g.roundRect(180 - w / 2, y - 15, w, 30, 15);
      g.fill();
      textAt(g, text, 180, y, 15, '#fff', false);
    }
    const i = first ? 0 : point?.i;
    if (i === undefined) return;
    const b = controls.mateSpot(i);
    const bob = calm ? 0 : Math.abs(Math.sin(now / 220)) * 8;
    // 손가락은 단추 위에서 아래를 가리킨다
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

  function drawArrival(g: Ctx) {
    const { def } = team[guest!.i]!;
    const m = duel.state.pack!.mates[guest!.i]!;
    const t = now - modeAt - RUN_IN_MS;
    if (def.rank >= 3) {
      const k = Math.max(0, t) / (ENTER_MS - RUN_IN_MS);
      if (t > 0 && k < 1) {
        g.globalAlpha = 1 - k;
        g.strokeStyle = '#ff6b1a';
        g.lineWidth = 6;
        g.beginPath();
        g.ellipse(m.x, m.y + 10, 20 + k * 90, (20 + k * 90) * 0.5, 0, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      }
      textAt(g, label('legend').replace('{name}', def.name), 180, 300, 24, '#e8590c');
    }
    if (t > 0) textAt(g, def.sound, m.x, m.y - def.size, 16, '#2f6f3f');
  }

  function drawCamp(g: Ctx, view: StageView) {
    drawField(g, view, 'wood', 1);
    drawRim(g);
    g.fillStyle = 'rgba(24,28,60,0.38)';
    g.beginPath();
    g.roundRect(
      ARENA.left - 6,
      ARENA.top - 6,
      ARENA.right - ARENA.left + 12,
      ARENA.bottom - ARENA.top + 12,
      18,
    );
    g.fill();
    disc(g, FIRE.x, FIRE.y, 120, 'rgba(255,190,90,0.16)');
    drawFire(g, FIRE.x, FIRE.y, now, true);
    shadow(g, SEAT.x, SEAT.y + 14, 13);
    g.save();
    g.translate(SEAT.x, SEAT.y);
    drawFigure(g, HERO, { look: 1 });
    g.restore();
    const k = Math.min(1, (now - modeAt) / HEAL_MS);
    for (const [i, m] of team.entries()) {
      const r = rest[i]!;
      const [x, y] = [FIRE.x + 44 * i, 312];
      const flat = m.down && r.risenAt === null;
      const up = r.risenAt === null ? 1 : Math.min(1, (now - r.risenAt) / RISE_MS);
      g.save();
      g.translate(x, y - Math.sin(up * Math.PI) * 26);
      if (flat) {
        g.rotate(Math.PI / 2);
        g.globalAlpha = 0.75;
        g.font = `${m.def.size}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#000';
        g.fillText(m.def.emoji, 0, 0);
      } else {
        if (up < 1 && !calm) g.rotate(up * Math.PI * 2);
        const { size, glow, rank } = m.def;
        drawPet(g, m.def.emoji, 0, 0, now, { size, glow, rank, face: -1, moving: false });
      }
      g.restore();
      g.globalAlpha = 1;
      const hp = m.down ? (flat ? 0 : up) : (r.from + (m.def.maxHp - r.from) * k) / m.def.maxHp;
      g.lineWidth = 5;
      g.strokeStyle = 'rgba(255,255,255,0.3)';
      g.beginPath();
      g.arc(x, y, 21, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = '#4fae5a';
      g.beginPath();
      g.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hp);
      g.stroke();
    }
    if (team.every((m) => !m.down) && sum.fled === 0)
      textAt(g, label('unused'), 180, 385, 16, '#fff', false);
    const left = team.filter((m, i) => m.down && rest[i]!.risenAt === null).length;
    for (let i = 0; i < left; i++) {
      g.font = '26px system-ui, sans-serif';
      g.fillStyle = '#000';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🧪', 180 + (i - (left - 1) / 2) * 34, 388);
    }
    const what = button();
    if (!what) return;
    g.fillStyle = what === 'tonic' ? '#4fae5a' : '#f08c1a';
    g.beginPath();
    g.roundRect(BUTTON.x - BUTTON.w / 2, BUTTON.y - BUTTON.h / 2, BUTTON.w, BUTTON.h, 16);
    g.fill();
    textAt(g, label(what), BUTTON.x, BUTTON.y, 22, '#fff', false);
  }

  function render(g: Ctx, view: StageView) {
    if (mode === 'fire') {
      drawCamp(g, view);
      return;
    }
    const age = now - modeAt - RUN_IN_MS;
    const quake =
      mode === 'enter' && !calm && age > 0 && team[guest!.i]!.def.rank >= 3
        ? 5 * Math.max(0, 1 - age / 300)
        : 0;
    g.save();
    g.translate(Math.sin(now * 0.9) * quake, Math.cos(now * 1.1) * quake);
    duel.render(g, view);
    if (mode === 'enter') drawArrival(g);
    g.restore();
    drawTip(g);
  }

  begin(step, false);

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
        foe: { ...s.foe, face: pack.face },
        me: { ...s.me },
        mates:
          mode === 'fire'
            ? team.map((m, i) => ({ mode: i === lying() ? 'down' : 'home', hp: m.hp }))
            : pack.mates.map((m) => ({ mode: m.mode, hp: m.hp, x: m.x, y: m.y })),
        notice: pack.notice,
        opening: pack.opening && { ...pack.opening },
        onMe: pack.onMe,
        tally: { ...pack.tally },
        button: mode === 'fire' ? button() : null,
      };
    },
  };
}

export const packMinigame = defineMinigame<PackPlan, PackResult>('pack', createPackScene, {
  pad: true,
});
