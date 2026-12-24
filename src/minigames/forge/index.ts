/**
 * 달구고 두드리기(M9-20a). 규칙은 core/forge, 여기서는 어디를 칠지 고르게 하고 망치질을 보여 준다.
 * 시간 제한이 없다. 성과는 친 차례뿐이고 모양은 코어가 다시 계산한다.
 */
import { cue } from '../../audio/cue';
import {
  canHeat,
  gainAt,
  SPOTS,
  startForge,
  strike,
  tierOf,
  willCrack,
  type ForgeGame,
  type ForgeRules,
  type Spot,
  type Strike,
} from '../../core/forge';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import { defineMinigame } from '../engine/host';
import type { Scene, SceneContext } from '../engine/types';
import {
  box,
  buttonPad,
  ease,
  person,
  ribbon,
  words,
  write,
  type Btn,
  type Ctx,
} from '../fair/frame';

export interface ForgePlan {
  seed: string;
  rules: ForgeRules;
  /** 무기의 꼴: 판에서 달궈진 쇠의 모양이 된다 */
  weapon: { name: string; style: string };
  ways: readonly { name: string; part: string; emoji: string }[];
}
export interface ForgeResult {
  strikes: Strike[];
}

/** 식어 가는 쇠의 빛깔: 막 달군 것부터 다 식은 것까지 */
const HOT = ['#fff1a8', '#ffc24d', '#ff8a30', '#e0532a', '#a8392c', '#6e4a4a'];
const AT = [92, 180, 268] as const;
const IRON_Y = 312;
const SWING_MS = 260;

