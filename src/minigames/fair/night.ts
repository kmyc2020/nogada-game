/**
 * 도깨비 야시장(M9-30i): 파란 불빛 아래 도깨비 넷이 판을 벌였다. 하나를 눌러 말을 걸고 물건끼리 바꾼다.
 * 무엇을 얼마나 내놓는지와 졸랐을 때의 답은 core/night가 이미 정해 두었고, 여기서는 고르게만 한다.
 */
import { cue } from '../../audio/cue';
import { dealQty, type NightDeal, type NightStall } from '../../core/night';
import type { Look } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import {
  box,
  ease,
  person,
  ribbon,
  write,
  type Board,
  type Btn,
  type Ctx,
  type Say,
} from './frame';

export interface NightItem {
  emoji: string;
  name: string;
  volume: number;
}
export interface NightSetup {
  stalls: (NightStall & { say: string; have: number })[];
  items: Readonly<Record<string, NightItem>>;
  /** 창고에 남은 칸 */
  free: number;
  rival: { name: string; look: Look };
}

const SPOTS = [
  { x: 74, y: 132 },
  { x: 286, y: 132 },
  { x: 74, y: 256 },
  { x: 286, y: 256 },
] as const;
const WALK_MS = 420;
const NOTE_MS = 1500;

export function nightBoard(setup: NightSetup, say: Say): Board {
  const { stalls, items } = setup;
  const state = stalls.map(() => ({ asked: false, shut: false, done: false }));
  const deals: NightDeal[] = [];
  let { free } = setup;
  let at: number | null = null;
  let from = { x: 180, y: 312 };
  let to = { ...from };
  let walkAt = -1e9;
  let note: { text: string; tone: 'good' | 'bad'; at: number } | null = null;
  let over = false;
  let wrestle = false;
  let clock = 0;

  const me = (now: number) => {
    const k = ease((now - walkAt) / WALK_MS);
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, k };
  };
  const walkTo = (x: number, y: number) => {
    const p = me(clock);
    from = { x: p.x, y: p.y };
    to = { x, y };
    walkAt = clock;
  };
  const tell = (text: string, tone: 'good' | 'bad') => (note = { text, tone, at: clock });

  const qtyOf = (i: number) => dealQty(stalls[i]!, state[i]!.asked);
  const roomOf = (i: number) => {
    const { want, give } = stalls[i]!;
    return (qtyOf(i) ?? 0) * items[give.itemId]!.volume - want.qty * items[want.itemId]!.volume;
  };
  const block = (i: number): 'g.short' | 'g.full' | null =>
    stalls[i]!.have < stalls[i]!.want.qty
      ? 'g.short'
      : roomOf(i) > 0 && roomOf(i) > free
        ? 'g.full'
        : null;
  const open = (i: number) => !state[i]!.shut && !state[i]!.done;

  const trade = () => {
    const i = at!;
    deals.push({ stall: i, asked: state[i]!.asked });
    free -= roomOf(i);
    state[i]!.done = true;
    tell(say('g.done'), 'good');
    cue('good');
  };
  const more = () => {
    const i = at!;
    state[i]!.asked = true;
    const plus = stalls[i]!.more;
    if (plus === null) {
      state[i]!.shut = true;
      tell(say('g.no'), 'bad');
      cue('hurt');
    } else {
      tell(say('g.yes', { n: plus }), 'good');
      cue('good');
    }
  };

  return {
    won: () => (over ? true : null),
    busy: () => false,
    deals: () => deals,
    wrestles: () => wrestle,
    aside: () => setup.rival.name,
    inspect: () => ({ at, deals, state, wrestle }),
    buttons() {
      if (over) return [];
      const list: Btn[] = stalls.map((_, i) => ({
        id: `stall-${i}`,
        x: SPOTS[i]!.x - 70,
        y: SPOTS[i]!.y - 62,
        w: 140,
        h: 122,
        label: '',
        bare: true,
        press: () => {
          at = i;
          note = null;
          walkTo(SPOTS[i]!.x + (i % 2 ? -66 : 66), SPOTS[i]!.y + 34);
        },
      }));
      if (at !== null && open(at)) {
        const why = block(at);
        list.push({
          id: 'trade',
          x: 12,
          y: 506,
          w: 164,
          h: 54,
          label: say('g.trade'),
          ...(why && { sub: say(why) }),
          tone: 'main',
          off: why !== null,
          press: trade,
        });
        if (!state[at]!.asked)
          list.push({
            id: 'more',
            x: 184,
            y: 506,
            w: 164,
            h: 54,
            label: say('g.more'),
            sub: say('g.moreSub'),
            press: more,
          });
      }
      list.push(
        {
          id: 'wrestle',
          x: 12,
          y: 574,
          w: 164,
          h: 54,
          label: say('g.wrestle'),
          sub: say('g.wrestleSub', { name: setup.rival.name }),
          press: () => {
            wrestle = true;
            over = true;
          },
        },
        {
          id: 'leave',
          x: 184,
          y: 574,
          w: 164,
          h: 54,
          label: say('g.leave'),
          sub: say('g.leaveSub'),
          press: () => (over = true),
        },
      );
      return list;
    },
    draw(g, view, now) {
      clock = now;
      const t = isCalm() ? 0 : now;
      ground(g, view.width, view.height, t);
      const hero = me(now);
      const actors: { y: number; draw(): void }[] = stalls.map((s, i) => ({
        y: SPOTS[i]!.y,
        draw: () => stall(g, s, SPOTS[i]!, t + i * 700, state[i]!, at === i),
      }));
      actors.push({
        y: 200,
        draw: () => {
          strawRing(g);
          person(g, setup.rival.look, 180, 196, 1.7, {
            hop: Math.abs(Math.sin(t / 420)) * 3,
            look: Math.sin(t / 900) * 0.6,
          });
        },
      });
      actors.push({
        y: hero.y,
        draw: () =>
          person(g, HERO, hero.x, hero.y, 1.45, {
            look: Math.sign(to.x - from.x) * 0.7,
            step: hero.k < 1 ? Math.sin(now / 70) : 0,
          }),
      });
      actors.sort((a, b) => a.y - b.y);
      for (const it of actors) it.draw();
      panel(g, now);
    },
  };

  function stall(
    g: Ctx,
    s: NightStall,
    { x, y }: { x: number; y: number },
    t: number,
    st: { shut: boolean; done: boolean },
    on: boolean,
  ) {
    if (on) {
      g.fillStyle = 'rgba(140,220,255,0.22)';
      g.beginPath();
      g.ellipse(x, y + 24, 84, 30, 0, 0, 7);
      g.fill();
    }
    flame(g, x - 52, y - 28, t, st.shut ? 0.35 : 1);
    person(g, { shirt: s.shirt, hat: 'horn' }, x, y - 8, 1.7, {
      hop: st.shut ? 0 : Math.abs(Math.sin(t / 500)) * (st.done ? 6 : 2),
      look: on ? (x < 180 ? 0.8 : -0.8) : Math.sin(t / 1100) * 0.6,
      back: st.shut,
    });
    // 멍석 위에 벌여 놓은 것
    box(g, x - 44, y + 14, 88, 26, st.shut ? '#5b5246' : '#c9a566', '#6b4a28', 5);
    if (!st.shut) {
      const emoji = st.done ? '🤝' : items[s.give.itemId]!.emoji;
      const n = st.done ? 1 : Math.min(3, s.give.qty);
      for (let i = 0; i < n; i++) write(g, emoji, x + (i - (n - 1) / 2) * 24, y + 25, 19);
    }
    write(g, s.name, x, y + 51, 13, st.shut ? '#8f9bb0' : '#dff3ff', 'center', true, 150);
  }

  function panel(g: Ctx, now: number) {
    if (note && now - note.at > NOTE_MS * 2) note = null;
    box(g, 6, 346, 348, 288, 'rgba(24,26,48,0.92)', '#5f7fb8', 14);
    if (at === null) {
      write(g, say('g.pick'), 180, 424, 15.5, '#dff3ff', 'center', true, 330);
      return;
    }
    const s = stalls[at]!;
    const st = state[at]!;
    if (note) ribbon(g, note.text, 358, note.tone);
    else {
      box(g, 14, 356, 332, 38, '#eef6ff', '#8fb4e8', 12);
      write(g, `“${s.say}”`, 180, 375, 14.5, '#25304d', 'center', true, 318);
    }
    const half = (x: number, title: string, id: string, qty: number, sub: string, lack = false) => {
      box(g, x, 402, 150, 92, '#fff8e8', '#b59a72');
      write(g, title, x + 75, 416, 12, '#7a5c2e');
      write(g, items[id]!.emoji, x + 32, 450, 32);
      write(g, `${qty}`, x + 100, 442, 24, '#33261a');
      write(g, sub, x + 100, 464, 12, lack ? '#b3261e' : '#6b5a45', 'center', false, 92);
      write(g, items[id]!.name, x + 75, 484, 13.5, '#33261a', 'center', true, 142);
    };
    const { want, give } = s;
    half(14, say('g.want'), want.itemId, want.qty, say('g.have', { n: s.have }), s.have < want.qty);
    write(g, '➡️', 180, 446, 20);
    half(196, say('g.give'), give.itemId, qtyOf(at) ?? give.qty, '');
    if (!open(at))
      write(g, say(st.done ? 'g.done' : 'g.closed'), 180, 533, 15, '#dff3ff', 'center', true, 320);
  }
}

