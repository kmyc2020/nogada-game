/** 달 없는 밤(M9-20c)을 지키는 봇. 준비와 자리 잡기가 이기고 지는 까닭인지 잰다 */
import {
  act,
  canDo,
  COLS,
  isLit,
  isSeen,
  ROWS,
  startWatch,
  thingAt,
  type Foe,
  type WatchAct,
  type WatchGame,
  type WatchSetup,
} from '../src/core/watch';
import { createRng } from '../src/core/rng';

/** idle: 아무것도 안 함 / random: 아무 데나 놓음 / stone: 돌만 던짐 / smart: 한 수 앞을 봄 */
export type WatchSkill = 'idle' | 'random' | 'stone' | 'smart';

const cells = Array.from({ length: COLS * (ROWS - 1) }, (_, i) => ({
  c: i % COLS,
  r: 1 + Math.floor(i / COLS),
}));

/** 지금 판이 얼마나 위태로운지. 넘겼을 때의 결과까지 본다 */
function danger(g: WatchGame): number {
  const n = act(g, { type: 'next' });
  const threat = (f: Foe) => {
    const { steps, bite } = g.setup.foes[f.kind];
    const left = (ROWS - f.r) / steps;
    let wall = 0;
    for (let r = f.r + 1; r < ROWS; r++) {
      const t = thingAt(n, f.c, r);
      const { trait } = g.setup.foes[f.kind];
      if (t?.kind === 'fence' && trait !== 'climb' && trait !== 'fly') wall += t.hp / bite;
      if (t?.kind === 'trap' && trait !== 'fly') wall += 2;
      if (t?.kind === 'helper' && trait !== 'fly') wall += 1.5;
      if (trait === 'fly' && isLit(n, f.c, r)) wall += 1.2;
    }
    return (f.hp * 3) / Math.max(0.6, left + wall);
  };
  return (g.lights - n.lights) * 40 + n.foes.reduce((s, f) => s + 1 + threat(f), 0);
}

export function playWatch(setup: WatchSetup, skill: WatchSkill): WatchGame {
  const rng = createRng(setup.seed, 'watch-bot');
  let g = startWatch(setup);
  const place = (
    order: { c: number; r: number }[],
    a: (p: { c: number; r: number }) => WatchAct,
  ) => {
    const p = order.find((x) => canDo(g, a(x)));
    if (p) g = act(g, a(p));
  };
  const mixed = () => [...cells].sort(() => rng.next() - 0.5);
  if (skill !== 'idle' && skill !== 'stone') {
    for (const h of [...g.waiting]) {
      const row = h.help === 'shoot' || h.help === 'talk' || h.help === 'food' ? 5 : 3;
      const good = [2, 1, 3, 0, 4].map((c) => ({ c, r: row }));
      place(skill === 'smart' ? good : mixed(), (p) => ({ type: 'helper', id: h.id, ...p }));
    }
    for (let i = 0; g.prep > 0 && i < 9; i++)
      place(skill === 'smart' ? [0, 4, 1, 3, 2].map((c) => ({ c, r: 3 })) : mixed(), (p) => ({
        type: skill === 'smart' || rng.chance(0.5) ? 'trap' : 'fence',
        ...p,
      }));
  }
  g = act(g, { type: 'next' });
  for (let turn = 0; turn < 60 && g.phase === 'night'; turn++) {
    while (g.hands > 0 && skill !== 'idle') {
      const list: WatchAct[] = [
        ...cells.flatMap((p) =>
          (['fence', 'trap', 'lamp'] as const).map((type) => ({ type, ...p })),
        ),
        ...g.foes.filter((f) => isSeen(g, f)).map(({ c, r }) => ({ type: 'stone' as const, c, r })),
        { type: 'gong' as const },
      ].filter((a) => canDo(g, a));
      if (list.length === 0) break;
      let pick: WatchAct | undefined;
      if (skill === 'random') pick = rng.pick(list);
      else if (skill === 'stone')
        pick = list
          .filter((a) => a.type === 'stone')
          .sort((a, b) => ('r' in b ? b.r : 0) - ('r' in a ? a.r : 0))[0];
      else {
        const now = danger(g);
        const best = list.map((a) => ({ a, d: danger(act(g, a)) })).sort((x, y) => x.d - y.d)[0]!;
        pick = best.d < now ? best.a : undefined;
      }
      if (!pick) break;
      g = act(g, pick);
    }
    g = act(g, { type: 'next' });
  }
  return g;
}
