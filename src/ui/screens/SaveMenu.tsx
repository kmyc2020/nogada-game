import { useMemo, useRef, useState } from 'preact/hooks';
import {
  encodeSaveCode,
  exportFileName,
  previewOf,
  readSaveText,
  saveFileToJson,
  type LoadResult,
  type SaveFile,
} from '../../core/save';
import { copyText, readFileText, shareOrDownload } from '../../store/browser';
import { readSettings, writeSettings } from '../../store/settings';
import { readBackups } from '../../store/storage';
import { useGame, useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { lateText } from '../lateText';
import { text } from '../text.ko';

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

function SavePreviewCard({ file }: { file: SaveFile }) {
  const { data } = useGameContext();
  const p = previewOf(file);
  return (
    <dl class="kv" data-testid="save-preview">
      <dt>{t.previewDay(p.day)}</dt>
      <dd>{data.gradeById[p.gradeId]?.name ?? p.gradeId}</dd>
      <dt>{t.previewMoney}</dt>
      <dd>{formatMoney(p.money)}</dd>
      <dt>{t.previewDeposit}</dt>
      <dd>{formatMoney(p.deposit)}</dd>
      <dt>{t.previewSavedAt}</dt>
      <dd>{new Date(p.savedAt).toLocaleString('ko-KR')}</dd>
      <dt>{t.previewVersion}</dt>
      <dd>v{p.appVersion}</dd>
    </dl>
  );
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
    if (!ok) requestAnimationFrame(() => areaRef.current?.select());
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

function ImportSection() {
  const { game, data } = useGameContext();
  const [input, setInput] = useState('');
  const [result, setResult] = useState<LoadResult | null>(null);
  const [message, setMessage] = useMessage();
  const fileRef = useRef<HTMLInputElement>(null);

  const read = (value: string) => {
    setMessage(null);
    setResult(readSaveText(value, data));
  };

  const onFile = async (event: Event) => {
    // await 뒤에는 currentTarget이 null이 되므로 먼저 잡아 둔다.
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    read(await readFileText(file));
  };

  const replace = () => {
    if (!result?.ok) return;
    game.replaceState(result.file.state);
    setResult(null);
    setInput('');
    setMessage(t.loaded);
  };

  return (
    <section class="card stack">
      <h2 class="card__title">{t.importTitle}</h2>
      <p class="muted">{t.importHelp}</p>
      <label class="field">
        <span class="field__label">{t.pasteLabel}</span>
        <textarea
          class="code-box"
          rows={3}
          placeholder={t.pastePlaceholder}
          value={input}
          data-testid="import-code"
          onInput={(e) => setInput(e.currentTarget.value)}
        />
      </label>
      <div class="button-row">
        <button
          type="button"
          class="button"
          disabled={input.trim() === ''}
          onClick={() => read(input)}
        >
          {t.read}
        </button>
        <button type="button" class="button" onClick={() => fileRef.current?.click()}>
          {t.chooseFile}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.txt,application/json,text/plain"
          class="visually-hidden"
          data-testid="import-file"
          onChange={onFile}
        />
      </div>
      {message}
      {result && !result.ok && (
        <p class="notice notice--warn" role="alert" data-testid="import-error">
          {t.errors[result.code]}
        </p>
      )}
      {result?.ok && (
        <div class="stack confirm-box">
          <h3 class="card__title">{t.previewTitle}</h3>
          <SavePreviewCard file={result.file} />
          <p class="muted">{t.replaceNote}</p>
          <div class="button-row">
            <button type="button" class="button button--primary" onClick={replace}>
              {t.replace}
            </button>
            <button type="button" class="button" onClick={() => setResult(null)}>
              {t.cancel}
            </button>
          </div>
        </div>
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
                  <SavePreviewCard file={b.result.file} />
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

function NewGameSection() {
  const { game, createNewGame } = useGameContext();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useMessage();
  return (
    <section class="card stack">
      <h2 class="card__title">{t.newGameTitle}</h2>
      <p class="muted">{t.newGameHelp}</p>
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
                game.replaceState(createNewGame());
                setConfirming(false);
                setMessage(t.started);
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

/** 설정 → 저장: 내보내기·불러오기·백업·새 게임 */
export function SaveMenu({ now }: { now: () => number }) {
  const { store } = useGameContext();
  const [settings, setSettings] = useState(() => readSettings(store));
  const days =
    settings.lastExportAt === undefined
      ? null
      : Math.max(0, Math.floor((now() - settings.lastExportAt) / DAY_MS));
  return (
    <div class="stack" data-testid="save-menu">
      <h2 class="section-title">{t.title}</h2>
      <p class="muted" data-testid="last-export">
        {t.lastExport(days)}
      </p>
      <ExportSection
        onExported={() => setSettings(writeSettings(store, { lastExportAt: now() }))}
      />
      <ImportSection />
      <BackupSection />
      <NewGameSection />
    </div>
  );
}
