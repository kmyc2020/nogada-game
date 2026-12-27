/** 전투·탐험이 함께 쓰는 조작: 왼쪽 스틱, 오른쪽 단추, 글쇠. 마을과 자리·글쇠가 같다 */
import { ARENA, IDLE_INPUT, type DuelInput } from '../../core/duel';
import type { MateOrder } from '../../core/duelMate';
import { gait, RunKey } from '../../gfx/gait';
import { Stick, STICK_R } from '../../gfx/stick';
import type { InputFrame, PadFrame, PadKey, PadPointer } from '../engine/types';
import { disc, textAt } from './draw';

const HOME = { x: 74, y: 562 };
const BUTTONS = {
  attack: { x: 306, y: 584, r: 49 },
  // 들어가기·쓰기가 엄지 바로 옆, 구르기는 공격 위(사용자 요청, 2026-12-25)
  dash: { x: 320, y: 497, r: 36 },
  throw: { x: 243, y: 524, r: 35 },
  eat: { x: 219, y: 600, r: 36 },
  bomb: { x: 172, y: 487, r: 32 },
  pet: { x: 163, y: 554, r: 31 },
  /** 걷는 동안 다친 펫에게 약 먹이기(M9-73) */
  mend: { x: 250, y: 453, r: 28 },
  // 스틱 바로 위(왼쪽 아래 구석). 한 번 눌러 켜고 다시 눌러 끈다
  run: { x: 40, y: 462, r: 28 },
} as const;
/** 펫 단추(M9-70): 공격을 가운데 둔 호 위에 다섯까지 */
const MATES = [
  { x: 150, y: 581 },
  { x: 158, y: 533 },
  { x: 181, y: 490 },
  { x: 217, y: 456 },
  { x: 260, y: 435 },
  // 펫이 다섯이면 화약이 여기로 온다
  { x: 308, y: 430 },
] as const;
const MATE_R = 23;
/** 나가 있는 펫의 단추 */
const MATE_OUT_R = 25;
/** 금빛 단추는 이만큼 꾹 누르면 큰 재주(M9-70b) */
const BIG_MS = 250;
/** 그은 손가락이 옆 단추에 닿았다고 보는 덤 */
const MATE_DRAG = 6;
const MATE_KEYS = ['m1', 'm2', 'm3', 'm4', 'm5'] as const;
type Role = 'stick' | ButtonId | number;

/** 없으면 그 자리도 다른 뜻(공격·이동)으로 쓰는 단추 */
export interface Extras {
  bomb: boolean;
  pet: boolean;
  mend?: boolean;
  /** 마우스로 겨누고 눌러서 치는 곳(M9-96b). 없으면 마우스도 손가락과 같다 */
  aim?: boolean;
}
/** 이보다 왼쪽을 누르면 이동 */
const STICK_ZONE_X = 145;
/** 바탕에서 이만큼 벗어나 눌러도 스틱을 잡은 것으로 본다 */
const STICK_NEAR = 24;
/** 단추 둘레의 덤. 겹치는 곳은 가까운 단추가 받는다 */
const BUTTON_SLACK = 14;
/** Space로 친 뒤 마우스를 이만큼 움직이면 다시 마우스로 겨눈다 */
const AIM_MOVE = 24;
/** 이보다 적게 움직이고 떼면 끌기가 아니라 누름 */
const TAP_MOVE = 12;

export type ButtonId = keyof typeof BUTTONS;

export interface ButtonLook {
  on: boolean;
  title: string;
  color?: string;
  /** 다시 쓸 때까지 남은 비율(1 → 0). 테두리로 그린다 */
  left?: number;
  /** 모은 기운(0~1). 가득 차면 단추가 빛난다(M9-05) */
  energy?: number;
  /** 그림 아래에 붙는 작은 글(타기·내리기) */
  sub?: string;
  /** 단추 크기의 배율: 처음 나타나 두근거릴 때(M9-72) */
  beat?: number;
}

