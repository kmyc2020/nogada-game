/**
 * 눈마루 온천(M9-04 ④, IDEAS 36가): 눈밭을 걸어 물에 들어가면 펫들이 따라 들어오고, 먼저 와 있던 이웃이 이야기를 꺼낸다.
 * 돈도 상도 시간도 없이 쉬기만 하는 곳. 돌려주는 것은 이야기를 끝까지 들었는지뿐이다.
 */
import { cue } from '../../audio/cue';
import type { PetLook } from '../../core/pets';
import type { Look } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { defineMinigame } from '../engine/host';
import type { PadFrame, Scene, SceneContext } from '../engine/types';
import { box, words, write, type Ctx } from '../fair/frame';

export interface SpaPlan {
  pets: { look: PetLook; name: string; sound: string }[];
  guest: { name: string; look: Look };
  /** 이웃이 꺼내는 이야기, 한 줄씩 */
  story: readonly string[];
  night: boolean;
}
export interface SpaResult {
  /** 이야기를 끝까지 들었는지 */
  heard: boolean;
}

const POOL = { x: 180, y: 292, rx: 148, ry: 104 };
const DOOR = { x: 180, y: 560 };
const GUEST = { x: 248, y: 262 };
const WALK = 0.13;
const TALK = { x: 14, y: 432, w: 332, h: 106 };
const SIZE = 1.7;

/** 물속인지. k가 작을수록 안쪽 */
const wet = (x: number, y: number, k = 1) =>
  ((x - POOL.x) / (POOL.rx * k)) ** 2 + ((y - POOL.y) / (POOL.ry * k)) ** 2 < 1;

interface Bather {
  x: number;
  y: number;
  face: number;
  moving: boolean;
  wet: boolean;
}

/** 낱말 단위로 줄을 바꾼다 */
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

