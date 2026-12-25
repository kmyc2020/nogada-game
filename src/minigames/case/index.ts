/**
 * 수상한 사건(M9-40f, IDEAS 28가): 돋보기로 현장의 자국을 찾고, 말과 어긋나는 자국을 짚고, 누가 왜 그랬는지 짚는다.
 * 틀려도 잃는 것이 없다. 별만 조금 줄고, 나갔다 와도 찾은 것은 그대로다.
 */
import { cue } from '../../audio/cue';
import { caseStars } from '../../core/cases';
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { CASES, caseText as t, TRAITS, type CaseBook, type Clue } from '../../ui/caseText';
import { defineMinigame } from '../engine/host';
import type { Scene, SceneContext } from '../engine/types';
import { box, buttonPad, person, write, type Btn, type Ctx } from '../fair/frame';
import { drawClue, drawScene, SCENE_H, SCENE_W } from './art';

/** 나갔다 와도 이어지는 것 */
export interface CaseNotes {
  found: string[];
  /** 짚은 거짓말 `사람/몇째` */
  caught: string[];
  misses: number;
}
export const NO_NOTES: CaseNotes = { found: [], caught: [], misses: 0 };
export interface CasePlan {
  id: string;
  title: string;
  seed: string;
  touch: boolean;
  notes: CaseNotes;
}
export interface CaseResult {
  solved: boolean;
  stars: number;
  notes: CaseNotes;
}
type Phase = 'look' | 'talk' | 'blame';

/** 이 말과 어긋나는 자국 */
export const clashOf = (book: CaseBook, claim: Readonly<Record<string, string>>): Clue[] =>
  book.clues.filter((c) =>
    Object.entries(claim).some(([k, v]) => c.facts?.[k] !== undefined && c.facts[k] !== v),
  );
/** 거짓말 `사람/몇째` 모두 */
export const liesOf = (book: CaseBook): string[] =>
  book.folk.flatMap((p) => p.lines.flatMap((l, i) => (l.claim ? [`${p.id}/${i}`] : [])));

const TOP = 92;
const LENS = 58;
const ZOOM = 1.9;
/** 돋보기 가운데가 이만큼 가까우면 자국 위다 */
const NEAR = 24;
const DWELL_MS = 420;
/** 이만큼 못 찾으면 하나가 반짝인다 */
const STUCK_MS = 22_000;
/** 손가락에 가리지 않게 돋보기를 위로 띄운다 */
const LIFT = 62;
const KEY_SPEED = 0.2;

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
/** 상자 안에 줄을 바꿔 적는다. 넘치면 글자를 줄인다 */
function para(
  g: Ctx,
  s: string,
  x: number,
  y: number,
  w: number,
  h: number,
  size: number,
  ink = '#33261a',
  bold = false,
  /** 위에서부터 적는다(아니면 가운데) */
  top = false,
) {
  let px = size;
  let rows: string[] = [];
  for (; px >= 11; px -= 0.5) {
    g.font = `${bold ? 'bold ' : ''}${px}px system-ui, sans-serif`;
    rows = wrap(g, s, w);
    if (rows.length * px * 1.32 <= h) break;
  }
  const step = px * 1.32;
  const from = y + (top ? 0 : (h - rows.length * step) / 2) + step / 2;
  rows.forEach((r, i) => write(g, r, x, from + i * step, px, ink, 'left', bold, w + 4));
}