const COLORS: Record<ButtonId, string> = {
  attack: '#c0582b',
  dash: '#2f6f8f',
  throw: '#6b6257',
  eat: '#7a5c2e',
  bomb: '#8f2f2f',
  pet: '#e3b34c',
  mend: '#2b8a5e',
  run: '#6b6257',
};
const KEYS: Record<ButtonId, string> = {
  attack: 'Space',
  dash: 'Shift',
  throw: 'Q',
  eat: 'E',
  bomb: 'R',
  pet: 'F',
  mend: '1',
  run: 'Shift 꾹',
};

export class Controls {
  /** 마지막으로 쓴 입력이 터치·마우스인가(안내 문구와 단추 모양) */
  touch = true;
  attackHeld = false;
  /** 이번에 새로 누른 것이 있었나 */
  started = false;
  /** 걸어 다니는 중: 단추가 아닌 곳은 모두 스틱이고, 누르고 바로 떼면 `tap`이 된다 */
  roaming = false;
  /** 달릴 수 있는 곳: 글쇠를 누르고 있으면 달리고, 짧게 눌렀다 떼면 구른다. 화면에는 달리기 단추 */
  strides = false;
  /** 마우스로 겨누는 곳(화면 좌표). 글쇠로만 하거나 손가락이면 null */
  cursor: { x: number; y: number } | null = null;
  private aims = false;
  /** 마우스로 겨누는 중인가, 마지막으로 그만둔 자리 */
  private aiming = false;
  private parked: { x: number; y: number } | null = null;
  /** 글쇠로 걷는다: 스틱을 감추고 그 자리도 마우스 공격으로 듣는다 */
  private keyed = false;
  private readonly runKey = new RunKey();
  /** 이 판에서 쓰는 단추만. 없는 단추 자리는 공격으로 듣는다 */
  only: readonly ButtonId[] | null = null;
  /** 이번에 누르고 뗀 곳(roaming일 때) */
  tap: { x: number; y: number } | null = null;
  /** 단추가 옮겨 간 거리. 360×640보다 큰 판에서 아래 구석에 붙인다 */
  private dx = 0;
  private dy = 0;
  private readonly dragged = new Map<number, { x: number; y: number; far: boolean }>();
  private readonly stick = new Stick();
  private readonly roles = new Map<number, Role>();
  /** 내보낼 수 있는 펫들. 장면이 `read` 앞에 넣어 준다. 비어 있으면 모든 것이 예전과 같다 */
  mates: readonly { out: boolean; can: boolean; gold?: boolean }[] = [];
  private orders: MateOrder[] = [];
  /** 펫 단추에서 시작한 손가락: 내보내는가, 지나온 단추 */
  private readonly drags = new Map<number, { out: boolean; seen: Set<number> }>();
  /** 금빛 단추를 누른 손가락: 꾹 누르면 큰 재주, 그 전에 떼면 여느 단추와 같다 */
  private readonly golds = new Map<
    number,
    { i: number; at: number; big: boolean; seen: Set<number> }
  >();
  /** 멈칫하는 동안 누른 것을 잃지 않게 모아 둔다 */
  private readonly pending = new Set<ButtonId>();

  /** 판의 크기에 맞춰 스틱은 왼쪽 아래, 단추는 오른쪽 아래에 둔다 */
  place(width: number, height: number): void {
    this.dx = width - 360;
    this.dy = height - 640;
  }
  private get home() {
    return { x: HOME.x, y: HOME.y + this.dy };
  }

  get running(): boolean {
    return this.strides && this.runKey.running;
  }