export function createSpaScene(plan: SpaPlan, ctx: SceneContext<SpaResult>): Scene<SpaResult> {
  const say = words(ctx.labels);
  let now = 0;
  const me: Bather = { x: DOOR.x, y: DOOR.y - 30, face: 1, moving: false, wet: false };
  const pets: Bather[] = plan.pets.map((_, i) => ({
    x: DOOR.x + (i % 2 ? 34 : -34) * (1 + Math.floor(i / 2) * 0.7),
    y: DOOR.y - 6 + (i % 3) * 8,
    face: 1,
    moving: false,
    wet: false,
  }));
  let goal: { x: number; y: number } | null = null;
  /** 지금 듣는 줄. 물에 들어가야 시작한다 */
  let line = -1;
  let talkAt = 0;
  let heard = false;
  let finished = false;
  const rings: { x: number; y: number; at: number }[] = [];
  const cries: { s: string; who: number; at: number }[] = [];

  const splash = (x: number, y: number) => {
    rings.push({ x, y, at: now });
    if (rings.length > 16) rings.shift();
    cue('splash');
  };
  const greet = (i: number) => {
    const p = pets[i]!;
    cries.push({ s: plan.pets[i]!.sound, who: i, at: now });
    if (cries.length > 6) cries.shift();
    if (p.wet) splash(p.x, p.y);
    else cue('tap');
  };
  const listen = () => {
    if (line < 0 || heard) return false;
    line += 1;
    talkAt = now;
    if (line >= plan.story.length) {
      heard = true;
      cue('good');
    } else cue('tap');
    return true;
  };

  function read(pad: PadFrame | undefined) {
    if (!pad) return;
    for (const p of pad.pressed) {
      const bubble = p.x > TALK.x && p.x < TALK.x + TALK.w && p.y > TALK.y && p.y < TALK.y + TALK.h;
      if (bubble && listen()) continue;
      const near = pets.findIndex((q) => Math.hypot(q.x - p.x, q.y - 8 - p.y) < 28);
      if (near >= 0) greet(near);
      else goal = { x: p.x, y: p.y };
    }
    // 손가락을 끌면 그리로 따라간다
    const held = pad.pointers[0];
    if (held && goal && Math.hypot(held.x - held.startX, held.y - held.startY) > 12)
      goal = { x: held.x, y: held.y };
    if (pad.keyPressed.includes('attack') && !listen()) {
      const near = pets
        .map((q, i) => ({ i, d: Math.hypot(q.x - me.x, q.y - me.y) }))
        .sort((a, b) => a.d - b.d)[0];
      if (near) greet(near.i);
    }
  }

  function walk(b: Bather, x: number, y: number, speed: number, stop: number) {
    const [dx, dy] = [x - b.x, y - b.y];
    const d = Math.hypot(dx, dy);
    b.moving = d > stop;
    if (b.moving) {
      const go = Math.min(d - stop, speed * (b.wet ? 0.6 : 1));
      b.x += (dx / d) * go;
      b.y += (dy / d) * go;
      if (Math.abs(dx) > 2) b.face = Math.sign(dx);
    }
    const now_ = wet(b.x, b.y, 0.94);
    if (now_ !== b.wet) splash(b.x, b.y);
    b.wet = now_;
  }

  return {
    update(dt, input, t) {
      now = t;
      read(input.pad);
      const keys = input.pad?.keys;
      const kx = Number(!!keys?.has('right')) - Number(!!keys?.has('left'));
      const ky = Number(!!keys?.has('down')) - Number(!!keys?.has('up'));
      if (kx || ky) {
        goal = null;
        const n = Math.hypot(kx, ky);
        walk(me, me.x + (kx / n) * 40, me.y + (ky / n) * 40, WALK * dt, 0);
      } else if (goal) {
        walk(me, goal.x, goal.y, WALK * dt, 2);
        if (!me.moving) goal = null;
      } else me.moving = false;
      me.x = Math.max(24, Math.min(336, me.x));
      me.y = Math.max(196, Math.min(DOOR.y + 10, me.y));
      // 이웃 자리는 비켜 간다
      const gd = Math.hypot(me.x - GUEST.x, me.y - GUEST.y);
      if (gd < 44) {
        me.x = GUEST.x + ((me.x - GUEST.x || -1) / (gd || 1)) * 44;
        me.y = GUEST.y + ((me.y - GUEST.y) / (gd || 1)) * 44;
      }
      pets.forEach((p, i) => {
        // 물에서는 둘레에 둥둥, 눈밭에서는 뒤를 졸졸
        const a = i * 2.4 + 2.2 + (me.wet ? Math.sin(now / 2600 + i) * 0.35 : 0);
        const r = me.wet ? 52 + (i % 3) * 16 : 34 + i * 12;
        let x = me.x + Math.cos(a) * r;
        let y = me.y + Math.sin(a) * r * 0.6 + (me.wet ? 6 : 10);
        if (me.wet) {
          const k = Math.hypot((x - POOL.x) / POOL.rx, (y - POOL.y) / POOL.ry) / 0.78;
          if (k > 1) {
            x = POOL.x + (x - POOL.x) / k;
            y = POOL.y + (y - POOL.y) / k;
          }
          if (Math.hypot(x - GUEST.x, y - GUEST.y) < 36) x = GUEST.x - 46;
        }
        walk(p, x, y, WALK * dt * 1.15, 7);
      });
      if (line < 0 && me.wet) {
        line = 0;
        talkAt = now + 500;
      }
      if (me.y > DOOR.y && !finished) {
        finished = true;
        ctx.finish({ heard });
      }
    },
    render(g) {
      const calm = isCalm();
      const { night } = plan;
      // 하늘과 눈 덮인 산
      const sky = g.createLinearGradient(0, 0, 0, 190);
      sky.addColorStop(0, night ? '#141d42' : '#a9c8e6');
      sky.addColorStop(1, night ? '#3b4a7c' : '#eef5fb');
      g.fillStyle = sky;
      g.fillRect(-400, -200, 1160, 400);
      if (night)
        for (let i = 0; i < 40; i++) {
          g.fillStyle = `rgba(255,255,230,${0.4 + 0.5 * Math.abs(Math.sin(now / 900 + i))})`;
          g.fillRect((i * 83) % 360, (i * 37) % 110, 2, 2);
        }
      for (const [x, w, h, c] of [
        [60, 190, 120, night ? '#4a5886' : '#c3d5e6'],
        [300, 210, 140, night ? '#43507c' : '#b6cbdf'],
        [180, 170, 96, night ? '#56659a' : '#d5e3ef'],
      ] as const) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(x - w / 2, 186);
        g.lineTo(x, 186 - h);
        g.lineTo(x + w / 2, 186);
        g.fill();
        g.fillStyle = night ? '#c8d3f0' : '#ffffff';
        g.beginPath();
        g.moveTo(x - w * 0.14, 186 - h * 0.72);
        g.lineTo(x, 186 - h);
        g.lineTo(x + w * 0.14, 186 - h * 0.72);
        g.lineTo(x + w * 0.04, 186 - h * 0.78);
        g.lineTo(x - w * 0.04, 186 - h * 0.7);
        g.fill();
      }
      // 눈밭과 발자국 길
      g.fillStyle = night ? '#b9c7e4' : '#f4f9fd';
      g.fillRect(-400, 180, 1160, 660);
      g.fillStyle = night ? '#9fafd2' : '#dde8f2';
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.ellipse(180 + (i % 2 ? 9 : -9), 588 - i * 22, 6, 4, 0, 0, 7);
        g.fill();
      }
      for (const [x, y, s] of [
        [22, 214, 1.1],
        [338, 210, 1.2],
        [14, 402, 0.9],
        [348, 408, 1],
      ] as const)
        pine(g, x, y, s, night);

      // 탕: 돌 테두리, 물, 김
      const n = 26;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const x = POOL.x + Math.cos(a) * (POOL.rx + 5);
        const y = POOL.y + Math.sin(a) * (POOL.ry + 5);
        g.fillStyle = i % 3 ? '#7f8a96' : '#6b7683';
        g.beginPath();
        const s = 1 + ((i * 7) % 5) * 0.09;
        g.ellipse(x, y, 17 * s, 12 * s, 0, 0, 7);
        g.fill();
        g.fillStyle = night ? '#d5dff2' : '#ffffff';
        g.beginPath();
        g.ellipse(x, y - 7 * s, 12 * s, 4.5, 0, 0, 7);
        g.fill();
      }
      const water = g.createRadialGradient(POOL.x, POOL.y, 20, POOL.x, POOL.y, POOL.rx);
      water.addColorStop(0, night ? '#5fb4bd' : '#9fe3e0');
      water.addColorStop(1, night ? '#2f7488' : '#58b7c4');
      g.fillStyle = water;
      g.beginPath();
      g.ellipse(POOL.x, POOL.y, POOL.rx, POOL.ry, 0, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.45)';
      g.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const x = POOL.x + Math.sin(i * 2.1) * 96;
        const y = POOL.y + Math.cos(i * 1.7) * 66;
        const w = 12 + (calm ? 0 : Math.sin(now / 900 + i) * 5);
        g.beginPath();
        g.ellipse(x, y, w, 3, 0, 0.2, Math.PI - 0.2);
        g.stroke();
      }
      for (const r of rings) {
        const k = (now - r.at) / 900;
        if (k > 1) continue;
        g.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
        g.beginPath();
        g.ellipse(r.x, r.y + 12, 10 + k * 34, (10 + k * 34) * 0.45, 0, 0, 7);
        g.stroke();
      }

      // 사람과 펫: 아래에 있는 것이 앞에 온다. 물에 든 몸은 아래를 물빛으로 가린다
      const soak = (x: number, y: number, w: number, deep: number, draw: () => void) => {
        g.save();
        g.beginPath();
        g.rect(x - 90, y - 160, 180, 160 + deep);
        g.clip();
        draw();
        g.restore();
        g.fillStyle = 'rgba(180,240,240,0.5)';
        g.beginPath();
        g.ellipse(x, y + deep, w, w * 0.3, 0, 0, 7);
        g.fill();
      };
      const person = (b: Bather, look: Look, bob: number) => () => {
        const draw = () => {
          g.save();
          g.translate(b.x, b.y - 12 + bob);
          g.scale(SIZE, SIZE);
          drawFigure(g, b.wet ? { ...look, shirt: '#f4f1ea', hat: 'none' } : look, {
            look: b.face * 0.6,
            step: b.moving && !b.wet ? Math.sin(now / 90) : 0,
            blink: b.wet && now % 3400 < 1500,
          });
          if (b.wet) {
            // 머리 위의 수건
            g.fillStyle = '#ffffff';
            g.fillRect(-6, -24, 12, 5);
            g.fillStyle = '#e8788a';
            g.fillRect(-6, -22, 12, 1.4);
          }
          g.restore();
        };
        if (b.wet) soak(b.x, b.y, 26, -3, draw);
        else {
          shadow(g, b.x, b.y + 12, 18);
          draw();
        }
      };
      const bob = (i: number) => (calm ? 0 : Math.sin(now / 700 + i * 1.7) * 2);
      const all = [
        { y: me.y, draw: person(me, HERO, me.wet ? bob(0) : 0) },
        {
          y: GUEST.y,
          draw: person(
            { ...GUEST, face: me.x < GUEST.x ? -1 : 1, moving: false, wet: true },
            plan.guest.look,
            bob(3),
          ),
        },
        ...pets.map((p, i) => ({
          y: p.y,
          draw: () => {
            const { look } = plan.pets[i]!;
            const paint = () =>
              drawPet(g, look.emoji, p.x, p.y - 4 + (p.wet ? bob(i + 5) : 0), now + i * 300, {
                ...look,
                face: p.face,
                moving: p.moving && !p.wet,
                size: 34,
              });
            if (p.wet) soak(p.x, p.y, 20, 6, paint);
            else paint();
          },
        })),
      ].sort((a, b) => a.y - b.y);
      for (const x of all) x.draw();

      // 김과 눈
      for (let i = 0; i < 14; i++) {
        const k = calm ? 0.4 : (now / 5200 + i / 14) % 1;
        g.fillStyle = `rgba(255,255,255,${0.26 * Math.sin(k * Math.PI)})`;
        g.beginPath();
        g.arc(
          POOL.x + Math.sin(i * 2.7) * 120 + Math.sin(k * 5 + i) * 12,
          POOL.y + 30 + Math.cos(i * 1.9) * 60 - k * 130,
          18 + k * 22,
          0,
          7,
        );
        g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,0.9)';
      if (!calm)
        for (let i = 0; i < 34; i++) {
          const y = (now * (0.02 + (i % 4) * 0.006) + i * 71) % 640;
          g.beginPath();
          g.arc((i * 47 + Math.sin(now / 1300 + i) * 14) % 360, y, 1.4 + (i % 3) * 0.7, 0, 7);
          g.fill();
        }

      for (const c of cries) {
        const k = (now - c.at) / 1300;
        if (k > 1) continue;
        const p = pets[c.who]!;
        g.globalAlpha = Math.min(1, (1 - k) * 2);
        const w = c.s.length * 13 + 40;
        box(g, p.x - w / 2, p.y - 62 - k * 10, w, 26, 'rgba(255,255,255,0.95)', '#d59bb0', 13);
        write(g, `${c.s} ❤️`, p.x, p.y - 49 - k * 10, 14, '#6b2c45');
        g.globalAlpha = 1;
      }

      // 말풍선이나 안내 한 줄
      const text = plan.story[line];
      if (text !== undefined && now >= talkAt) {
        box(g, TALK.x, TALK.y, TALK.w, TALK.h, 'rgba(255,252,242,0.97)', '#b98a5a', 16);
        write(g, plan.guest.name, TALK.x + 16, TALK.y + 20, 14, '#a3562a', 'left');
        g.font = '16px system-ui, sans-serif';
        wrap(g, text, TALK.w - 32).forEach((row, i) =>
          write(g, row, TALK.x + 16, TALK.y + 45 + i * 22, 16, '#33261a', 'left', false),
        );
        write(g, `${line + 1}/${plan.story.length} ▶`, 332, TALK.y + 20, 13, '#8a7a66', 'right');
      } else {
        const hint = say(!me.wet && line < 0 ? 'enter' : heard ? 'rest' : 'soak');
        box(g, 30, 446, 300, 34, 'rgba(255,252,242,0.92)', '#b98a5a', 17);
        write(g, hint, 180, 463, 14, '#4a3b2a', 'center', true, 284);
      }
      box(g, 126, 594, 108, 34, night ? '#5a4632' : '#8a6a48', '#4a3520', 8);
      write(g, `⬇️ ${say('exit')}`, 180, 611, 14, '#fff3dc');
    },
    currentResult: () => ({ heard }),
    inspect: () => ({ x: me.x, y: me.y, wet: me.wet, line, heard, pets: pets.map((p) => p.wet) }),
  };
}

function pine(g: Ctx, x: number, y: number, s: number, night: boolean): void {
  shadow(g, x, y + 4, 22 * s);
  for (let i = 0; i < 3; i++) {
    const w = (30 - i * 7) * s;
    const top = y - (34 + i * 20) * s;
    for (const [c, k] of [
      [night ? '#31506a' : '#4d7a66', 1],
      [night ? '#cfdaf2' : '#ffffff', 0.62],
    ] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - w * k, y - i * 18 * s - (k < 1 ? 13 * s : 0));
      g.lineTo(x + w * k, y - i * 18 * s - (k < 1 ? 13 * s : 0));
      g.lineTo(x, top);
      g.fill();
    }
  }
}

export const spaMinigame = defineMinigame<SpaPlan, SpaResult>('spa', createSpaScene, { pad: true });
