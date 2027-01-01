import { Fragment } from 'preact';
import { postOf } from '../../core/posts';
import type { PetsDayReport } from '../../core/postWork';
import { dayInSeason, daysUntilMarketDay, seasonOf } from '../../core/calendar';
import { marketCell } from '../../core/market';
import { eventsOn, rumorsOn } from '../../core/world';
import { spoilingTomorrow } from '../../core/todo';
import { isItemKnown } from '../../core/region';
import { pagesOn } from '../../core/diary';
import { DIARY } from '../../data/diary';
import { diaryText } from '../diaryText';
import type { DayReport, GameState } from '../../core/state';
import type { GameData } from '../../data';
import { useGame, useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { lateText } from '../lateText';
import { Dialog } from './Dialog';
import {
  BigLine,
  WayLine,
  CourtLine,
  FeteLine,
  ForecastLine,
  HappeningLine,
  NightLine,
  SkyLine,
  WeatherLine,
} from './WorldNews';
import { townText } from '../townText';
import { tradeReport as tr } from '../tradeText';

const t = lateText.report;

/** 시세가 이만큼(비율) 넘게 바뀐 물건만 보여 준다 */
const PRICE_NOTE_MIN = 0.03;
const PRICE_NOTE_MAX_ROWS = 4;

/** 일터의 펫들이 가져온 것(물건마다 모두 더해서) */
function petsMade(report: PetsDayReport): Map<string, number> {
  const out = new Map<string, number>();
  for (const { itemId, qty } of report.posts.flatMap((p) => p.made))
    out.set(itemId, (out.get(itemId) ?? 0) + qty);
  return out;
}

/** 정산 리포트: 하루를 마치면 전면으로 보여 준다(어제 정산 다시 보기도 같은 창) */
export function DayReportDialog({ report, onClose }: { report: DayReport; onClose(): void }) {
  const { data } = useGameContext();
  const state = useGame((s) => s);
  // report.earned에는 이자가 이미 들어 있다: 번 돈 줄은 이자를 뺀 몫만 보여 준다
  const net = report.earned - report.spent - report.loanInterest;
  const season = seasonOf(data, report.next.day);
  const prices = priceChanges(state, data);
  const spoilSoon = spoilingTomorrow(state, data);
  const fresh = pagesOn(state, report.day);
  const isLatest = state.clock.day === report.next.day;

  return (
    <Dialog label={t.title(report.day)} testId="day-report" onClose={onClose}>
      <h2 class="dialog__title">{t.title(report.day)}</h2>
      <dl class="kv">
        <dt>{t.earned}</dt>
        <dd data-testid="report-earned">{formatMoney(report.earned - report.interest)}</dd>
        <dt>{t.spent}</dt>
        <dd data-testid="report-spent">{formatMoney(report.spent)}</dd>
        <dt>{t.interest}</dt>
        <dd data-testid="report-interest">{formatMoney(report.interest)}</dd>
        {report.loanInterest > 0 && (
          <>
            <dt>{t.loanInterest}</dt>
            <dd class="down" data-testid="report-loan-interest">
              −{formatMoney(report.loanInterest)}
            </dd>
          </>
        )}
        <dt>
          <strong>{t.net}</strong>
        </dt>
        <dd>
          <strong class={net < 0 ? 'down' : undefined} data-testid="report-net">
            {net > 0 ? '+' : ''}
            {formatMoney(net)}
          </strong>
        </dd>
        <dt>{t.money}</dt>
        <dd>{formatMoney(report.money)}</dd>
        <dt>{t.deposit}</dt>
        <dd>{formatMoney(report.deposit)}</dd>
      </dl>

      {report.termsMatured.length > 0 && (
        <ul class="plain-list notice" data-testid="report-terms">
          {report.termsMatured.map((m, i) => (
            <li key={i}>
              {t.termMatured(
                data.termProductById[m.productId]?.name ?? m.productId,
                formatMoney(m.amount),
                formatMoney(m.interest),
              )}
            </li>
          ))}
        </ul>
      )}

      {report.loanOverdue && (
        <p class="notice notice--warn" data-testid="report-loan-overdue">
          {t.loanOverdue(data.bank.loan.credit.tiers[Math.max(0, state.bank.credit)]?.name ?? '')}
        </p>
      )}

      {report.questsFailed.length > 0 && (
        <ul class="plain-list notice notice--warn" data-testid="report-quests-failed">
          {report.questsFailed.map((f, i) => {
            const tpl = data.questTemplateById[f.templateId];
            // 귀한 것 모으는 이의 의뢰는 틀이 없다(M8-07a)
            const clientId = tpl?.client ?? data.rarity.collector.client;
            const client = data.questClientById[clientId]?.name ?? '';
            return (
              <li key={i}>
                {t.questFailed(client, data.itemById[f.itemId]?.name ?? f.itemId, f.qty)}
              </li>
            );
          })}
        </ul>
      )}

      {report.spoiled.length > 0 && (
        <p class="notice notice--warn" data-testid="report-spoiled">
          {t.spoiled}:{' '}
          {report.spoiled
            .map(({ itemId, qty }) => t.spoiledItem(data.itemById[itemId]?.name ?? itemId, qty))
            .join(', ')}
        </p>
      )}

      {report.cropsWithered.length > 0 && (
        <p class="notice notice--warn" data-testid="report-withered">
          {t.withered}:{' '}
          {report.cropsWithered
            .map(({ cropId, plots }) => {
              const crop = data.cropById[cropId];
              const name = crop ? (data.itemById[crop.item]?.name ?? cropId) : cropId;
              return t.witheredItem(name, plots);
            })
            .join(', ')}
        </p>
      )}

      {report.shop && (
        <p class={report.shop.evicted ? 'notice notice--warn' : ''} data-testid="report-shop">
          {report.shop.evicted
            ? townText.shop.evicted
            : report.shop.open
              ? t.shopLine(
                  report.shop.slots.reduce((n, r) => n + r.sold, 0),
                  formatMoney(report.shop.revenue),
                  formatMoney(report.shop.rent + report.shop.wage),
                )
              : t.shopClosed(formatMoney(report.shop.rent))}
        </p>
      )}

      {report.workers && (
        <div class="stack stack--tight" data-testid="report-workers">
          <p>
            {t.workersLine(
              report.workers.sites
                .flatMap((s) => s.made)
                .map((m) => `${data.itemById[m.itemId]?.name ?? m.itemId} ${m.qty}`)
                .join(', '),
              formatMoney(report.workers.wage),
            )}
          </p>
          {report.workers.sites.map(
            (s) =>
              s.stopped && (
                <p key={s.siteId} class="notice notice--warn">
                  {t.workersStopped[s.stopped](data.workSiteById[s.siteId]?.name ?? s.siteId)}
                </p>
              ),
          )}
          {report.workers.left > 0 && (
            <p class="notice notice--warn">{t.workersLeft(report.workers.left)}</p>
          )}
        </div>
      )}

      {report.pets && (
        <div class="stack stack--tight" data-testid="report-pets">
          <p>
            {t.petsLine(
              [
                ...[...petsMade(report.pets)].map(
                  ([itemId, qty]) => `${data.itemById[itemId]?.name ?? itemId} ${qty}`,
                ),
                ...report.pets.posts.flatMap((p) =>
                  p.money > 0 ? [t.petsSold(formatMoney(p.money))] : [],
                ),
              ].join(', ') || t.petsNone,
            )}
          </p>
          {report.pets.posts.map((p) => {
            const field = p.field && data.fieldById[p.field];
            const post = postOf(data, p.postId);
            return (
              <Fragment key={p.postId}>
                {field && <p class="notice notice--celebrate">{t.petsTip(field.name)}</p>}
                {p.stopped && (
                  <p class="notice notice--warn">
                    {post?.kind === 'cart'
                      ? t.cartStopped[p.stopped]
                      : t.workersStopped[p.stopped](post?.name ?? p.postId)}
                  </p>
                )}
              </Fragment>
            );
          })}
        </div>
      )}

      {!!report.inn && <p data-testid="report-inn">🪧 {t.inn(formatMoney(report.inn))}</p>}

      {report.works && (
        <div class="stack stack--tight" data-testid="report-works">
          {report.works.built.map((id) => (
            <p key={id} class="notice notice--celebrate">
              🎉 {t.worksBuilt(data.projectById[id]?.name ?? id)}
            </p>
          ))}
          {report.works.dividend > 0 && <p>💰 {t.dividend(formatMoney(report.works.dividend))}</p>}
          {report.works.upkeep > 0 && <p>🧾 {t.upkeep(formatMoney(report.works.upkeep))}</p>}
          {report.works.made.length > 0 && (
            <p>
              📦{' '}
              {t.dried(
                report.works.made
                  .map((m) => `${data.itemById[m.itemId]?.name ?? m.itemId} ${m.qty}`)
                  .join(', '),
              )}
            </p>
          )}
          {report.works.stopped.map((id) => (
            <p key={id} class="notice notice--warn">
              {t.worksStopped(data.assetById[id]?.name ?? id)}
            </p>
          ))}
        </div>
      )}

      {report.trade && (
        <div class="stack stack--tight" data-testid="report-trade">
          {report.trade.rent > 0 && <p>🏯 {tr.rent(formatMoney(report.trade.rent))}</p>}
          {report.trade.share > 0 && <p>🏮 {tr.share(formatMoney(report.trade.share))}</p>}
          {report.trade.sold.map((s) => (
            <p key={s.to}>🐂 {tr.sold(data.regionById[s.to]!.name, s.qty, formatMoney(s.money))}</p>
          ))}
          {report.trade.held.map((h) => (
            <p key={h.to} class="notice notice--warn">
              🏴 {tr.held(data.regionById[h.to]!.name, data.fieldById[h.field]!.name)}
            </p>
          ))}
        </div>
      )}

      {fresh.length > 0 && (
        <p class="notice notice--celebrate" data-testid="report-diary">
          {diaryText.news(fresh.map((id) => DIARY.find((d) => d.id === id)!.title).join(', '))}
        </p>
      )}

      <h3 class="section-title">{t.next}</h3>
      <p data-testid="report-next">
        {t.nextLine(
          report.next.day,
          `${season.emoji} ${season.name}`,
          dayInSeason(data, report.next.day),
        )}
      </p>
      {report.next.day > 1 && dayInSeason(data, report.next.day) === 1 && (
        <p class="notice" data-testid="report-season">
          <strong>{townText.world.seasonStarts(season.emoji, season.name)}</strong> {season.desc}
        </p>
      )}
      <p class={report.next.isMarketDay ? 'accent' : 'muted'}>
        {report.next.isMarketDay
          ? t.marketDay
          : t.marketDayIn(daysUntilMarketDay(data, report.next.day))}
      </p>
      <WeatherLine data={data} fate={state.meta} day={report.next.day} />
      <SkyLine data={data} fate={state.meta} day={report.next.day} />
      {isLatest && <FeteLine data={data} state={state} />}
      {isLatest && <BigLine data={data} state={state} />}
      {isLatest && <WayLine data={data} state={state} />}
      {isLatest && <CourtLine data={data} state={state} news />}
      {isLatest && <NightLine data={data} state={state} />}
      {isLatest && <HappeningLine data={data} state={state} />}
      {isLatest && <ForecastLine data={data} fate={state.meta} day={report.next.day} />}
      {isLatest && <RumorNote state={state} data={data} />}

      {isLatest && (
        <>
          <h3 class="section-title">{t.pricesTitle}</h3>
          {prices.length === 0 ? (
            <p class="muted">{t.noPriceChange}</p>
          ) : (
            <ul class="plain-list" data-testid="report-prices">
              {prices.map((p) => (
                <li key={p.itemId} class="row">
                  <span>{p.label}</span>
                  <span class={p.change > 0 ? 'up' : 'down'}>
                    {p.change > 0 ? '▲' : '▼'} {Math.abs(Math.round(p.change * 100))}%
                  </span>
                </li>
              ))}
            </ul>
          )}
          {spoilSoon > 0 && <p class="notice notice--warn">{t.spoilSoon(spoilSoon)}</p>}
        </>
      )}

      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          onClick={onClose}
          data-testid="report-close"
          data-autofocus
        >
          {isLatest ? t.start(report.next.day) : t.close}
        </button>
      </div>
    </Dialog>
  );
}

/** 오늘(현재 지역) 시세가 어제보다 크게 바뀐 물건, 변화가 큰 순 */
/** 새로 들리는 소문·이어지는 사건이 있으면 장터 소식으로 안내 */
function RumorNote({ state, data }: { state: GameState; data: GameData }) {
  const day = state.clock.day;
  const n =
    eventsOn(data, state.meta.seed, day).length + rumorsOn(data, state.meta.seed, day).length;
  if (n === 0) return null;
  return <p data-testid="report-news">📰 {t.newsHint(n)}</p>;
}

function priceChanges(state: GameState, data: GameData) {
  const regionId = state.player.regionId;
  const rows: { itemId: string; label: string; change: number }[] = [];
  for (const item of data.items) {
    if (item.deprecated || !isItemKnown(state, data, item.id)) continue;
    const history = marketCell(state, regionId, item.id)?.history;
    if (!history || history.length < 2) continue;
    const today = history[history.length - 1]!;
    const yesterday = history[history.length - 2]!;
    if (yesterday <= 0) continue;
    const change = (today - yesterday) / yesterday;
    if (Math.abs(change) < PRICE_NOTE_MIN) continue;
    rows.push({ itemId: item.id, label: `${item.emoji} ${item.name}`, change });
  }
  return rows.sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, PRICE_NOTE_MAX_ROWS);
}
