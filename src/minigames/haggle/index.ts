/**
 * 좌판 흥정 미니게임 (PLAN §4.3 ④, M2-04): 손님이 차례로 와서 진열품 하나를 고르면 값을 불러 흥정한다.
 *
 * - 실시간 제한이 없다: 손님은 값을 부를 때까지 기다리고, 결과도 '다음 손님'을 누를 때까지 남는다.
 * - 값은 슬라이더(끌기)·−/+ 버튼·←→(1냥)·↑↓(장터 값의 5%)로 고른다. 부르기 = 버튼·Space·Enter,
 *   역제안 받기 = 버튼·F, 보내기 = 버튼·B, 마지막 값 묻기(이웃 넉살) = 버튼·T, 안 판다고 하기 = 버튼·N.
 *
 * 손님 반응·역제안·판매는 코어(applyHaggleMove)가 정한다. 여기서는 흥정 기록(moves)만 쌓는다.
 */
import { cue } from '../../audio/cue';
import {
  applyHaggleMove,
  canRefuse,
  currentVisit,
  isGouge,
  isGuestHit,
  slotLot,
  tierPrices,
  startHaggle,
  customerFace,
  type HaggleLotKey,
  type HaggleMove,
  type HagglePlan,
  type HaggleReaction,
  type HaggleResult,
  type HaggleSession,
  type HaggleVisit,
} from '../../core/jobs/haggle';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow } from '../../gfx/figure';
import { guestLines, guestText } from '../../ui/guestText';
import { inRect, type Rect } from '../engine/grid';
import { defineMinigame } from '../engine/host';
import { palActor } from '../engine/pal';
import { palUses } from '../../core/jobs/pal';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';

/** 장면이 받는 것: 코어 판 계획 + 플레이어가 고른 진열 + 물건 이름·그림 */
const FACES = { glad: '😄', fine: '🙂', pricey: '😟' } as const;

export interface HaggleSetup {
  plan: HagglePlan;
  display: HaggleLotKey[];
  items: Record<string, { name: string; emoji: string }>;
}

/** 화면 배치(논리 px, 360×640) */
export const HAGGLE_LAYOUT = {
  shelfY: 70,
  shelfH: 64,
  customerY: 150,
  wantY: 338,
  priceY: 384,
  slider: { x: 62, y: 446, w: 236, h: 44 } as Rect,
  minus: { x: 8, y: 446, w: 48, h: 44 } as Rect,
  plus: { x: 304, y: 446, w: 48, h: 44 } as Rect,
  offer: { x: 12, y: 508, w: 164, h: 52 } as Rect,
  accept: { x: 184, y: 508, w: 164, h: 52 } as Rect,
  pass: { x: 12, y: 572, w: 120, h: 44 } as Rect,
  ask: { x: 144, y: 572, w: 204, h: 44 } as Rect,
  /** "안 팔아!"(M9-82). 마지막 값 묻기도 있으면 오른쪽 칸을 둘이 나눈다 */
  refuse: { x: 144, y: 572, w: 98, h: 44 } as Rect,
  askHalf: { x: 250, y: 572, w: 98, h: 44 } as Rect,
  /** 까다로운 손님에게 부를 네 값(M9-30a) */
  tiers: [0, 1, 2, 3].map((i): Rect => ({
    x: 12 + (i % 2) * 172,
    y: 446 + Math.floor(i / 2) * 60,
    w: 164,
    h: 54,
  })),
  next: { x: 60, y: 508, w: 240, h: 52 } as Rect,
};
const L = HAGGLE_LAYOUT;

/** ↑↓ 한 번에 움직이는 값(장터 값에 대한 비율) */
const BIG_STEP = 0.05;

/** 손님이 가게에 들어와 계산대까지 걷는 시간 */
const WALK_MS = 1300;

/** "안 팔아!": 외치고, 손님이 돌아서 가다가, 멈칫하고, 되돌아온다 */
const REFUSE_MS = { shout: 650, go: 1300, stop: 1800, back: 2500 };

type Phase = 'bargain' | 'outcome' | 'done';

