/**
 * 전투 (PLAN §4.9, M5-01): 캐릭터를 직접 움직여 한 마리와 싸우는 30초~1분짜리 판.
 *
 * - 규칙은 코어(`core/duel`)가 하고, 여기서는 입력을 조작으로 바꾸고 그린다.
 * - 폰: 왼쪽을 누르고 끌면 이동(누른 곳이 중심), 오른쪽 단추로 공격·구르기·주먹밥. 두 손가락을 함께 쓴다.
 * - PC: 방향키·WASD 이동, Space 공격, Shift 구르기, E 주먹밥.
 */
import {
  ARENA,
  chargeRatio,
  duelEnemy,
  duelResult,
  duelWeapon,
  foeIsCurled,
  foeIsOpen,
  foeMove,
  IDLE_INPUT,
  startDuel,
  stepDuel,
  threats,
  type DuelEvent,
  type DuelInput,
  type DuelPlan,
  type DuelResult,
} from '../../core/duel';
import { defineMinigame } from '../engine/host';
import type { InputFrame, PadPointer, Scene, SceneContext, StageView } from '../engine/types';

const OVER_MS = 1500;
/** 맞는 순간 잠깐 멈추는 시간: 손맛 */
const STOP_LIGHT_MS = 35;
const STOP_HEAVY_MS = 90;
const NOTE_MS = 800;

const STICK = { x: 78, y: 560, r: 44 };
const BUTTONS = {
  attack: { x: 288, y: 556, r: 46 },
  dash: { x: 204, y: 592, r: 31 },
  eat: { x: 206, y: 520, r: 25 },
} as const;
/** 이보다 왼쪽을 누르면 이동 */
const STICK_ZONE_X = 165;

type ButtonId = keyof typeof BUTTONS;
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

