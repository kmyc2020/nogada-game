import { useState } from 'preact/hooks';
import { open } from '../router';
import { text } from '../text.ko';
import { Dialog } from './Dialog';

const t = text.intro;

interface Page {
  picture?: string;
  title: string;
  body: readonly string[];
}

/** 처음 켰을 때의 그림: 인사하는 주인공 / 걷기와 들어가기 */
function Picture({ kind }: { kind: string }) {
  if (kind === 'hello')
    return <img class="intro__hero" src="./favicon.svg" alt="" width="120" height="120" />;
  const touch = matchMedia('(pointer: coarse)').matches;
  return (
    <div class="intro__how" data-testid="intro-how">
      <figure>
        {touch ? (
          <span class="intro__stick" aria-hidden="true">
            <span />
          </span>
        ) : (
          <span class="intro__keys" aria-hidden="true">
            <kbd>↑</kbd>
            <kbd>←</kbd>
            <kbd>↓</kbd>
            <kbd>→</kbd>
          </span>
        )}
        <figcaption>{touch ? t.walk.move : t.walk.keys}</figcaption>
      </figure>
      <figure>
        <span class="intro__enter" aria-hidden="true">
          {touch ? t.walk.enter : 'E'}
        </span>
        <figcaption>{t.walk.enter}</figcaption>
      </figure>
    </div>
  );
}

/** 안내: 처음 켰을 때는 그림 두 장, 설정에서 다시 볼 때는 놀이 방법 네 장. 마지막 장에서 시작하거나 저장을 불러온다 */
export function IntroDialog({ kind, onClose }: { kind: 'first' | 'help'; onClose(): void }) {
  const [index, setIndex] = useState(0);
  const pages: readonly Page[] = kind === 'first' ? t.first : t.pages;
  const page = pages[index]!;
  const last = index === pages.length - 1;
  return (
    <Dialog label={t.label} testId="intro" onClose={onClose}>
      <p class="muted intro__step" data-testid="intro-step">
        {t.step(index + 1, pages.length)}
      </p>
      {page.picture && <Picture kind={page.picture} />}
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
