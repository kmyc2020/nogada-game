/** 첫 5분의 이름 짓기(M9-72): 보따리를 돌려받고, 주먹밥을 나눠 먹고, 이름을 짓는다. 싸움터 그대로다 */
import { cue } from '../../audio/cue';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import type { Point } from '../../world/walk';
import { drawField, drawRim, textAt } from '../duel/draw';
import type { InputFrame, StageView } from '../engine/types';
import type { Kit, Part } from './kit';
import { NOOK, type ScrapEnd } from './scrap';
import { drawBundle } from './town';

const SPOT: Point = { x: 180, y: 330 };
const SEAT: Point = { x: 146, y: 318 };
/** 강아지가 앉는 자리 */
const PUP: Point = { x: 212, y: 336 };
const FETCH_MS = 650;
const DRAG_PACE = 150;
const TOSS_MS = 300;
const STARE_MS = 1300;
const SPIN_MS = 600;
const TAG_MS = 1500;
const ZOOM = { ms: 600, by: 1.9 } as const;

/** fetch 보따리로 달려간다 / drag 끌고 온다 / open 풀린 보따리 / toss 반쪽 / stare 내 것을 본다 / last 내 것도 / name / spin */
type Mode = 'fetch' | 'drag' | 'open' | 'toss' | 'stare' | 'last' | 'name' | 'spin';

export interface ShareHooks {
  /** 이름 칸을 띄운다 */
  ask(): void;
  /** 지은 이름. 아직이면 null */
  name(): string | null;
  done(): void;
}

