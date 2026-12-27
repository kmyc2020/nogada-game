/**
 * 넉살과 값 싸움(M9-82): 손님 하나를 두고 두 좌판이 번갈아 당긴다. 데려와도 밑지면 손해다.
 * 넉살의 부채가 빨라지면 밑지고 있는 것: 그때 놓으면 동전이 돈통에서 거꾸로 날아 나간다. 규칙은 `price.ts`
 */
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { drawPoint, drawTeach, skipButton } from '../fair/teach';
import { box, buttonPad, ease, person, words, write, type Btn, type Ctx } from '../fair/frame';
import { createFx } from '../horde/fx';
import {
  bluffs,
  costOf,
  giftsOf,
  holder,
  hooked,
  LESSON,
  MOVES,
  neoksal,
  play,
  PRICE,
  priceOf,
  PULL,
  settle,
  sold,
  startLesson,
  startPrice,
  winner,
  type Move,
  type PriceGame,
  type Round,
  type Side,
} from './price';
import {
  coin,
  drawGuest,
  drawJar,
  drawMarket,
  drawNeoksal,
  drawSelf,
  drawStall,
  drawTalk,
  GUESTS,
  JAR,
  PATH_Y,
  SELLER,
  stoneAt,
  type Mood,
} from './priceArt';

export interface PricePlan {
  seed: string;
  from: Round;
  /** 배우는 손님부터 */
  learn?: boolean;
  /** 이 한 판만 하고 끝낸다(마을에서 겨룰 때) */
  only?: boolean;
}
export interface PriceResult {
  won: number;
  me: number;
  him: number;
  /** 넉살이 밑지고 판 손님(이긴 판들을 다 더함) */
  baited: number;
  /** 진 판 */
  lost: number;
}
type Phase = 'enter' | 'me' | 'think' | 'walk' | 'drop' | 'sell' | 'leave' | 'end' | 'cheer';

const STEP_MS = 230;
const COIN_MS = 110;
const BASE_COINS = 14;

