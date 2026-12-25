/** 의뢰 게시판: 붙은 종이를 떼어 맡고, 물건을 모아 납품한다 */
import { useState } from 'preact/hooks';
import { referencePrice } from '../../core/market';
import { fameTier, fameTitle } from '../../core/fame';
import { clientNeighbor, isNeighborMet } from '../../core/neighbors';
import { deliverableQty, openOffers } from '../../core/quests';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { windowText } from '../windowText';
import { CaseBook } from './cases';
import { Hearts } from './neighbor';
import { Help, itemEmoji, Meter, Tabs, useSay, type WindowProps } from '../village/kit';
import { caseText } from '../caseText';
import { townText } from '../townText';

const t = townText.town;
const tb = windowText.board;

/** 의뢰인. 아는 이웃네 의뢰면 하트도 보인다(납품하면 더 친해진다, M8-07e) */
function Client(p: Pick<WindowProps, 'state' | 'data'> & { clientId: string }) {
  const c = p.data.questClientById[p.clientId];
  const n = clientNeighbor(p.data, p.clientId);
  const known = n && isNeighborMet(p.state, p.data, n);
  return (
    <span class="paper__who">
      {c?.emoji} {c?.name}
      {known && (
        <>
          {' '}
          · {text.village.neighbor.face(n.name)} <Hearts state={p.state} data={p.data} id={n.id} />
        </>
      )}
    </span>
  );
}

