/**
 * 펫 겨루기(M9-06). 규칙은 core/petRing, 여기서는 고르게 하고 한 차례에 일어난 일을 차례로 보여 준다.
 * 시간 제한이 없다. 보여 주는 동안 누르면 빨리 넘어간다. 성과는 이겼는지뿐이고 상은 코어가 준다.
 */
import { cue } from '../../audio/cue';
import { BURST_MS, BURST_RISE } from '../../core/duel';
import {
  BEATEN_BY,
  canAct,
  frontOf,
  isBig,
  playRing,
  ringWon,
  startRing,
  teamOf,
  type RingAct,
  type RingBeat,
  type RingGame,
  type RingPet,
  type RingSetup,
} from '../../core/petRing';
import type { Look, PetsConfig } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { drawBurst, drawBurstBack, type BurstShot } from '../duel/petBurst';
import { drawAfter, drawPetShow, SHOW_MS } from '../duel/petShow';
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

export interface RingPlan {
  setup: RingSetup;
  master: { name: string; look: Look; hello: string; cue?: string | undefined };
  attrs: PetsConfig['attrs'];
  /** 지금까지 들은 버릇 */
  tip: string | null;
}
export interface RingResult {
  won: boolean;
}

const SPOT = [
  { x: 112, y: 366, size: 74 },
  { x: 238, y: 214, size: 66 },
] as const;
const ICON = { hit: '💥', gather: '🌀', guard: '🛡️', trick: '✨', swap: '🔄' } as const;
const DO = ['hit', 'gather', 'guard'] as const;
/** 일 하나를 보여 주는 시간 */
const LAST: Record<RingBeat['type'], number> = {
  swap: 480,
  guard: 200,
  gather: 460,
  hit: 620,
  counter: 520,
  trick: SHOW_MS,
  burst: BURST_MS,
  heal: 420,
  drain: 420,
  dizzy: 460,
  down: 640,
};
const FAST = 3;
const SKY = { top: '#cfe4c8', ground: '#c9a873', line: '#8c6a40' };

