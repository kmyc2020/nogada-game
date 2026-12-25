/**
 * 관아 마당(M9-40h, IDEAS 40나): 두 사람의 말을 듣고 물건을 살피고 셋을 물은 뒤, 누가 거짓말했는지와 어떻게 시킬지를 고른다.
 * 물증과 구경꾼의 말은 늘 사실이다. 그와 어긋난 말을 한 사람이 거짓말쟁이고, 어긋난 말이 없으면 오해다(core/courtCases).
 */
import { cue } from '../../audio/cue';
import { ASKS, type CourtCase } from '../../core/courtCases';
import { createRng } from '../../core/rng';
import type { Look } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { defineMinigame } from '../engine/host';
import type { Scene, SceneContext } from '../engine/types';
import {
  box,
  buttonPad,
  crowd,
  FONT,
  person,
  words,
  write,
  type Btn,
  type Ctx,
} from '../fair/frame';

export interface CourtPlan {
  def: CourtCase;
}
export interface CourtResult {
  /** 판결하지 않고 나왔으면 null */
  verdict: { blame: 0 | 1 | null; way: 0 | 1 | 2 } | null;
}

const MAGISTRATE: Look = { shirt: '#8f2f3a', hat: 'gat' };
const FACE: Record<string, string> = { proud: '😤', sweat: '💦', shy: '😳', cry: '😢', calm: '' };
/** 두 사람과 구경꾼 증인이 선 자리 */
const AT = [
  { x: 66, y: 262 },
  { x: 294, y: 262 },
  { x: 180, y: 168 },
] as const;
const WITNESS: Look = { shirt: '#5d8f8a', hat: 'scarf' };
const PANEL = { x: 10, y: 334, w: 340, h: 112 };

type Phase = 'open' | 'look' | 'book' | 'who' | 'way' | 'truth' | 'end';

