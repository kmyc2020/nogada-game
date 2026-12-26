/** 첫 5분의 주막 안(M9-72): 달래가 빈 솥과 말하고, 국 한 그릇을 외상으로 먹는다. 한 번에 한 줄, 눌러서 넘긴다 */
import { cue } from '../../audio/cue';
import type { Look } from '../../data/schema';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { disc, textAt } from '../duel/draw';
import type { InputFrame, StageView } from '../engine/types';
import type { Kit, Part } from './kit';

const DALLAE_LOOK: Look = { shirt: '#d9688a', hat: 'none' };
/** 사람은 방에 맞춰 크게 그린다 */
const BIG = 1.9;
const POT: Point = { x: 84, y: 350 };
const TABLE = { x: 200, y: 430, w: 150, h: 60 } as const;
const DOOR: Point = { x: 60, y: 520 };
const SEAT: Point = { x: 200, y: 500 };
const BY_POT: Point = { x: 146, y: 366 };
const BY_TABLE: Point = { x: 88, y: 426 };
const BOARD = { x: 270, y: 210, w: 96, h: 70 } as const;
const PICKS = [
  { x: 180, y: 536, w: 300, h: 52 },
  { x: 180, y: 598, w: 300, h: 52 },
] as const;
const WALK = 130;
const FALL_MS = 750;
const BOWL_MS = 350;
const BOARD_MS = 2300;
const GROW_MS = 260;
const BONE_MS = 420;
const LAST_MS = 1000;

type Beat =
  | { kind: 'say'; key: string; start?: () => void }
  /** 정해진 시간만큼 보여 준다 */
  | { kind: 'show'; name: string; ms: number; start?: () => void }
  | { kind: 'eat' }
  | { kind: 'pick' };