  /** now: 달릴 수 있는 곳에서만 쓴다(짧게 눌렀는지 재려고) */
  read(input: InputFrame, extras: Extras, now = 0): void {
    const pad = input.pad;
    this.started = false;
    this.tap = null;
    this.move = { x: 0, y: 0 };
    if (!pad) return;
    this.aims = extras.aim ?? false;
    this.point(pad, this.aims);
    for (const p of pad.pressed) {
      this.started = true;
      this.touch = !(p.mouse && extras.aim);
      if (this.touch) this.keyed = false;
      const role = this.roleOf(p, extras);
      this.dragged.set(p.id, { x: p.startX, y: p.startY, far: false });
      this.roles.set(p.id, role);
      if (typeof role === 'number') {
        const mate = this.mates[role]!;
        const out = !mate.out;
        if (mate.gold) {
          this.golds.set(p.id, { i: role, at: now, big: false, seen: new Set([role]) });
          continue;
        }
        this.drags.set(p.id, { out, seen: new Set([role]) });
        this.orders.push({ i: role, out });
      } else if (role === 'run') gait.on = !gait.on;
      else if (role !== 'stick') this.pending.add(role);
    }
    for (const k of pad.keyPressed) {
      this.touch = false;
      this.started = true;
      if (k === 'up' || k === 'down' || k === 'left' || k === 'right') this.keyed = true;
      if (k === 'dash' && this.strides) continue;
      if (this.mates.length > 0 && this.mateKey(k)) continue;
      if (k === 'm1' && extras.mend) this.pending.add('mend');
      if (k === 'attack' || k === 'dash' || k === 'throw' || k === 'bomb' || k === 'pet')
        this.pending.add(k);
      else if (k === 'item') this.pending.add('eat');
    }
    if (!this.strides) this.runKey.drop();
    else {
      // 한 장이 그려지는 사이에 눌렀다 뗀 것도 톡 누른 것이다
      if (pad.keyPressed.includes('dash')) this.runKey.set(true, now);
      if (this.runKey.set(pad.keys.has('dash'), now)) this.pending.add('dash');
    }
    const alive = new Set(pad.pointers.map((p) => p.id));
    for (const p of pad.pointers) {
      const d = this.dragged.get(p.id);
      if (d && Math.hypot(p.x - d.x, p.y - d.y) > TAP_MOVE) d.far = true;
      this.sweepMates(p);
      this.holdGold(p, now);
    }
    for (const [id, role] of this.roles) {
      if (alive.has(id)) continue;
      const d = this.dragged.get(id);
      if (this.roaming && role === 'stick' && d && !d.far) this.tap = { x: d.x, y: d.y };
      this.roles.delete(id);
      this.dragged.delete(id);
      this.drags.delete(id);
      const gold = this.golds.get(id);
      this.golds.delete(id);
      const mate = gold && this.mates[gold.i];
      if (mate && !gold.big) this.orders.push({ i: gold.i, out: !mate.out });
    }

    this.attackHeld = pad.keys.has('attack');
    this.useHeld = pad.keys.has('item');
    let stickPointer: PadPointer | null = null;
    for (const p of pad.pointers) {
      const role = this.roles.get(p.id);
      if (role === 'attack') this.attackHeld = true;
      if (role === 'eat') this.useHeld = true;
      if (role === 'stick') stickPointer = p;
    }
    if (stickPointer) {
      const { stick } = this;
      if (!stick.active) {
        const { home } = this;
        const near = Math.hypot(stickPointer.startX - home.x, stickPointer.startY - home.y);
        stick.press(
          stickPointer.startX,
          stickPointer.startY,
          near < STICK_R + STICK_NEAR ? home : undefined,
        );
      }
      stick.move(stickPointer.x, stickPointer.y);
      const v = stick.vector();
      this.move = { x: v.x, y: v.y };
    } else this.stick.release();
    this.move.x += (pad.keys.has('right') ? 1 : 0) - (pad.keys.has('left') ? 1 : 0);
    this.move.y += (pad.keys.has('down') ? 1 : 0) - (pad.keys.has('up') ? 1 : 0);
  }

  /** 마우스를 움직이거나 누르면 그쪽을 겨누고, Space로 치면 다시 알아서 겨눈다 */
  private point(pad: PadFrame, on: boolean): void {
    const at = pad.cursor;
    if (!on || !at) {
      this.cursor = null;
      this.aiming = false;
      this.parked = at ?? null;
      return;
    }
    this.parked ??= at;
    if (pad.pressed.some((p) => !p.mouse) || pad.keyPressed.includes('attack')) {
      this.aiming = false;
      this.parked = at;
    }
    const moved = Math.hypot(at.x - this.parked.x, at.y - this.parked.y) > AIM_MOVE;
    if (moved || pad.pressed.some((p) => p.mouse)) this.aiming = true;
    this.cursor = this.aiming ? at : null;
  }