export function createForgeScene(
  plan: ForgePlan,
  ctx: SceneContext<ForgeResult>,
): Scene<ForgeResult> {
  const say = words(ctx.labels);
  const pad = buttonPad();
  const calm = isCalm();
  let game: ForgeGame = startForge(plan.rules, plan.seed);
  const done: Strike[] = [];
  let now = 0;
  let hitAt = -9999;
  let heatAt = 0;
  let overAt: number | null = null;
  let finished = false;
  /** 망치가 내려오기 전에는 바뀌기 전 점수를 보여 준다 */
  let seen = game;
  const sparks: { x: number; y: number; vx: number; vy: number; at: number }[] = [];
  const { heats, gain, tiers } = plan.rules;
  const full = tiers[2] + 6;

  const swinging = () => now - hitAt < SWING_MS;

  function act(what: Strike) {
    if (game.over || (what === 'heat' && !canHeat(game))) return;
    const before = game;
    game = strike(game, what);
    done.push(what);
    if (what === 'heat') {
      seen = game;
      heatAt = now;
      cue('sizzle');
      return;
    }
    hitAt = now;
    if (game.heat !== before.heat) heatAt = now + SWING_MS + 160;
  }

  function land() {
    const beat = game.beat!;
    seen = game;
    cue(beat.crack ? 'crack' : beat.bright ? 'heavy' : 'knock');
    if (beat.crack || calm) return;
    for (let i = 0; i < (beat.bright ? 18 : 8); i++)
      sparks.push({
        x: AT[beat.spot],
        y: IRON_Y - 12,
        vx: Math.cos(i * 2.4) * (40 + ((i * 37) % 90)),
        vy: -60 - ((i * 53) % 120),
        at: now,
      });
  }

  function buttons(): Btn[] {
    if (game.over) return [];
    const list = SPOTS.map((spot): Btn => {
      const way = plan.ways[spot]!;
      const crack = willCrack(game, spot);
      const n = gainAt(game, spot);
      return {
        id: `spot-${spot}`,
        x: 8 + spot * 116,
        y: 486,
        w: 112,
        h: 74,
        label: `${way.emoji} ${way.name}`,
        sub: crack ? say('crackSoon', { n: -n }) : `${way.part} +${n}`,
        tone: crack ? 'warn' : 'plain',
        on: !crack && game.glow[game.struck] === spot,
        press: () => act(spot),
      };
    });
    list.push({
      id: 'heat',
      x: 60,
      y: 572,
      w: 240,
      h: 54,
      label: say('heat'),
      sub: canHeat(game) ? say('heatSub', { n: heats - game.heat - 1 }) : say('heatNo'),
      tone: 'main',
      off: !canHeat(game),
      press: () => act('heat'),
    });
    return list;
  }

  function update(_dt: number, input: Parameters<Scene<ForgeResult>['update']>[1], t: number) {
    const landed = now < hitAt + SWING_MS * 0.6 && t >= hitAt + SWING_MS * 0.6;
    now = t;
    if (landed) land();
    for (let i = sparks.length - 1; i >= 0; i--) if (now - sparks[i]!.at > 600) sparks.splice(i, 1);
    if (game.over && overAt === null && !swinging()) {
      overAt = now + 500;
      cue('great');
    }
    if (overAt !== null) {
      if (
        !finished &&
        now > overAt + 350 &&
        input.events.some((e) => e.type === 'tap' || e.type === 'longpress')
      ) {
        finished = true;
        ctx.finish({ strikes: done });
      }
      return;
    }
    if (swinging()) return;
    pad.read(input, buttons())?.press();
  }

  /** 쇠의 꼴. 두드린 만큼 두꺼워지고, 날이 서고, 길어진다 */
  function iron(g: Ctx) {
    const grow = (spot: Spot) => Math.min(1, seen.points[spot] / tiers[2]);
    const [thick, edge, long] = [grow(0), grow(1), grow(2)];
    const cool = game.over && !swinging() ? 5 : Math.min(seen.hit, 4);
    const left = 58;
    const tip = 268 + long * 58;
    const half = 11 + thick * 11;
    const y = IRON_Y;
    const glowing = cool < 4;
    g.save();
    if (glowing && !calm) {
      g.shadowColor = HOT[cool]!;
      g.shadowBlur = 22 - cool * 4;
    }
    g.fillStyle = HOT[cool]!;
    g.strokeStyle = '#4a2a1c';
    g.lineWidth = 2.5;
    g.lineJoin = 'round';
    g.beginPath();
    const style = plan.weapon.style;
    if (style === 'style.club') {
      g.moveTo(left, y - half * 0.6);
      g.lineTo(tip - 14, y - half * 1.25);
      g.quadraticCurveTo(tip + 8, y, tip - 14, y + half * 1.25);
      g.lineTo(left, y + half * 0.6);
    } else if (style === 'style.bow') {
      g.moveTo(left, y + 16);
      g.quadraticCurveTo((left + tip) / 2, y - 46 - half, tip, y + 16);
      g.quadraticCurveTo((left + tip) / 2, y - 24 + half * 0.5, left, y + 16);
    } else {
      const neck = style === 'style.spear' ? 176 : left;
      if (neck > left) g.rect(left, y - 5, neck - left, 10);
      g.moveTo(neck, y - half * 0.8);
      g.lineTo(tip - 34, y - half);
      g.lineTo(tip, y + half * 0.2);
      g.lineTo(tip - 26, y + half);
      g.lineTo(neck, y + half * 0.8);
    }
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.stroke();
    // 날이 서면 아래쪽이 하얗게 빛난다
    if (edge > 0.05 && style !== 'style.bow') {
      g.strokeStyle = `rgba(255,255,255,${0.25 + edge * 0.7})`;
      g.lineWidth = 1.5 + edge * 3.5;
      g.beginPath();
      g.moveTo(style === 'style.spear' ? 180 : left + 4, y + half * 0.7);
      g.lineTo(tip - 28, y + half * 0.82);
      g.stroke();
    }
    g.restore();
  }

  function shop(g: Ctx) {
    g.fillStyle = '#4a3427';
    g.fillRect(0, 0, 360, 640);
    g.fillStyle = '#5b4232';
    for (let r = 0; r < 9; r++)
      for (let c = -1; c < 7; c++) g.fillRect(c * 62 + (r % 2) * 31 + 2, 36 + r * 30, 58, 26);
    // 화덕
    const fire = calm ? 0 : Math.sin(now / 130) * 5;
    box(g, 236, 118, 112, 112, '#2c1c14', '#1d120c', 14);
    const warm = g.createRadialGradient(292, 196, 6, 292, 196, 74 + fire);
    warm.addColorStop(0, '#ffe08a');
    warm.addColorStop(0.45, '#ff8a30');
    warm.addColorStop(1, 'rgba(120,30,10,0)');
    g.fillStyle = warm;
    g.fillRect(238, 120, 108, 108);
    g.fillStyle = '#7a5a3e';
    g.fillRect(0, 306, 360, 334);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(0, 306, 360, 6);
    // 모루
    g.fillStyle = '#6b4a2e';
    g.beginPath();
    g.roundRect(120, 372, 120, 62, 8);
    g.fill();
    g.fillStyle = '#39404a';
    g.beginPath();
    g.moveTo(30, 326);
    g.lineTo(330, 326);
    g.lineTo(318, 346);
    g.lineTo(236, 354);
    g.lineTo(226, 380);
    g.lineTo(134, 380);
    g.lineTo(124, 354);
    g.lineTo(66, 350);
    g.closePath();
    g.fill();
    g.fillStyle = '#6a7482';
    g.fillRect(34, 324, 292, 5);
  }

  function hammer(g: Ctx) {
    const beat = game.beat;
    const age = now - hitAt;
    if (!beat || age > SWING_MS + 120) return;
    const k = Math.min(1, age / (SWING_MS * 0.6));
    g.save();
    g.translate(AT[beat.spot] + 40, IRON_Y - 34);
    g.rotate((calm ? 0.1 : (1 - k * k) * 1.5) - 0.1);
    g.fillStyle = '#8a5a32';
    g.fillRect(-36, -5, 84, 9);
    box(g, -58, -20, 34, 40, '#59616d', '#2d333b', 6);
    g.restore();
  }

  /** 자리마다의 점수와 단계 눈금 */
  function gauges(g: Ctx) {
    plan.ways.forEach((way, i) => {
      const x = 8 + i * 116;
      const p = seen.points[i]!;
      const tier = tierOf(plan.rules, p);
      box(g, x, 398, 112, 44, 'rgba(255,250,238,0.95)', tier ? '#d0862a' : '#b59a72', 9);
      write(g, `${way.name} ${'★'.repeat(tier)}`, x + 8, 411, 13, '#33261a', 'left', true, 74);
      write(g, String(p), x + 104, 411, 14, '#33261a', 'right');
      g.fillStyle = '#e2d4bb';
      g.fillRect(x + 8, 424, 96, 9);
      g.fillStyle = tier === 3 ? '#d9480f' : '#e8912d';
      g.fillRect(x + 8, 424, 96 * Math.min(1, p / full), 9);
      g.fillStyle = '#5a4632';
      for (const t of tiers) g.fillRect(x + 7 + (96 * t) / full, 421, 2, 15);
    });
  }

  /** 남은 타(식을수록 줄어드는 힘)와, 다음에 빛날 자리 */
  function heatRow(g: Ctx) {
    box(g, 8, 44, 212, 62, 'rgba(255,250,238,0.94)', '#b59a72');
    write(g, say('heatOf', { n: game.heat + 1, all: heats }), 18, 58, 13, '#33261a', 'left');
    gain.forEach((n, i) => {
      const used = i < seen.hit;
      g.globalAlpha = used ? 0.28 : 1;
      box(g, 16 + i * 40, 70, 36, 28, HOT[i]!, i === seen.hit ? '#33261a' : undefined, 7);
      write(g, `+${n}`, 34 + i * 40, 84, 15, i > 2 ? '#fff' : '#33261a');
      g.globalAlpha = 1;
    });
    box(g, 8, 112, 212, 40, 'rgba(255,250,238,0.94)', '#b59a72');
    write(g, say('next'), 18, 132, 13, '#33261a', 'left');
    game.glow.slice(game.struck, game.struck + 3).forEach((spot, i) => {
      const x = 100 + i * 40;
      if (i === 0) box(g, x - 4, 116, 42, 32, '#ffe08a', '#b9791b', 7);
      write(g, plan.ways[spot]!.emoji, x + 17, 133, i ? 15 : 19);
    });
  }

  function render(g: Ctx) {
    shop(g);
    person(g, HERO, 40, 286, 1.7, { look: 0.5, turn: swinging() && !calm ? 0.12 : 0 });
    iron(g);
    if (!game.over && !swinging()) {
      const spot = game.glow[game.struck]!;
      const r = 20 + (calm ? 0 : Math.sin(now / 200) * 3);
      g.strokeStyle = '#fff6c4';
      g.lineWidth = 4;
      g.setLineDash([9, 6]);
      g.beginPath();
      g.arc(AT[spot], IRON_Y, r + 6, 0, 7);
      g.stroke();
      g.setLineDash([]);
      write(g, '×2', AT[spot], IRON_Y - 42, 18, '#fff6c4');
    }
    hammer(g);
    g.fillStyle = '#ffd45e';
    for (const s of sparks) {
      const k = (now - s.at) / 1000;
      g.globalAlpha = Math.max(0, 1 - k / 0.6);
      g.fillRect(s.x + s.vx * k, s.y + s.vy * k + 260 * k * k, 4, 4);
    }
    g.globalAlpha = 1;
    const beat = seen.beat;
    const age = now - hitAt - SWING_MS * 0.6;
    if (beat && age >= 0 && age < 900) {
      const x = AT[beat.spot];
      const y = IRON_Y - 56 - ease(age / 900) * 26;
      g.globalAlpha = Math.min(1, 2 - age / 450);
      const s = beat.crack ? `💥 ${beat.gain || 0}` : `+${beat.gain}`;
      g.strokeStyle = 'rgba(40,20,10,0.8)';
      g.lineWidth = 5;
      g.lineJoin = 'round';
      g.font = `bold ${beat.bright ? 32 : 24}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.strokeText(s, x, y);
      write(g, s, x, y, beat.bright ? 32 : 24, beat.crack ? '#ff9d86' : '#ffe08a');
      g.globalAlpha = 1;
    }
    heatRow(g);
    gauges(g);
    const risky = !game.over && SPOTS.some((s) => willCrack(game, s));
    ribbon(
      g,
      beat?.crack && age < 1500
        ? say('cracked')
        : risky
          ? say('risky', { part: plan.ways[game.last!]!.part })
          : heatAt > 0 && now - heatAt < 1500 && now >= heatAt
            ? say('reheated')
            : say('tip'),
      446,
      beat?.crack && age < 1500 ? 'bad' : 'plain',
    );
    box(g, -4, -8, 368, 44, 'rgba(38,24,14,0.92)');
    write(g, say('title'), 12, 19, 15, '#ffe9b8', 'left', true, 170);
    write(g, plan.weapon.name, 348, 19, 14, '#ffffff', 'right', true, 170);
    if (!game.over) pad.draw(g, buttons());
    if (overAt !== null && now > overAt) paintOver(g, overAt);
  }

  function paintOver(g: Ctx, at: number) {
    const k = calm ? 1 : Math.min(1, (now - at) / 260);
    g.fillStyle = `rgba(30,18,8,${0.5 * k})`;
    g.fillRect(0, 462, 360, 178);
    box(g, 30, 480, 300, 130, '#fff3c4', '#d0862a', 18);
    write(g, say('over'), 180, 510, 21, '#33261a', 'center', true, 280);
    plan.ways.forEach((way, i) => {
      const tier = tierOf(plan.rules, game.points[i]!);
      write(g, way.name, 82 + i * 98, 540, 14, '#33261a');
      write(g, tier ? '★'.repeat(tier) : '–', 82 + i * 98, 560, 16, '#c2620c');
    });
    write(g, say('overTap'), 180, 590, 14, '#6b5a45', 'center', false);
  }

  return {
    update,
    render,
    currentResult: () => ({ strikes: [...done] }),
    inspect: () => ({
      phase: overAt !== null ? 'over' : swinging() ? 'swing' : 'play',
      heat: game.heat,
      hit: game.hit,
      points: game.points,
      glow: game.glow[game.struck] ?? null,
      buttons: buttons().map(({ id, x, y, w, h, off }) => ({ id, x, y, w, h, off: !!off })),
    }),
  };
}

export const forgeMinigame = defineMinigame<ForgePlan, ForgeResult>('gear.forge', createForgeScene);
