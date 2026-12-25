/**
 * 바닷속 용궁(M9-60b, IDEAS 37가): 거북을 타고 산호 마을을 떠다닌다. 스틱·방향키로 헤엄치거나 누른 곳으로 간다.
 * 부탁은 셋 가운데 하나다: 빛나는 고리 차례로 지나기, 입을 벌린 조개에서 진주 꺼내기, 잃어버린 물건 찾기.
 * 시간 제한도 실패도 없다. 부탁을 들어주면 `report`로 알리고, 규칙이 받아들이면 그 자리에서 마을이 밝아진다.
 */
import { cue } from '../../audio/cue';
import { palaceStage } from '../../core/palace';
import { createRng } from '../../core/rng';
import { PALACE, type PalaceFolk, type PalacePlay } from '../../data/palace';
import { isCalm } from '../../gfx/comfort';
import { spark } from '../../gfx/glow';
import { Stick, STICK_R } from '../../gfx/stick';
import { FOLK, HINTS, KING, palaceText as t } from '../../ui/palaceText';
import { defineMinigame } from '../engine/host';
import type { PadFrame, Scene, SceneContext, StageView } from '../engine/types';
import { box, write, type Ctx } from '../fair/frame';
import {
  clamp,
  drawBubbles,
  drawClam,
  drawCorals,
  drawFish,
  drawFolk,
  drawHouse,
  drawJoys,
  drawKing,
  drawMark,
  drawPalace,
  drawRider,
  drawRing,
  drawSand,
  drawSpot,
  drawWater,
  ground,
  H,
  W,
  type Rider,
} from './art';

export interface PalacePlan {
  seed: string;
  day: number;
  lit: number;
  /** 다 밝히는 데 드는 부탁의 수 */
  all: number;
  /** 주민마다 들어준 수 */
  helped: Record<string, number>;
  /** 오늘 부탁이 있는 주민 */
  asking: string[];
  /** 오늘 부탁은 벌써 들어주었다. 놀이만 한다 */
  done: boolean;
  touch: boolean;
}
/** lit: 이번에 밝힌 만큼 */
export interface PalaceResult {
  lit: number;
}

interface Point {
  x: number;
  y: number;
}
interface Quest {
  folk: PalaceFolk;
  play: PalacePlay;
  /** 다 했으니 돌아가 알린다 */
  back: boolean;
  /** 다 한 때. 바로 곁이어도 숨 한 번은 돌리고 알린다 */
  since: number;
  /** 지난 고리나 꺼낸 진주 */
  n: number;
  rings: Point[];
  /** 진주가 든 조개. 꺼내면 빈다 */
  clams: { x: number; y: number; pearl: boolean; shift: number }[];
  /** 찾는 물건과 있는 자리, 벌써 뒤진 자리 */
  what: string;
  spot: string;
  dug: string[];
}
type Target =
  | { kind: 'folk'; folk: PalaceFolk; x: number; y: number }
  | { kind: 'king'; x: number; y: number }
  | { kind: 'clam'; i: number; x: number; y: number }
  | { kind: 'spot'; id: string; x: number; y: number };

const SPEED = 0.27;
const DRAG = 14;
const TALK_MS = 7000;
const NOTE_MS = 2600;
/** 고맙다는 말. 끝난 뒤에 밝아졌다는 판이 뜬다 */
const THANKS_MS = 3400;
const REACH = 96;
/** 조개가 숨 쉬는 한 바퀴와 그 가운데 벌리고 있는 동안. 넉넉해서 보고 누르면 된다 */
const BREATH = 4200;
const GAPE = [1500, 3700] as const;
const FEAST_MS = 21_000;
const FOLK_Y = -20;