  move = { x: 0, y: 0 };
  /** 들어가기 단추나 글쇠를 누르고 있나(M9-96: 대나무를 당기는 동안) */
  useHeld = false;

  /** 숫자는 그 펫 하나, F는 모두. 펫과 상관없는 글쇠면 false */
  private mateKey(k: PadKey): boolean {
    const i = (MATE_KEYS as readonly string[]).indexOf(k);
    if (i >= 0) {
      const mate = this.mates[i];
      if (mate) this.orders.push({ i, out: !mate.out });
      return true;
    }
    if (k === 'big') {
      for (const [j, m] of this.mates.entries()) if (m.gold) this.big(j);
      return true;
    }
    if (k !== 'pet') return false;
    const out = this.mates.some((m) => !m.out && m.can);
    for (const [j, m] of this.mates.entries())
      if (out ? !m.out && m.can : m.out) this.orders.push({ i: j, out });
    return true;
  }

  /** 펫 단추에서 옆 펫 단추로 그으면 그것도 같은 쪽으로 */
  private sweepMates(p: PadPointer): void {
    const drag = this.drags.get(p.id);
    if (!drag) return;
    for (const i of this.mates.keys()) {
      const b = this.mateSpot(i);
      if (drag.seen.has(i) || Math.hypot(p.x - b.x, p.y - b.y) > b.r + MATE_DRAG) continue;
      drag.seen.add(i);
      this.orders.push({ i, out: drag.out });
    }
  }

  private big(i: number): void {
    this.orders.push({ i, out: true, big: true });
  }

  /** 금빛 단추를 꾹 누르거나 다른 금빛 단추로 그으면 큰 재주. 그은 차례대로 이어진다 */
  private holdGold(p: PadPointer, now: number): void {
    const gold = this.golds.get(p.id);
    if (!gold) return;
    if (!gold.big && now - gold.at >= BIG_MS) {
      gold.big = true;
      this.big(gold.i);
    }
    for (const [i, mate] of this.mates.entries()) {
      const b = this.mateSpot(i);
      if (!mate.gold || gold.seen.has(i)) continue;
      if (Math.hypot(p.x - b.x, p.y - b.y) > b.r + MATE_DRAG) continue;
      gold.seen.add(i);
      if (!gold.big) this.big(gold.i);
      gold.big = true;
      this.big(i);
    }
  }

  /** 펫 단추의 자리 */
  mateSpot(i: number): { x: number; y: number; r: number } {
    const at = MATES[i]!;
    return {
      x: at.x + this.dx,
      y: at.y + this.dy,
      r: this.mates[i]?.out ? MATE_OUT_R : MATE_R,
    };
  }

  /** 단추를 누른 것처럼: 펫이 스스로 나갈 때(M9-72) */
  order(i: number, out: boolean): void {
    this.orders.push({ i, out });
  }

  /** 약 먹이기를 눌렀나. `take` 앞에 묻는다 */
  takeMend(): boolean {
    return this.pending.delete('mend');
  }

  /** 모아 둔 누름을 꺼내고 비운다 */
  take(): DuelInput {
    const { pending } = this;
    const out: DuelInput = {
      ...IDLE_INPUT,
      moveX: this.move.x,
      moveY: this.move.y,
      attackHeld: this.attackHeld,
      attackPressed: pending.has('attack'),
      dash: pending.has('dash'),
      throw: pending.has('throw'),
      eat: pending.has('eat'),
      bomb: pending.has('bomb'),
      pet: pending.has('pet'),
      ...(this.orders.length > 0 && { mates: this.orders }),
    };
    pending.clear();
    this.orders = [];
    return out;
  }

  /** strip: 싸움터 아래의 어두운 띠. 땅이 화면을 다 채우는 필드에서는 뺀다 */
  strip = true;
  /** 걸을 일이 없는 장면에서는 스틱을 감춘다 */
  stickless = false;

