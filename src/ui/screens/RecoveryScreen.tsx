import type { BootResult } from '../../store/boot';
import { text } from '../text.ko';
import { formatMoney } from '../format';

type Corrupt = Extract<BootResult, { kind: 'corrupt' }>;

/** 저장이 손상됐을 때: 백업에서 이어 하거나 새 게임 시작 (손상된 저장은 백업으로 밀려난다) */
export function RecoveryScreen({
  boot,
  onNewGame,
  onRestore,
  onTitle,
}: {
  boot: Corrupt;
  onNewGame(): void;
  onRestore(index: number): void;
  /** 다른 칸에 저장이 있으면 시작 화면으로 돌아갈 수 있다 */
  onTitle?(): void;
}) {
  return (
    <main class="recovery" data-testid="recovery">
      <h1 class="screen__title">{text.boot.corruptTitle}</h1>
      <p>{text.boot.corruptBody}</p>
      {boot.backups.length > 0 && (
        <section class="card">
          <h2 class="card__title">{text.boot.backupTitle}</h2>
          <ul class="plain-list">
            {boot.backups.map((b) => (
              <li key={b.index} class="row row--wrap">
                <span>
                  {text.boot.backupItem(b.index)} ·{' '}
                  {b.result.ok
                    ? text.boot.backupSummary(
                        b.result.file.state.clock.day,
                        formatMoney(b.result.file.state.player.money),
                      )
                    : text.boot.backupBroken}
                </span>
                {b.result.ok && (
                  <button type="button" class="button" onClick={() => onRestore(b.index)}>
                    {text.boot.restore}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" class="button button--primary" onClick={onNewGame}>
        {text.boot.newGame}
      </button>
      {onTitle && (
        <button type="button" class="button" onClick={onTitle}>
          {text.boot.otherSave}
        </button>
      )}
    </main>
  );
}
