/** 봄 먹거리 겨루기: 아홉 가지 재료를 세 접시로 나눠 심사위원 셋의 입맛에 맞춘다 */
import {
  cookWon,
  PLATE,
  plateScore,
  servePlate,
  startCook,
  type FairSetup,
} from '../../core/fairPlay';
import type { Look } from '../../data/schema';
import {
  box,
  crowd,
  lanternRow,
  person,
  ribbon,
  write,
  type Board,
  type Btn,
  type Ctx,
  type Say,
} from './frame';

const BITES = ['🥔', '🍯', '🌶️', '🌿', '🥜'];
const JUDGES: Look[] = [
  { shirt: '#d9688a', hat: 'none' },
  { shirt: '#e6e0cf', hat: 'gat', beard: true },
  { shirt: '#2f6f8a', hat: 'scarf' },
];

export function cookBoard(setup: FairSetup, rival: Look, say: Say): Board {
  let game = startCook(setup);
  let picks: number[] = [];
  let served = -Infinity;
  let clock = 0;
  const judge = () => game.judges[game.mine.length];
  const taste = (i: number) => say(`taste.${i}`);
  const score = () =>
    plateScore(
      judge()!,
      picks.map((i) => game.tray[i]!),
    );

  return {
    won: () => cookWon(game),
    busy: (now) => now < served + 700,
    inspect: () => ({ game, picks }),
    buttons() {
      if (!judge()) return [];
      const list = game.tray.map((b, i): Btn => {
        const used = game.used.includes(i);
        return {
          id: `bite-${i}`,
          x: 10 + (i % 3) * 115,
          y: 360 + Math.floor(i / 3) * 68,
          w: 110,
          h: 60,
          label: used ? '·' : `${BITES[b.taste]} ${taste(b.taste)}`,
          ...(!used && { sub: '★'.repeat(b.q) }),
          off: used || (picks.length >= PLATE && !picks.includes(i)),
          on: picks.includes(i),
          press: () => {
            picks = picks.includes(i) ? picks.filter((x) => x !== i) : [...picks, i];
          },
        };
      });
      const ready = picks.length === PLATE;
      return [
        ...list,
        {
          id: 'serve',
          x: 40,
          y: 570,
          w: 280,
          h: 56,
          tone: 'main',
          label: ready
            ? say('serve', { n: score() })
            : say('serveMore', { n: PLATE - picks.length }),
          off: !ready,
          press: () => {
            game = servePlate(game, picks);
            picks = [];
            served = clock;
          },
        },
      ];
    },
    draw(g, _view, now) {
      clock = now;
      g.fillStyle = '#f6dfb8';
      g.fillRect(0, 0, 360, 640);
      g.fillStyle = '#bfe0ea';
      g.fillRect(0, 0, 360, 96);
      lanternRow(g, 40, now);
      crowd(g, 84, now, now < served + 700, 0.9);
      g.fillStyle = '#c98d4b';
      g.fillRect(0, 100, 360, 8);
      game.judges.forEach((j, i) => drawJudge(g, i, j));
      const last = game.mine.length - 1;
      if (now < served + 1600 && last >= 0) {
        const ok = game.mine[last]! >= game.rival[last]!;
        ribbon(g, say(ok ? 'cook.good' : 'cook.bad'), 268, ok ? 'good' : 'bad');
      } else ribbon(g, say(game.mine.length ? 'cook.next' : 'cook.how'), 268);
      // 접시
      person(g, rival, 326, 322, 1);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(150, 330, 104, 21, 0, 0, 7);
      g.fill();
      g.strokeStyle = '#8fa7b8';
      g.lineWidth = 2;
      g.stroke();
      picks.forEach((id, i) => write(g, BITES[game.tray[id]!.taste]!, 95 + i * 55, 326, 26));
      if (picks.length === PLATE && new Set(picks.map((i) => game.tray[i]!.taste)).size === PLATE)
        write(g, say('cook.mix'), 276, 344, 12, '#2f7a45');
    },
  };

  function drawJudge(g: Ctx, i: number, j: { loves: number; likes: number; hates: number }) {
    const x = 6 + i * 117;
    const now = i === game.mine.length;
    const mine = game.mine[i];
    const ok = mine !== undefined && mine >= game.rival[i]!;
    box(
      g,
      x,
      116,
      113,
      146,
      mine === undefined ? (now ? '#fffdf4' : '#f3e8d2') : ok ? '#dff3d8' : '#fbdcd0',
      now ? '#d0862a' : '#cbb48d',
    );
    person(g, JUDGES[i]!, x + 24, 146, 1.05);
    write(g, say('cook.need', { n: game.rival[i]! }), x + 76, 138, 14);
    if (mine !== undefined)
      write(g, say('cook.mine', { n: mine }), x + 76, 158, 14, ok ? '#2f7a45' : '#b3402a');
    const line = (y: number, mark: string, t: number) => {
      write(g, `${mark} ${BITES[t]} ${taste(t)}`, x + 8, y, 14, '#33261a', 'left', true, 100);
    };
    line(186, '😍', j.loves);
    line(212, '🙂', j.likes);
    line(238, '😣', j.hates);
  }
}
