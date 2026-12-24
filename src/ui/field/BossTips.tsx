/** 우두머리의 버릇: 이런 몸짓이 보이면 → 이렇게 */
import { tipsOf } from '../../data/foeTips';

export function BossTips({ foeId }: { foeId: string }) {
  return (
    <ul class="boss-tips" data-testid="boss-tips">
      {tipsOf(foeId).map((tip) => (
        <li key={tip.see}>
          <span class="boss-tips__emoji" aria-hidden="true">
            {tip.emoji}
          </span>
          <span>
            <strong>{tip.see}</strong>
            <small>→ {tip.act}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}