export function createPriceScene(
  plan: PricePlan,
  ctx: SceneContext<PriceResult>,
): Scene<PriceResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const pad = buttonPad();
  let now = 0;
  let t = 0;
  let frozen = 0;
  let shake = { at: -1e9, k: 0 };
  let game = 0;
  let rng = createRng(plan.seed, 'price', 0);
  let g0: PriceGame = startPrice(plan.from, rng);
  let phase: Phase = 'enter';
  let since = 0;
  let from = 0;
  let to = 0;
  let hops = 0;
  let thinkMs = 900;
  let folded = false;
  let fast = false;
  let fanBeats = 0;
  let nextBeat = 0;
  let losses = 0;
  let won = plan.from - 1;
  let baited = 0;
  let sale: { who: Side; gain: number; flown: number; coins: number } | null = null;
  const jar = { me: 0, him: 0 };
  let jarHit = { side: 'me' as Side, at: -1e9 };
  let say: { text: string; until: number; side: Side; big: boolean } | null = null;
  let tip: string | null = null;
  const told = new Set<string>();
  let worst: { at: number; gain: number } | null = null;
  let done = false;
  /** 배우는 손님을 받는 중 */
  let learning = false;

  const deal = () => g0.deals[Math.min(g0.at, g0.deals.length - 1)]!;
  const enter = (next: Phase) => {
    phase = next;
    since = t;
  };
  const speak = (key: string, ms = 2400, side: Side = 'him', big = false) =>
    (say = { text: L(`say.${key}`), until: now + ms, side, big });
  const hint = (key: string) => {
    if (told.has(key) || tip) return;
    told.add(key);
    // 누를 때까지 남는다
    tip = L(`tip.${key}`);
  };
  const jolt = (ms: number, k: number) => {
    frozen = Math.max(frozen, now + ms);
    shake = { at: now, k };
  };
  const losing = () => deal().his < 0;
  const result = (): PriceResult => ({
    won,
    me: g0.purse.me,
    him: g0.purse.him,
    baited,
    lost: losses,
  });

  function start(round: Round, learn = false) {
    learning = learn;
    game++;
    rng = createRng(plan.seed, 'price', game);
    g0 = learn ? startLesson() : startPrice(round, rng);
    jar.me = jar.him = 0;
    worst = null;
    fx.clear();
    say = null;
    if (!learn) speak(String(round), 2800);
    guestIn();
  }
  function guestIn() {
    from = to = 0;
    sale = null;
    folded = false;
    fast = false;
    tip = null;
    enter('enter');
  }
  function turn() {
    const d = deal();
    if (d.turn === 'me') {
      enter('me');
      if (learning) return;
      if (fast) hint(losing() ? 'fan' : 'brow');
      else if (d.last) hint('stop');
      return;
    }
    thinkMs = rng.int(700, 1050);
    folded = !learning && hooked(d);
    if (folded) {
      fx.ring('knock', 6);
      speak('fold', 1800);
    }
    enter('think');
  }
  function act(move: Move) {
    const d = deal();
    const who = d.turn;
    tip = null;
    if (move === 'stop') {
      const by = holder(d);
      fx.ring('swing', 3);
      fx.word({ x: SELLER[who].x, y: SELLER[who].y - 40 }, L('stop'), 24, '#ffffff');
      if (who === 'him') speak(by === 'him' ? 'take' : d.mine < 0 ? 'push' : 'quit', 1500);
      play(d, move);
      return enter('drop');
    }
    const { cost } = PULL[move];
    from = d.x;
    play(d, move);
    to = d.x;
    hops = 0;
    if (move === 'cut') fx.ring('tap', -3);
    else fx.ring('item');
    const seller = SELLER[who];
    fx.word(
      { x: seller.x + (who === 'me' ? 30 : -30), y: seller.y - 40 },
      `−${cost}`,
      24,
      '#ff922b',
    );
    if (who === 'me') {
      if (move === 'cut' && rng.chance(0.4)) speak(`cut.${rng.int(1, 2)}`, 1900);
    } else {
      if (move === 'gift' && !folded) speak('gift', 1700);
      const was = fast;
      fast = losing() || bluffs(d, g0.round, rng);
      if (fast && !was) {
        fanBeats = 0;
        nextBeat = now;
        speak(losing() ? 'loss' : 'bluff', 2600);
      }
    }
    enter('walk');
  }
  function sell() {
    const d = deal();
    const who = sold(d)!;
    const at = g0.at;
    const gain = settle(g0);
    sale = {
      who,
      gain,
      flown: 0,
      coins: Math.max(1, Math.round(Math.abs(gain) / 4)),
    };
    fast = false;
    folded = false;
    enter('sell');
    if (who === 'him') {
      if (gain < 0) {
        if (!learning) baited++;
        jolt(120, 7);
        fx.ring('lost', 8);
        fx.word({ x: 180, y: 220 }, L('bad'), 42, '#ffd43b', 20);
        speak('bad', 3000);
      } else {
        fx.ring('no', 3);
        fx.word({ x: 180, y: 220 }, L('hissold'), 30, '#ffffff', 20);
      }
    } else if (gain < 0) {
      if (!worst || gain < worst.gain) worst = { at, gain };
      jolt(60, 4);
      fx.ring('lost');
      fx.word({ x: 180, y: 220 }, L('oops'), 34, '#ff6b6b', 20);
      speak('mine', 3000);
    } else {
      jolt(60, 3);
      fx.ring('great');
      fx.word({ x: 180, y: 220 }, L('sold'), 36, '#8ce99a', 20);
    }
  }

  // ── 입력 ─────────────────────────────────────────

  function subOf(m: Move): Pick<Btn, 'sub' | 'tone' | 'off'> {
    const d = deal();
    if (m === 'stop') {
      const by = d.last ? holder(d) : null;
      return {
        sub: L(`stop.${by ?? 'none'}`),
        tone: by === 'me' && d.mine > 0 ? 'main' : 'plain',
        off: !by,
      };
    }
    return { sub: L(`do.${m}`), tone: d.mine < PULL[m].cost ? 'warn' : 'plain' };
  }
  /** 배우는 손님: 지금 시키는 것. 그것만 눌린다 */
  const asked = () => (learning && phase === 'me' ? LESSON[deal().log.length / 2]! : null);
  function buttons(): Btn[] {
    if (!learning) return choices();
    return [...choices(), skipButton(L('skip'), () => start(plan.from), { x: 137, y: 74 })];
  }
  function choices(): Btn[] {
    const only = asked();
    if (phase === 'me')
      return MOVES.map((m, i) => ({
        id: m,
        x: 10 + i * 116,
        y: 552,
        w: 108,
        h: 68,
        label: L(m),
        ...subOf(m),
        ...(only && m !== only ? { off: true } : {}),
        press: () => act(m),
      }));
    if (phase === 'end') {
      const win = winner(g0) === 'me';
      if (learning)
        return [
          {
            id: 'next',
            x: 90,
            y: 554,
            w: 180,
            h: 64,
            label: L('begin'),
            tone: 'main',
            press: () => start(plan.from),
          },
        ];
      if (plan.only && win)
        return [
          {
            id: 'done',
            x: 90,
            y: 554,
            w: 180,
            h: 64,
            label: L('done'),
            tone: 'main',
            press: leave,
          },
        ];
      return [
        ...(plan.only
          ? [{ id: 'leave', x: 22, y: 554, w: 104, h: 64, label: L('leave'), press: leave }]
          : []),
        {
          id: win ? 'next' : 'again',
          x: plan.only ? 138 : 90,
          y: 554,
          w: plan.only ? 200 : 180,
          h: 64,
          label: L(win ? 'next' : 'again'),
          tone: 'main',
          press: () => start(win ? 2 : g0.round),
        },
      ];
    }
    return [];
  }

  // ── 한 걸음 ──────────────────────────────────────────

  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    if (now >= frozen) t += dt;
    const age = t - since;
    if (fast && now > nextBeat && fanBeats < 6 && phase !== 'sell') {
      nextBeat = now + 560;
      fanBeats++;
      fx.ring('swing', -4);
    }
    const hit = pad.read(input, buttons());
    if (hit) return hit.press();
    switch (phase) {
      case 'enter':
        if (age > 1000) turn();
        break;
      case 'think':
        if (age > thinkMs) act(learning ? 'gift' : neoksal(deal(), g0.round, rng));
        break;
      case 'walk': {
        const n = Math.max(1, Math.round(Math.abs(to - from)));
        while (hops < n && age > (hops + 1) * STEP_MS) {
          hops++;
          fx.ring('thud', 6);
          fx.burst({ x: guestX(), y: PATH_Y + 24 }, '#d8c190', 5, 60, 2.5);
        }
        if (age < n * STEP_MS + 260) break;
        folded = false;
        if (sold(deal())) sell();
        else turn();
        break;
      }
      case 'drop':
        if (age > 520) sell();
        break;
      case 'sell':
        coins(age);
        break;
      case 'leave':
        if (age > 650) {
          if (winner(g0)) finish();
          else guestIn();
        }
        break;
      case 'cheer':
        if (age > 3600 || (age > 1200 && input.events.some((e) => e.type === 'tap'))) {
          done = true;
          ctx.finish(result());
        }
        break;
      default:
    }
  }
  function coins(age: number) {
    const s = sale!;
    // 동전이 닿을 때마다 돈통의 수가 하나씩 바뀐다
    const landed = Math.min(s.coins, Math.max(0, Math.floor((age - 420 - 460) / COIN_MS) + 1));
    while (s.flown < landed) {
      s.flown++;
      const up = s.gain < 0 ? -s.flown : s.flown;
      fx.ring('coin', Math.max(-12, Math.min(16, up)));
      jarHit = { side: s.who, at: now };
    }
    jar[s.who] = g0.purse[s.who] - s.gain + Math.round((s.gain * s.flown) / s.coins);
    if (age > 420 + 460 + s.coins * COIN_MS + 700) enter('leave');
  }
  function leave() {
    done = true;
    ctx.finish(result());
  }
  function finish() {
    if (learning) return enter('end');
    const win = winner(g0) === 'me';
    if (win) {
      won = Math.max(won, g0.round);
      fx.ring('great', 4);
      if (g0.round === 2) {
        speak('cheer', 6000, 'him', true);
        shake = { at: now, k: 10 };
        fx.ring('heavy');
        fx.burst({ x: 180, y: 260 }, '#ffd43b', 26, 260, 6, true);
        return enter('cheer');
      }
      speak('won', 6000);
    } else {
      losses++;
      fx.ring('no');
      speak(`lost.${worst ? worst.at + 1 : 0}`, 6000);
    }
    enter('end');
  }

  // ── 그리기 ──────────────────────────────────────────

  function guestX() {
    if (phase !== 'walk') return stoneAt(to);
    const n = Math.max(1, Math.round(Math.abs(to - from)));
    const k = Math.min(1, (t - since) / (n * STEP_MS));
    return stoneAt(from + (to - from) * k);
  }
  function render(g: Ctx, view: StageView) {
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 280);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    drawMarket(g, view.width, view.height);
    const age = t - since;
    const over = phase === 'end' || phase === 'cheer';
    if (phase === 'cheer') crowd(g, age);
    sellers(g, age, over);
    stalls(g, over);
    if (!over) guest(g, age);
    for (const side of ['me', 'him'] as const) {
      const hit = Math.max(0, 1 - (now - jarHit.at) / 120);
      drawJar(
        g,
        side,
        Math.max(0, BASE_COINS + Math.round(jar[side] / 3)),
        jarHit.side === side ? Math.sin(now / 12) * 2 * hit : 0,
      );
      const x = side === 'me' ? 82 : 278;
      write(
        g,
        L('net', { n: jar[side] }),
        x,
        88,
        20,
        jar[side] < 0 ? '#d43d3d' : '#3b2a1e',
        side === 'me' ? 'left' : 'right',
      );
    }
    if (phase === 'sell') flying(g, age);
    fx.over(g);
    if (say && now < say.until) drawTalk(g, say.text, say.side, say.big);
    if (phase === 'end' && winner(g0) === 'him' && age > 900) drawTalk2(g);
    head(g, over);
    const list = buttons();
    pad.draw(g, list);
    if (phase === 'me')
      for (const b of list)
        if (b.tone === 'warn') {
          box(g, b.x + 22, b.y - 13, b.w - 44, 24, '#d43d3d', '#fff6e0', 12);
          write(g, L('minus'), b.x + b.w / 2, b.y - 1, 14, '#ffffff');
        }
    teach(g, list);
    g.restore();
  }
  function teach(g: Ctx, list: readonly Btn[]) {
    if (!learning) return;
    if (phase === 'end') return void drawTeach(g, L('teach.end'), { x: 180, y: 128 });
    const only = asked();
    const at = Math.floor(deal().log.length / 2);
    if (phase === 'sell' || phase === 'leave' || phase === 'drop') return;
    const key = only ? `teach.${at + 1}` : deal().log.length === 0 ? 'teach.1' : null;
    if (key) drawTeach(g, L(key), { x: 180, y: 128, step: [at + 1, LESSON.length] });
    const b = list.find((o) => o.id === only);
    if (b) drawPoint(g, b.x + b.w / 2, b.y, now);
  }
  function drawTalk2(g: Ctx) {
    // 진 벌칙: 내 입으로 크게
    write(g, L('say.praise'), 62, 352, 17, '#2f6f8f');
    g.globalAlpha = 0.5;
    write(g, L('say.praise'), 84, 332, 13, '#2f6f8f');
    g.globalAlpha = 1;
  }
  function head(g: Ctx, over: boolean) {
    if (over && learning) return;
    if (over) {
      const win = winner(g0) === 'me';
      textAt(g, L(win ? 'iwin' : 'ilose'), 180, 40, 36, win ? '#e59a00' : '#d43d3d');
      return;
    }
    const me = deal().turn === 'me';
    if (!sale && phase !== 'enter') {
      const mine = phase === 'walk' ? !me : me;
      textAt(g, L(mine ? 'me' : 'him'), 180, 30, 24, mine ? '#2f6f8f' : '#8a3f7a');
    }
    write(
      g,
      learning ? L('trial') : L('guest', { n: Math.min(3, g0.at + (sale ? 0 : 1)) }),
      180,
      56,
      15,
      '#5b4634',
    );
    if (tip) drawTeach(g, tip, { x: 180, y: 160 });
  }
  function crowd(g: Ctx, age: number) {
    // 지나가던 셋이 돌아본다
    GUESTS.forEach((look, i) => {
      const turned = age > 500 + i * 160;
      person(g, look, 90 + i * 88, PATH_Y - 20 + (i % 2) * 20, 1.8, {
        look: turned ? (i - 1) * -0.6 + 0.3 : i % 2 ? 1 : -1,
        back: !turned,
        hop: turned ? Math.max(0, Math.sin((age - i * 160) / 110)) * 7 : 0,
      });
    });
  }
  function guest(g: Ctx, age: number) {
    const i = Math.min(2, sale ? g0.at - 1 : g0.at);
    const d = g0.deals[i]!;
    let x = guestX();
    let y = PATH_Y;
    let hop = 0;
    let step = 0;
    let face = to === 0 ? 0 : Math.sign(to) * -0.6;
    if (phase === 'enter') {
      const k = Math.min(1, age / 800);
      y = 226 + (PATH_Y - 226) * k;
      step = k < 1 ? Math.sin(age / 70) : 0;
      face = 0;
    } else if (phase === 'walk') {
      const n = Math.max(1, Math.round(Math.abs(to - from)));
      const k = age / STEP_MS;
      if (k < n) hop = Math.abs(Math.sin(k * Math.PI)) * 13;
      face = Math.sign(to - from) * -0.9;
    } else if (phase === 'sell' || phase === 'leave') {
      const s = sale!;
      const k = ease(age / 400);
      if (phase === 'sell') x += ((s.who === 'me' ? 54 : 306) - x) * k;
      if (phase === 'leave') {
        x = s.who === 'me' ? 54 : 306;
        y = PATH_Y - 100 * Math.min(1, age / 650);
        step = Math.sin(age / 60);
      }
    }
    drawGuest(
      g,
      {
        look: GUESTS[i]!,
        x,
        y,
        hop,
        step,
        face,
        beans: phase === 'me' || phase === 'think' || phase === 'walk' ? d.left : null,
        bag: !!sale && (phase === 'leave' || age > 400),
        mood:
          sale || phase === 'walk'
            ? 'plain'
            : d.left === 1
              ? 'stomp'
              : d.left <= 3
                ? 'yawn'
                : 'plain',
      },
      now,
    );
  }
  function stalls(g: Ctx, over: boolean) {
    const i = Math.min(2, sale || over ? Math.max(0, g0.at - 1) : g0.at);
    const d = g0.deals[i]!;
    const names = { price: L('price'), cost: L('cost'), keep: L('keep') };
    // 진 만큼 넉살의 본전이 드러난다. 팔고 나면 늘 보인다
    const open = i < losses || !!sale || over;
    for (const side of ['me', 'him'] as const) {
      const price = priceOf(d, side);
      drawStall(g, side, {
        price,
        was: price < PRICE ? PRICE : null,
        cost: side === 'me' || open ? costOf(d, side) : null,
        gifts: giftsOf(d, side),
        keep: side === 'me' ? d.mine : open ? d.his : null,
        words: names,
      });
    }
  }
  function sellers(g: Ctx, age: number, over: boolean) {
    const win = winner(g0) === 'me';
    const s = sale;
    const bleeding = !!s && s.who === 'him' && s.gain < 0 && phase === 'sell';
    const glad = over ? win : !!s && s.who === 'me' && s.gain >= 0;
    let mood: Mood = 'calm';
    if (over) mood = phase === 'cheer' ? 'glad' : win ? 'sour' : 'glad';
    else if (bleeding) mood = 'panic';
    else if (s) mood = s.who === 'him' ? 'glad' : s.who === 'me' && s.gain < 0 ? 'glad' : 'sour';
    else if (fast) mood = 'grin';
    const jump = (on: boolean, ms: number) => (on ? Math.abs(Math.sin(now / ms)) * 12 : 0);
    drawSelf(g, jump(glad, 120), glad, glad ? 1 : 0);
    drawNeoksal(
      g,
      {
        mood,
        beat: fast ? 280 : 1500,
        brow: fast && losing(),
        folded,
        hide:
          g0.round === 2 && g0.at === 0 && phase === 'enter'
            ? Math.sin(Math.min(1, age / 1000) * Math.PI)
            : 0,
        grab: bleeding ? ease((age - 200) / 250) : 0,
        hop: jump(over && !win, 130) + (phase === 'cheer' ? jump(true, 160) : 0),
      },
      now,
    );
  }
  /** 팔리면 손님에게서 돈통으로, 밑지면 돈통에서 손님에게 거꾸로 */
  function flying(g: Ctx, age: number) {
    const s = sale!;
    const a = { x: s.who === 'me' ? 54 : 306, y: PATH_Y - 6 };
    const b = JAR[s.who];
    for (let i = 0; i < s.coins; i++) {
      const k = (age - 420 - i * COIN_MS) / 460;
      if (k <= 0 || k >= 1) continue;
      const p = s.gain < 0 ? 1 - k : k;
      const swing = Math.sin(k * Math.PI) * (s.who === 'me' ? 46 : -46);
      coin(g, a.x + (b.x - a.x) * p + swing + Math.sin(i * 7) * 7, a.y + (b.y - a.y) * p, 8);
    }
  }

  start(plan.from, plan.learn);
  return {
    update,
    render,
    currentResult: result,
    inspect: () => {
      const d = deal();
      return {
        ...result(),
        phase,
        round: g0.round,
        at: g0.at,
        x: d.x,
        mine: d.mine,
        his: d.his,
        left: d.left,
        last: d.last,
        holds: holder(d),
        learning,
        fast,
        sale: sale && { who: sale.who, gain: sale.gain },
        winner: winner(g0),
        buttons: buttons().map((b) => ({ id: b.id, x: b.x + b.w / 2, y: b.y + b.h / 2 })),
      };
    },
  };
}
export const priceMinigame = defineMinigame<PricePlan, PriceResult>('price', createPriceScene);
