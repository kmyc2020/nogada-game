/** 거짓말 가리기(M9-40a): 한마디씩 듣고 누가 그랬는지 짚는다. 참말은 딱 하나 */
import { cue } from '../../audio/cue';
import type { Claim, TruthSetup } from '../../core/chorePlay';
import { box, ribbon, write } from '../fair/frame';
import type { MakeBoard } from './boards';

const FACES = ['👦', '👧', '👴', '👵'];

export const truthBoard: MakeBoard<TruthSetup> = (s, skin, say) => {
  let at = 0;
  let right = 0;
  let picked: number | null = null;
  /** 짚은 뒤: 누가 참말을 했는지 보여 준다 */
  let shown = false;
  let over = false;
  const now = () => s.cases[at % s.cases.length]!;
  const n = s.cases[0]!.claims.length;
  const step = n > 3 ? 100 : 124;
  const top = (i: number) => 126 + i * step;
  const name = (i: number) => say(`truth.name.${i}`);
  const line = (c: Claim, me: number) =>
    c.who === me
      ? say(`truth.${c.kind}.me`)
      : say(`truth.${c.kind}`, { who: name(c.who), or: 'or' in c ? name(c.or) : '' });
  const hit = () => picked === now().culprit;
  return {
    won: () => (over ? true : null),
    busy: () => over,
    inspect: () => ({ ...now(), right, need: s.need, shown }),
    buttons: () => [
      ...now().claims.map((_, i) => ({
        id: `who-${i}`,
        x: 10,
        y: top(i),
        w: 340,
        h: step - 12,
        label: '',
        bare: true,
        off: shown,
        press() {
          picked = i;
          cue('tap');
        },
      })),
      {
        id: 'say',
        x: 50,
        y: 556,
        w: 260,
        h: 60,
        label: shown
          ? say('b.next')
          : picked === null
            ? say('b.who')
            : say('b.blame', { who: name(picked) }),
        tone: 'main' as const,
        off: picked === null,
        press() {
          if (!shown) {
            shown = true;
            if (hit()) right += 1;
            return cue(hit() ? 'good' : 'no');
          }
          shown = false;
          picked = null;
          if (right >= s.need) over = true;
          else at += 1;
          cue('tap');
        },
      },
    ],
    draw(g) {
      const { claims, culprit, honest } = now();
      write(g, skin.art[0]!, 40, 102, 28);
      write(g, say(`truth.ask.${skin.art[1]}`), 66, 102, 16, '#33261a', 'left', true, 200);
      write(g, `${right} / ${s.need}`, 344, 102, 17, '#33261a', 'right');
      claims.forEach((c, i) => {
        const y = top(i);
        const h = step - 12;
        const chosen = picked === i;
        const guilty = shown && culprit === i;
        box(
          g,
          10,
          y,
          340,
          h,
          guilty ? '#f6c9a8' : chosen ? '#ffe9b0' : skin.board,
          chosen || guilty ? '#c0582b' : skin.edge,
          14,
        );
        write(g, FACES[i]!, 48, y + h / 2 - 10, 36);
        write(g, name(i), 48, y + h - 16, 14, '#33261a', 'center', true, 70);
        box(g, 90, y + 12, 250, h - 24, '#fffdf6', '#c9b48f', 12);
        const words = line(c, i);
        write(g, words, 215, y + h / 2 - (shown ? 12 : 0), 17, '#2b2b2b', 'center', true, 236);
        if (!shown) return;
        const honestOne = honest === i;
        write(
          g,
          say(honestOne ? 'truth.honest' : 'truth.liar'),
          215,
          y + h / 2 + 16,
          14,
          honestOne ? '#2f7a3a' : '#b23b2b',
        );
      });
      ribbon(
        g,
        shown
          ? say(hit() ? 'truth.right' : 'truth.wrong', { who: name(culprit) })
          : say('help.truth'),
        44,
        shown ? (hit() ? 'good' : 'bad') : 'plain',
      );
    },
  };
};
