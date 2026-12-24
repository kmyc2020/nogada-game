/** 저장 가져오기: 코드 붙여넣기·파일 고르기와 내용 미리 보기. 설정의 저장 메뉴와 시작 화면이 함께 쓴다 */
import { useRef, useState } from 'preact/hooks';
import { previewOf, readSaveText, type LoadResult, type SaveFile } from '../../core/save';
import type { GameData } from '../../data';
import { readFileText } from '../../store/browser';
import { formatMoney } from '../format';
import { lateText } from '../lateText';

const t = lateText.save;

export function SavePreviewCard({ file, data }: { file: SaveFile; data: GameData }) {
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

/**
 * 저장 코드나 파일을 읽어 내용을 보여 주고, 확인하면 `onLoad`에 넘긴다.
 * 설정에서는 하던 저장과 바꾸고, 시작 화면에서는 빈 칸에 넣는다.
 */
export function ImportSave({
  data,
  title,
  help,
  action,
  note,
  onLoad,
}: {
  data: GameData;
  title: string;
  help: string;
  action: string;
  note: string;
  /** 받은 뒤 보여 줄 말 */
  onLoad(file: SaveFile): string | null;
}) {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<LoadResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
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
    setMessage(onLoad(result.file));
    setResult(null);
    setInput('');
  };

  return (
    <section class="card stack">
      <h2 class="card__title">{title}</h2>
      <p class="muted">{help}</p>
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
      {message && (
        <p class="notice" role="status">
          {message}
        </p>
      )}
      {result && !result.ok && (
        <p class="notice notice--warn" role="alert" data-testid="import-error">
          {t.errors[result.code]}
        </p>
      )}
      {result?.ok && (
        <div class="stack confirm-box">
          <h3 class="card__title">{t.previewTitle}</h3>
          <SavePreviewCard file={result.file} data={data} />
          <p class="muted">{note}</p>
          <div class="button-row">
            <button type="button" class="button button--primary" onClick={replace}>
              {action}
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