export function createInn(kit: Kit, done: () => void): Part {
  const { controls, label, calm } = kit;
  let at = 0;
  let beatAt = kit.now();
  let picked: 0 | 1 = 0;
  let cursor: 0 | 1 | null = null;
  let bowl: 'none' | 'full' | 'empty' = 'none';
  let sips = -1;
  let fellAt: number | null = null;
  let boneAt: number | null = null;
  let written = false;
  let ended = false;
  const me = { ...DOOR, face: 1, moving: true, sat: false };
  const dog = { x: DOOR.x - 26, y: DOOR.y + 6, face: 1, moving: true };
  const dallae = { ...BY_POT, face: -1, moving: false };
  let goal: Point = BY_POT;
  let ladle = -1e9;

  const beats: Beat[] = [
    {
      kind: 'say',
      key: 'inn.1',
      start: () => {
        ladle = kit.now();
        kit.later(150, () => cue('block'));
      },
    },
    { kind: 'say', key: 'inn.2', start: () => (dallae.face = 1) },
    {
      kind: 'show',
      name: 'fall',
      ms: FALL_MS,
      start: () => {
        fellAt = kit.now();
        kit.later(260, () => {
          cue('thud');
          kit.shake(6);
        });
      },
    },
    {
      kind: 'say',
      key: 'inn.4',
      start: () => {
        goal = BY_TABLE;
        kit.later(BOWL_MS, () => {
          bowl = 'full';
          cue('knock');
        });
      },
    },
    { kind: 'eat' },
    { kind: 'pick' },
    { kind: 'say', key: 'inn.7' },
    { kind: 'say', key: 'inn.8' },
    {
      kind: 'show',
      name: 'board',
      ms: BOARD_MS,
      start: () => {
        for (let i = 0; i < 6; i++) kit.later(GROW_MS + i * 200, () => cue('tap', 3 - (i % 3)));
        written = true;
      },
    },
    { kind: 'say', key: 'inn.10' },
    {
      kind: 'say',
      key: 'inn.11',
      start: () => {
        boneAt = kit.now();
        cue('throw');
        kit.later(BONE_MS, () => cue('nibble'));
      },
    },
    { kind: 'show', name: 'last', ms: LAST_MS },
  ];
  const beat = () => beats[at]!;
  const since = () => kit.now() - beatAt;

  function open(next: number) {
    at = next;
    beatAt = kit.now();
    const b = beat();
    if ('start' in b) b.start?.();
  }
  function advance() {
    if (at < beats.length - 1) return open(at + 1);
    if (ended) return;
    ended = true;
    done();
  }

  function walk(p: Point & { face: number; moving: boolean }, to: Point, dt: number) {
    const d = Math.hypot(to.x - p.x, to.y - p.y);
    p.moving = d > 1.5;
    if (!p.moving) return true;
    const step = Math.min(d, WALK * dt);
    p.x += ((to.x - p.x) / d) * step;
    p.y += ((to.y - p.y) / d) * step;
    if (Math.abs(to.x - p.x) > 3) p.face = Math.sign(to.x - p.x);
    return false;
  }

  function choose(input: InputFrame): 0 | 1 | null {
    for (const p of input.pad?.pressed ?? [])
      for (const [i, b] of PICKS.entries())
        if (Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2) return i as 0 | 1;
    for (const k of input.pad?.keyPressed ?? []) {
      if (k === 'up') cursor = 0;
      if (k === 'down') cursor = 1;
      if (k === 'm1') return 0;
      if (k === 'm2') return 1;
      if ((k === 'attack' || k === 'item') && cursor !== null) return cursor;
      cursor ??= 0;
    }
    return null;
  }

  function update(dtMs: number, input: InputFrame) {
    const dt = dtMs / 1000;
    if (!me.sat && walk(me, SEAT, dt)) {
      me.sat = true;
      me.face = -1;
    }
    walk(dog, { x: SEAT.x + 66, y: SEAT.y + 14 }, dt);
    if (!dog.moving) dog.face = -1;
    if (walk(dallae, goal, dt) && at > 2) dallae.face = 1;
    controls.mates = [];
    controls.strip = false;
    controls.stickless = true;
    controls.only = ['eat'];
    controls.read(input, { bomb: false, pet: false });
    const k = controls.take();
    const b = beat();
    switch (b.kind) {
      case 'say':
        if (since() < 250 || !kit.pressed(input)) return;
        // 의자가 넘어가려면 앉아 있어야 한다
        if (at === 1 && !me.sat) return;
        cue('tap');
        advance();
        return;
      case 'show':
        if (since() >= b.ms) advance();
        return;
      case 'eat':
        if (sips < 0) {
          if (bowl === 'full' && (k.eat || k.attackPressed)) sips = kit.now();
          else return;
          for (let i = 0; i < 3; i++) kit.later(i * 330, () => cue('eat', i));
          kit.later(1000, () => (bowl = 'empty'));
        }
        if (kit.now() - sips > 1350) advance();
        return;
      case 'pick': {
        const it = choose(input);
        if (it === null || since() < 250) return;
        picked = it;
        cue('tap');
        advance();
      }
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  function room(g: Ctx, view: StageView) {
    g.fillStyle = '#d8b98a';
    g.fillRect(0, 0, view.width, 380);
    g.fillStyle = '#c9a877';
    for (let x = 0; x < view.width; x += 60) g.fillRect(x, 0, 2, 380);
    // 들보와 기둥
    g.fillStyle = '#7d5a38';
    g.fillRect(0, 84, view.width, 16);
    g.fillRect(0, 84, 12, 300);
    g.fillRect(view.width - 12, 84, 12, 300);
    g.fillStyle = '#6a4a2c';
    g.fillRect(0, 372, view.width, 10);
    g.fillStyle = '#a9794a';
    g.fillRect(0, 380, view.width, view.height - 380);
    g.strokeStyle = 'rgba(90,58,28,0.35)';
    g.lineWidth = 2;
    for (let y = 420; y < view.height; y += 44) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(view.width, y);
      g.stroke();
    }
    // 창: 바깥은 밝다
    g.fillStyle = '#7d5a38';
    g.fillRect(142, 150, 76, 84);
    g.fillStyle = '#fdf3d3';
    g.fillRect(148, 156, 64, 72);
    g.strokeStyle = '#b08a5a';
    g.lineWidth = 2;
    g.beginPath();
    for (const x of [164, 180, 196]) {
      g.moveTo(x, 156);
      g.lineTo(x, 228);
    }
    for (const y of [180, 204]) {
      g.moveTo(148, y);
      g.lineTo(212, y);
    }
    g.stroke();
    // 선반의 그릇과 들보에 매단 마늘·시래기
    g.fillStyle = '#7d5a38';
    g.fillRect(26, 218, 92, 7);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#e7dcc4' : '#c98f6a';
      g.beginPath();
      g.ellipse(41 + i * 21, 208, 9, 10, 0, 0, Math.PI);
      g.fill();
    }
    for (const [x, n, color] of [
      [48, 4, '#f3ead6'],
      [76, 3, '#7f9a55'],
      [250, 3, '#c4553a'],
      [276, 5, '#f3ead6'],
      [304, 3, '#7f9a55'],
    ] as const) {
      const sway = calm ? 0 : Math.sin(kit.now() / 900 + x) * 1.5;
      g.strokeStyle = '#6a4a2c';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x, 100);
      g.lineTo(x + sway, 108 + n * 10);
      g.stroke();
      for (let i = 0; i < n; i++)
        for (const s of [-1, 1]) disc(g, x + s * 4 + (sway * i) / n, 110 + i * 10, 5.2, color);
    }
    // 비스듬히 드는 볕
    g.fillStyle = 'rgba(255,243,200,0.2)';
    g.beginPath();
    g.moveTo(148, 228);
    g.lineTo(212, 228);
    g.lineTo(290, 520);
    g.lineTo(170, 520);
    g.fill();
  }

  /** 부뚜막과 솥. 솥은 비었고 불도 없다 */
  function stove(g: Ctx) {
    const { x, y } = POT;
    g.fillStyle = '#a5836a';
    g.beginPath();
    g.roundRect(x - 62, y - 8, 124, 74, 8);
    g.fill();
    g.fillStyle = '#8b6b54';
    g.fillRect(x - 62, y - 8, 124, 10);
    g.fillStyle = '#3a2b22';
    g.beginPath();
    g.ellipse(x, y + 46, 22, 18, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#2f2c2b';
    g.beginPath();
    g.ellipse(x, y - 12, 42, 24, 0, 0, Math.PI);
    g.fill();
    g.fillStyle = '#4b4745';
    g.beginPath();
    g.ellipse(x, y - 12, 42, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1d1a19';
    g.beginPath();
    g.ellipse(x, y - 11, 35, 8, 0, 0, Math.PI * 2);
    g.fill();
  }

  function stool(g: Ctx, x: number, y: number, legs: number, tilt = 0) {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.fillStyle = '#6a4a2c';
    g.fillRect(-15, -12, 5, 14);
    if (legs > 3) g.fillRect(10, -12, 5, 14);
    g.fillRect(-3, -12, 5, 12);
    g.fillStyle = '#8f673c';
    g.beginPath();
    g.ellipse(0, -14, 20, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function table(g: Ctx) {
    const { x, y, w, h } = TABLE;
    g.fillStyle = 'rgba(50,30,12,0.25)';
    g.beginPath();
    g.ellipse(x, y + h / 2 + 8, w * 0.52, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#6a4a2c';
    g.fillRect(x - w / 2 + 8, y + h / 2 - 8, 9, 20);
    g.fillRect(x + w / 2 - 17, y + h / 2 - 8, 9, 20);
    g.fillStyle = '#8a5f34';
    g.beginPath();
    g.roundRect(x - w / 2, y - h / 2 + 6, w, h, 14);
    g.fill();
    g.fillStyle = '#b98a55';
    g.beginPath();
    g.roundRect(x - w / 2, y - h / 2, w, h - 4, 14);
    g.fill();
    // 수저 두 벌
    for (const sx of [x - 44, x + 40]) {
      g.strokeStyle = '#e4d2a6';
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(sx, y - 12);
      g.lineTo(sx, y + 14);
      g.moveTo(sx + 8, y - 12);
      g.lineTo(sx + 8, y + 14);
      g.stroke();
      g.fillStyle = '#e4d2a6';
      g.beginPath();
      g.ellipse(sx, y - 13, 3.6, 5.4, 0, 0, Math.PI * 2);
      g.fill();
    }
    if (bowl === 'none') return;
    const left = sips < 0 ? 1 : Math.max(0, 1 - (kit.now() - sips) / 1000);
    g.fillStyle = '#efe7d6';
    g.beginPath();
    g.ellipse(x, y - 8, 20, 15, 0, 0, Math.PI);
    g.fill();
    g.fillStyle = '#fffaf0';
    g.beginPath();
    g.ellipse(x, y - 8, 20, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = bowl === 'empty' ? '#e2d8c2' : '#d9b36a';
    g.beginPath();
    g.ellipse(x, y - 7, 6 + 10 * left, 2 + 4 * left, 0, 0, Math.PI * 2);
    g.fill();
    if (bowl === 'full' && !calm)
      for (let i = 0; i < 3; i++) {
        const k = (kit.now() / 1400 + i / 3) % 1;
        g.globalAlpha = 0.5 * (1 - k);
        disc(g, x - 8 + i * 8 + Math.sin(k * 6 + i) * 3, y - 16 - k * 26, 3 + k * 4, '#fff');
      }
    g.globalAlpha = 1;
  }

  /** 외상을 적는 검은 판. k = 분필로 적은 만큼 */
  function slate(g: Ctx, x: number, y: number, w: number, h: number, k: number) {
    g.fillStyle = '#7d5a38';
    g.beginPath();
    g.roundRect(x - w / 2 - 5, y - h / 2 - 5, w + 10, h + 10, 6);
    g.fill();
    g.fillStyle = '#26302b';
    g.fillRect(x - w / 2, y - h / 2, w, h);
    const u = w / 96;
    textAt(g, label('slate.title'), x, y - h / 2 + 12 * u, 9.5 * u, '#cfd8d0', false);
    if (k <= 0) return;
    g.save();
    g.beginPath();
    g.rect(x - w / 2 + 6 * u, y - 10 * u, (w - 12 * u) * Math.min(1, k), 34 * u);
    g.clip();
    textAt(g, label('slate.1'), x, y + 4 * u, 7.6 * u, '#fdfdf4', false);
    g.strokeStyle = 'rgba(253,253,244,0.55)';
    g.lineWidth = u;
    g.beginPath();
    g.moveTo(x - w / 2 + 8 * u, y + 13 * u);
    g.lineTo(x + w / 2 - 8 * u, y + 12 * u);
    g.stroke();
    g.restore();
  }

  function person(
    g: Ctx,
    p: Point & { face: number; moving: boolean },
    look: Look,
    lift = 0,
    tilt = 0,
  ) {
    shadow(g, p.x, p.y + 13 * BIG, 13 * BIG);
    g.save();
    g.translate(p.x, p.y - lift);
    g.rotate(tilt);
    g.scale(BIG, BIG);
    drawFigure(g, look, { look: p.face, step: p.moving ? Math.sin(kit.now() / 75) : 0 });
    g.restore();
  }

  function drawDallae(g: Ctx) {
    person(g, dallae, DALLAE_LOOK);
    // 국자를 든 손
    const t = kit.now() - ladle;
    const hit = t < 260 ? Math.sin((t / 260) * Math.PI) : 0;
    g.save();
    g.translate(dallae.x + dallae.face * 17, dallae.y + 4);
    g.rotate(dallae.face * (0.5 + hit * 1.1));
    g.strokeStyle = '#c9a26a';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, 4);
    g.lineTo(0, -28);
    g.stroke();
    g.fillStyle = '#b98a55';
    g.beginPath();
    g.ellipse(0, -31, 7, 5.5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function drawPicks(g: Ctx) {
    for (const [i, b] of PICKS.entries()) {
      const on = cursor === i;
      g.fillStyle = on ? '#fff0c2' : '#fffdf6';
      g.strokeStyle = on ? '#e8590c' : '#8d6b45';
      g.lineWidth = on ? 3.5 : 2.5;
      g.beginPath();
      g.roundRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 14);
      g.fill();
      g.stroke();
      textAt(g, label(`pick.${i}`), b.x, b.y, 17, '#3a2f22', false);
    }
  }

  function render(g: Ctx, view: StageView) {
    const now = kit.now();
    room(g, view);
    slate(g, BOARD.x, BOARD.y, BOARD.w, BOARD.h, written ? 1 : 0);
    stove(g);
    const behind = dallae.y < TABLE.y;
    if (behind) drawDallae(g);
    stool(g, 300, 452, 4);
    stool(g, 236, 402, 4);
    table(g);
    if (!behind) drawDallae(g);
    stool(g, 330, 520, 4);
    // 다리 셋짜리 의자와 나
    const fall = fellAt === null ? 0 : Math.min(1, (now - fellAt) / 260);
    const up = fellAt === null ? 0 : Math.min(1, Math.max(0, now - fellAt - 480) / 260);
    stool(g, SEAT.x + fall * 26, SEAT.y + 34, 3, 0.105 + fall * 1.4);
    const down = fall * (1 - up);
    person(g, me, HERO, me.sat && fall === 0 ? 5 : -8 * down, down * 1.25);
    drawPup(g, 'pup', dog.x, dog.y + 26, calm && !dog.moving ? 0 : now, {
      face: dog.face,
      moving: dog.moving,
      sit: !dog.moving,
      k: 0.36,
      nod: boneAt !== null && now - boneAt > BONE_MS ? 0.2 : 0,
    });
    if (boneAt !== null) {
      const k = Math.min(1, (now - boneAt) / BONE_MS);
      const x = dallae.x + 14 + (dog.x - 22 - dallae.x - 14) * k;
      const y = dallae.y + (dog.y + 18 - dallae.y) * k - Math.sin(k * Math.PI) * 70;
      g.save();
      g.translate(x, y);
      g.rotate(k * 9);
      g.strokeStyle = '#fffaf0';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-8, 0);
      g.lineTo(8, 0);
      g.stroke();
      for (const s of [-1, 1]) for (const q of [-1, 1]) disc(g, s * 9.5, q * 2.8, 3.4, '#fffaf0');
      g.restore();
    }
    const b = beat();
    const whole = { x: 0, y: 0, w: view.width, h: view.height };
    if (b.kind === 'say') {
      const key = b.key === 'inn.7' ? `inn.7.${picked}` : b.key;
      drawBubble(g, label(key), dallae.x, dallae.y - 40, whole);
      if (since() > 500 && (calm || now % 900 < 600))
        textAt(g, label('next'), 180, 610, 13, '#fff6e0', false);
    } else if (b.kind === 'eat' && sips < 0)
      controls.draw(g, {
        eat: { on: bowl === 'full', title: label('eat'), beat: kit.beat('soup') },
      });
    else if (b.kind === 'pick') drawPicks(g);
    else if (b.kind === 'show' && b.name === 'board') {
      const t = since();
      const k = Math.min(1, t / GROW_MS, (BOARD_MS - t) / GROW_MS);
      g.fillStyle = `rgba(20,14,8,${0.55 * k})`;
      g.fillRect(0, 0, view.width, view.height);
      slate(
        g,
        BOARD.x + (180 - BOARD.x) * k,
        BOARD.y + (290 - BOARD.y) * k,
        BOARD.w + (312 - BOARD.w) * k,
        BOARD.h + (228 - BOARD.h) * k,
        (t - GROW_MS) / 1200,
      );
    }
  }

  open(0);

  return {
    update,
    render,
    inspect: () => {
      const b = beat();
      return {
        part: b.kind,
        line: at,
        key: 'key' in b ? b.key : null,
        sat: me.sat,
        bowl,
      };
    },
  };
}
