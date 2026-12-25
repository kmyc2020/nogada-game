/**
 * 저녁 주막(M9-30b): 평상에 앉은 네 손님의 말을 듣고 가진 음식을 나눠 낸다. 규칙은 core/tavern.
 * 음식의 결은 다 보여 주고, 손님이 바라는 결은 말로만 들려준다. 그 사이를 잇는 것이 이 판의 재미다.
 */
import { cue } from '../../audio/cue';
import { judgeDish, type Serving, type Verdict } from '../../core/tavern';
import type { Look, PatronNeed } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { wrap } from './cards';
import {
  box,
  ease,
  lanternRow,
  person,
  write,
  type Board,
  type Btn,
  type Ctx,
  type Say,
} from './frame';

export interface TavernSeat {
  name: string;
  look: Look;
  need: PatronNeed;
  lines: readonly [string, string];
  regular: boolean;
}
export interface TavernBowl {
  itemId: string;
  quality: number;
  qty: number;
  name: string;
  emoji: string;
  /** 등급 이름 */
  tier: string;
  traits: readonly { id: string; name: string; emoji: string }[];
}
export interface TavernSetup {
  seats: TavernSeat[];
  tray: TavernBowl[];
  asks: number;
}

/** 말 한 줄의 글자 수. 첫마디와 속말이 저마다 두 줄까지 */
export const SAY_WIDTH = 24;
const SHOW_MS = 1500;
const PAGE = 8;
const SEAT_X = (i: number) => 48 + i * 88;
const FACE: Record<Verdict, string> = { 2: '😋', 1: '😐', 0: '😣' };