export function createRingScene(plan: RingPlan, ctx: SceneContext<RingResult>): Scene<RingResult> {
  const say = words(ctx.labels);
  const pad = buttonPad();
  const calm = isCalm();
  let game: RingGame = startRing(plan.setup);
  let now = 0;
  /** 보여 줄 일들과, 지금 것이 시작된 뒤의 시간 */
  let queue: RingBeat[] = [];
  let age = 0;
  let hurry = false;
  let overAt: number | null = null;
  let finished = false;
  let helloUntil = 2600;
  /** 화면에 보이는 것. 일을 보여 줄 때마다 따라간다 */
  const seen = {
    at: [0, 0] as [number, number],
    hp: game.sides.map((s) => s.pets.map((p) => p.hp)) as [number[], number[]],
    energy: [1, 1] as [number, number],
  };
  let floats: { text: string; x: number; y: number; at: number; color: string; size: number }[] =
    [];
  let result: { text: string; tone: 'good' | 'bad' | 'plain' } | null = null;
  const attrOf = (id: string) => plan.attrs.find((a) => a.id === id)!;
  const spot = (side: 0 | 1) => SPOT[side];
  const other = (side: 0 | 1): 0 | 1 => (side ? 0 : 1);
  const pet = (side: 0 | 1): RingPet => teamOf(game, side)[seen.at[side]]!;
  const float = (side: 0 | 1, text: string, color: string, size = 20, up = 0) =>
    floats.push({ text, x: spot(side).x, y: spot(side).y - 62 - up, at: now, color, size });

  function choose(act: RingAct) {
    if (!canAct(game, act)) return;
    const before = game;
    game = playRing(game, act);
    queue = [...game.beats];
    age = 0;
    hurry = false;
    if (queue[0]) begin(queue[0]);
    if (before.pick) return void (result = null);
    const { show, real } = before;
    const lied = show.tell !== null && show.tell !== real.do;
    const beat =
      act.do !== 'swap' && act.do !== 'trick' && real.do !== 'swap' && real.do !== 'trick'
        ? act.do === BEATEN_BY[real.do]
          ? 1
          : BEATEN_BY[act.do] === real.do
            ? -1
            : 0
        : 0;
    const what = `${ICON[real.do]} ${say(`r.${real.do}`)}`;
    result = {
      text: lied ? say('r.lied', { what }) : say(beat > 0 ? 'r.read' : 'r.was', { what }),
      tone: beat > 0 ? 'good' : beat < 0 ? 'bad' : 'plain',
    };
  }

  /** 일 하나가 시작될 때 */
  function begin(b: RingBeat) {
    if (b.type === 'swap') {
      seen.at[b.side] = b.to;
      seen.energy[b.side] = game.sides[b.side].pets[b.to]!.energy;
      cue('dash');
    } else if (b.type === 'gather') {
      seen.energy[b.side] = Math.min(4, seen.energy[b.side] + b.energy);
      float(b.side, `🌀 +${b.energy}`, '#1c6fb5');
      cue('good');
    } else if (b.type === 'guard') cue('block');
    else if (b.type === 'burst') cue('roar');
    else if (b.type === 'trick') cue('magic');
    else if (b.type === 'hit' || b.type === 'counter') cue('swing');
    else if (b.type === 'heal') {
      const { at, hp } = seen;
      hp[b.side][at[b.side]]! += b.amount;
      float(b.side, `+${b.amount}`, '#2b8a3e');
      cue('eat');
    } else if (b.type === 'drain') {
      seen.energy[b.side] = Math.max(0, seen.energy[b.side] - b.amount);
      float(b.side, say('b.drain'), '#5f3dc4', 17);
      cue('no');
    } else if (b.type === 'dizzy') {
      float(b.side, `💫 ${say('b.dizzy')}`, '#5f3dc4', 17);
      cue('zap');
    } else cue('snap');
  }
  /** 때리는 일에서 실제로 닿는 때 */
  const landsAt = (b: RingBeat) =>
    b.type === 'burst' ? BURST_RISE : b.type === 'trick' ? SHOW_MS * 0.33 : 230;
  function land(b: Extract<RingBeat, { damage: number }>) {
    const to = other(b.side);
    seen.hp[to][seen.at[to]] = b.left;
    if (b.type === 'trick' || b.type === 'burst') seen.energy[b.side] = 0;
    if (b.type === 'counter') seen.energy[b.side] = Math.min(4, seen.energy[b.side] + 1);
    if (b.blocked) float(to, `🫧 ${say('b.blocked')}`, '#1c6fb5', 17);
    else {
      float(to, `-${b.damage}`, '#c92a2a', b.type === 'burst' ? 34 : b.type === 'trick' ? 28 : 23);
      if (b.edge)
        float(
          to,
          say(b.edge > 0 ? 'b.strong' : 'b.weak'),
          b.edge > 0 ? '#d9480f' : '#6b6b6b',
          15,
          26,
        );
    }
    cue(b.guarded ? 'block' : b.type === 'hit' || b.type === 'counter' ? 'hit' : 'heavy');
  }

  const settle = () => {
    seen.at = [game.sides[0].at, game.sides[1].at];
    seen.hp = game.sides.map((s) => s.pets.map((p) => p.hp)) as [number[], number[]];
    seen.energy = [frontOf(game, 0).now.energy, frontOf(game, 1).now.energy];
  };

  function buttons(): Btn[] {
    const me = frontOf(game, 0);
    const list: Btn[] = [];
    if (!game.pick) {
      DO.forEach((d, i) =>
        list.push({
          id: d,
          x: 8 + i * 86,
          y: 510,
          w: 82,
          h: 56,
          label: `${ICON[d]} ${say(`do.${d}`)}`,
          sub: say(`sub.${d}`),
          press: () => choose({ do: d }),
        }),
      );
      const big = isBig(game, 0);
      list.push({
        id: 'trick',
        x: 266,
        y: 510,
        w: 86,
        h: 56,
        label: say(big ? 'do.burst' : 'do.trick'),
        sub: big ? me.pet.art.bursts[0]!.name : me.pet.art.trickName,
        off: !canAct(game, { do: 'trick' }),
        tone: 'main',
        on: big,
        press: () => choose({ do: 'trick' }),
      });
    }
    const bench = teamOf(game, 0).flatMap((p, i) => (i === game.sides[0].at ? [] : [{ p, i }]));
    bench.forEach(({ p, i }, k) => {
      const down = game.sides[0].pets[i]!.hp <= 0;
      const w = 344 / bench.length - (bench.length > 1 ? 2 : 0);
      list.push({
        id: `swap${i}`,
        x: 8 + k * (w + 4),
        y: 574,
        w,
        h: 56,
        label: `${p.art.emoji} ${p.name}`,
        sub: down
          ? say('sub.down')
          : `${attrOf(p.attr).emoji} ${attrOf(p.attr).name} · ❤️ ${game.sides[0].pets[i]!.hp}`,
        off: !canAct(game, { do: 'swap', to: i }),
        ...(game.pick && { tone: 'main' as const }),
        press: () => choose({ do: 'swap', to: i }),
      });
    });
    return list;
  }

  function update(dt: number, input: Parameters<Scene<RingResult>['update']>[1], t: number) {
    now = t;
    floats = floats.filter((f) => now - f.at < 1100);
    const tapped = input.events.some((e) => e.type === 'tap');
    if (overAt !== null) {
      if (now > overAt + 500 && tapped && !finished) {
        finished = true;
        ctx.finish({ won: ringWon(game) === true });
      }
      return;
    }
    const b = queue[0];
    if (b) {
      if (tapped) hurry = true;
      const was = age;
      age += dt * (hurry ? FAST : 1);
      if ('damage' in b && was < landsAt(b) && age >= landsAt(b)) land(b);
      if (age < LAST[b.type]) return;
      queue.shift();
      age = 0;
      if (queue[0]) begin(queue[0]);
      else settle();
      return;
    }
    if (ringWon(game) !== null) {
      overAt = now;
      cue(ringWon(game) ? 'won' : 'lost');
      return;
    }
    const pressed = pad.read(input, buttons());
    if (!pressed) return;
    helloUntil = 0;
    cue('tap');
    pressed.press();
  }

  // ── 그림 ────────────────────────────────────────────

  /** 큰 재주를 부리는 중 */
  function shot(): BurstShot | null {
    const b = queue[0];
    if (b?.type !== 'burst') return null;
    const { art } = pet(b.side);
    const big = art.bursts[0]!;
    const gap = (BURST_MS - BURST_RISE - 150) / Math.max(1, big.hits - 1);
    const done =
      age < BURST_RISE ? 0 : Math.min(big.hits, 1 + Math.floor((age - BURST_RISE) / gap));
    return {
      pet: art,
      big,
      age,
      done,
      since: done ? age - BURST_RISE - gap * (done - 1) : 1e9,
      me: spot(b.side),
      foe: spot(other(b.side)),
      calm,
    };
  }

  function drawSide(g: Ctx, side: 0 | 1) {
    const { x, y, size } = spot(side);
    const p = pet(side);
    const b = queue[0];
    let dx = 0;
    let dy = 0;
    let turn = 0;
    let fade = 1;
    const go = side === 0 ? 1 : -1;
    const far = spot(other(side));
    if (b && 'damage' in b && b.type !== 'burst') {
      const at = landsAt(b);
      if (
        b.side === side &&
        !(b.type === 'trick' && p.art.kind !== 'ram' && p.art.kind !== 'bark')
      ) {
        const k = age < at ? ease(age / at) : 1 - ease((age - at) / 260);
        dx = (far.x - x) * 0.62 * k;
        dy = (far.y - y) * 0.62 * k - Math.sin(k * Math.PI) * 26;
      } else if (b.side !== side && age > at && age < at + 260 && !calm)
        dx = Math.sin(age / 16) * (b.guarded ? 2 : 7);
    }
    if (b?.type === 'swap' && b.side === side) dx = -go * 130 * (1 - ease(age / LAST.swap));
    if (b?.type === 'down' && b.side === side) {
      turn = -go * 1.3 * ease(age / 400);
      fade = 1 - Math.max(0, (age - 300) / 340);
    } else if (!b && seen.hp[side][seen.at[side]]! <= 0) fade = 0;
    // 몸짓: 고수의 펫이 다음에 할 것처럼 움직인다
    const tell = side === 1 && !b && ringWon(game) === null ? game.show.tell : undefined;
    let squash = 1;
    let face = go;
    if (tell === 'hit') turn = 0.16 + (calm ? 0 : Math.sin(now / 90) * 0.03);
    else if (tell === 'gather') squash = 1 + (calm ? 0.06 : Math.sin(now / 260) * 0.09);
    else if (tell === 'guard') squash = 0.86;
    else if (tell === null) face = 1;
    g.save();
    g.globalAlpha = Math.max(0, fade);
    g.fillStyle = 'rgba(60,40,20,0.22)';
    g.beginPath();
    g.ellipse(x + dx, y + 20, size * 0.55, size * 0.17, 0, 0, 7);
    g.fill();
    g.translate(x + dx, y + dy);
    g.rotate(turn);
    g.scale(2 - squash, squash);
    drawPet(g, p.art.emoji, 0, 0, now, { ...p.art, size, face, moving: tell === 'hit' });
    g.restore();
    const guards = (b ? game.beats : []).some((e) => e.type === 'guard' && e.side === side);
    if (guards && seen.hp[side][seen.at[side]]! > 0 && b?.type !== 'swap') {
      g.strokeStyle = 'rgba(66,133,190,0.85)';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(x, y - 6, size * 0.75, side ? 1.7 : -1.35, side ? 3.6 : 0.55);
      g.stroke();
    }
  }

  /** 이름·속성·체력·기운 */
  function plate(g: Ctx, side: 0 | 1, x: number, y: number) {
    const p = pet(side);
    const { max } = game.sides[side].pets[seen.at[side]]!;
    const hp = Math.max(0, seen.hp[side][seen.at[side]]!);
    const attr = attrOf(p.attr);
    box(g, x, y, 168, 56, 'rgba(255,251,240,0.95)', attr.color);
    write(g, p.name, x + 8, y + 14, 14, '#33261a', 'left', true, 92);
    write(g, `${attr.emoji} ${attr.name}`, x + 160, y + 14, 13, '#33261a', 'right', true, 62);
    box(g, x + 8, y + 25, 152, 11, '#e2d8c4', undefined, 5);
    const k = hp / max;
    if (k > 0)
      box(
        g,
        x + 8,
        y + 25,
        Math.max(6, 152 * k),
        11,
        k > 0.5 ? '#51a35f' : k > 0.25 ? '#e0a030' : '#d9534a',
        undefined,
        5,
      );
    write(g, `${hp}/${max}`, x + 84, y + 31, 10, '#33261a');
    for (let i = 0; i < plan.setup.rules.burst; i++) {
      g.fillStyle = i < seen.energy[side] ? '#2f86d6' : '#d5cbb8';
      g.beginPath();
      g.arc(x + 15 + i * 15, y + 46, 5, 0, 7);
      g.fill();
    }
    // 남은 펫
    teamOf(game, side).forEach((t, i) => {
      g.globalAlpha = seen.hp[side][i]! > 0 ? 1 : 0.25;
      write(g, t.art.emoji, x + 106 + i * 22, y + 46, i === seen.at[side] ? 17 : 13);
      g.globalAlpha = 1;
    });
  }

  function drawTell(g: Ctx) {
    if (queue.length || ringWon(game) !== null) return;
    const { tell, sign } = game.show;
    if (sign && plan.master.cue) {
      box(g, 262, 146, 88, 27, '#fff3c4', '#d0862a', 13);
      write(g, plan.master.cue, 306, 160, 14, '#7a3d00', 'center', true, 80);
    }
    if (now < helloUntil && game.turn === 0) return ribbon(g, `“${plan.master.hello}”`, 470);
    if (game.pick) return ribbon(g, say('pick'), 470);
    const foe = pet(1).name;
    ribbon(
      g,
      tell === null
        ? `❔ ${say('t.hidden', { foe })}`
        : `${ICON[tell]} ${say(`t.${tell}`, { foe })}`,
      470,
    );
  }

  /** 지난 차례 여섯: 보인 몸짓 ▸ 정말로 한 것 */
  function history(g: Ctx) {
    const list = game.past.slice(-(queue.length ? 7 : 6)).slice(0, 6);
    list.forEach((p, i) => {
      const { tell, sign } = p.show;
      const honest = tell === p.real.do && !sign;
      box(
        g,
        8 + i * 58,
        443,
        55,
        23,
        i === list.length - 1 && !queue.length ? '#fff3c4' : '#e6d6b4',
      );
      const text = honest
        ? ICON[p.real.do]
        : `${sign ? '❗' : ''}${tell ? ICON[tell] : '❔'}▸${ICON[p.real.do]}`;
      write(g, text, 35.5 + i * 58, 455, 12, '#33261a', 'center', true, 52);
    });
  }

  function yard(g: Ctx) {
    g.fillStyle = SKY.top;
    g.fillRect(0, 0, 360, 640);
    // 둥근 모래판과 깃발
    g.fillStyle = '#9cbc86';
    g.fillRect(0, 120, 360, 520);
    g.fillStyle = SKY.line;
    g.beginPath();
    g.ellipse(180, 296, 186, 158, 0, 0, 7);
    g.fill();
    g.fillStyle = SKY.ground;
    g.beginPath();
    g.ellipse(180, 293, 178, 150, 0, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(255,250,235,0.7)';
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(180, 293, 150, 124, 0, 0, 7);
    g.stroke();
    plan.attrs.forEach((a, i) => {
      const x = 24 + i * 104;
      const wave = calm ? 0 : Math.sin(now / 300 + i) * 3;
      g.fillStyle = '#7a5a36';
      g.fillRect(x - 1.5, 60, 3, 62);
      g.fillStyle = a.color;
      g.beginPath();
      g.moveTo(x, 62);
      g.lineTo(x + 24, 68 + wave);
      g.lineTo(x, 80);
      g.fill();
    });
  }

  /** 속성의 맞물림과 셋의 맞물림을 늘 볼 수 있게 */
  function wheel(g: Ctx) {
    const { cycle } = plan.setup.rules;
    const chain = [...cycle, cycle[0]!].map((id) => attrOf(id).emoji).join('›');
    box(g, 186, 340, 166, 40, 'rgba(255,251,240,0.8)');
    write(g, chain, 269, 351, 13, '#33261a', 'center', true, 158);
    write(
      g,
      `${ICON.hit}›${ICON.gather}›${ICON.guard}›${ICON.hit}`,
      269,
      369,
      12,
      '#33261a',
      'center',
      true,
      158,
    );
  }

  function render(g: Ctx) {
    yard(g);
    const cheer = queue[0]?.type === 'down' ? queue[0].side : null;
    person(g, plan.master.look, 316, 196, 1.7, {
      look: -0.6,
      hop: cheer === 0 && !calm ? Math.abs(Math.sin(now / 120)) * 9 : 0,
    });
    person(g, HERO, 40, 398, 1.7, {
      look: 0.6,
      hop: cheer === 1 && !calm ? Math.abs(Math.sin(now / 120)) * 9 : 0,
    });
    const big = shot();
    wheel(g);
    if (big) drawBurstBack(g, big);
    drawSide(g, 1);
    drawSide(g, 0);
    if (big) drawBurst(g, big);
    const b = queue[0];
    if (b?.type === 'trick') {
      const { art } = pet(b.side);
      const [me, foe] = [spot(b.side), spot(other(b.side))];
      drawPetShow(g, art, age, { me, foe, from: me });
      drawAfter(g, art, age - landsAt(b), foe);
      // 흔한 펫의 재주도 무엇을 했는지 보이게
      write(g, art.trickName, me.x, me.y - 74, 17, '#5f3dc4', 'center', true, 150);
    }
    plate(g, 1, 8, 39);
    plate(g, 0, 184, 384);
    for (const f of floats) {
      const k = (now - f.at) / 1100;
      g.globalAlpha = Math.min(1, 2.2 - k * 2.2);
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineJoin = 'round';
      g.font = `bold ${f.size}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.strokeText(f.text, f.x, f.y - k * 26);
      write(g, f.text, f.x, f.y - k * 26, f.size, f.color);
      g.globalAlpha = 1;
    }
    history(g);
    drawTell(g);
    if (queue.length && result) ribbon(g, result.text, 470, result.tone);
    if (plan.tip && game.past.length === 0 && now >= helloUntil && !queue.length) {
      const cut =
        plan.tip.length > 26 ? plan.tip.indexOf(' ', Math.floor(plan.tip.length / 2) - 2) : -1;
      const lines = cut < 0 ? [plan.tip] : [plan.tip.slice(0, cut), plan.tip.slice(cut + 1)];
      box(g, 8, 280, 344, 14 + lines.length * 18, 'rgba(38,26,48,0.88)');
      lines.forEach((l, i) =>
        write(g, `${i ? '' : '💡 '}${l}`, 180, 296 + i * 18, 13, '#ffe9b8', 'center', true, 332),
      );
    }
    box(g, -4, -8, 368, 44, 'rgba(58,36,18,0.88)');
    write(g, say('title'), 12, 19, 15, '#ffe9b8', 'left', true, 170);
    write(g, say('versus', { name: plan.master.name }), 348, 19, 14, '#ffffff', 'right', true, 170);
    if (queue.length || overAt !== null) {
      g.fillStyle = 'rgba(60,45,30,0.12)';
      g.fillRect(0, 506, 360, 134);
      if (queue.length) write(g, say('hurry'), 180, 572, 14, '#4a3a28', 'center', false);
    } else pad.draw(g, buttons());
    if (overAt !== null) paintOver(g, overAt);
  }

  function paintOver(g: Ctx, at: number) {
    const won = ringWon(game) === true;
    const k = calm ? 1 : Math.min(1, (now - at) / 260);
    g.fillStyle = `rgba(30,18,8,${0.55 * k})`;
    g.fillRect(0, 0, 360, 640);
    box(g, 30, 220, 300, 184, won ? '#fff3c4' : '#f2ece0', won ? '#d0862a' : '#8a7a62', 18);
    teamOf(game, 0).forEach((p, i) =>
      drawPet(g, p.art.emoji, 108 + i * 72, 276, now, {
        ...p.art,
        size: 40,
        face: 1,
        moving: won && !calm,
      }),
    );
    write(g, say(won ? 'over.won' : 'over.lost'), 180, 330, 23, '#33261a', 'center', true, 280);
    write(g, say('over.tap'), 180, 374, 15, '#6b5a45', 'center', false);
  }

  return {
    update,
    render,
    currentResult: () => ({ won: ringWon(game) === true }),
    inspect: () => ({
      phase: overAt !== null ? 'over' : queue.length ? 'show' : game.pick ? 'pick' : 'play',
      turn: game.turn,
      real: game.real.do,
      show: game.show,
      sides: game.sides,
      buttons: buttons().map(({ id, x, y, w, h, off }) => ({ id, x, y, w, h, off: !!off })),
    }),
  };
}

export const ringMinigame = defineMinigame<RingPlan, RingResult>('pet.ring', createRingScene);
