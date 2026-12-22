import { useState } from 'preact/hooks';
import { open } from '../router';
import { text } from '../text.ko';
import { Dialog } from './Dialog';

const t = text.intro;

/** 처음 안내: 게임 흐름을 몇 장의 카드로 보여 준다. 마지막 장에서 시작하거나 저장을 불러온다 */
export function IntroDialog({ onClose }: { onClose(): void }) {
  const [index, setIndex] = useState(0);
  const pages = t.pages;
  const page = pages[index]!;
  const last = index === pages.length - 1;
  return (
    <Dialog label={t.label} testId="intro" onClose={onClose}>
      <p class="muted intro__step" data-testid="intro-step">
        {t.step(index + 1, pages.length)}
      </p>
      <h2 class="dialog__title">{page.title}</h2>
      {page.body.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <div class="intro__dots" aria-hidden="true">
        {pages.map((p, i) => (
          <span key={p.title} class={`intro__dot${i === index ? ' is-current' : ''}`} />
        ))}
      </div>
      <div class="button-row">
        {index > 0 && (
          <button type="button" class="button" onClick={() => setIndex(index - 1)}>
            {t.prev}
          </button>
        )}
        {last ? (
          <button
            type="button"
            class="button button--primary"
            onClick={onClose}
            data-testid="intro-start"
            data-autofocus
          >
            {t.start}
          </button>
        ) : (
          <button
            type="button"
            class="button button--primary"
            onClick={() => setIndex(index + 1)}
            data-testid="intro-next"
            data-autofocus
          >
            {t.next}
          </button>
        )}
        {!last && (
          <button type="button" class="button" onClick={onClose} data-testid="intro-skip">
            {t.skip}
          </button>
        )}
      </div>
      {last && (
        <button
          type="button"
          class="button button--quiet"
          onClick={() => {
            onClose();
            open({ kind: 'panel', panel: 'menu' });
          }}
          data-testid="intro-load"
        >
          {t.haveSave}
        </button>
      )}
    </Dialog>
  );
}