export function BoardWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const q = data.quests;
  const day = state.clock.day;
  const offers = openOffers(state, data);
  const active = state.quests.active;
  const [tab, setTab] = useState<'offers' | 'active' | 'cases'>(
    active.some((a) => deliverableQty(state, data, a.itemId, a.minTier) >= a.qty)
      ? 'active'
      : 'offers',
  );
  const [abandoning, setAbandoning] = useState<number | null>(null);
  const full = active.length >= q.maxActive;
  const client = (id: string) => data.questClientById[id];

  /** 음식 의뢰(M8-07d)는 바란 등급을 함께 적는다 */
  const wanted = (o: { itemId: string; qty: number; minTier: number }) =>
    t.questOffer(data.itemById[o.itemId]?.name ?? o.itemId, o.qty) +
    (o.minTier > 0 ? ` (${windowText.kitchen.minTier(data.cooking.tiers[o.minTier]!.name)})` : '');

  const gift = (templateId: string) => {
    const g = data.questTemplateById[templateId]?.gift;
    return g ? `${itemEmoji(data, g.item)} ${tb.gift(data.itemById[g.item]!.name)}` : null;
  };

  const accept = (key: string, clientId: string, days: number) => {
    if (rejected(game.dispatch({ type: 'quest/accept', key }))) return;
    say(t.questAccepted(client(clientId)?.name ?? clientId, day + days - 1));
  };
  const deliver = (questId: number) => {
    const events = game.dispatch({ type: 'quest/deliver', questId });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'quest/delivered');
    if (e?.type === 'quest/delivered')
      say({
        message: t.questDelivered(formatMoney(e.reward), e.reputation),
        lines: [gift(e.templateId)].filter((v) => v !== null),
      });
  };
  const abandon = (questId: number) => {
    const events = game.dispatch({ type: 'quest/abandon', questId });
    setAbandoning(null);
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'quest/abandoned');
    if (e?.type === 'quest/abandoned') say(t.questAbandoned(e.reputation));
  };

  return (
    <div class="stack" data-testid="quest-card">
      <Tabs
        tabs={[
          { id: 'offers', emoji: '📌', label: tb.tabs.offers, badge: offers.length },
          { id: 'active', emoji: '🎒', label: tb.tabs.active, badge: active.length },
          { id: 'cases', emoji: '🔍', label: caseText.book.title },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'cases' && <CaseBook state={state} data={data} />}
      {tab === 'offers' &&
        (offers.length === 0 ? (
          <p class="empty">{t.questNoOffers}</p>
        ) : (
          <ul class="papers" data-testid="quest-offers">
            {offers.map((o) => {
              const market = o.qty * referencePrice(state, data, q.region, o.itemId);
              const vs = market > 0 ? Math.round((o.reward / market - 1) * 100) : 0;
              const field = o.field && data.fameById[o.field];
              return (
                <li
                  key={o.key}
                  class={`paper${o.field ? ' paper--named' : ''}`}
                  data-testid={`offer-${o.templateId}`}
                >
                  {field && (
                    <strong class="up small" data-testid="offer-named">
                      🪧{' '}
                      {text.village.plates.named(
                        fameTitle(data, field, fameTier(state, data, field.id))!,
                      )}
                    </strong>
                  )}
                  <Client state={state} data={data} clientId={o.clientId} />
                  <span class="paper__want">
                    <span aria-hidden="true">{itemEmoji(data, o.itemId)}</span> {wanted(o)}
                  </span>
                  <strong class="paper__pay">
                    💰 {formatMoney(o.reward)}{' '}
                    {o.minTier === 0 && <small class="up">{t.questVsMarket(vs)}</small>}
                  </strong>
                  {gift(o.templateId) && (
                    <span class="up small" data-testid="offer-gift">
                      {gift(o.templateId)}
                    </span>
                  )}
                  <span class="muted small">⏳ {tb.until(o.days, day + o.days - 1)}</span>
                  <button
                    type="button"
                    class="button button--primary"
                    disabled={full}
                    onClick={() => accept(o.key, o.clientId, o.days)}
                    data-testid="offer-accept"
                  >
                    {t.questAccept}
                  </button>
                </li>
              );
            })}
          </ul>
        ))}
      {tab === 'offers' && full && offers.length > 0 && <p class="muted">{t.questFull}</p>}
      {tab === 'active' &&
        (active.length === 0 ? (
          <p class="empty">{t.questNone}</p>
        ) : (
          <ul class="papers" data-testid="quest-active">
            {active.map((quest) => {
              const have = deliverableQty(state, data, quest.itemId, quest.minTier);
              const left = Math.max(0, quest.dueDay - day);
              return (
                <li key={quest.id} class="paper" data-testid={`quest-${quest.id}`}>
                  <Client state={state} data={data} clientId={quest.clientId} />
                  <span class="paper__want">
                    <span aria-hidden="true">{itemEmoji(data, quest.itemId)}</span> {wanted(quest)}
                  </span>
                  {gift(quest.templateId) && <span class="up small">{gift(quest.templateId)}</span>}
                  <Meter
                    value={have}
                    max={quest.qty}
                    label={t.questHave(Math.min(have, quest.qty), quest.qty)}
                    tone={have >= quest.qty ? 'good' : 'warn'}
                  />
                  <span class={left === 0 ? 'down small' : 'muted small'} data-testid="quest-due">
                    {t.questHave(Math.min(have, quest.qty), quest.qty)} ·{' '}
                    {t.questDue(quest.dueDay, left)}
                  </span>
                  {abandoning === quest.id ? (
                    <div class="button-row">
                      <button
                        type="button"
                        class="button button--danger"
                        onClick={() => abandon(quest.id)}
                        data-testid="quest-abandon-confirm"
                      >
                        {t.questAbandonConfirm}
                      </button>
                      <button type="button" class="button" onClick={() => setAbandoning(null)}>
                        {t.questKeep}
                      </button>
                    </div>
                  ) : (
                    <div class="button-row">
                      <button
                        type="button"
                        class="button button--primary"
                        disabled={have < quest.qty}
                        onClick={() => deliver(quest.id)}
                        data-testid="quest-deliver"
                      >
                        🎁 {t.questDeliver(formatMoney(quest.reward))}
                      </button>
                      <button
                        type="button"
                        class="button"
                        onClick={() => setAbandoning(quest.id)}
                        data-testid="quest-abandon"
                      >
                        {t.questAbandon}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ))}
      <Help>
        <p>{t.questIntro}</p>
      </Help>
    </div>
  );
}