export function createDuelScene(plan: DuelPlan, ctx: SceneContext<DuelResult>): Scene<DuelResult> {
  const s = startDuel(plan);
  const enemy = duelEnemy(plan);
  const weapon = duelWeapon(plan);
  const cfg = plan.config.player;
  const calm =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const label = (key: string) => ctx.labels[key] ?? key;

  let phase: Phase = 'ready';
  let now = 0;
  let overAt = 0;
  let finished = false;
  let stopUntil = 0;
  let shake = 0;
  let foeFlash = -1e9;
  let meFlash = -1e9;
  /** 마지막으로 쓴 입력이 터치·마우스인가(안내 문구와 단추 모양) */
  let touch = true;
  let notes: Note[] = [];
  let sparks: Spark[] = [];
  /** 화면을 누르고 있는 손가락의 역할 */
  const roles = new Map<number, 'stick' | ButtonId>();
  let stick: { cx: number; cy: number; x: number; y: number } | null = null;
  /** 멈칫하는 동안 누른 것을 잃지 않게 모아 둔다 */
  const pending = { attack: false, dash: false, eat: false };
  let attackHeld = false;

  // ── 입력 ────────────────────────────────────────────

  function roleOf(p: PadPointer): 'stick' | ButtonId {
    if (p.x < STICK_ZONE_X) return 'stick';
    for (const id of ['dash', 'eat'] as const) {
      const b = BUTTONS[id];
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 8) return id;
    }
    return 'attack';
  }

  function readInput(input: InputFrame): DuelInput {
    const out: DuelInput = { ...IDLE_INPUT };
    const pad = input.pad;
    if (!pad) return out;
    for (const p of pad.pressed) {
      touch = true;
      const role = roleOf(p);
      roles.set(p.id, role);
      if (role !== 'stick') pending[role] = true;
    }
    for (const k of pad.keyPressed) {
      touch = false;
      if (k === 'attack') pending.attack = true;
      else if (k === 'dash') pending.dash = true;
      else if (k === 'item') pending.eat = true;
    }
    const alive = new Set(pad.pointers.map((p) => p.id));
    for (const id of roles.keys()) if (!alive.has(id)) roles.delete(id);

    attackHeld = pad.keys.has('attack');
    let stickPointer: PadPointer | null = null;
    for (const p of pad.pointers) {
      const role = roles.get(p.id);
      if (role === 'attack') attackHeld = true;
      if (role === 'stick') stickPointer = p;
    }
    if (stickPointer) {
      const p = stickPointer;
      // 처음 누른 곳이 중심. 멀리 끌면 중심이 따라와 반대로 꺾기 쉽다
      stick ??= { cx: p.startX, cy: p.startY, x: p.x, y: p.y };
      stick.x = p.x;
      stick.y = p.y;
      const d = Math.hypot(p.x - stick.cx, p.y - stick.cy);
      if (d > STICK.r) {
        stick.cx = p.x - ((p.x - stick.cx) / d) * STICK.r;
        stick.cy = p.y - ((p.y - stick.cy) / d) * STICK.r;
      }
      if (d > 7) {
        const k = 1 / Math.max(d, 26);
        out.moveX = (p.x - stick.cx) * k;
        out.moveY = (p.y - stick.cy) * k;
      }
    } else stick = null;
    out.moveX += (pad.keys.has('right') ? 1 : 0) - (pad.keys.has('left') ? 1 : 0);
    out.moveY += (pad.keys.has('down') ? 1 : 0) - (pad.keys.has('up') ? 1 : 0);
    out.attackHeld = attackHeld;
    return out;
  }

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

  function show(e: DuelEvent) {
    switch (e.type) {
      case 'hit':
        foeFlash = now;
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
      case 'foeHeal':
        note(s.foe.x, s.foe.y - 36, `+${e.amount}`, '#2b8a3e', 16);
        break;
      case 'rage':
        note(s.foe.x, s.foe.y - 48, label('angry'), '#c92a2a', 20);
        break;
    }
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    const cmd = readInput(input);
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
      const started = (input.pad?.pressed.length ?? 0) + (input.pad?.keyPressed.length ?? 0) > 0;
      pending.attack = pending.dash = pending.eat = false;
      if (started) phase = 'fight';
      return;
    }
    if (phase === 'over') {
      if (!finished && now - overAt >= OVER_MS) {
        finished = true;
        ctx.finish(duelResult(s));
      }
      return;
    }
    if (now < stopUntil) return;
    stepDuel(plan, s, dtMs, {
      ...cmd,
      attackPressed: pending.attack,
      dash: pending.dash,
      eat: pending.eat,
    });
    pending.attack = pending.dash = pending.eat = false;
    for (const e of s.events) show(e);
    if (s.outcome !== 'playing') {
      phase = 'over';
      overAt = now;
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  function textAt(
    g: CanvasRenderingContext2D,
    str: string,
    x: number,
    y: number,
    size: number,
    color: string,
    outline = true,
  ) {
    g.font = `800 ${size}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (outline) {
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.strokeText(str, x, y);
    }
    g.fillStyle = color;
    g.fillText(str, x, y);
  }

  function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  function shadow(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
    g.fillStyle = 'rgba(60,50,20,0.22)';
    g.beginPath();
    g.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2);
    g.fill();
  }

  function drawField(g: CanvasRenderingContext2D, view: StageView) {
    g.fillStyle = '#6f9a58';
    g.fillRect(0, 0, view.width, view.height);
    g.fillStyle = '#a9c882';
    g.beginPath();
    g.roundRect(
      ARENA.left - 6,
      ARENA.top - 6,
      ARENA.right - ARENA.left + 12,
      ARENA.bottom - ARENA.top + 12,
      18,
    );
    g.fill();
    // 풀 무늬
    g.strokeStyle = 'rgba(80,120,60,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < 26; i++) {
      const x = ARENA.left + 14 + ((i * 97) % (ARENA.right - ARENA.left - 28));
      const y = ARENA.top + 16 + ((i * 61) % (ARENA.bottom - ARENA.top - 30));
      g.moveTo(x - 4, y - 5);
      g.lineTo(x, y);
      g.lineTo(x + 4, y - 5);
    }
    g.stroke();
    // 둘레 바위
    for (let i = 0; i < 9; i++) {
      const x = ARENA.left + (i / 8) * (ARENA.right - ARENA.left);
      disc(g, x, ARENA.top - 8, 9 + (i % 3) * 2, '#8d8a7c');
      disc(g, x - 2, ARENA.top - 11, 5 + (i % 3), '#aba797');
    }
  }

  function drawThreats(g: CanvasRenderingContext2D) {
    for (const th of threats(plan, s)) {
      const alpha = 0.3 + th.progress * 0.2;
      g.fillStyle = `rgba(255,60,40,${alpha})`;
      g.strokeStyle = 'rgba(201,42,42,0.85)';
      g.lineWidth = 2;
      if (th.kind === 'circle') {
        g.beginPath();
        g.arc(th.x, th.y, th.r, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        // 안에서 차오르는 동그라미가 가득 차면 터진다
        g.beginPath();
        g.arc(th.x, th.y, th.r * th.progress, 0, Math.PI * 2);
        g.fill();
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
      }
    }
  }

  function drawFoe(g: CanvasRenderingContext2D) {
    const f = s.foe;
    const r = enemy.radius;
    const move = foeMove(plan, s);
    let lift = 0;
    let rot = 0;
    let sx = 1;
    let sy = 1;
    let dx = 0;
    if (s.outcome === 'won') {
      const k = Math.min(1, (now - overAt) / 900);
      lift = Math.sin(k * Math.PI) * 60;
      dx = k * 120;
      rot = k * 9;
    } else if (f.phase === 'gap') {
      lift = Math.abs(Math.sin(now / 110)) * 4;
    } else if (f.phase === 'windup') {
      const k = Math.min(1, (now - f.from) / 200);
      sy = 1 - 0.16 * k;
      sx = 1 + 0.12 * k;
      dx = calm ? 0 : Math.sin(now / 18) * 1.8;
    } else if (f.phase === 'act' && move.kind === 'leap') {
      const k = Math.min(1, (s.t - f.from) / Math.max(1, move.air));
      lift = Math.sin(k * Math.PI) * 70;
      sy = 1.12;
    } else if (f.phase === 'act' && move.kind === 'charge') {
      if (move.bounces > 0) rot = now / 55;
      else {
        rot = Math.sin(now / 40) * 0.12;
        sx = 1.12;
        sy = 0.92;
      }
    } else if (f.phase === 'stunned') rot = Math.sin(now / 130) * 0.2;
    else if (f.phase === 'recover' && move.kind === 'rest') sy = 1 + Math.sin(now / 90) * 0.06;

    shadow(g, f.x + dx, f.y + r * 0.8, r * (1 - lift / 160));
    g.save();
    g.translate(f.x + dx, f.y - lift);
    g.rotate(rot);
    // 그림 문자는 대개 왼쪽을 본다 → 오른쪽을 볼 때 뒤집는다
    g.scale(Math.cos(f.dir) > 0.1 ? -sx : sx, sy);
    if (foeIsCurled(plan, s)) {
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
    } else {
      g.font = `${r * 2.3}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#000';
      g.fillText(enemy.emoji, 0, r * 0.12);
    }
    g.restore();
    if (now - foeFlash < 90) disc(g, f.x + dx, f.y - lift, r * 1.15, 'rgba(255,255,255,0.65)');
    if (s.outcome !== 'playing') return;

    const top = Math.max(ARENA.top + 8, f.y - lift - r - 20);
    if (f.phase === 'windup' && move.windup > 0) {
      textAt(g, `❗${move.name}`, clampX(f.x), top, 15, '#c92a2a');
    } else if (foeIsOpen(plan, s)) {
      for (let i = 0; i < 3; i++) {
        const a = now / 260 + (i * Math.PI * 2) / 3;
        g.font = '15px system-ui, sans-serif';
        g.fillStyle = '#000';
        g.fillText('⭐', f.x + Math.cos(a) * r, f.y - r - 4 + Math.sin(a) * 5);
      }
      textAt(g, label('open'), clampX(f.x), top - 6, 17, '#d9480f');
    } else if (f.phase === 'recover' && move.kind === 'rest') {
      textAt(g, move.name, clampX(f.x), top, 14, '#5c5c5c');
    } else if (f.enraged) {
      g.font = '16px system-ui, sans-serif';
      g.fillStyle = '#000';
      g.fillText('💢', f.x + r, f.y - r);
    }
  }

  const clampX = (x: number) => Math.max(ARENA.left + 50, Math.min(ARENA.right - 50, x));

  function drawMe(g: CanvasRenderingContext2D) {
    const me = s.me;
    const r = cfg.radius;
    // 맞은 뒤 잠깐 깜빡인다
    if (s.t < me.safeUntil && !me.dash && s.t - s.me.safeUntil + cfg.safeMs > 0)
      if (Math.floor(now / 70) % 2 === 0) g.globalAlpha = 0.45;
    const step = me.moving && !me.dash ? Math.sin(now / 65) : 0;
    const down = s.outcome === 'lost';
    shadow(g, me.x, me.y + r, r);
    g.save();
    g.translate(me.x, me.y);
    if (me.dash) g.rotate((1 - (me.dash.until - s.t) / cfg.dash.ms) * Math.PI * 2);
    if (down) g.rotate(Math.PI / 2);
    // 다리
    g.strokeStyle = '#4a3b2a';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-4, 5);
    g.lineTo(-4, r + 1 - Math.max(0, step) * 5);
    g.moveTo(4, 5);
    g.lineTo(4, r + 1 - Math.max(0, -step) * 5);
    g.stroke();
    // 몸·머리·밀짚모자
    g.fillStyle = now - meFlash < 120 ? '#ff8787' : '#2f6f8f';
    g.beginPath();
    g.roundRect(-9, -7, 18, 17, 6);
    g.fill();
    g.fillStyle = '#f7d9b9';
    g.beginPath();
    g.arc(0, -13, 8, 0, Math.PI * 2);
    g.fill();
    const look = Math.cos(me.dir) * 2.5;
    g.fillStyle = '#333';
    g.fillRect(look - 3.5, -14, 2, 3);
    g.fillRect(look + 1.5, -14, 2, 3);
    g.fillStyle = '#e0b04b';
    g.beginPath();
    g.ellipse(0, -18, 14, 4.5, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(0, -19, 7, Math.PI, 0);
    g.fill();
    g.restore();
    if (!down) drawWeapon(g);
    g.globalAlpha = 1;

    const charge = chargeRatio(plan, s);
    if (charge > 0.12) {
      g.strokeStyle = charge >= 1 ? '#f59f00' : 'rgba(255,255,255,0.9)';
      g.lineWidth = charge >= 1 ? 5 : 4;
      g.beginPath();
      g.arc(me.x, me.y - 3, r + 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
      g.stroke();
    }
  }

  function drawWeapon(g: CanvasRenderingContext2D) {
    const me = s.me;
    const swing = me.swing;
    const strike = swing?.heavy ? weapon.heavy : weapon.light;
    const thrust = weapon.light.arc < 80;
    const reach = strike.reach + cfg.radius;
    let angle = me.dir + (thrust ? 0 : 0.7);
    let push = 6;
    if (swing) {
      // 맞는 순간에 가운데를 지나도록
      const k = Math.min(1, (s.t - swing.at) / (strike.hitAt * 2));
      const half = (Math.min(strike.arc, 330) * Math.PI) / 360;
      if (thrust) {
        angle = swing.dir;
        push = 6 + Math.sin(k * Math.PI) * (reach - 44);
      } else angle = swing.dir - half + half * 2 * k;
      const fade = 1 - (s.t - swing.at) / strike.duration;
      g.fillStyle = `rgba(255,255,255,${0.55 * Math.max(0, fade)})`;
      g.beginPath();
      if (thrust) {
        const nx = Math.cos(swing.dir);
        const ny = Math.sin(swing.dir);
        g.moveTo(me.x - ny * 9, me.y + nx * 9);
        g.lineTo(me.x + nx * reach, me.y + ny * reach);
        g.lineTo(me.x + ny * 9, me.y - nx * 9);
      } else {
        g.moveTo(me.x, me.y);
        g.arc(me.x, me.y, reach, swing.dir - half, angle);
      }
      g.fill();
    } else if (me.chargeAt !== null) angle = me.dir + (thrust ? 0 : Math.PI * 0.75);
    g.save();
    g.translate(me.x, me.y);
    g.rotate(angle);
    if (me.chargeAt !== null && thrust) push = -6;
    g.lineCap = 'round';
    if (weapon.id === 'style.spear') {
      line(g, push - 8, push + 38, 4, '#8a5a2b');
      line(g, push + 38, push + 48, 6, '#ced4da');
    } else if (weapon.id === 'style.club') {
      line(g, push, push + 14, 5, '#8a5a2b');
      line(g, push + 14, push + 34, 11, '#a06a35');
    } else {
      line(g, push, push + 9, 5, '#8a5a2b');
      line(g, push + 10, push + 36, 5, '#dee2e6');
    }
    g.restore();
  }

  function line(g: CanvasRenderingContext2D, a: number, b: number, width: number, color: string) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(a, 0);
    g.lineTo(b, 0);
    g.stroke();
  }

  function bar(
    g: CanvasRenderingContext2D,
    y: number,
    title: string,
    v: number,
    max: number,
    color: string,
  ) {
    const x = 104;
    const w = 242;
    g.font = '700 13px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.fillText(title, 12, y + 8, 88);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.roundRect(x, y, w, 16, 8);
    g.fill();
    if (v > 0) {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(x, y, Math.max(10, (w * v) / max), 16, 8);
      g.fill();
    }
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = '700 12px system-ui, sans-serif';
    g.fillText(`${v} / ${max}`, x + w / 2, y + 8.5);
  }

  function drawControls(g: CanvasRenderingContext2D) {
    g.fillStyle = 'rgba(40,60,30,0.35)';
    g.fillRect(0, ARENA.bottom + 10, 360, 640);
    const cx = stick?.cx ?? STICK.x;
    const cy = stick?.cy ?? STICK.y;
    disc(g, cx, cy, STICK.r, 'rgba(255,255,255,0.22)');
    disc(g, stick?.x ?? cx, stick?.y ?? cy, 20, 'rgba(255,255,255,0.75)');
    if (!stick) textAt(g, '✥', cx, cy + 1, 20, '#4c6b3a', false);

    const ready = s.t >= s.me.dashReadyAt;
    const button = (id: ButtonId, on: boolean, color: string, title: string, key: string) => {
      const b = BUTTONS[id];
      g.globalAlpha = on ? 1 : 0.6;
      disc(g, b.x, b.y, b.r, color);
      textAt(g, title, b.x, b.y - (touch ? 0 : 7), id === 'attack' ? 18 : 13, '#fff', false);
      if (!touch) textAt(g, key, b.x, b.y + 12, 11, '#fff', false);
      g.globalAlpha = 1;
    };
    button('attack', true, attackHeld ? '#a8481f' : '#c0582b', label('attack'), 'Space');
    button('dash', ready, '#2f6f8f', label('dash'), 'Shift');
    const food = plan.config.food;
    button(
      'eat',
      s.me.food > 0 && s.me.hp < s.me.maxHp,
      '#7a5c2e',
      `${food.emoji}${s.me.food}`,
      'E',
    );
  }

  function render(g: CanvasRenderingContext2D, view: StageView) {
    g.save();
    drawField(g, view);
    if (shake > 0 && !calm)
      g.translate(Math.sin(now * 0.9) * shake * 0.6, Math.cos(now * 1.1) * shake * 0.6);
    drawThreats(g);
    // 아래에 있는 쪽을 나중에 그린다
    if (s.me.y < s.foe.y) {
      drawMe(g);
      drawFoe(g);
    } else {
      drawFoe(g);
      drawMe(g);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.font = '17px system-ui, sans-serif';
    for (const shot of s.shots) {
      shadow(g, shot.x, shot.y + 10, 6);
      g.fillStyle = '#000';
      g.fillText(shot.emoji, shot.x, shot.y);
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
    g.restore();

    bar(g, 14, enemy.name, s.foe.hp, s.foe.maxHp, '#c0582b');
    bar(g, 38, `${weapon.emoji} ${label('me')}`, s.me.hp, s.me.maxHp, '#2f9e6e');
    drawControls(g);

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
    update,
    render,
    currentResult: () => duelResult(s),
    inspect: () => ({
      phase,
      t: s.t,
      me: { ...s.me },
      foe: { ...s.foe },
      threats: threats(plan, s),
      open: foeIsOpen(plan, s),
    }),
  };
}

export const duelMinigame = defineMinigame<DuelPlan, DuelResult>('duel.arena', createDuelScene, {
  pad: true,
});