export function createShare(kit: Kit, from: ScrapEnd, hooks: ShareHooks): Part {
  const { controls, label, calm } = kit;
  let mode: Mode = 'fetch';
  let modeAt = kit.now();
  const me = { ...from.me, face: 1, moving: false };
  const dog = { ...from.dog, face: 1, moving: true };
  const bundle: Point = { x: NOOK.x + 14, y: NOOK.y + 26 };
  const start = { ...from.dog };
  /** 배가 부른 만큼 */
  let full = 1;
  let ended = false;
  let openAt: number | null = null;
  const go = (next: Mode) => {
    mode = next;
    modeAt = kit.now();
  };
  const since = () => kit.now() - modeAt;

  function walk(p: Point & { face: number; moving: boolean }, to: Point, pace: number, dt: number) {
    const d = Math.hypot(to.x - p.x, to.y - p.y);
    p.moving = d > 1.5;
    if (!p.moving) return true;
    const step = Math.min(d, pace * dt);
    p.x += ((to.x - p.x) / d) * step;
    p.y += ((to.y - p.y) / d) * step;
    if (Math.abs(to.x - p.x) > 2) p.face = Math.sign(to.x - p.x);
    return false;
  }

  function update(dtMs: number, input: InputFrame) {
    const dt = dtMs / 1000;
    controls.mates = [];
    controls.only = mode === 'open' ? ['eat'] : [];
    controls.strip = false;
    controls.stickless = true;
    controls.read(input, { bomb: false, pet: false });
    const k = controls.take();
    if (walk(me, SEAT, 120, dt)) me.face = 1;
    switch (mode) {
      case 'fetch': {
        const t = Math.min(1, since() / FETCH_MS);
        const to = { x: bundle.x - 12, y: bundle.y - 6 };
        dog.x = start.x + (to.x - start.x) * t;
        dog.y = start.y + (to.y - start.y) * t;
        dog.face = to.x >= start.x ? 1 : -1;
        if (t < 1) return;
        cue('nibble');
        go('drag');
        return;
      }
      case 'drag': {
        // 뒷걸음질로 끈다. 얼굴은 보따리 쪽
        const there = walk(dog, { x: SPOT.x - 12, y: SPOT.y - 6 }, DRAG_PACE, dt);
        dog.face = 1;
        bundle.x = dog.x + 12;
        bundle.y = dog.y + 6;
        if (!there || me.moving) return;
        cue('pick');
        openAt = kit.now();
        go('open');
        return;
      }
      case 'open':
        walk(dog, PUP, 90, dt);
        if (!dog.moving) dog.face = -1;
        // 다른 데를 눌러도 되게 하지 않는다: 단추 하나뿐이라 헷갈릴 것이 없다
        if (k.eat || k.attackPressed) {
          cue('throw');
          go('toss');
        }
        return;
      case 'toss':
        if (since() < TOSS_MS) return;
        cue('eat');
        full = 1.05;
        go('stare');
        return;
      case 'stare':
        if (since() < STARE_MS) return;
        cue('throw', -3);
        go('last');
        return;
      case 'last':
        if (since() < TOSS_MS) return;
        if (full < 1.1) {
          full = 1.1;
          cue('eat');
          kit.later(260, () => cue('nibble'));
        }
        if (since() < TOSS_MS + 900) return;
        go('name');
        hooks.ask();
        return;
      case 'name':
        if (hooks.name() === null) return;
        cue('great');
        go('spin');
        return;
      case 'spin':
        if (since() < SPIN_MS + TAG_MS || ended) return;
        ended = true;
        hooks.done();
    }
  }

  function rice(g: Ctx, x: number, y: number, k = 1) {
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    g.fillStyle = '#fffdf6';
    g.strokeStyle = '#d9d2c0';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-9, 6);
    g.quadraticCurveTo(-10, 0, -3, -8);
    g.quadraticCurveTo(0, -11, 3, -8);
    g.quadraticCurveTo(10, 0, 9, 6);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#2f3b2f';
    g.fillRect(-4, 0, 8, 6.5);
    g.restore();
  }

  /** 풀린 보자기와 남은 주먹밥 */
  function drawCloth(g: Ctx) {
    g.fillStyle = '#8f5f7a';
    g.beginPath();
    g.moveTo(SPOT.x - 25, SPOT.y);
    g.lineTo(SPOT.x, SPOT.y - 11);
    g.lineTo(SPOT.x + 25, SPOT.y);
    g.lineTo(SPOT.x, SPOT.y + 11);
    g.closePath();
    g.fill();
    g.strokeStyle = '#6f4560';
    g.lineWidth = 1.6;
    g.stroke();
    if (mode === 'open') rice(g, SPOT.x, SPOT.y - 6, 1.15);
  }

  const arc = (a: Point, b: Point, k: number): Point => ({
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * 30,
  });

  function render(g: Ctx, view: StageView) {
    const now = kit.now();
    // 보따리가 풀리면 셋에게 다가간다
    const near = openAt === null ? 0 : Math.min(1, (now - openAt) / ZOOM.ms);
    const zoom = 1 + (ZOOM.by - 1) * near * near * (3 - 2 * near);
    g.save();
    g.translate(180, 330 - 20 * near);
    g.scale(zoom, zoom);
    g.translate(-180, -330);
    drawField(g, view, 'wood', 5);
    drawRim(g);
    // 빙글빙글 도는 달걀
    const spin = calm ? 0 : now / 160;
    shadow(g, from.egg.x, from.egg.y + 10, 9);
    g.save();
    g.translate(from.egg.x, from.egg.y + 2);
    g.rotate(spin);
    g.fillStyle = '#fbeedb';
    g.strokeStyle = '#d6b98e';
    g.lineWidth = 1.4;
    g.beginPath();
    g.ellipse(0, 0, 10, 7.6, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();

    const opened = mode !== 'fetch' && mode !== 'drag';
    if (opened) drawCloth(g);
    else drawBundle(g, bundle.x, bundle.y, 0.9);

    const t = since();
    const turn = mode === 'spin' ? Math.min(1, t / SPIN_MS) : 0;
    const around = turn * Math.PI * 2;
    const px = dog.x + (turn < 1 ? Math.sin(around) * 26 : 0);
    const py = dog.y + (turn < 1 ? (1 - Math.cos(around)) * -8 : 0);
    const stare = mode === 'stare' || (mode === 'last' && t < TOSS_MS);
    drawPup(g, 'pup', px, py + 8, calm ? 0 : now, {
      face: turn > 0 && turn < 1 ? Math.cos(around) : dog.face,
      moving: dog.moving || (turn > 0 && turn < 1),
      sit: !dog.moving && mode !== 'spin' && opened,
      nod: stare ? -0.16 : 0,
      puff: full,
    });
    shadow(g, me.x, me.y + 14, 12);
    g.save();
    g.translate(me.x, me.y);
    drawFigure(g, HERO, { look: me.face, step: me.moving ? Math.sin(now / 65) : 0 });
    g.restore();
    const hand = { x: me.x + 15, y: me.y + 1 };
    const mouth = { x: dog.x - 12, y: dog.y - 4 };
    if (mode === 'toss') {
      rice(g, hand.x, hand.y, 0.7);
      const p = arc(hand, mouth, Math.min(1, t / TOSS_MS));
      rice(g, p.x, p.y, 0.7);
    } else if (mode === 'stare') {
      rice(g, hand.x, hand.y, 0.7);
      if (t > 350) textAt(g, '…', dog.x - 2, dog.y - 26, 20, '#3b2a1e');
    } else if (mode === 'last' && t < TOSS_MS) {
      const p = arc(hand, mouth, t / TOSS_MS);
      rice(g, p.x, p.y, 0.7);
    }
    if (mode === 'spin' && turn >= 1) {
      const k = Math.min(1, (t - SPIN_MS) / 160);
      const name = hooks.name() ?? '';
      g.font = '800 14px system-ui, sans-serif';
      const w = g.measureText(name).width + 18;
      g.save();
      g.translate(dog.x, dog.y - 30);
      g.scale(k, k);
      g.fillStyle = '#fff6e0';
      g.strokeStyle = '#8d6b45';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(-w / 2, -11, w, 22, 11);
      g.fill();
      g.stroke();
      textAt(g, name, 0, 0, 14, '#3b2a1e', false);
      g.restore();
      textAt(g, label('bark'), dog.x + 26, dog.y - 6, 14, '#2f6f3f');
    }
    g.restore();
    controls.draw(
      g,
      mode === 'open' ? { eat: { on: true, title: label('share'), beat: kit.beat('share') } } : {},
    );
  }

  return {
    update,
    render,
    inspect: () => ({ part: mode, me: { x: me.x, y: me.y }, dog: { x: dog.x, y: dog.y } }),
  };
}