export function createCaseScene(plan: CasePlan, ctx: SceneContext<CaseResult>): Scene<CaseResult> {
  const book = CASES[plan.id]!;
  const lies = liesOf(book);
  const { clues, folk } = book;
  const rng = createRng(plan.seed, 'case', plan.id);
  const whys = [0, 1, 2]
    .map((w) => ({ w, k: rng.next() }))
    .sort((a, b) => a.k - b.k)
    .map(({ w }) => w);
  const pad = buttonPad();
  const found = new Set(plan.notes.found);
  const caught = new Set(plan.notes.caught);
  let { misses } = plan.notes;
  let now = 0;
  const seenAll = () => found.size === clues.length;
  const heardAll = () => caught.size === lies.length;
  let phase: Phase = !seenAll() ? 'look' : !heardAll() ? 'talk' : 'blame';

  const lens = { x: SCENE_W / 2, y: SCENE_H / 2 };
  let mouse = { x: -1, y: -1 };
  let moved = false;
  let over: Clue | null = null;
  let overAt = 0;
  let newsAt = 0;
  /** 아래에 펼친 자국 */
  let open: Clue | null = null;
  let foundAt = -1e9;

  let who = 0;
  let line: number | null = null;
  let why: number | null = null;
  let reply: string | null = null;
  let wonAt: number | null = null;
  let finished = false;

  const key = (i: number) => `${folk[who]!.id}/${i}`;
  const clueBy = (id: string) => clues.find((c) => c.id === id)!;
  const goTo = (p: Phase) => {
    phase = p;
    open = null;
    line = null;
    reply = null;
    cue('tap');
  };
  const notes = (): CaseNotes => ({ found: [...found], caught: [...caught], misses });
  const missed = (s: string) => {
    misses += 1;
    reply = s;
    cue('no');
  };

  const pair = () => {
    const claim = folk[who]!.lines[line!]!.claim;
    if (!claim || !clashOf(book, claim).includes(open!)) return missed(t.talk.wrong);
    caught.add(key(line!));
    reply = null;
    line = null;
    cue(heardAll() ? 'won' : 'good');
  };
  const blame = () => {
    const p = folk[who]!;
    // 그 사람이 아니라고 말해 주는 자국을 하나 짚어 준다
    const off = clues.find((c) => c.needs && !p.traits.includes(c.needs));
    if (off) return missed(t.blame.wrongWho(p.name, off.name));
    const out = book.whys[why!]!.out;
    if (out) return missed(t.blame.wrongWhy(clueBy(out).name));
    wonAt = now;
    cue('won');
  };

  const tabs = (): Btn[] =>
    (['look', 'talk', 'blame'] as const).map((id, i) => ({
      id: `tab-${id}`,
      x: 8 + i * 116,
      y: 39,
      w: 112,
      h: 49,
      label: `${['🔍', '💬', '👉'][i]} ${t.tabs[id]}`,
      sub: [`${found.size}/${clues.length}`, `${caught.size}/${lies.length}`, '❓'][i]!,
      on: phase === id,
      off: (id === 'talk' && !seenAll()) || (id === 'blame' && !(seenAll() && heardAll())),
      press: () => goTo(id),
    }));
  const faces = (): Btn[] => {
    const w = 344 / folk.length;
    return folk.map((p, i) => ({
      id: `who-${p.id}`,
      x: 8 + i * w,
      y: TOP,
      w,
      h: 122,
      label: '',
      bare: true,
      press() {
        if (who !== i) {
          line = null;
          reply = null;
        }
        who = i;
        cue('tap');
      },
    }));
  };
  const grid = (y: number): Btn[] =>
    clues.map((c, i) => ({
      id: `clue-${c.id}`,
      x: 8 + (i % 3) * 116,
      y: y + Math.floor(i / 3) * 51,
      w: 112,
      h: 48,
      label: `${c.emoji} ${c.name}`,
      on: open === c,
      press() {
        open = open === c ? null : c;
        reply = null;
        cue('tap');
      },
    }));
  const main = (label: string, off: boolean, press: () => void): Btn => ({
    id: 'go',
    x: 40,
    y: 586,
    w: 280,
    h: 48,
    label,
    tone: 'main',
    off,
    press,
  });
  const buttons = (): Btn[] => {
    if (wonAt !== null) return [];
    if (phase === 'look')
      return [...tabs(), ...(seenAll() ? [main(t.look.go, false, () => goTo('talk'))] : [])];
    if (phase === 'talk')
      return [
        ...tabs(),
        ...faces(),
        ...folk[who]!.lines.map((_, i): Btn => ({
          id: `line-${i}`,
          x: 8,
          y: 240 + i * 68,
          w: 344,
          h: 64,
          label: '',
          bare: true,
          press() {
            line = line === i || caught.has(key(i)) ? null : i;
            reply = null;
            cue('tap');
          },
        })),
        ...grid(380),
        heardAll()
          ? main(t.talk.go, false, () => goTo('blame'))
          : main(line === null || !open ? t.talk.pick : t.talk.pair, line === null || !open, pair),
      ];
    return [
      ...tabs(),
      ...faces(),
      ...whys.map((w, i): Btn => ({
        id: `why-${w}`,
        x: 8,
        y: 240 + i * 50,
        w: 344,
        h: 48,
        label: book.whys[w]!.text,
        on: why === w,
        press() {
          why = w;
          reply = null;
          cue('tap');
        },
      })),
      ...grid(391),
      main(why === null ? t.blame.pick : t.blame.go, why === null, blame),
    ];
  };

  /** 돋보기 밑의 자국 */
  const under = () => {
    const d = (c: Clue) => Math.hypot(c.at[0] - lens.x, c.at[1] - lens.y);
    const best = clues.reduce((a, b) => (d(b) < d(a) ? b : a));
    return d(best) < NEAR ? best : null;
  };
  const search = (dt: number, input: Parameters<Scene<CaseResult>['update']>[1]) => {
    const keys = input.pad?.keys;
    const dx = (keys?.has('right') ? 1 : 0) - (keys?.has('left') ? 1 : 0);
    const dy = (keys?.has('down') ? 1 : 0) - (keys?.has('up') ? 1 : 0);
    // 움직이지 않은 포인터가 방향키를 끌어당기지 않게, 새로 움직였을 때만 따라간다
    const inside = input.y > TOP && input.y < TOP + SCENE_H + (plan.touch ? LIFT : 0);
    if ((input.x !== mouse.x || input.y !== mouse.y) && inside && now > 0) {
      if (!plan.touch || input.isDown) {
        lens.x = input.x;
        lens.y = input.y - TOP - (plan.touch ? LIFT : 0);
        moved = true;
      }
    }
    mouse = { x: input.x, y: input.y };
    if (dx || dy) {
      lens.x += dx * dt * KEY_SPEED;
      lens.y += dy * dt * KEY_SPEED;
      moved = true;
    }
    lens.x = Math.min(SCENE_W - 8, Math.max(8, lens.x));
    lens.y = Math.min(SCENE_H - 8, Math.max(8, lens.y));
    const c = under();
    if (c !== over) {
      over = c;
      overAt = now;
    }
    if (!over || !moved || now - overAt < DWELL_MS) return;
    if (!found.has(over.id)) {
      found.add(over.id);
      foundAt = now;
      newsAt = now;
      cue(seenAll() ? 'won' : 'good');
    }
    open = over;
  };

  const paper = (g: Ctx, y: number, h: number) => box(g, 8, y, 344, h, '#fffaf0', '#c9b48f', 12);

  /** 아래에 펼쳐 놓은 자국의 풀이(또는 방금 들은 답) */
  const drawNote = (g: Ctx, y: number, h: number, idle: string) => {
    paper(g, y, h);
    if (reply) return para(g, reply, 20, y + 4, 320, h - 8, 15, '#a33b22', true);
    if (!open) return para(g, idle, 20, y + 4, 320, h - 8, 15, '#6b5a45', true);
    write(g, `${open.emoji} ${open.name}`, 20, y + 17, 15, '#7a3f1c', 'left');
    para(g, open.note, 20, y + 29, 320, h - 33, 15, '#33261a', false, true);
  };

  const drawLook = (g: Ctx) => {
    const calm = isCalm();
    g.save();
    g.translate(0, TOP);
    g.beginPath();
    g.rect(0, 0, SCENE_W, SCENE_H);
    g.clip();
    const inner = (big: boolean) => {
      drawScene(g, book.scene);
      for (const c of clues) {
        const has = found.has(c.id);
        g.save();
        g.translate(...c.at);
        // 맨눈에는 잘 안 보인다
        g.globalAlpha = big || has ? 1 : 0.16;
        if (!big) g.scale(0.8, 0.8);
        drawClue(g, c);
        g.restore();
        if (has && !big) {
          g.strokeStyle = '#2f7a3a';
          g.lineWidth = 2.5;
          g.beginPath();
          g.arc(c.at[0], c.at[1], 20, 0, 7);
          g.stroke();
        }
      }
    };
    inner(false);
    const hint = now - newsAt > STUCK_MS && clues.find((c) => !found.has(c.id));
    if (hint) {
      const k = calm ? 0.6 : 0.45 + Math.sin(now / 260) * 0.35;
      g.globalAlpha = k;
      write(g, '✨', hint.at[0], hint.at[1] - 4, 22);
      g.globalAlpha = 1;
    }
    // 돋보기
    g.save();
    g.beginPath();
    g.arc(lens.x, lens.y, LENS, 0, 7);
    g.clip();
    g.translate(lens.x, lens.y);
    g.scale(ZOOM, ZOOM);
    g.translate(-lens.x, -lens.y);
    inner(true);
    g.restore();
    g.strokeStyle = '#6b4a2e';
    g.lineCap = 'round';
    g.lineWidth = 13;
    g.beginPath();
    g.moveTo(lens.x + LENS * 0.74, lens.y + LENS * 0.74);
    g.lineTo(lens.x + LENS * 1.4, lens.y + LENS * 1.4);
    g.stroke();
    g.strokeStyle = '#d8ab4a';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(lens.x, lens.y, LENS, 0, 7);
    g.stroke();
    if (over && moved && !found.has(over.id)) {
      g.strokeStyle = '#3d9a54';
      g.lineWidth = 7;
      g.beginPath();
      const k = Math.min(1, (now - overAt) / DWELL_MS);
      g.arc(lens.x, lens.y, LENS, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
      g.stroke();
    }
    if (now - foundAt < 900 && open) {
      const k = (now - foundAt) / 900;
      g.globalAlpha = 1 - k;
      write(g, '❗', lens.x, lens.y - LENS - 14 - (calm ? 0 : k * 14), 26);
      g.globalAlpha = 1;
    }
    g.restore();
    const n = clues.length - found.size;
    const idle = n === 0 ? t.look.all : found.size === 0 ? t.look.guide : t.look.left(n);
    if (n === 0) drawNote(g, 496, 86, idle);
    else drawNote(g, 498, 134, idle);
  };

  const drawFolk = (g: Ctx) => {
    box(g, 4, TOP, 352, 122, '#dbe8c8', '#a9bd8c', 12);
    folk.forEach((p, i) => {
      const w = 344 / folk.length;
      const x = 8 + w * (i + 0.5);
      if (who === i) box(g, x - w / 2 + 2, TOP + 3, w - 4, 116, '#ffe9b0', '#c0582b', 10);
      if (p.look)
        person(g, p.look, x, TOP + 56, 1.75, {
          hop: who === i && !isCalm() ? Math.abs(Math.sin(now / 300)) * 3 : 0,
        });
      else write(g, p.beast!, x, TOP + 54, 42);
      write(g, p.name, x, TOP + 104, 15, '#33261a', 'center', true, w - 8);
      // 의심할 말이 없는 이는 표시하지 않는다. 미리 보이면 읽을 까닭이 없다
      const mine = lies.filter((x) => x.startsWith(`${p.id}/`));
      if (phase === 'talk' && mine.length > 0 && mine.every((x) => caught.has(x)))
        write(g, '✅', x + w / 2 - 16, TOP + 18, 15);
    });
    const p = folk[who]!;
    write(
      g,
      p.traits.map((x) => `· ${TRAITS[x]}`).join('  '),
      180,
      TOP + 137,
      14,
      '#5a3f1c',
      'center',
      true,
      344,
    );
  };

  const drawTalk = (g: Ctx) => {
    drawFolk(g);
    folk[who]!.lines.forEach((l, i) => {
      const y = 240 + i * 68;
      const got = caught.has(key(i));
      const on = line === i;
      box(
        g,
        8,
        y,
        344,
        64,
        got ? '#e3f1dc' : on ? '#ffe08a' : '#ffffff',
        got ? '#7fae74' : on ? '#b9791b' : '#c9b48f',
        14,
      );
      para(g, got ? l.then! : `“${l.say}”`, 20, y + 4, 320, 56, 15, '#2b2b2b', true);
    });
    const left = lies.length - caught.size;
    drawNote(g, 483, 98, left === 0 ? t.talk.all : `${t.talk.who} ${t.talk.left(left)}`);
  };
  const drawBlame = (g: Ctx) => {
    drawFolk(g);
    drawNote(g, 494, 88, `${t.blame.ask} ${t.blame.why}`);
  };

  return {
    update(dt, input, at) {
      now = at;
      if (wonAt !== null) {
        if (now > wonAt + 500 && !finished && input.events.some((e) => e.type === 'tap')) {
          finished = true;
          ctx.finish({ solved: true, stars: caseStars(misses), notes: notes() });
        }
        return;
      }
      if (phase === 'look') search(dt, input);
      for (const e of input.events) {
        if (wonAt !== null) break;
        // 현장에서 방향키는 돋보기를 움직인다
        if (phase === 'look' && (e.type === 'command' || ('byKey' in e && e.byKey))) {
          if (e.type === 'tap' && seenAll()) goTo('talk');
          continue;
        }
        pad.read({ ...input, events: [e] }, buttons())?.press();
      }
    },
    render(g) {
      const list = buttons();
      g.fillStyle = '#f1e2c0';
      g.fillRect(0, 0, 360, 640);
      if (phase === 'look') drawLook(g);
      else if (phase === 'talk') drawTalk(g);
      else drawBlame(g);
      pad.draw(g, list);
      box(g, -4, -8, 368, 44, 'rgba(58,36,18,0.92)');
      write(g, plan.title, 12, 19, 16, '#ffe9b8', 'left', true, 336);
      if (wonAt === null) return;
      const k = isCalm() ? 1 : Math.min(1, (now - wonAt) / 260);
      g.fillStyle = `rgba(30,18,8,${0.62 * k})`;
      g.fillRect(0, 0, 360, 640);
      box(g, 20, 150, 320, 320, '#fff3c4', '#d0862a', 18);
      write(g, `🎉 ${t.right}`, 180, 184, 22, '#7a3f1c');
      const p = folk[who]!;
      if (p.look) person(g, p.look, 180, 250, 2.3);
      else write(g, p.beast!, 180, 246, 58);
      write(g, p.name, 180, 306, 17, '#33261a');
      para(g, p.look ? `“${book.owns}”` : book.owns, 40, 320, 280, 88, 16, '#33261a', true);
      write(g, '⭐'.repeat(caseStars(misses)), 180, 424, 20);
      write(g, t.tap, 180, 452, 14, '#6b5a45', 'center', false);
    },
    currentResult: () => ({
      solved: wonAt !== null,
      stars: caseStars(misses),
      notes: notes(),
    }),
    inspect: () => ({
      phase: wonAt === null ? phase : 'over',
      found: [...found],
      caught: [...caught],
      misses,
      lens: { x: lens.x, y: lens.y + TOP },
      clues: clues.map((c) => ({ id: c.id, x: c.at[0], y: c.at[1] + TOP })),
      buttons: buttons().map(({ id, x, y, w, h, off }) => ({ id, x, y, w, h, off: !!off })),
    }),
  };
}

export const caseMinigame = defineMinigame('case', createCaseScene, { pad: true });