export function createHaggleScene(
  setup: HaggleSetup,
  ctx: SceneContext<HaggleResult>,
): Scene<HaggleResult> {
  const { plan } = setup;
  const moves: HaggleMove[] = [];
  const begun = startHaggle(plan, setup.display);
  // 진열이 맞지 않으면(있을 수 없는 일) 빈 판으로 끝낸다
  const session: HaggleSession | null = begun.ok ? begun.session : null;
  /** 결과를 보여 줄 손님(visits 인덱스) */
  let shown = 0;
  let phase: Phase = 'bargain';
  let price = 0;
  let dragging = false;
  let finished = false;
  /** 마지막 반응(말풍선) */
  let reaction: HaggleReaction | null = null;
  /** 지금 손님이 마지막 값을 말했는지 */
  let asked = false;
  /** 떠나려던 손님을 펫이 붙잡았다(M8-08e) */
  let stayed = false;
  /** "안 팔아!" 한 때. 손님이 되돌아올 때까지 판이 기다린다 */
  let refusedAt: number | null = null;
  const refusing = () =>
    refusedAt !== null && clock - refusedAt < (isCalm() ? REFUSE_MS.shout : REFUSE_MS.back);
  /** 돌아서 걸어간 만큼(0~1)과 보는 쪽 */
  const strayed = (): { k: number; face: number } => {
    if (refusedAt === null || isCalm() || !refusing()) return { k: 0, face: 1 };
    const t = clock - refusedAt;
    if (t < REFUSE_MS.shout) return { k: 0, face: 1 };
    if (t < REFUSE_MS.go)
      return { k: (t - REFUSE_MS.shout) / (REFUSE_MS.go - REFUSE_MS.shout), face: -1 };
    if (t < REFUSE_MS.stop) return { k: 1, face: t < REFUSE_MS.stop - 200 ? -1 : 1 };
    return { k: 1 - (t - REFUSE_MS.stop) / (REFUSE_MS.back - REFUSE_MS.stop), face: 1 };
  };
  const askRect = () => (plan.refuses > 0 && !fussy() ? L.askHalf : L.ask);
  const refuseRect = () => (plan.asks > 0 ? L.refuse : L.ask);
  const pal = palActor(plan.pals);
  let clock = 0;
  /** 까다로운 손님에게 부르려는 값(tiers의 자리) */
  let tier = 1;
  /** 가게 안: 이 손님이 들어선 때, 일이 끝난 때(없으면 null) */
  let cameAt: number | null = null;
  let endedAt = 0;

  const label = (key: string, vars: Record<string, string | number> = {}) => {
    let s = ctx.labels[key] ?? (guestText.labels as Record<string, string>)[key] ?? key;
    for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };

  const snapshot = (): HaggleResult => ({
    display: setup.display.map((d) => ({ ...d })),
    moves: [...moves],
  });

  const visit = (): HaggleVisit | null => session?.visits[shown] ?? null;
  const customer = () => {
    const v = visit();
    return v ? plan.customers[v.customer]! : null;
  };
  const fussy = () => customer()?.fussy ?? null;
  const prices = (v: HaggleVisit) => tierPrices(plan, v.marketPrice);
  /** 문에서 선반을 거쳐 계산대까지 온 만큼(0~1). 좌판이거나 움직임을 줄였으면 바로 와 있다 */
  const walked = () =>
    !plan.shop || isCalm() ? 1 : Math.min(1, (clock - (cameAt ?? clock)) / WALK_MS);
  const priceRange = (v: HaggleVisit) => ({
    lo: Math.max(1, Math.floor(v.marketPrice * plan.priceMin)),
    // 되돌아온 손님이 부른 값까지는 늘 닿는다
    hi: Math.max(2, Math.ceil(v.marketPrice * plan.priceMax), v.begged ? (v.counter ?? 0) : 0),
  });
  const clampPrice = (v: HaggleVisit, p: number) => {
    const { lo, hi } = priceRange(v);
    return Math.max(lo, Math.min(hi, Math.round(p)));
  };

  /** 지금 손님에게 맞춰 단계를 정한다 */
  function settlePhase() {
    if (!session) {
      phase = 'done';
      return;
    }
    const v = visit();
    if (!v) {
      phase = 'done';
      return;
    }
    if (v.status === 'bargain') {
      phase = 'bargain';
      if (price === 0) price = clampPrice(v, v.marketPrice * plan.startPrice);
    } else {
      phase = 'outcome';
    }
  }

  function nextCustomer() {
    if (!session) return;
    shown += 1;
    price = 0;
    reaction = null;
    asked = false;
    stayed = false;
    refusedAt = null;
    tier = 1;
    cameAt = null;
    if (shown >= session.visits.length) {
      phase = 'done';
      finish();
      return;
    }
    settlePhase();
  }

  function finish() {
    if (finished) return;
    finished = true;
    ctx.finish(snapshot());
  }

  function act(move: HaggleMove) {
    if (!session || phase !== 'bargain') return;
    const { held } = session;
    const step = applyHaggleMove(session, move);
    if (!step.ok) return;
    stayed = session.held > held;
    if (stayed) pal.act(clock, 'hold', session.held);
    moves.push(move);
    reaction = step.reaction;
    if (step.visit.status !== 'bargain') {
      phase = 'outcome';
      endedAt = clock;
    }
    cue(step.visit.status === 'sold' ? 'coin' : 'tap');
  }

  const offer = () => {
    const v = visit();
    if (v && fussy()) price = prices(v)[tier]!;
    act({ kind: 'offer', price });
  };
  const accept = () => {
    const v = visit();
    if (v?.status === 'bargain' && v.counter !== null) act({ kind: 'accept' });
  };
  const pass = () => act({ kind: 'pass' });
  const ask = () => {
    if (!session || session.asksLeft <= 0) return;
    act({ kind: 'ask' });
    asked = true;
    if (palUses(plan, 'hint') > 0) pal.act(clock, 'hint');
  };

  const refuse = () => {
    if (!session || phase !== 'bargain' || !canRefuse(session)) return;
    act({ kind: 'refuse' });
    asked = false;
    stayed = false;
    refusedAt = clock;
    const v = visit()!;
    price = clampPrice(v, Math.max(price, v.counter ?? 0));
  };

  function setPriceFromX(x: number) {
    const v = visit();
    if (!v) return;
    const { lo, hi } = priceRange(v);
    const f = Math.max(0, Math.min(1, (x - L.slider.x) / L.slider.w));
    price = clampPrice(v, lo + f * (hi - lo));
  }

  const nudge = (delta: number) => {
    const v = visit();
    if (fussy()) {
      tier = Math.max(0, Math.min(3, tier + Math.sign(delta)));
      return;
    }
    if (v && phase === 'bargain') price = clampPrice(v, price + delta);
  };
  const bigStep = () => Math.max(1, Math.round((visit()?.marketPrice ?? 0) * BIG_STEP));

  const sliderHit = (x: number, y: number) =>
    inRect({ x: L.slider.x - 10, y: L.slider.y - 8, w: L.slider.w + 20, h: L.slider.h + 16 }, x, y);

  settlePhase();

  function update(_dtMs: number, input: InputFrame, at: number) {
    clock = at;
    cameAt ??= at;
    if (phase === 'done') {
      finish();
      return;
    }
    for (const e of input.events) {
      // 까다로운 손님은 말을 듣기 전에 값을 부르지 않게, 걷는 동안의 첫 손짓은 걸음을 건너뛰기만 한다
      if (phase === 'bargain' && fussy() && walked() < 1) {
        if (e.type === 'tap' || e.type === 'command') cameAt = at - WALK_MS;
        continue;
      }
      if (phase === 'bargain' && refusing()) {
        // 되돌아오는 손님을 다 볼 때까지 다른 단추는 듣지 않는다
        if (e.type === 'release') dragging = false;
        continue;
      }
      if (phase === 'bargain') {
        if (fussy() && (e.type === 'tap' || e.type === 'longpress') && !e.byKey) {
          const picked = L.tiers.findIndex((r) => inRect(r, e.x, e.y));
          if (picked >= 0) {
            tier = picked;
            offer();
          } else if (inRect(L.pass, e.x, e.y)) pass();
          else if (inRect(L.ask, e.x, e.y)) {
            if (visit()?.counter != null) accept();
            else ask();
          }
          continue;
        }
        if (fussy() && e.type === 'press') continue;
        if (e.type === 'press' && sliderHit(e.x, e.y)) {
          dragging = true;
          setPriceFromX(e.x);
        } else if (e.type === 'release') {
          dragging = false;
        } else if (e.type === 'tap') {
          if (e.byKey) offer();
          else if (inRect(L.minus, e.x, e.y)) nudge(-1);
          else if (inRect(L.plus, e.x, e.y)) nudge(1);
          else if (inRect(L.offer, e.x, e.y)) offer();
          else if (inRect(L.accept, e.x, e.y)) accept();
          else if (inRect(L.pass, e.x, e.y)) pass();
          else if (plan.refuses > 0 && inRect(refuseRect(), e.x, e.y)) refuse();
          else if (plan.asks > 0 && inRect(askRect(), e.x, e.y)) ask();
        } else if (e.type === 'longpress' && !e.byKey) {
          if (inRect(L.minus, e.x, e.y)) nudge(-bigStep());
          else if (inRect(L.plus, e.x, e.y)) nudge(bigStep());
        } else if (e.type === 'command') {
          if (e.command === 'left') nudge(-1);
          else if (e.command === 'right') nudge(1);
          else if (e.command === 'up') nudge(bigStep());
          else if (e.command === 'down') nudge(-bigStep());
          else if (e.command === 'mark') accept();
          else if (e.command === 'tool') pass();
          else if (e.command === 'trick') ask();
          else if (e.command === 'refuse') refuse();
        }
      } else if (phase === 'outcome') {
        if ((e.type === 'tap' || e.type === 'longpress') && (e.byKey || inRect(L.next, e.x, e.y))) {
          nextCustomer();
          if (finished) return;
        }
      }
    }
    if (dragging && input.isDown && phase === 'bargain' && !fussy()) setPriceFromX(input.x);
    if (!input.isDown) dragging = false;
  }

  // ── 그리기 ──────────────────────────────────────────────

  function render(g: CanvasRenderingContext2D, view: StageView) {
    const w = view.width;
    g.fillStyle = '#f6eedf';
    g.fillRect(0, 0, w, view.height);
    if (plan.shop) drawRoom(g, w);
    drawHud(g, w);
    drawShelf(g, w);
    if (plan.shop) drawGuests(g, w);
    else drawCustomer(g, w);
    if (phase === 'bargain') {
      if (fussy()) drawFussy(g, w);
      else drawBargain(g, w);
    } else drawOutcome(g, w);
    if (refusedAt !== null && clock - refusedAt < 1100) drawShout(g, w);
  }

  /** 내가 외치는 말 */
  function drawShout(g: CanvasRenderingContext2D, w: number) {
    const t = clock - refusedAt!;
    const k = isCalm() ? 1 : Math.min(1, t / 140);
    g.save();
    g.globalAlpha = Math.min(1, (1100 - t) / 250);
    g.translate(w / 2, L.priceY - 6);
    g.scale(1.7 - 0.7 * k, 1.7 - 0.7 * k);
    g.rotate(-0.05);
    g.font = 'bold 40px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 8;
    g.strokeStyle = '#ffffff';
    g.strokeText(label('refuse'), 0, 0);
    g.fillStyle = '#d43d3d';
    g.fillText(label('refuse'), 0, 0);
    g.restore();
  }

  function drawHud(g: CanvasRenderingContext2D, w: number) {
    g.fillStyle = '#2b2b2b';
    g.textBaseline = 'top';
    g.font = '13px system-ui, sans-serif';
    g.fillText(plan.stallName, 16, 10);
    g.font = 'bold 17px system-ui, sans-serif';
    const total = plan.customers.length;
    g.fillText(label('customer', { n: Math.min(shown + 1, total), total }), 16, 30);
    g.textAlign = 'end';
    g.fillText(label('money', { money: session?.money ?? 0 }), w - 16, 30);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function drawShelf(g: CanvasRenderingContext2D, w: number) {
    const n = setup.display.length;
    const gap = 6;
    const cellW = Math.min(72, Math.floor((w - 24 - gap * (n - 1)) / Math.max(n, 1)));
    const x0 = (w - (cellW * n + gap * (n - 1))) / 2;
    g.fillStyle = '#b8895a';
    g.fillRect(8, L.shelfY + L.shelfH - 6, w - 16, 10);
    const v = visit();
    for (let s = 0; s < n; s++) {
      const key = setup.display[s]!;
      const info = setup.items[key.itemId];
      const x = x0 + s * (cellW + gap);
      const left = session?.left[s] ?? 0;
      const wanted = v && v.slot === s && phase !== 'done';
      g.fillStyle = wanted ? '#ffe2a8' : left > 0 ? '#fffaf0' : '#e5ddd0';
      g.fillRect(x, L.shelfY, cellW, L.shelfH - 8);
      g.strokeStyle = wanted ? '#c77d1a' : '#c9b79c';
      g.lineWidth = wanted ? 3 : 1;
      g.strokeRect(x, L.shelfY, cellW, L.shelfH - 8);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '24px system-ui, sans-serif';
      g.fillStyle = '#2b2b2b';
      g.fillText(info?.emoji ?? '📦', x + cellW / 2, L.shelfY + 20);
      g.font = '12px system-ui, sans-serif';
      g.fillText(label('left', { n: left }), x + cellW / 2, L.shelfY + 44);
    }
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  // ── 가게 안(M9-30a) ─────────────────────────────────────
  function drawRoom(g: CanvasRenderingContext2D, w: number) {
    g.fillStyle = '#e6cda2';
    g.fillRect(0, 56, w, 210);
    g.fillStyle = 'rgba(130,90,50,0.16)';
    for (let x = 0; x < w; x += 30) g.fillRect(x, 56, 2, 210);
    g.fillStyle = '#a97a4a';
    g.fillRect(0, 262, w, 62);
    g.fillStyle = 'rgba(70,40,20,0.18)';
    for (let y = 276; y < 324; y += 16) g.fillRect(0, y, w, 2);
    // 문
    g.fillStyle = '#6b4526';
    g.fillRect(4, 168, 58, 98);
    g.fillStyle = '#bfe0ea';
    g.fillRect(10, 174, 46, 92);
    g.fillStyle = '#8fbf6a';
    g.fillRect(10, 236, 46, 30);
    g.fillStyle = '#b5473a';
    g.fillRect(4, 168, 58, 16);
  }

  /** 가게에 선 한 사람. x·y는 발 자리 */
  function stand(
    g: CanvasRenderingContext2D,
    look: Parameters<typeof drawFigure>[1],
    x: number,
    y: number,
    size: number,
    facing: number,
    step = 0,
  ) {
    shadow(g, x, y, 11 * size);
    g.save();
    g.translate(x, y - 14 * size);
    g.scale(size, size);
    drawFigure(g, look, { look: facing, step });
    g.restore();
  }

  function drawGuests(g: CanvasRenderingContext2D, w: number) {
    const c = customer();
    const v = visit();
    // 다음 손님은 문간에서 안을 들여다본다
    const next = session && plan.customers[(v?.customer ?? 0) + 1];
    const k = walked();
    if (next && c && k >= 1) stand(g, next.look, 34, 262, 1.4, 1);
    if (c && v) {
      const spot = { x: 172, y: 312 };
      const n = setup.display.length;
      const cell = Math.min(72, Math.floor((w - 24 - 6 * (n - 1)) / Math.max(n, 1))) + 6;
      const shelfX = v.slot < 0 ? 150 : w / 2 + (v.slot - (n - 1) / 2) * cell;
      let [x, y, facing, step] = [spot.x, spot.y, 1, 0];
      if (k < 1) {
        const [from, to, q] =
          k < 0.45
            ? [{ x: 34, y: 268 }, { x: shelfX, y: 276 }, k / 0.45]
            : k < 0.62
              ? [{ x: shelfX, y: 276 }, { x: shelfX, y: 276 }, 0]
              : [{ x: shelfX, y: 276 }, spot, (k - 0.62) / 0.38];
        x = from.x + (to.x - from.x) * q;
        y = from.y + (to.y - from.y) * q;
        facing = to.x === from.x ? 0 : Math.sign(to.x - from.x);
        step = q > 0 ? Math.sin(clock / 90) : 0;
      } else if (phase === 'outcome' && v.status !== 'sold' && !isCalm()) {
        // 안 산 손님은 돌아서서 나간다
        const q = Math.min(1, (clock - Math.max(endedAt, (cameAt ?? clock) + WALK_MS)) / 700);
        x = spot.x - 80 * q;
        facing = -1;
        step = q < 1 ? Math.sin(clock / 90) : 0;
      } else if (refusing()) {
        const { k: far, face } = strayed();
        x = spot.x - 90 * far;
        facing = face;
        step = far > 0 && far < 1 ? Math.sin(clock / 90) : 0;
      }
      // 함께 온 사람
      if (c.fussy?.id === 'guest.child')
        stand(g, { shirt: '#e0a03a', hat: 'none' }, x - 36, y + 2, 1.2, facing, step);
      if (c.fussy?.id === 'guest.twins')
        stand(g, { shirt: '#c98a4a', hat: 'none' }, x - 40, y, 1.9, facing, step);
      stand(g, c.look, x, y, 1.9, facing, step);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const lot = session && v.slot >= 0 ? slotLot(session, v.slot) : undefined;
      if (lot && k >= 0.62 && (phase === 'bargain' || v.status === 'sold')) {
        g.font = '24px system-ui, sans-serif';
        g.fillStyle = '#2b2b2b';
        g.fillText(setup.items[lot.itemId]?.emoji ?? '📦', x + 30 * facing, y - 24);
      }
      if (plan.insight && !c.fussy && v.status === 'bargain' && k >= 1) {
        g.font = '22px system-ui, sans-serif';
        g.fillText(FACES[customerFace(v, price)], x - 34, y - 48);
      }
      if (k >= 1) {
        const dots = c.fussy
          ? ''
          : ` ${'●'.repeat(Math.max(0, v.patienceLeft))}${'○'.repeat(Math.max(0, c.patience - Math.max(0, v.patienceLeft)))}`;
        g.font = 'bold 13px system-ui, sans-serif';
        const text = `${c.emoji} ${c.name}${dots}`;
        const tw = g.measureText(text).width + 16;
        g.fillStyle = 'rgba(255,250,240,0.92)';
        g.beginPath();
        rrect(g, 6, 300, tw, 22, 8);
        g.fill();
        g.fillStyle = c.fussy ? '#a4401f' : '#3a2a1a';
        g.textAlign = 'start';
        g.fillText(text, 14, 311.5);
      }
    }
    // 계산대와 나
    stand(g, HERO, 304, 300, 1.9, -1);
    g.fillStyle = '#8a5a30';
    g.fillRect(238, 284, 122, 44);
    g.fillStyle = '#c08a50';
    g.fillRect(232, 278, 128, 10);
    pal.draw(
      g,
      clock,
      { x: 340, y: 262, size: 22 },
      { hold: session?.held ?? 0, hint: palUses(plan, 'hint') - (session?.asksLeft ?? 0) },
    );
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
    if (!c || !v) speak(g, label('closing'));
    else if (k >= 1) speak(g, speech(v));
  }

  /** 가게 안의 말풍선: 선반 아래, 손님 머리 위 */
  function speak(g: CanvasRenderingContext2D, line: string) {
    const [x, y, bw] = [72, 146, 276];
    let size = 15;
    g.font = `${size}px system-ui, sans-serif`;
    let lines = wrap(g, line, bw - 24);
    if (lines.length > 3) {
      size = 13;
      g.font = `${size}px system-ui, sans-serif`;
      lines = wrap(g, line, bw - 24);
    }
    const bh = lines.length * (size + 5) + 16;
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#c9b79c';
    g.lineWidth = 1.5;
    g.beginPath();
    rrect(g, x, y, bw, bh, 12);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(160, y + bh - 1);
    g.lineTo(172, y + bh + 10);
    g.lineTo(178, y + bh - 1);
    g.fill();
    g.fillStyle = '#2b2b2b';
    g.textBaseline = 'top';
    lines.forEach((s, i) => g.fillText(s, x + 12, y + 9 + i * (size + 5)));
    g.textBaseline = 'alphabetic';
  }

  /** 까다로운 손님: 몸짓과 버릇, 부를 값 넷 */
  function drawFussy(g: CanvasRenderingContext2D, w: number) {
    const v = visit()!;
    const f = fussy()!;
    if (walked() < 1) return;
    const lines = guestLines[f.id]!;
    const { act: doing, icon } = lines.moods[f.mood]!;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffe6a6';
    g.beginPath();
    rrect(g, 12, 340, w - 24, 30, 10);
    g.fill();
    g.fillStyle = '#5a3a12';
    g.font = 'bold 15px system-ui, sans-serif';
    g.fillText(`${icon} ${doing}`, w / 2, 356);
    g.font = '12px system-ui, sans-serif';
    g.fillStyle = '#6b5b45';
    const about = f.known ? label('g.knows', { habit: lines.habit }) : lines.look;
    wrap(g, about, w - 32).forEach((s, i) => g.fillText(s, w / 2, 383 + i * 15));
    g.fillStyle = '#2b2b2b';
    g.font = '13px system-ui, sans-serif';
    g.fillText(wantText(v), w / 2, 430);
    prices(v).forEach((p, i) => {
      const r = L.tiers[i]!;
      const on = i === tier;
      button(g, r, '', true, on);
      g.fillStyle = on ? '#ffffff' : '#2b2b2b';
      g.font = 'bold 16px system-ui, sans-serif';
      g.fillText(label(`g.tier${i}`), r.x + r.w / 2, r.y + 18);
      g.font = '13px system-ui, sans-serif';
      g.fillText(label('g.each', { price: p }), r.x + r.w / 2, r.y + 38);
    });
    button(g, L.pass, label('pass'), true);
    if (v.counter !== null) button(g, L.ask, label('accept', { counter: v.counter }), true);
    else if (plan.asks > 0)
      button(g, L.ask, label('ask', { n: session?.asksLeft ?? 0 }), (session?.asksLeft ?? 0) > 0);
    else {
      g.font = '12px system-ui, sans-serif';
      g.fillStyle = '#6b5b45';
      g.fillText(label('g.ask'), L.ask.x + L.ask.w / 2, L.ask.y + L.ask.h / 2);
    }
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function drawCustomer(g: CanvasRenderingContext2D, w: number) {
    const c = customer();
    const v = visit();
    const top = L.customerY;
    if (!c || !v) {
      bubble(g, w, top + 40, label('closing'));
      return;
    }
    const { k: far, face } = strayed();
    const x = 60 - far * 74;
    shadow(g, x, top + 124, 24);
    g.save();
    g.translate(x, top + 90);
    g.scale(2.3, 2.3);
    drawFigure(g, c.look, {
      look: face,
      step: far > 0 && far < 1 ? Math.sin(clock / 90) : 0,
    });
    g.restore();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '20px system-ui, sans-serif';
    g.fillStyle = '#2b2b2b';
    g.fillText(c.emoji, x + 34 * face, top + 108);
    // 사람 보는 눈(M8-07b): 지금 부르려는 값을 어떻게 여기는지 머리 위에 보인다
    if (plan.insight && v.status === 'bargain') {
      g.font = '24px system-ui, sans-serif';
      g.fillText(FACES[customerFace(v, price)], x, top + 14);
    }
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#2b2b2b';
    g.fillText(c.name, 60, top + 140);
    if (
      v.status === 'bargain' ||
      v.status === 'sold' ||
      v.status === 'left' ||
      v.status === 'passed'
    ) {
      // 인내심
      const dots =
        '●'.repeat(Math.max(0, v.patienceLeft)) +
        '○'.repeat(Math.max(0, c.patience - Math.max(0, v.patienceLeft)));
      g.font = '13px system-ui, sans-serif';
      g.fillStyle = '#8a5a2b';
      g.fillText(label('patience', { dots }), 60, top + 162);
    }
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
    pal.draw(
      g,
      clock,
      { x: pal.count > 1 ? 36 : 24, y: top + 112, size: pal.count > 1 ? 21 : 26 },
      {
        hold: session?.held ?? 0,
        hint: palUses(plan, 'hint') - (session?.asksLeft ?? 0),
      },
    );
    bubble(g, w, top, speech(v));
  }

  function speech(v: HaggleVisit): string {
    const c = plan.customers[v.customer]!;
    if (v.status === 'nothing') return label('nothing');
    if (c.fussy && v.status === 'sold') return label('g.sold');
    if (c.fussy && v.status === 'left') return label('g.left');
    if (v.status === 'sold') return label('deal', { price: v.price });
    if (v.status === 'left') return label('walkout');
    if (v.status === 'passed') return label('passed');
    if (stayed && v.counter !== null)
      return label('palHold', { pal: pal.who(), counter: v.counter });
    if (refusing()) return label(clock - refusedAt! < REFUSE_MS.stop ? 'refuse.go' : 'refuse.back');
    if (v.begged && !reaction && !asked) return label('begged', { counter: v.counter ?? 0 });
    if (asked && v.counter !== null) return label('lastPrice', { counter: v.counter });
    if (reaction && v.counter !== null) return label(reaction, { counter: v.counter });
    if (c.fussy) return guestLines[c.fussy.id]!.moods[c.fussy.mood]!.say[c.fussy.line]!;
    return c.greeting;
  }

  /** 오른쪽 말풍선(줄 바꿈) */
  function bubble(g: CanvasRenderingContext2D, w: number, top: number, textLine: string) {
    const x = 120;
    const bw = w - x - 12;
    g.font = '15px system-ui, sans-serif';
    const lines = wrap(g, textLine, bw - 24);
    const bh = Math.max(64, lines.length * 21 + 26);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#c9b79c';
    g.lineWidth = 1.5;
    g.beginPath();
    rrect(g, x, top + 30, bw, bh, 12);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(x, top + 70);
    g.lineTo(x - 12, top + 82);
    g.lineTo(x, top + 84);
    g.fill();
    g.fillStyle = '#2b2b2b';
    g.textBaseline = 'top';
    lines.forEach((line, i) => g.fillText(line, x + 12, top + 44 + i * 21));
    g.textBaseline = 'alphabetic';
  }

  function wrap(g: CanvasRenderingContext2D, s: string, maxW: number): string[] {
    const out: string[] = [];
    let line = '';
    for (const word of s.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (g.measureText(next).width > maxW && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    if (line) out.push(line);
    return out;
  }

  function wantText(v: HaggleVisit): string {
    const lot = session ? slotLot(session, v.slot) : undefined;
    const info = lot ? setup.items[lot.itemId] : undefined;
    return label('want', {
      item: `${info?.emoji ?? ''} ${info?.name ?? lot?.itemId ?? ''}`.trim(),
      qty: v.qty,
      market: Math.round(v.marketPrice),
    });
  }

  function drawBargain(g: CanvasRenderingContext2D, w: number) {
    const v = visit()!;
    g.textBaseline = 'middle';
    g.fillStyle = '#2b2b2b';
    g.font = '14px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(wantText(v), w / 2, L.wantY);
    // 부를 값
    const pct = v.marketPrice > 0 ? Math.round((price / v.marketPrice) * 100) : 100;
    g.font = 'bold 24px system-ui, sans-serif';
    g.fillText(label('price', { price }), w / 2, L.priceY);
    g.font = '13px system-ui, sans-serif';
    // 바가지 값이면 붉게 경고한다(이 값에 팔면 평판이 내려간다)
    const gouge = isGouge(setup.plan, { ...v, price });
    g.fillStyle = gouge ? '#b3261e' : '#6b5b45';
    const detail = label('priceDetail', { pct, total: price * v.qty });
    g.fillText(gouge ? `${detail} · ${label('gouge')}` : detail, w / 2, L.priceY + 28);
    // 슬라이더
    const { lo, hi } = priceRange(v);
    const s = L.slider;
    const mid = s.y + s.h / 2;
    g.fillStyle = '#e0d3bd';
    g.fillRect(s.x, mid - 4, s.w, 8);
    const marketX = s.x + ((v.marketPrice - lo) / (hi - lo)) * s.w;
    g.fillStyle = '#4f7cac';
    g.fillRect(marketX - 1, mid - 12, 2, 24);
    // 바가지 경계(이 값부터 평판이 내려간다)
    const gougeX = s.x + ((v.marketPrice * setup.plan.gouge.ratio - lo) / (hi - lo)) * s.w;
    if (gougeX > s.x && gougeX < s.x + s.w) {
      g.fillStyle = '#b3261e';
      g.fillRect(gougeX - 1, mid - 8, 2, 16);
    }
    const knobX = s.x + ((price - lo) / (hi - lo)) * s.w;
    g.beginPath();
    g.arc(knobX, mid, 14, 0, Math.PI * 2);
    g.fillStyle = '#c77d1a';
    g.fill();
    button(g, L.minus, '−', true);
    button(g, L.plus, '+', true);
    // 부르기·받기·보내기
    button(g, L.offer, label('offer'), true, true);
    const counter = v.counter;
    button(
      g,
      L.accept,
      counter !== null ? label('accept', { counter }) : label('noCounter'),
      counter !== null,
    );
    button(g, L.pass, label('pass'), true);
    g.font = '12px system-ui, sans-serif';
    g.fillStyle = '#6b5b45';
    g.textAlign = 'start';
    if (plan.asks > 0)
      button(
        g,
        askRect(),
        label(plan.refuses > 0 ? 'askShort' : 'ask', { n: session?.asksLeft ?? 0 }),
        (session?.asksLeft ?? 0) > 0,
      );
    if (plan.refuses > 0) {
      const r = refuseRect();
      const ready = !!session && canRefuse(session) && !refusing();
      button(g, r, label('refuseButton'), ready);
      if (ready) {
        g.strokeStyle = '#d43d3d';
        g.lineWidth = 3;
        g.beginPath();
        rrect(g, r.x, r.y, r.w, r.h, 10);
        g.stroke();
      }
      g.font = '13px system-ui, sans-serif';
      g.fillStyle = ready ? '#b3261e' : '#6b5b45';
      g.textAlign = 'end';
      const left = (session?.refusesLeft ?? 0) > 0;
      g.fillText(label(!left ? 'refuse.used' : ready ? 'refuse.now' : 'refuse.wait'), w - 12, 628);
    }
    if (plan.asks <= 0 && plan.refuses <= 0)
      g.fillText(label('marketMark'), L.pass.x + L.pass.w + 12, L.pass.y + L.pass.h / 2);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function drawOutcome(g: CanvasRenderingContext2D, w: number) {
    const v = visit();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#2b2b2b';
    if (v && v.slot >= 0) {
      g.font = '14px system-ui, sans-serif';
      g.fillText(wantText(v), w / 2, L.wantY);
    }
    if (v?.status === 'sold') {
      g.font = 'bold 22px system-ui, sans-serif';
      g.fillStyle = '#2f7a3a';
      g.fillText(label('soldFor', { total: v.price * v.qty }), w / 2, L.priceY + 10);
    }
    const f = fussy();
    if (v && f && (v.status === 'sold' || v.status === 'left')) {
      const kind =
        v.status === 'left'
          ? 'over'
          : isGuestHit(v)
            ? 'hit'
            : v.told && v.price === v.wtp
              ? 'told'
              : 'under';
      g.font = 'bold 15px system-ui, sans-serif';
      g.fillStyle = kind === 'hit' ? '#a4401f' : '#6b5b45';
      const { act: doing, icon } = guestLines[f.id]!.moods[f.mood]!;
      const face = { hit: '🎯', told: '🗣️', under: '😌', over: '🚶' }[kind];
      g.fillText(`${face} ${label(`g.${kind}`, { mood: guestText.moods[f.mood]! })}`, w / 2, 440);
      g.font = '13px system-ui, sans-serif';
      g.fillStyle = '#6b5b45';
      g.fillText(`${icon} ${doing}`, w / 2, 466);
    }
    const last = !session || shown >= session.visits.length - 1;
    button(g, L.next, last ? label('finish') : label('next'), true, true);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function button(
    g: CanvasRenderingContext2D,
    r: Rect,
    text: string,
    enabled: boolean,
    primary = false,
  ) {
    g.fillStyle = !enabled ? '#e8e1d6' : primary ? '#c77d1a' : '#fffaf0';
    g.strokeStyle = enabled ? '#a86a18' : '#cfc5b5';
    g.lineWidth = 1.5;
    g.beginPath();
    rrect(g, r.x, r.y, r.w, r.h, 10);
    g.fill();
    g.stroke();
    g.fillStyle = !enabled ? '#9a9080' : primary ? '#ffffff' : '#2b2b2b';
    g.font = `bold ${text.length > 8 ? 14 : 17}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, r.x + r.w / 2, r.y + r.h / 2);
  }

  return {
    update,
    render,
    currentResult: snapshot,
    inspect: () => {
      const v = visit();
      return {
        phase,
        shown,
        price,
        moves: moves.length,
        money: session?.money ?? 0,
        visits: session?.visits.length ?? 0,
        customers: plan.customers.length,
        status: v?.status ?? null,
        slot: v?.slot ?? -1,
        qty: v?.qty ?? 0,
        counter: v?.counter ?? null,
        asksLeft: session?.asksLeft ?? 0,
        refusesLeft: session?.refusesLeft ?? 0,
        refusing: refusing(),
        patienceLeft: v?.patienceLeft ?? 0,
        marketPrice: v?.marketPrice ?? 0,
        gouge: !!v && isGouge(plan, { ...v, price }),
        reaction,
        fussy: fussy()?.id ?? null,
        walking: walked() < 1,
        current: session ? (currentVisit(session)?.customer ?? null) : null,
      };
    },
  };
}

/** 둥근 네모 경로(오래된 브라우저에도 있는 arcTo로) */
function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export const haggleMinigame = defineMinigame('job.haggle', createHaggleScene);
