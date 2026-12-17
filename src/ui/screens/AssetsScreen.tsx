import { termTotal } from '../../core/bank';
import { reputationTier } from '../../core/reputation';
import { inventoryValue, netWorth, toolBookValue } from '../../core/selectors';
import { jsonEqual, useGame } from '../../store/useGame';
import { formatMoney } from '../format';
import { hrefOf } from '../router';
import { text } from '../text.ko';
import { ScreenFrame } from './Screens';

const t = text.assets;

const sumStats = (stats: Record<string, number>, prefix: string) =>
  Object.entries(stats)
    .filter(([k]) => k.startsWith(prefix))
    .reduce((n, [, v]) => n + v, 0);

/** 재산: 순자산 내역, 가진 도구, 기록 */
export function AssetsScreen() {
  const v = useGame(
    (s, d) => ({
      cash: s.player.money,
      deposit: s.bank.deposit,
      terms: termTotal(s),
      inventory: inventoryValue(s, d),
      tools: toolBookValue(s, d),
      total: netWorth(s, d),
      loan: s.bank.loan ? s.bank.loan.principal + s.bank.loan.interest : 0,
      owned: s.tools.owned.map((id) => ({
        id,
        label: `${d.toolById[id]?.emoji ?? ''} ${d.toolById[id]?.name ?? id}`.trim(),
        equipped: Object.values(s.tools.equipped).includes(id),
        desc: d.toolById[id]?.desc ?? '',
      })),
      rounds: sumStats(s.stats, 'rounds.'),
      caught: sumStats(s.stats, 'caught.'),
      mined: sumStats(s.stats, 'mined.'),
      marketIncome: s.stats['income.market'] ?? 0,
      interest: s.stats['income.interest'] ?? 0,
      questsDone: s.stats['quests.completed'] ?? 0,
      questsFailed: s.stats['quests.failed'] ?? 0,
      questIncome: s.stats['income.quests'] ?? 0,
      reputation: s.player.reputation,
      reputationTier: reputationTier(s, d).name,
    }),
    jsonEqual,
  );

  return (
    <ScreenFrame route="assets">
      <section class="card stack" data-testid="net-worth">
        <h2 class="card__title">{t.netWorthTitle}</h2>
        <dl class="kv">
          <dt>{t.cash}</dt>
          <dd>{formatMoney(v.cash)}</dd>
          <dt>{t.deposit}</dt>
          <dd>{formatMoney(v.deposit)}</dd>
          {v.terms > 0 && (
            <>
              <dt>{t.terms}</dt>
              <dd data-testid="assets-terms">{formatMoney(v.terms)}</dd>
            </>
          )}
          <dt>{t.inventory}</dt>
          <dd>{formatMoney(v.inventory)}</dd>
          <dt>{t.tools}</dt>
          <dd>{formatMoney(v.tools)}</dd>
          {v.loan > 0 && (
            <>
              <dt>{t.loan}</dt>
              <dd class="down" data-testid="assets-loan">
                −{formatMoney(v.loan)}
              </dd>
            </>
          )}
          <dt>
            <strong>{t.total}</strong>
          </dt>
          <dd>
            <strong data-testid="net-worth-total">{formatMoney(v.total)}</strong>
          </dd>
        </dl>
        <p class="muted">{t.netWorthHelp}</p>
        <div class="button-row">
          <a class="button" href={hrefOf('town')}>
            {t.toTown}
          </a>
        </div>
      </section>

      <section class="card stack">
        <h2 class="card__title">{t.toolsTitle}</h2>
        <ul class="plain-list">
          {v.owned.map((tool) => (
            <li key={tool.id} class="stack stack--tight" data-testid={`owned-${tool.id}`}>
              <div class="row">
                <span>{tool.label}</span>
                {tool.equipped && <span class="badge badge--accent">{t.equipped}</span>}
              </div>
              {tool.desc && <span class="muted asset-desc">{tool.desc}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section class="card stack">
        <h2 class="card__title">{t.recordsTitle}</h2>
        <dl class="kv">
          <dt>{t.rounds}</dt>
          <dd>{v.rounds}</dd>
          <dt>{t.caught}</dt>
          <dd>{v.caught}</dd>
          <dt>{t.mined}</dt>
          <dd data-testid="stat-mined">{v.mined}</dd>
          <dt>{t.marketIncome}</dt>
          <dd>{formatMoney(v.marketIncome)}</dd>
          <dt>{t.interest}</dt>
          <dd>{formatMoney(v.interest)}</dd>
          <dt>{t.quests}</dt>
          <dd data-testid="stat-quests">{t.questsValue(v.questsDone, v.questsFailed)}</dd>
          <dt>{t.questIncome}</dt>
          <dd>{formatMoney(v.questIncome)}</dd>
          <dt>{t.reputation}</dt>
          <dd data-testid="stat-reputation">{t.reputationValue(v.reputation, v.reputationTier)}</dd>
        </dl>
      </section>
    </ScreenFrame>
  );
}
