/** 곶감 서리 ①: 담 위의 돌쇠와 목말(M9-91). 규칙은 ride */
import { cue } from '../../../audio/cue';
import { drawFigure, HERO, shadow, type Ctx } from '../../../gfx/figure';
import { BUILD, drawPup } from '../../../gfx/pupArt';
import { disc as knob, textAt } from '../../duel/draw';
import type { InputFrame, StageView } from '../../engine/types';
import type { Kit, Part } from '../../first/kit';
import { createVoice, drawPicks, readPick } from './hands';
import {
  DOL,
  drawFruit,
  drawGuard,
  drawLantern,
  drawNecklace,
  drawPair,
  drawShaggy,
  drawSock,
  drawString,
} from './people';
import {
  drawFence,
  drawGround,
  drawHouse,
  drawPine,
  drawSky,
  LINE,
  WINDOW,
  WORLD_W,
} from './place';
import {
  atString,
  lure,
  posing,
  reaches,
  RIDE,
  spotOf,
  startRide,
  stepRide,
  type Eye,
  type RideEvent,
} from './ride';

/** 땅을 붙박아 두고 이만큼 키워 그린다 */
const ZOOM = 1.22;
const SEEN_W = 360 / ZOOM;
/** 줄이 매달린 곳은 발보다 이만큼 오른쪽(기운 손이 닿는 자리) */
const HANG = 31;
const STRING_TOP = LINE.eave;
const LEFT = { x: 50, y: 584, r: 40 } as const;
const RIGHT = { x: 310, y: 584, r: 40 } as const;
const SQUAT = { x: 180, y: 588, r: 38 } as const;
const PET = { x: 246, y: 545, r: 25 } as const;
const HOP_MS = 650;
/** 끝나고 뒷골목으로 넘어가기까지 */
const OUTRO_MS = { fell: 1500, seen: 1500, down: 2300 } as const;
/** 들키고 이만큼은 얼어붙어 있다 */
const SCARE_MS = 480;
const SNORE = 1.8;
/** 돌쇠가 담 위에 앉은 곳 */
const SEAT = { x: 176, y: LINE.wall - 26 } as const;

type Mode = 'talk' | 'ask' | 'hop' | 'ride' | 'outro';