function rows(g: Ctx, s: string, max: number): string[] {
  const out: string[] = [];
  for (const word of s.split(' ')) {
    const last = out.at(-1);
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= max)
      out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

export function createCourtScene(
  { def }: CourtPlan,
  ctx: SceneContext<CourtResult>,
): Scene<CourtResult> {
  const say = words(ctx.labels);
  const pad = buttonPad();
  const [a, b] = [def.sides[0]!, def.sides[1]!];
  // 자료에 적힌 차례로는 어느 물음이 결정타인지 보이므로 다툼마다 섞는다
  const rng = createRng(def.id, 'asks');
  const asks = def.asks
    .map((q) => ({ q, at: rng.next() }))
    .sort((x, y) => x.at - y.at)
    .map((x) => x.q);
  let now = 0;
  let phase: Phase = 'open';
  /** 처음에 차례로 듣는 것: 이야기 → 갑 → 을 → 갑 → 을 */
  let beat = 0;
  /** 지금 말하는 사람(0·1·2), 물건이면 null */
  let talker: number | null = null;
  let title = say('tale');
  let line = def.tale;
  let mood = '';
  let saidAt = 0;
  const turns = [0, 0];
  const seen = new Set<number>();
  const asked: number[] = [];
  let blame: 0 | 1 | null = null;
  let way: 0 | 1 | 2 | null = null;
  let finished = false;
  let right = false;

  const speak = (who: number | null, head: string, text: string, face = '') => {
    talker = who;
    title = head;
    line = text;
    mood = face;
    saidAt = now;
  };
  const nameOf = (who: number) => def.sides[who]?.name ?? say('crowd');
  const hear = (who: 0 | 1) => {
    speak(who, nameOf(who), def.sides[who]!.says[turns[who]! % 2]!.text);
    turns[who]! += 1;
    cue('tap');
  };
  const show = (i: number) => {
    const p = def.proofs[i]!;
    seen.add(i);
    speak(null, `${p.emoji} ${p.name}`, p.text);
    cue('pick');
  };
  const ask = (i: number) => {
    const q = asks[i]!;
    if (!asked.includes(i)) {
      if (asked.length >= ASKS) return;
      asked.push(i);
    }
    speak(q.to, nameOf(q.to), q.a, q.mood);
    cue('tap');
  };
  const to = (next: Phase) => () => {
    phase = next;
    saidAt = now;
    cue('tap');
  };
  const decide = (who: 0 | 1 | null) => () => {
    blame = who;
    to('way')();
  };
  const order = (w: 0 | 1 | 2) => () => {
    way = w;
    right = blame === def.liar;
    phase = 'truth';
    saidAt = now;
    cue(right ? 'won' : 'bell');
  };

  const wide = (
    id: string,
    y: number,
    label: string,
    press: () => void,
    tone?: Btn['tone'],
  ): Btn => ({
    id,
    x: 14,
    y,
    w: 332,
    h: 50,
    label,
    ...(tone && { tone }),
    press,
  });

  function buttons(): Btn[] {
    if (phase === 'open')
      return [
        wide(
          'next',
          470,
          `${beat < 4 ? say('next') : say('start')} ▶`,
          () => {
            beat += 1;
            if (beat <= 4) return hear(((beat - 1) % 2) as 0 | 1);
            phase = 'look';
            speak(null, `🔍 ${say('start')}`, say('startSay'));
          },
          'main',
        ),
      ];
    if (phase === 'book') return [wide('close', 580, say('close'), to('look'), 'main')];
    if (phase === 'who')
      return [
        wide('who0', 456, `👈 ${say('lied', { name: a.name })}`, decide(0)),
        wide('who1', 510, `${say('lied', { name: b.name })} 👉`, decide(1)),
        wide('both', 564, `🤝 ${say('both')}`, decide(null)),
        { ...back(), id: 'back' },
      ];
    if (phase === 'way')
      return def.ways.map((w, i) =>
        wide(
          `way${i}`,
          456 + i * 56,
          `${'🪙🧹🍡'.match(/./gu)![i]} ${w.label}`,
          order(i as 0 | 1 | 2),
        ),
      );
    if (phase === 'truth') return [wide('after', 580, `${say('after')} ▶`, to('end'), 'main')];
    if (phase === 'end')
      return [
        wide(
          'end',
          580,
          say('end'),
          () => {
            if (finished) return;
            finished = true;
            ctx.finish(result());
          },
          'main',
        ),
      ];
    const left = ASKS - asked.length;
    return [
      ...([0, 1] as const).map((who) => ({
        id: `side${who}`,
        x: AT[who].x - 46,
        y: AT[who].y - 74,
        w: 92,
        h: 134,
        label: '',
        bare: true,
        press: () => hear(who),
      })),
      ...def.proofs.map((_, i) => ({
        id: `proof${i}`,
        x: 126 + i * 56,
        y: 236,
        w: 52,
        h: 56,
        label: '',
        bare: true,
        press: () => show(i),
      })),
      ...asks.map((_, i) => ({
        id: `ask${i}`,
        x: 10 + (i % 2) * 172,
        y: 452 + Math.floor(i / 2) * 62,
        w: 168,
        h: 56,
        label: '',
        bare: true,
        off: left === 0 && !asked.includes(i),
        press: () => ask(i),
      })),
      { id: 'book', x: 10, y: 580, w: 110, h: 50, label: `📖 ${say('book')}`, press: to('book') },
      {
        id: 'judge',
        x: 128,
        y: 580,
        w: 222,
        h: 50,
        label: `⚖️ ${say('judge')}`,
        tone: left === 0 ? ('main' as const) : ('plain' as const),
        press: to('who'),
      },
    ];
  }
  const back = (): Btn => ({
    id: 'back',
    x: 250,
    y: 52,
    w: 100,
    h: 46,
    label: say('back'),
    press: to('look'),
  });
  const result = (): CourtResult => ({ verdict: way === null ? null : { blame, way } });

  function drawYard(g: Ctx) {
    const t = isCalm() ? 0 : now;
    g.fillStyle = '#bfe0ee';
    g.fillRect(0, 0, 360, 128);
    // 대청과 기와
    box(g, 60, 40, 240, 92, '#b98a58', undefined, 0);
    g.fillStyle = '#8a5a34';
    for (const x of [66, 128, 224, 286]) g.fillRect(x, 40, 9, 92);
    g.fillStyle = '#3f4a5a';
    g.beginPath();
    g.moveTo(22, 46);
    g.quadraticCurveTo(48, 40, 74, 8);
    g.lineTo(286, 8);
    g.quadraticCurveTo(312, 40, 338, 46);
    g.closePath();
    g.fill();
    g.fillStyle = '#566479';
    for (let x = 82; x < 290; x += 16) g.fillRect(x, 10, 5, 34);
    // 마당
    g.fillStyle = '#dcc191';
    g.fillRect(0, 126, 360, 520);
    g.fillStyle = 'rgba(150,110,60,0.18)';
    for (let i = 0; i < 26; i++) g.fillRect((i * 67) % 356, 200 + ((i * 41) % 120), 6, 2);
    crowd(g, 172, now, phase === 'truth' ? right : phase === 'end', 1.05);
    // 원님과 책상
    const nod = phase === 'look' || phase === 'open' ? 0 : Math.abs(Math.sin(t / 200)) * 2;
    person(g, MAGISTRATE, 180, 94, 1.65, { hop: nod });
    box(g, 138, 106, 84, 22, '#7a4a2a', '#4f2d17', 4);
    write(g, '⚖️', 180, 117, 13);
    if (talker === 2)
      person(g, WITNESS, AT[2].x, AT[2].y + 22, 1.5, { hop: Math.abs(Math.sin(t / 150)) * 3 });
    // 멍석과 두 물건
    if (phase !== 'end') {
      write(g, def.emoji, 180, 214 - Math.abs(Math.sin(t / 520)) * 3, 27);
      box(g, 118, 232, 124, 64, '#c9a560', '#9a7838', 4);
      def.proofs.forEach((p, i) => {
        const x = 152 + i * 56;
        const lift = seen.has(i) ? 0 : Math.abs(Math.sin(t / 300 + i)) * 4;
        write(g, p.emoji, x, 264 - lift, 30);
        if (phase === 'look' && !seen.has(i)) write(g, '❔', x + 18, 240 - lift, 14);
      });
    }
    drawSides(g, t);
  }

  function drawSides(g: Ctx, t: number) {
    const done = phase === 'end' ? way : null;
    ([0, 1] as const).forEach((who) => {
      const s = def.sides[who]!;
      const talking = talker === who && (phase === 'look' || phase === 'open');
      const inward = who === 0 ? 1 : -1;
      // 판결 뒤에는 가까이 다가선다
      const x = done === null ? AT[who].x : 180 - inward * (done === 2 ? 40 : 58);
      const hop =
        done !== null
          ? Math.abs(Math.sin(t / 220 + who)) * 6
          : talking
            ? Math.abs(Math.sin(t / 140)) * 4
            : 0;
      const guilty = phase === 'truth' && def.liar === who;
      const shake = talking && mood === 'sweat' ? Math.sin(t / 40) * 1.6 : 0;
      person(g, s.look, x + shake, AT[who].y - (guilty ? 0 : 6), 2.5, {
        look: inward * 0.8,
        hop,
        turn: guilty ? inward * 0.28 : 0,
      });
      if (talking && FACE[mood]) write(g, FACE[mood]!, x + inward * 30, AT[who].y - 62, 24);
      if (guilty) write(g, '💦', x + inward * 34, AT[who].y - 48, 22);
      if (done === 1 && (def.liar === null || def.liar === who)) {
        g.save();
        g.translate(x + inward * 30, AT[who].y - 4);
        g.rotate(Math.sin(t / 180) * 0.35);
        write(g, '🧹', 0, 0, 34);
        g.restore();
      }
      box(g, who === 0 ? 6 : 206, 303, 148, 24, 'rgba(255,248,232,0.94)', undefined, 8);
      write(g, s.name, who === 0 ? 80 : 280, 315, 14, '#33261a', 'center', true, 140);
    });
    if (done === 0) {
      const k = isCalm() ? 0.5 : (t / 1100) % 1;
      const k2 = def.liar === 1 ? 1 - k : k;
      write(g, '🪙', 122 + 116 * k2, 238 - Math.sin(k * Math.PI) * 44, 24);
    }
    if (done === 2) {
      write(g, '🍡', 180, 262 - Math.abs(Math.sin(t / 260)) * 5, 34);
      for (let i = 0; i < 5; i++) {
        const k = isCalm() ? i / 5 : (t / 2600 + i / 5) % 1;
        g.globalAlpha = 1 - k;
        write(g, '💗', 110 + i * 35, 230 - k * 60, 15);
        g.globalAlpha = 1;
      }
    }
  }

  function panel(g: Ctx, head: string, text: string, y = PANEL.y, h = PANEL.h) {
    const k = isCalm() ? 1 : Math.min(1, (now - saidAt) / 160);
    g.save();
    g.translate(180, y + h / 2);
    g.scale(0.96 + 0.04 * k, 0.96 + 0.04 * k);
    g.translate(-180, -y - h / 2);
    box(g, PANEL.x, y, PANEL.w, h, '#fffaf0', '#b59a72', 12);
    const tail = talker === 0 ? 66 : talker === 1 ? 294 : null;
    if (tail !== null && (phase === 'look' || phase === 'open')) {
      g.fillStyle = '#fffaf0';
      g.beginPath();
      g.moveTo(tail - 9, y + 2);
      g.lineTo(tail, y - 9);
      g.lineTo(tail + 9, y + 2);
      g.fill();
    }
    write(g, head, 22, y + 19, 14, '#9a4a1f', 'left', true, 316);
    let size = 15;
    let list: string[] = [];
    for (; size > 11; size--) {
      g.font = `${size}px ${FONT}`;
      list = rows(g, text, 316);
      if (list.length * (size + 5.5) <= h - 36) break;
    }
    list.forEach((s, i) =>
      write(g, s, 22, y + 42 + i * (size + 5.5), size, '#2b2118', 'left', false),
    );
    g.restore();
  }

  function drawAsks(g: Ctx) {
    const left = ASKS - asked.length;
    asks.forEach((q, i) => {
      const x = 10 + (i % 2) * 172;
      const y = 452 + Math.floor(i / 2) * 62;
      const got = asked.includes(i);
      g.globalAlpha = left === 0 && !got ? 0.42 : 1;
      box(g, x, y + 3, 168, 56, 'rgba(40,24,10,0.3)');
      box(g, x, y, 168, 56, got ? '#e4efd8' : '#fff8e8', got ? '#7d9a5a' : '#b59a72');
      const who = q.to === 2 ? say('crowd') : nameOf(q.to);
      write(g, `${got ? '✅' : '💬'} ${who}`, x + 8, y + 12, 11.5, '#8a5a2b', 'left', true, 152);
      g.font = `bold 13px ${FONT}`;
      const list = rows(g, q.q, 154);
      const size = list.length > 2 ? 11 : 13;
      g.font = `bold ${size}px ${FONT}`;
      const lines = list.length > 2 ? rows(g, q.q, 154) : list;
      const top = y + 38 - ((lines.length - 1) * (size + 2)) / 2;
      lines.forEach((s, n) =>
        write(g, s, x + 8, top + n * (size + 2), size, '#33261a', 'left', true, 154),
      );
      g.globalAlpha = 1;
    });
    box(g, 262, 338, 82, 24, '#f2dfb4', undefined, 8);
    write(g, left > 0 ? `💬 ${say('left', { n: left })}` : '💬 0', 303, 350, 12.5, '#6b4a20');
  }

  function drawBook(g: Ctx) {
    g.fillStyle = 'rgba(40,24,10,0.55)';
    g.fillRect(0, 0, 360, 640);
    box(g, 8, 44, 344, 528, '#fffaf0', '#8d6b45', 12);
    write(g, `📖 ${say('bookTitle')}`, 180, 64, 16);
    const notes: [string, string][] = [
      ...def.sides.map((s): [string, string] => [
        `🗣️ ${s.name}`,
        s.says.map((x) => x.text).join(' '),
      ]),
      ...def.proofs.map((p, i): [string, string] =>
        seen.has(i)
          ? [`${p.emoji} ${p.name}`, p.text]
          : ['❔', say('unseen', { name: `${p.emoji} ${p.name}` })],
      ),
      ...asked.map((i): [string, string] => {
        const q = asks[i]!;
        return [`💬 ${nameOf(q.to)}: ${q.q}`, q.a];
      }),
    ];
    let size = 13;
    let laid: string[][] = [];
    for (; size > 10; size--) {
      g.font = `${size}px ${FONT}`;
      laid = notes.map(([, s]) => rows(g, s, 318));
      const tall = laid.reduce((n, l) => n + (l.length + 1) * (size + 4) + 7, 0);
      if (tall <= 484) break;
    }
    let y = 90;
    notes.forEach(([head], i) => {
      write(g, head, 20, y, size, '#9a4a1f', 'left', true, 320);
      y += size + 4;
      for (const s of laid[i]!) {
        write(g, s, 22, y, size, '#2b2118', 'left', false);
        y += size + 4;
      }
      y += 7;
    });
  }

  return {
    update(_dt, input, t) {
      now = t;
      for (const e of input.events) pad.read({ ...input, events: [e] }, buttons())?.press();
    },
    render(g) {
      drawYard(g);
      if (phase === 'look' || phase === 'open') panel(g, title, line);
      if (phase === 'look') drawAsks(g);
      if (phase === 'who') panel(g, `⚖️ ${say('who')}`, say('whoSay'));
      if (phase === 'way') panel(g, `⚖️ ${say('how')}`, say('howLiar'));
      if (phase === 'truth')
        panel(
          g,
          right ? `🎉 ${say('right')}` : `😅 ${say('wrong')}`,
          right ? def.truth : `${say('wrongSay')} ${def.truth}`,
          PANEL.y,
          170,
        );
      if (phase === 'end') panel(g, `🌙 ${say('after')}`, def.ways[way!]!.say, PANEL.y, 140);
      if (phase === 'book') drawBook(g);
      pad.draw(g, buttons());
    },
    currentResult: result,
    inspect: () => ({
      phase,
      asked: asked.length,
      right,
      buttons: buttons().map(({ id, x, y, w, h, off }) => ({ id, x, y, w, h, off: !!off })),
    }),
  };
}

export const courtMinigame = defineMinigame<CourtPlan, CourtResult>('court', createCourtScene);
