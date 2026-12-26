import { useState } from 'preact/hooks';
import { text } from '../text.ko';
import { Dialog } from './Dialog';

const t = text.intro;

/** 설정에서 보는 놀이 방법 네 장. 새 게임은 첫 5분(FirstStory)이 몸으로 알려 준다 */
export function IntroDialog({ onClose }: { onClose(): void }) {
  const [index, setIndex] = useState(0);
  const { pages } = t;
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
    </Dialog>
  );
}