export interface RideEnd {
  strings: number;
  most: number;
}
export function createRide(
  kit: Kit,
  o: { talk: boolean; next(): void; done(end: RideEnd): void },
): Part {
  const { calm } = kit;
  const voice = createVoice(kit);
  const ride = startRide();
  let mode: Mode = o.talk ? 'talk' : 'hop';
  let modeAt = kit.now();
  let lines = ['open.1', 'open.2'];
  let asks: string[] = ['ask.0', 'ask.1'];
  const cursor: { at: 0 | 1 | null } = { at: null };
  let cam = 0;
  let step = 0;
  let keys = !matchTouch();
  let snoreAt = 0;
  let snoreShown = -9;
  let shakies = 0;
  let knockAt = 0;
  let lead = 0;
  let bits: { x: number; y: number; vx: number; vy: number; born: number; fruit: boolean }[] = [];
  /** 처마에서 목으로 날아가는 줄 */
  let fly: { from: number; at: number } | null = null;
  let left = false;
  /** 원님이 앉은 정도와 창이 열린 정도 */
  const room = { sit: 0, open: 0 };
  let dogOut = 0;

  const t = () => kit.now() / 1000;
  const since = () => kit.now() - modeAt;
  const go = (next: Mode) => {
    mode = next;
    modeAt = kit.now();
  };
  const eye = (who: Eye['who']) => ride.eyes.find((e) => e.who === who);
  const burst = (x: number, y: number, n: number, fruit: boolean) => {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.15 + (0.7 * ((i * 7) % n)) / n);
      const v = 90 + ((i * 53) % 90);
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, born: kit.now(), fruit });
    }
  };

  function hear(e: RideEvent) {
    switch (e.type) {
      case 'pick':
        cue('pick', e.got);
        kit.shake(3);
        fly = { from: e.got - 1, at: kit.now() };
        burst(spotOf(e.got - 1) + HANG, STRING_TOP + 6, 7, false);
        voice.say('dol', `pick.${e.got}`);
        return;
      case 'shaky':
        voice.guide('tip.walk');
        if (!posing(ride)) voice.say('dol', `shaky.${shakies++ % 2}`, 900);
        return;
      case 'bark':
        cue('knock', 6);
        voice.say('dog', 'bark', 700);
        return;
      case 'alarm':
        if (e.who === 'patrol') cue('no');
        return;
      case 'seen':
        cue('bell', -5);
        kit.shake(6);
        voice.say(e.who === 'dog' ? 'lord' : e.who, 'who', 1500);
        go('outro');
        return;
      case 'fell':
        voice.say('dol', 'fell', 800);
        kit.later(430, () => {
          cue('thud');
          kit.shake(14);
          burst(ride.x + 120, LINE.wall + 6, 9 + ride.got * 3, true);
        });
        kit.later(580, () => cue('thud', -3));
        kit.later(760, () => voice.say('lord', 'who', 900));
        go('outro');
        return;
      case 'down':
        if (ride.got < RIDE.strings) voice.hush();
        kit.later(1000, () => {
          cue('knock', 8);
          voice.say('dog', 'yelp', 600);
        });
        kit.later(1500, () => {
          cue('bell', -5);
          voice.say('lord', 'who', 900);
        });
        go('outro');
        return;
      case 'eye':
        hearEye(e.who, e.stage, e.nth);
    }
  }
  function hearEye(who: Eye['who'], stage: string, nth: number) {
    if (who === 'lord') {
      if (stage === 'warn' && nth === 1) kit.later(250, () => voice.guide('tip.hide'));
      if (stage === 'on') {
        cue('block', -4);
        kit.later(1100, () => !ride.end && voice.say('lord', 'huh', 1300));
      }
      if (stage === 'leave') {
        cue('block', -6);
        snoreAt = t() + 0.8;
      }
    }
    if (who === 'patrol') {
      if (stage === 'warn') cue('tap', -6);
      if (stage === 'on')
        kit.later(500, () => !ride.end && ride.eyes.length > 0 && voice.say('patrol', 'bow', 1700));
      if (stage === 'doze') voice.say('patrol', 'doze', 2200);
      if (stage === 'gone') voice.say('dol', 'gone', 1100);
    }
    if (who === 'dog' && stage === 'warn' && nth === 1) voice.say('dol', 'shrink', 2800);
  }

  // ── 조작 ────────────────────────────────────────────

  function hands(input: InputFrame) {
    const pad = input.pad;
    let walk: -1 | 0 | 1 = 0;
    let squat = false;
    if (!pad) return { walk, squat };
    if (pad.pressed.length > 0) keys = false;
    if (pad.keyPressed.length > 0) keys = true;
    for (const p of pad.pointers) {
      if (hit(p, SQUAT, 12)) squat = true;
      else if (hit(p, LEFT, 22)) walk = -1;
      else if (hit(p, RIGHT, 22)) walk = 1;
    }
    if (pad.keys.has('left')) walk = -1;
    if (pad.keys.has('right')) walk = 1;
    if (pad.keys.has('item') || pad.keys.has('down')) squat = true;
    const call =
      pad.keyPressed.includes('pet') || pad.pressed.some((p) => !!eye('dog') && hit(p, PET, 8));
    if (call && lure(ride)) {
      dogOut = kit.now();
      cue('tap', 5);
      kit.later(120, () => cue('tap', 7));
    }
    return { walk, squat };
  }

  function update(dtMs: number, input: InputFrame) {
    const dt = dtMs / 1000;
    const { controls } = kit;
    controls.read(input, { bomb: false, pet: false });
    controls.take();
    bits = bits.filter((b) => kit.now() - b.born < 900);
    for (const b of bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 620 * dt;
    }
    if (mode === 'talk') {
      if (since() < 300 || !kit.pressed(input)) return;
      cue('tap');
      lines = lines.slice(1);
      go(lines.length > 0 ? 'talk' : 'ask');
      return;
    }
    if (mode === 'ask') {
      const it = readPick(input, cursor, asks.length as 1 | 2);
      if (it === null || since() < 250) return;
      cue('tap');
      if (it === 1) {
        lines = ['open.why'];
        asks = ['ask.0'];
        cursor.at = null;
        go('talk');
      } else go('hop');
      return;
    }
    if (mode === 'hop') {
      if (since() < HOP_MS) return;
      cue('thud', 5);
      kit.shake(3);
      go('ride');
      return;
    }
    if (mode === 'outro') {
      const ms = OUTRO_MS[ride.end ?? 'seen'];
      if (since() > ms && !left) {
        left = true;
        o.done({ strings: ride.got, most: Math.round(ride.most) });
        o.next();
      }
      return;
    }
    const h = hands(input);
    for (const e of stepRide(ride, h.walk, h.squat, dt)) hear(e);
    step = Math.abs(ride.v) > 8 ? step + dt * 11 : 0;
    // 처음 만난 사람: 줄 밑에서 기다려야 닿는 줄 모른다
    if (ride.got === 0 && ride.t > 7 && ride.hold === 0) voice.guide('tip.wait');
    if (ride.tilt > 11) voice.guide('tip.walk');
    if (ride.shaky && kit.now() > knockAt && !ride.end) {
      knockAt = kit.now() + 300;
      cue('knock', -4);
    }
    const lord = eye('lord');
    const to = (v: number, goal: number, sec: number) =>
      v + Math.max(-dt / sec, Math.min(dt / sec, goal - v));
    room.sit = to(room.sit, lord && lord.stage !== 'leave' ? 1 : 0, 0.35);
    room.open = to(room.open, lord?.stage === 'on' ? 1 : 0, 0.16);
    if (!lord && ride.t > snoreAt) {
      // 다음이 원님이면 코골이가 멎을 것이다. 그전까지는 늘 들린다
      snoreAt = ride.t + SNORE;
      snoreShown = t();
      cue('bubble', -8);
    }
    const goal = Math.max(0, Math.min(WORLD_W - SEEN_W, ride.x - 112));
    lead += (goal - lead) * (1 - Math.exp(-dt / 0.25));
    cam = lead;
  }

  // ── 그리기 ──────────────────────────────────────────

  function drawStrings(g: Ctx) {
    for (let i = ride.got; i < RIDE.strings; i++) {
      const mine = i === ride.got && mode === 'ride';
      const near = mine && atString(ride) && reaches(ride);
      const sway = calm ? 0 : Math.sin(t() * (near ? 11 : 1.4) + i) * (near ? 3.5 : 1.6);
      const x = spotOf(i) + HANG;
      if (mine) {
        g.fillStyle = `rgba(255,236,170,${near ? 0.4 : 0.16})`;
        g.beginPath();
        g.ellipse(x, STRING_TOP + 52, 15, 38, 0, 0, Math.PI * 2);
        g.fill();
      }
      drawString(g, x, STRING_TOP, sway);
    }
  }
  /** 손이 닿을 곳: 발끝에서 잰 자리 */
  function target() {
    if (mode !== 'ride' || !atString(ride) || !reaches(ride)) return null;
    return { x: spotOf(ride.got) + HANG - ride.x, y: STRING_TOP + 82 - LINE.ground };
  }
  function drawTwo(g: Ctx) {
    const aim = target();
    const drop = ride.end === 'fell' && mode === 'outro' ? since() / 430 : 0;
    shadow(g, ride.x, LINE.ground + 2, 26);
    g.save();
    g.translate(ride.x, LINE.ground);
    if (drop > 0) {
      // 담 너머로 와르르
      g.translate(drop * 26, -Math.sin(Math.min(1, drop) * Math.PI * 0.8) * 34 + drop * drop * 30);
      g.rotate(Math.min(1.3, drop * drop * 1.1));
    }
    drawPair(g, {
      tilt: ride.tilt,
      squat: ride.squat,
      got: ride.got - (fly && kit.now() - fly.at < 260 ? 1 : 0),
      hold: ride.hold / RIDE.take,
      target: aim,
      glow: aim !== null,
      totem: posing(ride) || eye('patrol')?.stage === 'doze',
      step: step ? Math.sin(step) : 0,
      t: t(),
      calm,
    });
    g.restore();
  }
  /** 들키면 흠칫한 다음 뛰어내려 냅다 달아난다. 순라꾼이 앞에 있으면 뒤로 */
  function drawFlee(g: Ctx) {
    const ms = since() - SCARE_MS;
    const at = eye('patrol');
    const dir = at && patrolAt(at).x > ride.x ? -1 : 1;
    const k = Math.min(1, ms / 220);
    for (const [i, look] of [HERO, DOL].entries()) {
      const x = ride.x + dir * (Math.max(0, ms - 120 * (1 - i)) * 0.34 + i * 26 * k);
      const hop = i === 1 ? (1 - k) * (1 - k) * -86 : 0;
      shadow(g, x, LINE.ground + 2, 20);
      g.save();
      g.translate(x, LINE.ground - 28 + hop - Math.abs(Math.sin(ms / 70 + i)) * 5);
      g.scale(2, 2);
      drawFigure(g, look, { look: dir, step: Math.sin(ms / 45 + i * 2) });
      if (i === 1) {
        drawSock(g, -4, 14.6, 1);
        drawSock(g, 4, 14.6, 1);
        drawNecklace(g, ride.got, 0);
      }
      g.restore();
    }
  }
  /** 스스로 내려온 뒤: 나란히 서 있다가 돌쇠가 삽살개 꼬리를 밟는다 */
  function drawStood(g: Ctx) {
    const k = Math.min(1, since() / 900);
    for (const [i, x] of [ride.x + 6, ride.x + 44 + k * 20].entries()) {
      shadow(g, x, LINE.ground + 2, 20);
      g.save();
      const fall = i === 1 ? (1 - k) * (1 - k) * -90 : 0;
      g.translate(x, LINE.ground - 28 + fall);
      g.scale(2, 2);
      if (i === 0) drawFigure(g, HERO, { look: 1 });
      else {
        drawFigure(g, DOL, { look: -1, step: k < 1 ? 1 : 0 });
        drawSock(g, -4, 14.6, 1);
        drawSock(g, 4, 14.6, 1);
        drawNecklace(g, ride.got, 0);
      }
      g.restore();
    }
    g.save();
    const flee = Math.max(0, since() - 1000) * 0.28;
    g.translate(ride.x + 104 + flee, LINE.ground - 18 - (flee > 0 ? Math.abs(Math.sin(flee)) : 0));
    g.scale(1.5, 1.5);
    drawShaggy(g, 1, t(), false, flee > 0);
    g.restore();
  }

  function patrolAt(e: Eye): { x: number; light: number; bow: number; rest: number } {
    const side = ride.x + 78;
    const far = cam + SEEN_W + 90;
    if (e.stage === 'warn') {
      const k = e.t / 1.6;
      return { x: far + (side - far) * k, light: 70, bow: 0, rest: 0 };
    }
    const past = ride.x - (e.nth === 3 ? 36 : 120);
    if (e.stage === 'on') {
      // 알아챈 뒤에는 고개를 번쩍 든다
      const up = ride.end === 'seen' ? Math.max(0, 1 - since() / 140) : 1;
      const bow = up * Math.max(0, Math.min(1, (e.t - 0.4) / 0.3, (2 - e.t) / 0.3));
      const k = Math.max(0, (e.t - 2) / 1);
      return { x: side + (past - side) * k, light: 70, bow, rest: 0 };
    }
    if (e.stage === 'doze')
      return { x: past, light: 50, bow: 0, rest: Math.min(1, e.t / 0.3, (3 - e.t) / 0.3) };
    return { x: past - e.t * 130, light: 70, bow: 0, rest: 0 };
  }
  function drawPatrol(g: Ctx, e: Eye) {
    const p = patrolAt(e);
    g.fillStyle = 'rgba(255,214,110,0.3)';
    g.beginPath();
    g.ellipse(p.x - 58, LINE.ground + 8, 92, 24, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,214,110,0.13)';
    g.beginPath();
    g.moveTo(p.x - 26, LINE.ground - 44);
    g.lineTo(p.x - 150, LINE.ground + 8);
    g.lineTo(p.x + 34, LINE.ground + 8);
    g.fill();
    const walking = e.stage !== 'doze' && p.bow === 0;
    g.save();
    g.translate(p.x, LINE.ground);
    shadow(g, 0, 2, 20);
    g.rotate(-p.bow * 0.75 + p.rest * 0.34);
    g.scale(2, 2);
    g.translate(0, -14);
    drawGuard(g, {
      look: p.rest > 0 ? 0.6 : -1,
      step: walking ? Math.sin(t() * 9) : 0,
      blink: p.rest > 0.5 || p.bow > 0.5,
    });
    drawLantern(g, -15, 3);
    g.restore();
    if (e.alarm > 0) {
      const y = LINE.ground - 104;
      textAt(g, '?', p.x, y, 30 + Math.min(8, e.alarm * 14), '#d43d3d');
    }
  }
  function dogAt(e: Eye): number {
    const by = ride.x - 44;
    const far = cam - 50;
    if (e.stage === 'warn') return far + (by - far) * Math.min(1, e.t / 1.3);
    if (e.stage === 'on') return by;
    return by - e.t * 150;
  }
  function drawDogs(g: Ctx) {
    const e = eye('dog');
    if (e) {
      const x = dogAt(e);
      shadow(g, x, LINE.ground + 3, 22);
      g.save();
      g.translate(x, LINE.ground - 18);
      g.scale(1.5, 1.5);
      drawShaggy(g, e.stage === 'leave' ? -1 : 1, t(), e.stage === 'on', e.stage !== 'on');
      g.restore();
    }
    if (ride.play <= 0 || mode !== 'ride') return;
    // 강아지가 데려가 소나무 앞에서 논다
    const k = Math.min(1, (kit.now() - dogOut) / 900);
    const base = cam + 60 - (ride.play < 1 ? (1 - ride.play) * 130 : 0);
    const from = ride.x - 44;
    const x = from + (base - from) * k;
    const hop = Math.abs(Math.sin(t() * 7)) * 9;
    g.save();
    g.translate(x, LINE.ground - 18 - hop);
    g.scale(1.5, 1.5);
    drawShaggy(g, k < 1 ? -1 : Math.sin(t() * 1.7) > 0 ? 1 : -1, t(), false, true);
    g.restore();
    const pup = x + 34 * Math.sin(t() * 1.7);
    drawPup(g, 'pup', pup, LINE.ground + 2 - Math.abs(Math.sin(t() * 8 + 1)) * 8, kit.now(), {
      face: k < 1 ? -1 : Math.sign(x - pup) || 1,
      moving: true,
      k: BUILD.pup.k * 2,
    });
  }

  function drawSitting(g: Ctx) {
    // 담 위에 걸터앉아 발을 흔든다. 부르면 어깨로 뛰어내린다
    const k = mode === 'hop' ? Math.min(1, since() / HOP_MS) : 0;
    if (mode === 'hop' && !o.talk && k < 0.05) return;
    const at = {
      x: SEAT.x + (ride.x - SEAT.x) * k,
      y: SEAT.y + (LINE.ground - 118 - SEAT.y) * k - Math.sin(k * Math.PI) * 54,
    };
    g.save();
    g.translate(at.x, at.y);
    g.scale(1.9, 1.9);
    g.save();
    for (const s of [-1, 1]) {
      const swing = calm ? 0 : Math.sin(t() * 4 + s) * 3.5;
      g.strokeStyle = '#5d4c36';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(s * 4, 8);
      g.lineTo(s * 5, 13);
      g.lineTo(s * 5 + swing, 24);
      g.stroke();
      drawSock(g, s * 5 + swing, 26, 1);
    }
    g.beginPath();
    g.rect(-30, -40, 60, 50);
    g.clip();
    drawFigure(g, DOL, { look: -1 });
    g.restore();
    g.restore();
  }

  function drawButtons(g: Ctx) {
    for (const [b, str, on, sub] of [
      [LEFT, '◀', ride.v < -8, '←'],
      [RIGHT, '▶', ride.v > 8, '→'],
      [SQUAT, kit.label('squat'), ride.squat > 0, 'E'],
    ] as const) {
      g.globalAlpha = 0.88;
      knob(g, b.x, b.y, b.r - (on ? 3 : 0), on ? '#e8590c' : '#6b4a30');
      g.strokeStyle = 'rgba(255,250,240,0.85)';
      g.lineWidth = 3;
      g.stroke();
      g.globalAlpha = 1;
      textAt(g, str, b.x, b.y - (keys ? 6 : 0), str.length > 2 ? 14 : 26, '#fff', false);
      if (keys) textAt(g, sub, b.x, b.y + 16, 12, '#ffe8c2', false);
    }
    if (!eye('dog') || eye('dog')!.stage === 'leave') return;
    const k = kit.beat('pet');
    knob(g, PET.x, PET.y, PET.r * k, '#e3b34c');
    textAt(g, kit.label('pet'), PET.x, PET.y - (keys ? 3 : 0), 24, '#fff', false);
    if (keys) textAt(g, 'F', PET.x, PET.y + 17, 11, '#3b2a1e', false);
  }

  function render(g: Ctx, view: StageView) {
    drawSky(g, view.width, view.height);
    g.save();
    g.translate(0, LINE.ground * (1 - ZOOM));
    g.scale(ZOOM, ZOOM);
    g.translate(-cam, 0);
    drawHouse(g, { ...room, glad: (eye('lord')?.t ?? 0) > 0.9, t: t() });
    drawStrings(g);
    const over = ride.end === 'fell' && mode === 'outro' && since() > 260;
    if (over) drawTwo(g);
    drawFence(g);
    drawGround(g);
    drawPine(g);
    if (mode === 'talk' || mode === 'ask' || mode === 'hop') {
      shadow(g, ride.x, LINE.ground + 2, 22);
      g.save();
      g.translate(ride.x, LINE.ground - 28);
      g.scale(2, 2);
      drawFigure(g, HERO, { look: 0.8 });
      g.restore();
      drawSitting(g);
    } else if (ride.end === 'down' && mode === 'outro') drawStood(g);
    else if (ride.end === 'seen' && since() > SCARE_MS) drawFlee(g);
    else if (!over) drawTwo(g);
    drawDogs(g);
    const patrol = eye('patrol');
    if (patrol) drawPatrol(g, patrol);
    if (fly) {
      const k = (kit.now() - fly.at) / 260;
      if (k < 1) {
        const x = spotOf(fly.from) + HANG;
        const to = headOf();
        g.save();
        g.translate(x + (to.x - x) * k, STRING_TOP + (to.y - STRING_TOP - 40) * k);
        g.rotate(k * 1.4);
        drawString(g, 0, 0, 0);
        g.restore();
      }
    }
    for (const b of bits)
      if (b.fruit) drawFruit(g, b.x, b.y, 5);
      else knob(g, b.x, b.y, 2.2, 'rgba(230,220,200,0.7)');
    const loud = t() - snoreShown;
    if (loud < 1.3 && mode !== 'outro' && room.sit === 0) {
      g.globalAlpha = Math.min(1, loud / 0.15, (1.3 - loud) / 0.4);
      textAt(
        g,
        kit.label('snore'),
        WINDOW.x + 18 + loud * 10,
        WINDOW.y - 8 - loud * 12,
        15,
        '#6b4a30',
      );
      g.globalAlpha = 1;
    }
    g.restore();
    const head = headOf();
    /** 그 세상의 자리 → 화면. up은 화면에서 더 올리는 만큼 */
    const on = (x: number, y: number, up = 0) => ({
      x: (x - cam) * ZOOM,
      y: LINE.ground - (LINE.ground - y) * ZOOM - up,
    });
    const at = patrol && patrolAt(patrol);
    const who = {
      dol:
        mode === 'talk' || mode === 'ask'
          ? on(SEAT.x, SEAT.y - 52, 4)
          : on(head.x - (target() ? 62 : 0), head.y - (target() ? 8 : 24)),
      // 장승 얼굴을 가리지 않게 바깥쪽으로 비킨다
      patrol: at ? on(at.x + (ride.end ? 0 : at.x > ride.x ? 74 : -84), LINE.ground - 84) : null,
      lord: on(WINDOW.x, WINDOW.y - 4),
      dog: on(ride.x - 40, LINE.ground - 46),
    };
    if (mode === 'talk') {
      voice.say('dol', lines[0]!, 200);
      const { width, height } = view;
      if (since() > 500) textAt(g, kit.label('next'), width / 2, height - 60, 14, '#3b2a1e');
    }
    voice.draw(g, view, who);
    if (mode === 'ask')
      drawPicks(
        g,
        asks.map((k) => kit.label(k)),
        cursor.at,
      );
    if (mode === 'ride' || mode === 'hop') drawButtons(g);
  }
  /** 돌쇠의 머리(그 세상의 좌표) */
  function headOf() {
    const a = (ride.tilt * Math.PI) / 180;
    const up = 134 - ride.squat * 52;
    if (ride.end === 'down' && mode === 'outro') return { x: ride.x + 50, y: LINE.ground - 54 };
    return { x: ride.x + Math.sin(a) * up, y: LINE.ground - Math.cos(a) * up };
  }

  return {
    update,
    render,
    inspect: () => ({
      part: 'ride',
      step: mode,
      cam,
      ride: { ...ride, eyes: ride.eyes.map((e) => ({ ...e })), spot: spotOf(ride.got) },
    }),
  };
}

const hit = (p: { x: number; y: number }, b: { x: number; y: number; r: number }, slack: number) =>
  Math.hypot(p.x - b.x, p.y - b.y) <= b.r + slack;
const matchTouch = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