export function createPalaceScene(
  plan: PalacePlan,
  ctx: SceneContext<PalaceResult>,
): Scene<PalaceResult> {
  const rng = createRng(plan.seed, 'palace');
  const helped = { ...plan.helped };
  let lit = plan.lit;
  let gained = 0;
  let done = plan.done;
  /** 지금 보이는 단계. 오르면 천천히 따라간다 */
  let seen = palaceStage(lit);
  let now = 0;
  let quest: Quest | null = null;
  const me: Rider = { x: 150, y: 560, vx: 0, vy: 0, face: 1 };
  let goal: Point | null = null;
  /** 눌러 둔 것: 닿으면 바로 한다 */
  let want: Target | null = null;
  let talk: { who: string; x: number; y: number; say: string; until: number } | null = null;
  let note = { say: '', until: 0 };
  let banner: { big: string; small: string; from: number } | null = null;
  let feastAt: number | null = null;
  let feastAgain = false;
  let kingTold = -1;
  let sparks: { x: number; y: number; from: number; color: string }[] = [];
  const stick = new Stick();
  let stickId: number | null = null;
  const actIds = new Set<number>();
  let downs = new Map<number, Point>();
  let held = { x: 0, y: 0 };
  let view: StageView = { width: 360, height: 640 };
  let home = { x: 74, y: 562 };
  let cam = { x: 0, y: 0, w: 360, h: 640 };

  const yard = (i: number) => PALACE.king + [-300, -215, -130, 130, 215, 300][i]!;
  const feasting = () => feastAt !== null && now >= feastAt && now < feastAt + FEAST_MS;
  const folkAt = (f: PalaceFolk, i: number): Point => {
    const x = feasting() ? yard(i) * 0.92 + PALACE.king * 0.08 : f.x;
    return { x, y: ground(x) + FOLK_Y };
  };
  const kingAt = () => ({ x: PALACE.king, y: ground(PALACE.king) - 36 });
  const say = (who: string, at: Point, line: string, ms = TALK_MS) => {
    talk = { who, x: at.x, y: at.y, say: line, until: now + ms };
  };
  const tell = (line: string) => {
    note = { say: line, until: now + NOTE_MS };
  };
  const burst = (x: number, y: number, n = 12) => {
    for (let i = 0; i < n; i++)
      sparks.push({
        x: x + (rng.next() - 0.5) * 90,
        y: y + (rng.next() - 0.5) * 70,
        from: now + i * 45,
        color: ['#fff3a8', '#ffb8d8', '#b8fff0'][i % 3]!,
      });
  };
  const pickBy = <T>(list: readonly T[], n: number): T => list[n % list.length]!;
  /** 어두울 때 / 밝아질 때 / 다 밝은 뒤 */
  const mood = () => (lit >= plan.all ? 2 : palaceStage(lit) >= 2 ? 1 : 0);

  const gapeOf = (c: Quest['clams'][number]): number => {
    const p = (now + c.shift) % BREATH;
    if (p < GAPE[0] || p > GAPE[1]) return 0;
    return clamp(Math.min(p - GAPE[0], GAPE[1] - p) / 260);
  };
  const soonOf = (c: Quest['clams'][number]) => {
    const p = (now + c.shift) % BREATH;
    return p > GAPE[0] - 900 && p < GAPE[0];
  };

  function begin(f: PalaceFolk, at: Point): void {
    const n = helped[f.id] ?? 0;
    const words = FOLK[f.id]!;
    const spot = pickBy(PALACE.spots, Math.floor(rng.next() * PALACE.spots.length));
    quest = {
      folk: f,
      play: f.play,
      back: false,
      since: 0,
      n: 0,
      rings: f.play === 'ring' ? pickBy(PALACE.courses, plan.day).map(([x, y]) => ({ x, y })) : [],
      clams:
        f.play === 'clam'
          ? PALACE.clams.map(([x, y], i) => ({ x, y, pearl: true, shift: i * 1130 }))
          : [],
      what: words.lost ? pickBy(words.lost, n) : '',
      spot: spot.id,
      dug: [],
    };
    const ask = pickBy(words.asks, n);
    say(words.name, at, f.play === 'find' ? `${ask} ${HINTS[spot.id]!}.` : ask, TALK_MS + 2500);
    cue('good');
  }

  const finishPlay = (q: Quest) => {
    q.back = true;
    q.since = now;
  };

  function complete(at: Point): void {
    const { folk } = quest!;
    quest = null;
    const n = helped[folk.id] ?? 0;
    const words = FOLK[folk.id]!;
    say(words.name, at, pickBy(words.thanks, n), THANKS_MS);
    burst(at.x, at.y - 20, 18);
    cue('great');
    if (done) return;
    const reply = ctx.report?.({ type: 'palace/help', folk: folk.id });
    if (reply && !reply.ok) return;
    done = true;
    helped[folk.id] = n + 1;
    const before = palaceStage(lit);
    const was = lit;
    lit = Math.min(plan.all, lit + 1);
    gained += lit - was;
    const stage = palaceStage(lit);
    if (lit === was) return;
    banner =
      stage > before
        ? { big: t.stage(stage), small: t.stages[stage - 1]!, from: now + THANKS_MS }
        : { big: t.brighter, small: t.lit(lit, plan.all), from: now + THANKS_MS };
    if (lit >= plan.all) startFeast(THANKS_MS + 4300, false);
  }

  function startFeast(wait: number, again: boolean): void {
    feastAt = now + wait;
    feastAgain = again;
    kingTold = -1;
  }

  function act(o: Target): void {
    want = null;
    goal = null;
    if (o.kind === 'king') {
      cue('tap');
      if (lit >= plan.all) {
        if (feastAt === null || now > feastAt + FEAST_MS) startFeast(600, true);
      } else say(KING.name, o, KING.chat[mood()]!);
      return;
    }
    if (o.kind === 'folk') {
      cue('tap');
      if (quest?.folk === o.folk) {
        if (quest.back) complete(o);
        else {
          const n = helped[o.folk.id] ?? 0;
          say(
            FOLK[o.folk.id]!.name,
            o,
            quest.play === 'find' ? `${HINTS[quest.spot]!}.` : pickBy(FOLK[o.folk.id]!.asks, n),
          );
        }
      } else if (!quest && plan.asking.includes(o.folk.id) && !feasting()) begin(o.folk, o);
      else say(FOLK[o.folk.id]!.name, o, FOLK[o.folk.id]!.chat[mood()]!);
      return;
    }
    if (!quest) return;
    if (o.kind === 'clam') {
      const c = quest.clams[o.i]!;
      if (!c.pearl) return tell(t.empty);
      if (gapeOf(c) < 0.5) {
        cue('no');
        return tell(pickBy(t.snap, Math.floor(now / 1000)));
      }
      c.pearl = false;
      quest.n += 1;
      cue('item');
      burst(c.x, c.y);
      tell(t.got);
      if (quest.n >= PALACE.pearls) finishPlay(quest);
      return;
    }
    cue('dig');
    if (o.id !== quest.spot) {
      quest.dug.push(o.id);
      return tell(pickBy(t.wrong, quest.dug.length - 1));
    }
    finishPlay(quest);
    cue('item');
    burst(o.x, o.y);
    tell(t.found(quest.what));
  }

  /** 할 수 있는 것 모두. 부탁하는 동안에는 그 놀이의 것이 먼저다 */
  function targets(): Target[] {
    const list: Target[] = [];
    if (quest && !quest.back) {
      if (quest.play === 'clam')
        quest.clams.forEach((c, i) => list.push({ kind: 'clam', i, x: c.x, y: c.y }));
      if (quest.play === 'find')
        for (const s of PALACE.spots)
          if (!quest.dug.includes(s.id))
            list.push({ kind: 'spot', id: s.id, x: s.x, y: ground(s.x) - 30 });
    }
    PALACE.folk.forEach((folk, i) => list.push({ kind: 'folk', folk, ...folkAt(folk, i) }));
    list.push({ kind: 'king', ...kingAt() });
    return list;
  }
  const far = (o: Point) => Math.hypot(o.x - me.x, o.y - me.y);
  const nearest = (): Target | null => {
    const list = targets().filter((o) => far(o) < REACH);
    return list.sort((a, b) => far(a) - far(b))[0] ?? null;
  };

  const actBtn = () => ({ x: view.width - 62, y: view.height - 78, r: 42 });

  function tap(sx: number, sy: number): void {
    const p = { x: sx + cam.x, y: sy + cam.y };
    const hit = targets()
      .filter((o) => Math.abs(o.x - p.x) < 46 && p.y > o.y - 62 && p.y < o.y + 52)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (hit && far(hit) < REACH) return act(hit);
    want = hit ?? null;
    // 주민 바로 위가 아니라 곁에 선다
    goal = hit ? { x: hit.x - Math.sign(hit.x - me.x || 1) * 58, y: hit.y - 26 } : p;
  }

  function read(pad: PadFrame | undefined): void {
    if (!pad) return;
    const btn = actBtn();
    for (const p of pad.pressed) {
      if (nearest() && Math.hypot(p.x - btn.x, p.y - btn.y) < btn.r + 6) {
        actIds.add(p.id);
        act(nearest()!);
      } else if (
        plan.touch &&
        stickId === null &&
        Math.hypot(p.x - home.x, p.y - home.y) < STICK_R + 8
      ) {
        stickId = p.id;
        stick.press(p.x, p.y, home);
      } else downs.set(p.id, { x: p.x, y: p.y });
    }
    const alive = new Set(pad.pointers.map((p) => p.id));
    for (const p of pad.pointers) {
      if (p.id === stickId) stick.move(p.x, p.y);
      else if (
        stickId === null &&
        downs.has(p.id) &&
        Math.hypot(p.x - p.startX, p.y - p.startY) > DRAG
      ) {
        downs.delete(p.id);
        stickId = p.id;
        stick.press(p.startX, p.startY);
        stick.move(p.x, p.y);
      }
    }
    if (stickId !== null && !alive.has(stickId)) {
      stickId = null;
      stick.release();
    }
    const rest = new Map<number, Point>();
    for (const [id, p] of downs)
      if (alive.has(id)) rest.set(id, p);
      else tap(p.x, p.y);
    downs = rest;
    for (const id of actIds) if (!alive.has(id)) actIds.delete(id);
    if (pad.keyPressed.includes('attack')) {
      const o = nearest();
      if (o) act(o);
    }
    const k = pad.keys;
    const x = Number(k.has('right')) - Number(k.has('left'));
    const y = Number(k.has('down')) - Number(k.has('up'));
    const n = Math.hypot(x, y) || 1;
    held = x || y ? { x: x / n, y: y / n } : stick.vector();
  }

  function swim(dt: number): void {
    let to = held;
    if (held.x || held.y) {
      goal = null;
      want = null;
    } else if (goal) {
      const d = far(goal);
      if (d < 10) goal = null;
      else {
        const v = Math.min(1, d / 60);
        to = { x: ((goal.x - me.x) / d) * v, y: ((goal.y - me.y) / d) * v };
      }
    }
    // 물속이라 조금 미끄러진다
    const ease = 1 - Math.exp(-dt / 130);
    me.vx += (to.x * SPEED - me.vx) * ease;
    me.vy += (to.y * SPEED - me.vy) * ease;
    me.x = clamp(me.x + me.vx * dt, 60, W - 60);
    me.y = clamp(me.y + me.vy * dt, 110, ground(me.x) - 44);
    if (Math.abs(to.x) > 0.2) me.face = Math.sign(to.x);
  }

  function runQuest(): void {
    if (!quest) return;
    if (quest.play === 'ring' && !quest.back) {
      const r = quest.rings[quest.n]!;
      if (Math.abs(r.x - me.x) < 40 && Math.abs(r.y - me.y) < 62) {
        quest.n += 1;
        cue(quest.n % 2 ? 'bubble' : 'bell');
        burst(r.x, r.y, 8);
        // 고리를 지나면 물살을 탄다
        const v = Math.hypot(me.vx, me.vy) || 1;
        me.vx += (me.vx / v) * 0.2;
        me.vy += (me.vy / v) * 0.2;
        if (quest.n >= quest.rings.length) finishPlay(quest);
      }
    }
    if (quest.back && now - quest.since > 900) {
      const i = PALACE.folk.indexOf(quest.folk);
      const at = folkAt(quest.folk, i);
      if (far(at) < REACH) complete(at);
    }
  }

  function runFeast(): void {
    if (feastAt === null || now < feastAt) return;
    const lines = feastAgain ? KING.again : KING.feast;
    const i = Math.min(lines.length - 1, Math.floor((now - feastAt - 700) / (FEAST_MS / 4.2)));
    if (kingTold === -1) {
      // 모두 용궁 앞마당에 모인다
      quest = null;
      kingTold = 0;
      me.x = PALACE.king - 170;
      me.y = ground(PALACE.king) - 190;
      me.vx = me.vy = 0;
      me.face = 1;
      goal = want = null;
      banner = { big: `🎉 ${t.feast}`, small: t.stages[4]!, from: now };
      say(KING.name, kingAt(), lines[0]!, 5200);
      cue('won');
    } else if (feasting() && i > kingTold) {
      kingTold = i;
      say(KING.name, kingAt(), lines[i]!, 5200);
      cue(i % 2 ? 'bell' : 'good');
    }
  }

  const follow = () => {
    const { width: w, height: h } = view;
    // 아래쪽 단추에 주민이 가리지 않게 바닥 밑을 조금 비운다
    const low = plan.touch ? 130 : 50;
    cam = {
      w,
      h,
      x: w >= W ? (W - w) / 2 : clamp(me.x - w / 2, 0, W - w),
      y: clamp(me.y - h * 0.5, 0, Math.max(0, H - h + low)),
    };
  };

  return {
    update(dt, input, at) {
      now = at;
      read(input.pad);
      swim(dt);
      if (want) {
        const o = targets().find(
          (x) => x.kind === want!.kind && Math.hypot(x.x - want!.x, x.y - want!.y) < 5,
        );
        if (!o) want = null;
        else if (far(o) < REACH - 14) act(o);
      }
      runQuest();
      runFeast();
      const stage = palaceStage(lit);
      if (seen < stage) seen = Math.min(stage, seen + dt / 2600);
      sparks = sparks.filter((p) => now - p.from < 900);
      if (feasting() && !isCalm() && rng.next() < dt / 90) {
        const x = PALACE.king + (rng.next() - 0.5) * 700;
        sparks.push({
          x,
          y: 480 + rng.next() * 300,
          from: now,
          color: pickBy(['#fff3a8', '#ffb8d8', '#b8fff0', '#ffd08a'], Math.floor(x)),
        });
      }
    },
    render(g, stage) {
      view = stage;
      home = { x: 74, y: stage.height - 78 };
      follow();
      const calm = isCalm();
      const w0 = calm ? 0 : now;
      drawWater(g, cam, seen, w0);
      g.save();
      g.translate(-cam.x, -cam.y);
      const inside = (x: number, r: number) => x > cam.x - r && x < cam.x + cam.w + r;
      drawFish(g, cam, seen, w0, me);
      if (inside(PALACE.king, 330)) drawPalace(g, seen, w0);
      drawCorals(g, cam, seen, w0, false);
      drawSand(g, cam, seen);
      drawJoys(g, cam, seen, w0);
      for (const f of PALACE.folk) if (inside(f.x, 90)) drawHouse(g, f.id, f.x, seen, w0);
      for (const s of PALACE.spots) if (inside(s.x, 100)) drawSpot(g, s.id, s.x, seen, w0);
      const party = feasting();
      PALACE.folk.forEach((f, i) => {
        const p = folkAt(f, i);
        if (!inside(p.x, 60)) return;
        const hop = party && !calm ? Math.abs(Math.sin(now / 260 + i * 0.8)) * 26 : 0;
        drawFolk(g, f.id, p.x, p.y, Math.sign(me.x - p.x), w0, hop);
        if (!quest && plan.asking.includes(f.id) && !party)
          drawMark(g, p.x + 34, p.y - 58, done ? '♪' : '!', w0);
        else if (quest?.folk === f && quest.back) drawMark(g, p.x + 34, p.y - 58, '♥', w0);
      });
      const k = kingAt();
      if (inside(k.x, 60))
        drawKing(
          g,
          k.x,
          k.y,
          Math.sign(me.x - k.x) * 0.6,
          w0,
          party && !calm ? Math.abs(Math.sin(now / 300)) * 14 : 0,
        );
      drawCorals(g, cam, seen, w0, true);
      const rings = quest?.play === 'ring' ? quest.rings : [];
      const from = quest?.n ?? 0;
      rings.forEach((r, i) => i >= from && drawRing(g, r.x, r.y, false, i === from, now));
      drawRider(g, me, now, w0);
      // 조개는 거북보다 앞에: 입을 벌렸는지 가려지면 안 된다
      if (quest?.play === 'clam')
        for (const c of quest.clams) drawClam(g, c.x, c.y, gapeOf(c), c.pearl, soonOf(c), now);
      rings.forEach((r, i) => i >= from && drawRing(g, r.x, r.y, true, i === from, now));
      if (quest?.play === 'find' && !quest.back) sniff(g);
      if (!calm) drawBubbles(g, cam, now);
      for (const p of sparks) {
        const a = (now - p.from) / 900;
        if (a >= 0) spark(g, p.x, p.y - a * 50, 9 * (1 - a) + 2, p.color);
      }
      const near = nearest();
      if (near && !talk) aim(g, near);
      if (talk && now < talk.until && far(talk) < 330) bubble(g, talk);
      else talk = null;
      g.restore();
      arrow(g);
      hud(g);
      if (plan.touch || stick.active) stick.draw(g, home);
      if (near) button(g, near);
    },
    currentResult: () => ({ lit: gained }),
    inspect: () => ({
      x: me.x,
      y: me.y,
      lit,
      asking: PALACE.folk.filter((f) => plan.asking.includes(f.id)),
      stage: palaceStage(lit),
      done,
      feast: feasting(),
      talk: talk?.say ?? null,
      quest: quest && {
        folk: quest.folk.id,
        play: quest.play,
        n: quest.n,
        back: quest.back,
        spot: quest.spot,
        next: quest.rings[quest.n] ?? null,
        open: quest.clams.map((c) => c.pearl && gapeOf(c) > 0.9),
      },
      cam,
    }),
  };

  /** 닿아 있는 것에 테두리 */
  function aim(g: Ctx, o: Target): void {
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 2.5;
    g.setLineDash([8, 7]);
    g.beginPath();
    g.ellipse(o.x, o.y - 4, 48, 46, 0, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  }

  /** 거북이 냄새를 맡는다: 가까울수록 벌름거린다 */
  function sniff(g: Ctx): void {
    const s = PALACE.spots.find((x) => x.id === quest!.spot)!;
    const d = Math.abs(s.x - me.x);
    const heat = d < 170 ? 2 : d < 480 ? 1 : 0;
    const x = clamp(me.x, cam.x + 90, cam.x + cam.w - 90);
    box(
      g,
      x - 84,
      me.y - 108,
      168,
      26,
      heat === 2 ? '#ffe08a' : 'rgba(255,253,245,0.9)',
      '#b98a5a',
      13,
    );
    write(g, t.warm[heat]!, x, me.y - 94.5, 13, '#4a3216');
  }

  function button(g: Ctx, o: Target): void {
    const { x, y, r } = actBtn();
    g.fillStyle = 'rgba(20,40,60,0.3)';
    g.beginPath();
    g.arc(x, y + 3, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffcf4a';
    g.strokeStyle = '#a8741c';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    write(
      g,
      o.kind === 'clam' ? t.open : o.kind === 'spot' ? t.dig : t.talk,
      x,
      y + 1,
      17,
      '#4a2c08',
    );
  }

  /** 갈 곳이 화면 밖이면 가장자리에 화살표 */
  function arrow(g: Ctx): void {
    if (feasting()) return;
    let to: Point | null = null;
    if (quest) {
      if (quest.back) to = folkAt(quest.folk, PALACE.folk.indexOf(quest.folk));
      else if (quest.play === 'ring') to = quest.rings[quest.n]!;
      else if (quest.play === 'clam')
        to = quest.clams.filter((c) => c.pearl).sort((a, b) => far(a) - far(b))[0] ?? null;
    } else if (!done)
      to =
        PALACE.folk
          .filter((f) => plan.asking.includes(f.id))
          .map((f) => folkAt(f, 0))
          .sort((a, b) => far(a) - far(b))[0] ?? null;
    if (!to) return;
    const { width: w, height: h } = view;
    const [sx, sy] = [to.x - cam.x, to.y - cam.y];
    if (sx > 20 && sx < w - 20 && sy > 90 && sy < h - 10) return;
    const [mx, my] = [me.x - cam.x, me.y - cam.y];
    const a = Math.atan2(sy - my, sx - mx);
    const x = clamp(mx + Math.cos(a) * 1000, 30, w - 30);
    const y = clamp(
      my + Math.sin(a) * 1000 * (Math.abs(x - mx) / Math.max(1, Math.abs(Math.cos(a) * 1000))),
      120,
      h - 150,
    );
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = '#ffcf3a';
    g.strokeStyle = '#7a4a12';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(18, 0);
    g.lineTo(-10, -15);
    g.lineTo(-3, 0);
    g.lineTo(-10, 15);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  function wrap(g: Ctx, s: string, max: number): string[] {
    const rows: string[] = [];
    for (const word of s.split(' ')) {
      const last = rows.at(-1);
      if (last !== undefined && g.measureText(`${last} ${word}`).width <= max)
        rows[rows.length - 1] = `${last} ${word}`;
      else rows.push(word);
    }
    return rows;
  }

  function bubble(g: Ctx, b: NonNullable<typeof talk>): void {
    const max = Math.min(270, cam.w - 32);
    g.font = 'bold 15px system-ui, sans-serif';
    const rows = wrap(g, b.say, max - 24);
    const bw = Math.max(120, ...rows.map((r) => g.measureText(r).width)) + 24;
    const bh = rows.length * 20 + 32;
    const x = clamp(b.x - bw / 2, cam.x + 8, cam.x + cam.w - bw - 8);
    // 말하는 이와 거북을 둘 다 가리지 않게, 곁이면 거북 머리 위로
    const top = Math.abs(b.x - me.x) < bw / 2 + 60 ? Math.min(b.y - 74, me.y - 72) : b.y - 74;
    const y = clamp(top - bh, cam.y + 92, cam.y + cam.h - 170 - bh);
    box(g, x, y, bw, bh, 'rgba(255,253,245,0.97)', '#b98a5a', 12);
    const tip = clamp(b.x, x + 16, x + bw - 16);
    g.fillStyle = '#fffdf5';
    g.beginPath();
    g.moveTo(tip - 8, y + bh - 1);
    g.lineTo(tip + 8, y + bh - 1);
    g.lineTo(tip, y + bh + 10);
    g.fill();
    write(g, b.who, x + 12, y + 15, 13, '#a3562a', 'left');
    rows.forEach((r, i) => write(g, r, x + 12, y + 36 + i * 20, 15, '#33261a', 'left'));
  }

  function goalLine(): string {
    if (feasting()) return `🎉 ${t.feast}`;
    if (!quest) return done ? t.rest : t.look;
    if (quest.back) return t.back(FOLK[quest.folk.id]!.name);
    if (quest.play === 'ring') return t.ring(quest.n, quest.rings.length);
    if (quest.play === 'clam') return t.clam(quest.n, PALACE.pearls);
    return `${t.find} ${quest.what}`;
  }

  function hud(g: Ctx): void {
    const w = view.width;
    const cw = Math.min(360, w - 16);
    const x = (w - cw) / 2;
    box(g, x, 8, cw, 54, 'rgba(255,250,238,0.94)', '#b98a5a', 14);
    // 단계만큼 진주가 켜진다
    const stage = palaceStage(lit);
    for (let i = 0; i < 5; i++) {
      const px = x + 22 + i * 21;
      g.fillStyle = i < stage ? '#ffd04a' : '#cfc6b4';
      g.strokeStyle = i < stage ? '#a8741c' : '#9a917f';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(px, 23, 7.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    write(g, t.lit(lit, plan.all), x + cw - 12, 23.5, 13, '#6b5a45', 'right');
    write(g, goalLine(), w / 2, 46, 14, '#33261a', 'center', true, cw - 20);
    if (now < note.until) {
      g.font = 'bold 15px system-ui, sans-serif';
      const nw = Math.min(w - 16, g.measureText(note.say).width + 28);
      box(g, (w - nw) / 2, 70, nw, 32, 'rgba(40,60,90,0.92)', '#ffffff', 16);
      write(g, note.say, w / 2, 86.5, 15, '#ffffff', 'center', true, nw - 16);
    }
    if (banner && now >= banner.from) {
      const p = (now - banner.from) / 4200;
      if (p >= 1) banner = null;
      else {
        g.globalAlpha = clamp(Math.min(p * 8, (1 - p) * 5));
        const y = view.height * 0.2;
        box(g, x, y, cw, 76, 'rgba(255,240,190,0.97)', '#d79a28', 18);
        write(g, banner.big, w / 2, y + 27, 22, '#7a3d10', 'center', true, cw - 24);
        write(g, banner.small, w / 2, y + 54, 15, '#5a4020', 'center', true, cw - 24);
        g.globalAlpha = 1;
      }
    }
  }
}

export const palaceMinigame = defineMinigame<PalacePlan, PalaceResult>(
  'palace',
  createPalaceScene,
  { pad: true },
);
