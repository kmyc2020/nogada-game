/** 맛보기: 넉살과 장사 겨루기(`?try=feud`, `?try=feud.3`은 셋째 날)와 궤짝 경매(`?try=auction`) */
import { useState } from 'preact/hooks';
import type { GameData } from '../../data';
import type { AuctionPlan, FeudPlan } from '../../minigames/fair';
import { fairText } from '../fairText';
import { feudText as t } from '../feudText';
import { anySeed, auctionPlan, feudPlan, feudScene } from '../windows/feud';

export function TryFeud({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [kind, no] = (fieldId ?? 'feud').split('.');
  const auction = kind === 'auction';
  const day = data.feud.war.firstDay + Math.max(0, Math.min(2, Number(no ?? 1) - 1));
  const make = (): FeudPlan | AuctionPlan =>
    auction
      ? auctionPlan(data, anySeed(), data.feud.auction.pool.slice(3, 6), 100_000)
      : feudPlan(data, anySeed(), day);
  const [plan, setPlan] = useState<FeudPlan | AuctionPlan | null>(null);
  const [last, setLast] = useState<boolean | null>(null);
  if (plan)
    return feudScene(plan, (r) => {
      setLast(r.won);
      setPlan(null);
    });
  const words = auction ? t.auction : t.war;
  return (
    <main class="try-pal">
      <h1>{words.title}</h1>
      {words.help.map((line) => (
        <p key={line} class="small">
          {line}
        </p>
      ))}
      {last !== null && (
        <p class="notice" role="status">
          {last ? fairText.try.won : fairText.try.lost}
        </p>
      )}
      <button
        type="button"
        class="button button--primary"
        onClick={() => setPlan(make())}
        data-testid="feud-start"
      >
        {t.practice}
      </button>
      <button type="button" class="button" onClick={() => location.assign(location.pathname)}>
        {fairText.try.back}
      </button>
    </main>
  );
}
