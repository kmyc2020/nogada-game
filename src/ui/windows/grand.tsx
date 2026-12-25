/** 큰장 자리 짜기(M9-30f, IDEAS 15가): 골목의 자리를 눌러 장사꾼을 앉히고 어울리는 짝을 찾는다 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameState } from '../../core/state';
import { grandRent, guestsOf, merchantOf, merchantsFor } from '../../core/trade';
import type { GameData } from '../../data';
import { isCalm } from '../../gfx/comfort';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { grandText as t, MERCHANT_SAYS } from '../tradeText';
import { Chip, Help, Tile, Tiles, useSay } from '../village/kit';
import { drawGrandStreet, H, stallBox, W } from './grandArt';

export function GrandView({ state, data }: { state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { trade } = state;
  const { cols, stars, pairs } = data.trade.grand;
  const [spot, setSpot] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef(trade);
  shown.current = trade;
  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const calm = isCalm();
    let raf = 0;
    let last = -1e9;
    const paint = (now: number) => {
      raf = requestAnimationFrame(paint);
      if (now - last < (calm ? 200 : 33)) return;
      last = now;
      drawGrandStreet(g, data, shown.current.stalls, shown.current.stars, calm ? 0 : now);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, []);

  const guests = guestsOf(data, trade.stalls);
  const next = stars[trade.stars];
  const here = merchantOf(data, trade.stalls[spot]!);
  const nameOf = (id: string) => merchantOf(data, id)!.name;
  const seat = (who: string | null) => {
    const events = game.dispatch({ type: 'grand/seat', spot, who });
    if (rejected(events)) return;
    const lines: string[] = [];
    let happy = false;
    for (const e of events) {
      if (e.type === 'grand/star') {
        happy = true;
        lines.push(t.star(e.stars, formatMoney(e.gift)));
        if (merchantsFor(state, data).length < data.trade.grand.merchants.length)
          lines.push(t.come);
      }
      if (e.type !== 'grand/seated') continue;
      const names = (id: string) => id.split('+').map(nameOf) as [string, string];
      for (const p of e.pairs) lines.push(t.pair(...names(p)));
      for (const p of e.clashes) lines.push(t.clash(...names(p)));
      happy ||= e.pairs.length > 0;
    }
    if (lines.length > 0) say({ message: lines.join(' '), celebrate: happy });
  };
  const found = trade.found.map((id) => id.split('+') as [string, string]);
  const good = (id: string) => pairs.some((p) => [...p].sort().join('+') === id);
  return (
    <section class="stack" data-testid="grand">
      <div class="chips chips--center">
        <Chip testId="grand-guests" tone="good">
          🧍 {t.guests(guests)}
        </Chip>
        <Chip>💰 {t.rent(formatMoney(grandRent(data, trade.stalls)))}</Chip>
        <Chip testId="grand-stars">
          {'⭐'.repeat(trade.stars)}
          {'☆'.repeat(stars.length - trade.stars)}
        </Chip>
      </div>
      <p class="muted small center">{next ? t.next(next.guests - guests) : t.full}</p>
      <div class="grove">
        <canvas ref={canvas} class="grove__canvas grand__canvas" aria-hidden="true" />
        {trade.stalls.map((id, i) => {
          const b = stallBox(i, cols);
          return (
            <button
              key={i}
              type="button"
              class={`grove__spot${spot === i ? ' is-on' : ''}`}
              style={{
                left: `${((b.x - b.w / 2) / W) * 100}%`,
                top: `${((b.y - 46) / H) * 100}%`,
                width: `${(b.w / W) * 100}%`,
                height: `${(98 / H) * 100}%`,
              }}
              aria-label={t.spot(i + 1, merchantOf(data, id)?.name ?? t.empty)}
              aria-pressed={spot === i}
              onClick={() => setSpot(i)}
              data-testid={`stall-${i}`}
            />
          );
        })}
      </div>
      {here && (
        <p class="crew-story" data-testid="grand-says">
          <strong>
            {here.emoji} {here.name}
          </strong>{' '}
          “{MERCHANT_SAYS[here.id]}”
        </p>
      )}
      <h3 class="section-title">
        {spot + 1}. {t.pick}
      </h3>
      <Tiles label={t.pick}>
        {merchantsFor(state, data).map((m) => {
          const at = trade.stalls.indexOf(m.id);
          return (
            <Tile
              key={m.id}
              emoji={m.emoji}
              name={m.name}
              sub={`🧍${m.draw}`}
              badge={at >= 0 ? `${at + 1}` : undefined}
              selected={at === spot}
              onPick={() => seat(m.id)}
              testId={`merchant-${m.id}`}
            />
          );
        })}
      </Tiles>
      {here && (
        <button type="button" class="button" onClick={() => seat(null)} data-testid="stall-clear">
          {t.clear}
        </button>
      )}
      {found.length > 0 && (
        <details class="paper" data-testid="grand-book">
          <summary>📖 {t.book(trade.found.filter(good).length, pairs.length)}</summary>
          <ul class="chips">
            {found.map(([a, b]) => (
              <li key={`${a}+${b}`}>
                <Chip tone={good(`${a}+${b}`) ? 'good' : 'warn'}>
                  {merchantOf(data, a)!.emoji} {nameOf(a)} {good(`${a}+${b}`) ? '💗' : '💢'}{' '}
                  {merchantOf(data, b)!.emoji} {nameOf(b)}
                </Chip>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Help>
        <p>{t.help}</p>
      </Help>
    </section>
  );
}