/** 푸른 밤 숲의 빈터 */
function ground(g: Ctx, w: number, h: number, t: number) {
  g.fillStyle = '#141a33';
  g.fillRect(-w, -h, w * 3, h * 3);
  g.fillStyle = '#233a3c';
  g.beginPath();
  g.ellipse(180, 250, 300, 190, 0, 0, 7);
  g.fill();
  g.fillStyle = '#2f4c48';
  g.beginPath();
  g.ellipse(180, 246, 210, 140, 0, 0, 7);
  g.fill();
  for (let i = 0; i < 15; i++) {
    const x = -20 + i * 29;
    const tall = 34 + ((i * 37) % 26);
    g.fillStyle = i % 2 ? '#0f2027' : '#12282c';
    g.beginPath();
    g.moveTo(x - 20, 84);
    g.lineTo(x, 84 - tall);
    g.lineTo(x + 20, 84);
    g.fill();
  }
  // 떠도는 도깨비불
  for (let i = 0; i < 7; i++)
    flame(
      g,
      30 + i * 50 + Math.sin(t / 1300 + i * 2) * 14,
      66 + Math.cos(t / 900 + i) * 9 + (i % 2) * 16,
      t + i * 300,
      0.5,
    );
}

function flame(g: Ctx, x: number, y: number, t: number, k: number) {
  const s = (9 + Math.sin(t / 130) * 1.4) * (0.6 + k * 0.4);
  const glow = g.createRadialGradient(x, y, 1, x, y, s * 3.4);
  glow.addColorStop(0, `rgba(120,215,255,${0.5 * k})`);
  glow.addColorStop(1, 'rgba(120,215,255,0)');
  g.fillStyle = glow;
  g.fillRect(x - s * 4, y - s * 4, s * 8, s * 8);
  g.globalAlpha = k;
  for (const [r, c] of [
    [1, '#49b6ff'],
    [0.55, '#dcf6ff'],
  ] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x + Math.sin(t / 170) * 2, y - s * 1.7 * r);
    g.quadraticCurveTo(x + s * r, y - s * 0.2, x + s * 0.7 * r, y + s * 0.4 * r);
    g.quadraticCurveTo(x, y + s * 1.1 * r, x - s * 0.7 * r, y + s * 0.4 * r);
    g.quadraticCurveTo(x - s * r, y - s * 0.2, x + Math.sin(t / 170) * 2, y - s * 1.7 * r);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** 씨름판의 새끼줄 동그라미 */
function strawRing(g: Ctx) {
  g.fillStyle = '#8f7a4e';
  g.beginPath();
  g.ellipse(180, 214, 46, 15, 0, 0, 7);
  g.fill();
  g.strokeStyle = '#d9bd84';
  g.lineWidth = 3;
  g.setLineDash([7, 4]);
  g.stroke();
  g.setLineDash([]);
}
