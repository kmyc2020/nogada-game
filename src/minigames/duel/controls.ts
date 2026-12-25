/** 전투·탐험이 함께 쓰는 조작: 왼쪽 스틱, 오른쪽 단추, 글쇠. 마을과 자리·글쇠가 같다 */
import { ARENA, IDLE_INPUT, type DuelInput } from '../../core/duel';
import { gait, RunKey } from '../../gfx/gait';
import { Stick, STICK_R } from '../../gfx/stick';
import type { InputFrame, PadPointer } from '../engine/types';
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
  // 스틱 바로 위(왼쪽 아래 구석). 한 번 눌러 켜고 다시 눌러 끈다
  run: { x: 40, y: 462, r: 28 },
} as const;
/** 없으면 그 자리도 다른 뜻(공격·이동)으로 쓰는 단추 */
export interface Extras {
  bomb: boolean;
  pet: boolean;
}
/** 이보다 왼쪽을 누르면 이동 */
const STICK_ZONE_X = 145;
/** 바탕에서 이만큼 벗어나 눌러도 스틱을 잡은 것으로 본다 */
const STICK_NEAR = 24;
/** 단추 둘레의 덤. 겹치는 곳은 가까운 단추가 받는다 */
const BUTTON_SLACK = 14;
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
}

const COLORS: Record<ButtonId, string> = {
  attack: '#c0582b',
  dash: '#2f6f8f',
  throw: '#6b6257',
  eat: '#7a5c2e',
  bomb: '#8f2f2f',
  pet: '#e3b34c',
  run: '#6b6257',
};
const KEYS: Record<ButtonId, string> = {
  attack: 'Space',
  dash: 'Shift',
  throw: 'Q',
  eat: 'E',
  bomb: 'R',
  pet: 'F',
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
  private readonly roles = new Map<number, 'stick' | ButtonId>();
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
    for (const p of pad.pressed) {
      this.touch = this.started = true;
      const role = this.roleOf(p, extras);
      this.dragged.set(p.id, { x: p.startX, y: p.startY, far: false });
      this.roles.set(p.id, role);
      if (role === 'run') gait.on = !gait.on;
      else if (role !== 'stick') this.pending.add(role);
    }
    for (const k of pad.keyPressed) {
      this.touch = false;
      this.started = true;
      if (k === 'dash' && this.strides) continue;
      if (k === 'attack' || k === 'dash' || k === 'throw' || k === 'bomb' || k === 'pet')
        this.pending.add(k);
      else if (k === 'item') this.pending.add('eat');
    }
    if (!this.strides) this.runKey.drop();
    else if (this.runKey.set(pad.keys.has('dash'), now)) this.pending.add('dash');
    const alive = new Set(pad.pointers.map((p) => p.id));
    for (const p of pad.pointers) {
      const d = this.dragged.get(p.id);
      if (d && Math.hypot(p.x - d.x, p.y - d.y) > TAP_MOVE) d.far = true;
    }
    for (const [id, role] of this.roles) {
      if (alive.has(id)) continue;
      const d = this.dragged.get(id);
      if (this.roaming && role === 'stick' && d && !d.far) this.tap = { x: d.x, y: d.y };
      this.roles.delete(id);
      this.dragged.delete(id);
    }

    this.attackHeld = pad.keys.has('attack');
    let stickPointer: PadPointer | null = null;
    for (const p of pad.pointers) {
      const role = this.roles.get(p.id);
      if (role === 'attack') this.attackHeld = true;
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

  move = { x: 0, y: 0 };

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
    };
    pending.clear();
    return out;
  }

  /** strip: 싸움터 아래의 어두운 띠. 땅이 화면을 다 채우는 필드에서는 뺀다 */
  strip = true;

  draw(g: CanvasRenderingContext2D, looks: Partial<Record<ButtonId, ButtonLook>>): void {
    if (this.strip) {
      g.fillStyle = 'rgba(40,60,30,0.35)';
      g.fillRect(0, ARENA.bottom + 10, 360, 640);
    }
    this.stick.draw(g, this.home);
    for (const [key, look] of Object.entries(looks)) {
      const id = key as ButtonId;
      const b = this.button(id);
      if (look.energy !== undefined) this.drawEnergy(g, b, look.energy);
      g.globalAlpha = look.on ? 1 : 0.6;
      disc(g, b.x, b.y, b.r, look.color ?? COLORS[id]);
      if (look.left) {
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(b.x, b.y, b.r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - look.left));
        g.stroke();
      }
      const size = id === 'attack' ? 20 : id === 'pet' ? 27 : look.title.length > 4 ? 12 : 15;
      textAt(g, look.title, b.x, b.y - (this.touch && !look.sub ? 0 : 7), size, '#fff', false);
      if (look.sub) textAt(g, look.sub, b.x, b.y + 17, 12, '#fff', false);
      else if (!this.touch)
        textAt(
          g,
          id === 'dash' && this.strides ? 'Shift 톡' : KEYS[id],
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

  private button(id: ButtonId) {
    const b = BUTTONS[id];
    // 달리기는 스틱처럼 왼쪽에 붙는다
    return { x: b.x + (id === 'run' ? 0 : this.dx), y: b.y + this.dy, r: b.r };
  }

  private roleOf(p: PadPointer, extras: Extras): 'stick' | ButtonId {
    let best: ButtonId | null = null;
    let least = BUTTON_SLACK;
    for (const id of Object.keys(BUTTONS) as ButtonId[]) {
      if ((id === 'bomb' || id === 'pet') && !extras[id]) continue;
      if (id === 'run' && !this.strides) continue;
      if (this.only && !this.only.includes(id)) continue;
      const b = this.button(id);
      const off = Math.hypot(p.x - b.x, p.y - b.y) - b.r;
      if (off <= least) [best, least] = [id, off];
    }
    if (best) return best;
    if (this.roaming) return 'stick';
    return p.x < STICK_ZONE_X + this.dx / 2 ? 'stick' : 'attack';
  }
}
