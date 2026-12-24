/** 엔딩(M6-06): 큰장이 열린 밤의 잔치. 몇 마디와 지나온 기록을 보여 주고, 그대로 이어서 논다 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isCalm } from '../../gfx/comfort';
import { collection } from '../../core/collection';
import { petsOf } from '../../core/pets';
import { currentGrade } from '../../core/progression';
import type { GameState } from '../../core/state';
import { finaleDay } from '../../core/works';
import type { GameData } from '../../data';
import { useGame, useGameContext } from '../../store/useGame';
import { drawFestival, type Cast } from '../../world/festival';
import { formatMoney } from '../format';
import { lateText } from '../lateText';

const te = lateText.ending;

export function EndingShow({ onClose }: { onClose(): void }) {
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const [page, setPage] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const cast = useMemo<Cast>(
    () => ({
      people: data.maps.maps
        .flatMap((m) => m.places.flatMap((p) => p.keeper?.look ?? []))
        .slice(0, 14),
      pets: petsOf(state, data).map((p) => p.def.emoji),
    }),
    [],
  );
  const days = finaleDay(state, data) ?? state.clock.day;
  const lines = te.pages(days, currentGrade(state, data).name);
  const last = page >= lines.length;
  useEffect(() => button.current?.focus({ preventScroll: true }), [page]);
  const next = () => {
    if (!last) return setPage(page + 1);
    game.dispatch({ type: 'ending/see' });
    onClose();
  };
  return (
    <div class="ending" role="dialog" aria-modal="true" aria-label={te.title} data-testid="ending">
      <Festival cast={cast} />
      <div class={`ending__card${last ? ' ending__card--stats' : ''}`} key={page}>
        {last ? (
          <Records state={state} data={data} days={days} />
        ) : (
          <p class="ending__line" data-testid="ending-line">
            {lines[page]}
          </p>
        )}
        <button
          type="button"
          class="button button--primary"
          onClick={next}
          ref={button}
          data-testid="ending-next"
        >
          {last ? te.goOn : te.next}
        </button>
      </div>
    </div>
  );
}

function Festival({ cast }: { cast: Cast }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const calm = isCalm();
    let raf = 0;
    const paint = (now: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFestival(g, w, h, calm ? 1500 : now, cast);
      if (!calm) raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    const again = () => calm && paint(0);
    window.addEventListener('resize', again);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', again);
    };
  }, []);
  return <canvas ref={ref} class="ending__stage" aria-hidden="true" />;
}

/** 지나온 기록: 가장 많이 한 일부터 */
function Records({ state, data, days }: { state: GameState; data: GameData; days: number }) {
  const s = state.stats;
  const sum = (prefix: string) =>
    Object.entries(s).reduce((n, [k, v]) => n + (k.startsWith(prefix) ? v : 0), 0);
  const jobs = data.jobList
    .map((j) => ({ ...j, rounds: (s[`rounds.${j.id}`] ?? 0) + (s[`quick.${j.id}`] ?? 0) }))
    .filter((j) => j.rounds > 0)
    .sort((a, b) => b.rounds - a.rounds);
  const book = collection(state, data);
  const rows: [string, string, string][] = [
    ['📅', te.days, te.daysValue(days)],
    ['💰', te.earned, formatMoney(s['money.earned'] ?? 0)],
    ['🐟', te.caught, te.count(sum('caught.'))],
    ['⛏️', te.mined, te.count(sum('mined.'))],
    ['👑', te.bosses, te.of(book.bosses.found, book.bosses.total)],
    ['❤️', te.friends, te.of(book.friends.found, book.friends.total)],
    ['📖', te.book, te.percent(book.ratio)],
  ];
  return (
    <>
      <h2 class="ending__title">{te.recordsTitle}</h2>
      <dl class="ending__stats" data-testid="ending-stats">
        {rows.map(([emoji, name, value]) => (
          <div key={name}>
            <dt>
              {emoji} {name}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div class="chips">
        {jobs.map((j) => (
          <span class="chip" key={j.id}>
            {j.emoji} {j.name} {te.rounds(j.rounds)}
          </span>
        ))}
      </div>
    </>
  );
}