  draw(g: CanvasRenderingContext2D, looks: Partial<Record<ButtonId, ButtonLook>>): void {
    if (this.strip) {
      g.fillStyle = 'rgba(40,60,30,0.35)';
      g.fillRect(0, ARENA.bottom + 10, 360, 640);
    }
    if (!this.stickless && !this.keyed) this.stick.draw(g, this.home);
    for (const [key, look] of Object.entries(looks)) {
      const id = key as ButtonId;
      const b = this.button(id);
      if (look.energy !== undefined) this.drawEnergy(g, b, look.energy);
      g.globalAlpha = look.on ? 1 : 0.6;
      disc(g, b.x, b.y, b.r * (look.beat ?? 1), look.color ?? COLORS[id]);
      if (look.left) {
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(b.x, b.y, b.r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - look.left));
        g.stroke();
      }
      const size =
        id === 'attack' ? 20 : id === 'pet' || id === 'mend' ? 27 : look.title.length > 4 ? 12 : 15;
      textAt(g, look.title, b.x, b.y - (this.touch && !look.sub ? 0 : 7), size, '#fff', false);
      if (look.sub) textAt(g, look.sub, b.x, b.y + 17, 12, '#fff', false);
      else if (!this.touch)
        textAt(
          g,
          id === 'dash' && this.strides
            ? 'Shift 톡'
            : id === 'attack' && this.aims
              ? '클릭·Space'
              : KEYS[id],
          b.x,
          b.y + 12,
          11,
          '#fff',
          false,
        );
      g.globalAlpha = 1;
    }
  }

  /** 단추 둘레의 기운 고리. 가득 차면 빛살이 돈다 */
  private drawEnergy(
    g: CanvasRenderingContext2D,
    b: { x: number; y: number; r: number },
    k: number,
  ) {
    const now = performance.now();
    g.globalAlpha = 1;
    if (k >= 1) {
      g.fillStyle = '#ffd43b';
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + now / 700;
        const r = b.r + (i % 2 ? 4 : 14 + Math.sin(now / 130) * 3);
        g.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r);
      }
      g.fill();
    }
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(30,24,16,0.45)';
    g.beginPath();
    g.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = k >= 1 ? '#fff3bf' : '#ffa94d';
    g.beginPath();
    g.arc(b.x, b.y, b.r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    g.stroke();
  }

  /** 설명이 가리킬 자리 */
  spot(id: ButtonId): { x: number; y: number; r: number } {
    const b = this.button(id);
    return { x: b.x, y: b.y, r: b.r + 6 };
  }
  private button(id: ButtonId) {
    const b =
      id === 'bomb' && this.mates.length > 0
        ? { ...MATES[this.mates.length]!, r: MATE_R + 1 }
        : BUTTONS[id];
    // 달리기는 스틱처럼 왼쪽에 붙는다
    return { x: b.x + (id === 'run' ? 0 : this.dx), y: b.y + this.dy, r: b.r };
  }

  private roleOf(p: PadPointer, extras: Extras): Role {
    const mouse = extras.aim === true && p.mouse === true;
    let best: ButtonId | number | null = null;
    let least = mouse ? 0 : BUTTON_SLACK;
    for (const id of Object.keys(BUTTONS) as ButtonId[]) {
      if ((id === 'bomb' || id === 'pet' || id === 'mend') && !extras[id]) continue;
      if (id === 'run' && !this.strides) continue;
      if (this.only && !this.only.includes(id)) continue;
      const b = this.button(id);
      const off = Math.hypot(p.x - b.x, p.y - b.y) - b.r;
      if (off <= least) [best, least] = [id, off];
    }
    for (const i of this.mates.keys()) {
      const b = this.mateSpot(i);
      const off = Math.hypot(p.x - b.x, p.y - b.y) - b.r;
      if (off <= least) [best, least] = [i, off];
    }
    if (best !== null) return best;
    if (mouse) {
      // 마우스는 단추와 스틱 그림 위가 아니면 어디를 눌러도 공격
      const { home } = this;
      const onStick = Math.hypot(p.x - home.x, p.y - home.y) <= STICK_R;
      return onStick && !this.keyed && !this.stickless ? 'stick' : 'attack';
    }
    if (this.roaming) return 'stick';
    return p.x < STICK_ZONE_X + this.dx / 2 ? 'stick' : 'attack';
  }
}