export function tavernBoard(setup: TavernSetup, say: Say): Board {
  const { seats, tray } = setup;
  const left = tray.map((b) => b.qty);
  const serves: Serving[] = seats.map(() => null);
  const verdicts: (Verdict | null)[] = seats.map(() => null);
  const asked = seats.map((s) => s.regular);
  let asks = setup.asks;
  let at: number | null = null;
  let food: number | null = null;
  let page = 0;
  let shown = -Infinity;
  let last = 0;
  let sure = false;
  let over = false;
  let clock = 0;
  const pages = Math.ceil(tray.length / PAGE);
  const hits = () => verdicts.filter((v) => v === 2).length;

  const serve = () => {
    const seat = at!;
    const bowl = tray[food!]!;
    const v = judgeDish(
      seats[seat]!.need,
      bowl.traits.map((t) => t.id),
    );
    serves[seat] = { itemId: bowl.itemId, quality: bowl.quality };
    verdicts[seat] = v;
    left[food!]!--;
    last = seat;
    shown = clock;
    food = null;
    cue(v === 2 ? 'good' : v === 1 ? 'tap' : 'hurt');
    const next = seats.findIndex((_, i) => !serves[i]);
    if (next < 0 || !left.some((n) => n > 0)) over = true;
  };
  const showing = (now: number) => now < shown + SHOW_MS;

  return {
    won: () => (over && !showing(clock) ? hits() >= 2 : null),
    busy: showing,
    serves: () => serves,
    inspect: () => ({ at, food, asks, asked, verdicts, serves, page, sure }),
    buttons() {
      if (showing(clock)) return [];
      const free = (press: () => void) => () => {
        sure = false;
        press();
      };
      const list: Btn[] = seats.map((_, i) => ({
        id: `seat-${i}`,
        x: SEAT_X(i) - 42,
        y: 74,
        w: 84,
        h: 132,
        label: '',
        bare: true,
        off: !!serves[i],
        press: free(() => (at = i)),
      }));
      if (at !== null && !serves[at] && !asked[at])
        list.push({
          id: 'ask',
          x: 180,
          y: 302,
          w: 168,
          h: 44,
          label: say(asks > 0 ? 'v.ask' : 'v.asked', { n: asks }),
          off: asks <= 0,
          press: free(() => {
            asked[at!] = true;
            asks--;
          }),
        });
      tray.slice(page * PAGE, page * PAGE + PAGE).forEach((_, k) => {
        const i = page * PAGE + k;
        list.push({
          id: `food-${i}`,
          x: 8 + (k % 4) * 87,
          y: 360 + Math.floor(k / 4) * 84,
          w: 83,
          h: 80,
          label: '',
          bare: true,
          off: left[i]! <= 0,
          press: free(() => (food = i)),
        });
      });
      if (pages > 1)
        list.push({
          id: 'page',
          x: 296,
          y: 584,
          w: 56,
          h: 48,
          label: `▶ ${page + 1}/${pages}`,
          press: free(() => (page = (page + 1) % pages)),
        });
      const w = pages > 1 ? 282 : 344;
      const ready = at !== null && !serves[at] && food !== null && left[food]! > 0;
      list.push(
        ready
          ? {
              id: 'serve',
              x: 8,
              y: 584,
              w,
              h: 48,
              label: say('v.serve', { name: `${tray[food!]!.emoji} ${tray[food!]!.name}` }),
              tone: 'main',
              press: free(serve),
            }
          : {
              id: 'end',
              x: 8,
              y: 584,
              w,
              h: 48,
              label: say(sure ? 'v.end.sure' : 'v.end'),
              tone: sure ? 'warn' : 'plain',
              press: () => {
                if (sure) over = true;
                sure = true;
              },
            },
      );
      return list;
    },
    draw(g, _view, now) {
      clock = now;
      room(g, now);
      seats.forEach((s, i) => seat(g, s, i, now));
      talk(g, now);
      bowls(g);
    },
  };

  function room(g: Ctx, now: number) {
    g.fillStyle = '#5a3c26';
    g.fillRect(0, 0, 360, 640);
    g.fillStyle = '#2c3350';
    g.fillRect(0, 36, 360, 100);
    g.fillStyle = '#7d5738';
    for (const x of [0, 116, 236, 352]) g.fillRect(x, 36, 8, 130);
    lanternRow(g, 40, now);
    // 평상
    box(g, -8, 176, 376, 32, '#b0793f', '#6a4424', 5);
    g.strokeStyle = 'rgba(70,40,18,0.35)';
    g.lineWidth = 1.5;
    for (let x = 30; x < 360; x += 44) {
      g.beginPath();
      g.moveTo(x, 178);
      g.lineTo(x, 206);
      g.stroke();
    }
  }

  function seat(g: Ctx, s: TavernSeat, i: number, now: number) {
    const x = SEAT_X(i);
    const v = verdicts[i];
    const fresh = showing(now) && last === i;
    if (at === i && !fresh) {
      g.globalAlpha = 0.9;
      box(g, x - 42, 74, 84, 132, 'rgba(255,224,138,0.28)', '#ffe08a', 12);
      g.globalAlpha = 1;
    }
    const hop = fresh && v === 2 && !isCalm() ? Math.abs(Math.sin(now / 120)) * 9 : 0;
    person(g, s.look, x, 146, 1.7, { hop, look: 0 });
    if (serves[i]) {
      const bowl = tray.find((b) => b.itemId === serves[i]!.itemId)!;
      const k = fresh ? ease((now - shown) / 350) : 1;
      write(g, bowl.emoji, x, 184 + (1 - k) * 60, 24);
      write(g, FACE[v!], x + 24, 98, 22);
    } else if (at !== i) {
      box(g, x + 8, 82, 30, 22, '#fffaf0', '#b59a72', 9);
      write(g, '…', x + 23, 91, 16, '#6b4a30');
    }
    box(g, x - 40, 209, 80, 20, 'rgba(40,24,10,0.75)', undefined, 6);
    write(g, `${s.regular ? '⭐' : ''}${s.name}`, x, 219, 12.5, '#ffe9b8', 'center', true, 76);
  }

  function talk(g: Ctx, now: number) {
    box(g, 8, 234, 344, 118, '#fffaf0', '#b59a72', 12);
    const fresh = showing(now);
    const who = fresh ? last : at;
    if (who === null) {
      write(g, say('v.pick'), 180, 292, 16, '#6b4a30');
      return;
    }
    const s = seats[who]!;
    const v = verdicts[who];
    if (v !== null && v !== undefined) {
      write(g, FACE[v], 40, 290, 34);
      write(g, say(`v.${v}.${who % 2}`), 68, 290, 15.5, '#33261a', 'left', true, 276);
      return;
    }
    const first = wrap(s.lines[0], SAY_WIDTH);
    first.forEach((l, i) => write(g, l, 20, 252 + i * 21, 15, '#33261a', 'left', true, 324));
    if (asked[who])
      wrap(s.lines[1], SAY_WIDTH).forEach((l, i) =>
        write(g, l, 20, 252 + (first.length + i) * 21 + 6, 15, '#a0482a', 'left', true, 324),
      );
  }

  function bowls(g: Ctx) {
    tray.slice(page * PAGE, page * PAGE + PAGE).forEach((b, k) => {
      const i = page * PAGE + k;
      const x = 8 + (k % 4) * 87;
      const y = 360 + Math.floor(k / 4) * 84;
      g.globalAlpha = left[i]! > 0 ? 1 : 0.35;
      box(g, x, y, 83, 80, food === i ? '#ffe08a' : '#fff3da', food === i ? '#b9791b' : '#c9ac7e');
      write(g, b.emoji, x + 41, y + 20, 26);
      if (left[i]! > 1) write(g, `×${left[i]}`, x + 79, y + 12, 12, '#6b4a30', 'right');
      write(g, b.name, x + 41, y + 44, 12.5, '#33261a', 'center', true, 78);
      write(
        g,
        b.traits.map((t) => t.emoji).join(''),
        x + 41,
        y + 65,
        13,
        '#33261a',
        'center',
        false,
        78,
      );
      g.globalAlpha = 1;
    });
    const b = food === null ? null : tray[food]!;
    write(
      g,
      b
        ? `${b.tier} ${b.name}: ${b.traits.map((t) => `${t.emoji}${t.name}`).join(' ')}`
        : say(at === null ? 'v.pick' : 'v.food'),
      180,
      548,
      14,
      '#ffe9b8',
      'center',
      true,
      344,
    );
    write(g, say('v.score', { n: hits() }), 180, 570, 12.5, '#e8cfa4', 'center', false);
  }
}
