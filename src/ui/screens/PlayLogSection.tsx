import { useState } from 'preact/hooks';
import { shareOrDownload } from '../../store/browser';
import { clearPlayLog, playLogJson, readPlayLog } from '../../store/playLog';
import { useGameContext } from '../../store/useGame';
import { buildInfo } from '../buildInfo';
import { townText } from '../townText';

const t = townText.playLog;

/** 설정 > 플레이 기록: 판 수, 내보내기, 지우기 */
export function PlayLogSection() {
  const { store } = useGameContext();
  const [count, setCount] = useState(() => readPlayLog(store).length);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const exportLog = async () => {
    const records = readPlayLog(store);
    setCount(records.length);
    const stamp = new Date().toISOString().slice(0, 10);
    const result = await shareOrDownload(
      `nogada-playlog-${stamp}.json`,
      playLogJson(records, buildInfo.version),
    );
    if (result !== 'cancelled') setMessage(t.exported);
  };

  const clear = () => {
    clearPlayLog(store);
    setCount(0);
    setConfirming(false);
    setMessage(t.cleared);
  };

  return (
    <section class="card stack" data-testid="playlog">
      <h2 class="card__title">{t.title}</h2>
      <p class="muted">{t.help}</p>
      <p data-testid="playlog-count">{count > 0 ? t.count(count) : t.empty}</p>
      {message && (
        <p class="notice" role="status">
          {message}
        </p>
      )}
      {confirming ? (
        <div class="stack">
          <p>{t.clearConfirm}</p>
          <div class="button-row">
            <button
              type="button"
              class="button button--danger"
              onClick={clear}
              data-testid="playlog-clear-confirm"
            >
              {t.confirm}
            </button>
            <button type="button" class="button" onClick={() => setConfirming(false)}>
              {t.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div class="button-row">
          <button
            type="button"
            class="button"
            disabled={count === 0}
            onClick={() => void exportLog()}
            data-testid="playlog-export"
          >
            {t.exportButton}
          </button>
          <button
            type="button"
            class="button"
            disabled={count === 0}
            onClick={() => setConfirming(true)}
            data-testid="playlog-clear"
          >
            {t.clear}
          </button>
        </div>
      )}
    </section>
  );
}
