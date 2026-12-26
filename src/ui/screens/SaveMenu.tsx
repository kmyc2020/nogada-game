import { useMemo, useRef, useState } from 'preact/hooks';
import { isFreshStart } from '../../core/state';
import { encodeSaveCode, exportFileName, saveFileToJson } from '../../core/save';
import { copyText, shareOrDownload } from '../../store/browser';
import { readSettings, writeSettings } from '../../store/settings';
import { readBackups } from '../../store/storage';
import { useGame, useGameContext } from '../../store/useGame';
import { ImportSave, SavePreviewCard } from '../components/ImportSave';
import { formatMoney } from '../format';
import { lateText } from '../lateText';
import { close } from '../router';
import { text } from '../text.ko';
import { useOverlays } from '../uiContext';

const t = lateText.save;
const DAY_MS = 24 * 60 * 60 * 1000;

function useMessage() {
  const [message, setMessage] = useState<string | null>(null);
  const node = message && (
    <p class="notice" role="status">
      {message}
    </p>
  );
  return [node, setMessage] as const;
}

function ExportSection({ onExported }: { onExported(): void }) {
  const { game } = useGameContext();
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useMessage();
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const copy = async () => {
    const next = encodeSaveCode(game.toSaveFile());
    setCode(next);
    const ok = await copyText(next);
    setMessage(ok ? t.copied : t.copyFallback);
    onExported();
    // 자동 복사가 안 될 때만 코드 상자를 선택해 직접 복사하게 한다(성공했는데 초점을 옮기면 다른 입력을 방해한다)
    // 그새 다른 칸으로 옮겨 갔으면 초점을 빼앗지 않는다
    if (!ok)
      requestAnimationFrame(() => {
        const at = document.activeElement;
        if (!(at instanceof HTMLTextAreaElement || at instanceof HTMLInputElement))
          areaRef.current?.select();
      });
  };

  const exportFile = async () => {
    const file = game.toSaveFile();
    const now = new Date();
    const name = exportFileName(file, {
      y: now.getFullYear(),
      m: now.getMonth() + 1,
      d: now.getDate(),
    });
    const result = await shareOrDownload(name, saveFileToJson(file));
    if (result === 'cancelled') return;
    setMessage(result === 'shared' ? t.fileShared : t.fileDownloaded);
    onExported();
  };

  return (
    <section class="card stack">
      <h2 class="card__title">{t.exportTitle}</h2>
      <p class="muted">{t.exportHelp}</p>
      <div class="button-row">
        <button type="button" class="button button--primary" onClick={copy}>
          {t.copyCode}
        </button>
        <button type="button" class="button" onClick={exportFile}>
          {t.exportFile}
        </button>
      </div>
      {message}
      {code && (
        <label class="field">
          <span class="field__label">{t.codeLabel}</span>
          <textarea
            ref={areaRef}
            class="code-box"
            readOnly
            rows={4}
            value={code}
            data-testid="export-code"
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
    </section>
  );
}

function BackupSection() {
  const { game, data, store } = useGameContext();
  // 하루가 바뀌거나 상태가 교체되면 백업 목록도 바뀐다
  const version = useGame((s) => `${s.meta.seed}|${s.clock.day}`);
  const backups = useMemo(() => readBackups(store, data), [store, data, version]);
  const [pending, setPending] = useState<number | null>(null);
  const [message, setMessage] = useMessage();

  return (
    <section class="card stack">
      <h2 class="card__title">{t.backupsTitle}</h2>
      <p class="muted">{t.backupsHelp}</p>
      {message}
      {backups.length === 0 ? (
        <p class="muted">{t.noBackups}</p>
      ) : (
        <ul class="plain-list">
          {backups.map((b) => (
            <li key={b.index} class="stack">
              <div class="row row--wrap">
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
                  <button type="button" class="button" onClick={() => setPending(b.index)}>
                    {t.restore}
                  </button>
                )}
              </div>
              {pending === b.index && b.result.ok && (
                <div class="stack confirm-box">
                  <SavePreviewCard file={b.result.file} data={data} />
                  <p class="muted">{t.replaceNote}</p>
                  <div class="button-row">
                    <button
                      type="button"
                      class="button button--primary"
                      onClick={() => {
                        if (b.result.ok) game.replaceState(b.result.file.state);
                        setPending(null);
                        setMessage(t.loaded);
                      }}
                    >
                      {t.replace}
                    </button>
                    <button type="button" class="button" onClick={() => setPending(null)}>
                      {t.cancel}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 칸 옮기기: 시작 화면으로 나가 다른 저장을 고르거나, 지금 저장을 빈 칸에 복사해 둔다 */
function SlotSection() {
  const { slots } = useGameContext();
  const [message, setMessage] = useMessage();
  if (!slots) return null;
  return (
    <section class="card stack">
      <h2 class="card__title">{t.slots.title}</h2>
      <p class="muted" data-testid="slot-now">
        {t.slots.now(slots.name)}
      </p>
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          onClick={() => slots.toTitle()}
          data-testid="to-title"
        >
          {t.slots.toTitle}
        </button>
        <button
          type="button"
          class="button"
          onClick={() => {
            const name = slots.copy();
            setMessage(name === null ? t.slots.full : t.slots.copied(name));
          }}
          data-testid="slot-copy"
        >
          {t.slots.copy}
        </button>
      </div>
      {message}
    </section>
  );
}

function NewGameSection() {
  const { game, slots, createNewGame } = useGameContext();
  const { openFirst } = useOverlays();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useMessage();
  return (
    <section class="card stack">
      <h2 class="card__title">{t.newGameTitle}</h2>
      <p class="muted">{slots ? t.newGameHelp : t.newGameHelpHere}</p>
      {message}
      {confirming ? (
        <div class="stack confirm-box">
          <p>
            <strong>{t.newGameConfirm}</strong>
          </p>
          <div class="button-row">
            <button
              type="button"
              class="button button--danger"
              onClick={() => {
                setConfirming(false);
                if (slots) {
                  if (!slots.newGame()) setMessage(t.slots.full);
                  return;
                }
                game.replaceState(createNewGame());
                setMessage(t.started);
                if (!isFreshStart(game.getState())) return;
                close();
                openFirst();
              }}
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
          <button type="button" class="button" onClick={() => setConfirming(true)}>
            {t.newGame}
          </button>
        </div>
      )}
    </section>
  );
}

/** 설정 → 저장: 칸·새 게임·내보내기·불러오기·백업 */
export function SaveMenu({ now }: { now: () => number }) {
  const { game, data, store } = useGameContext();
  const [settings, setSettings] = useState(() => readSettings(store));
  const days =
    settings.lastExportAt === undefined
      ? null
      : Math.max(0, Math.floor((now() - settings.lastExportAt) / DAY_MS));
  return (
    <div class="stack" data-testid="save-menu">
      <h2 class="section-title">{t.title}</h2>
      <SlotSection />
      <NewGameSection />
      <p class="muted" data-testid="last-export">
        {t.lastExport(days)}
      </p>
      <ExportSection
        onExported={() => setSettings(writeSettings(store, { lastExportAt: now() }))}
      />
      <ImportSave
        data={data}
        title={t.importTitle}
        help={t.importHelp}
        action={t.replace}
        note={t.replaceNote}
        onLoad={(file) => {
          game.replaceState(file.state);
          return t.loaded;
        }}
      />
      <BackupSection />
    </div>
  );
}
