import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { DEMO_PLAN, demoMinigame, type DemoResult } from '../../minigames/demo';
import { MinigamePlayer } from '../components/MinigamePlayer';
import { lateText } from '../lateText';
import { text } from '../text.ko';
import { townText } from '../townText';

const t = townText.lab;
const RESULT_KEYS = Object.keys(t.result) as (keyof DemoResult & keyof typeof t.result)[];

/** 입력 연습: 엔진·기기 입력 확인용(설정에서 연다) */
export function LabPanel() {
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState<DemoResult | null>(null);

  return (
    <div class="stack" data-testid="lab">
      <p class="muted">{text.screens.lab.intro}</p>
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          onClick={() => setPlaying(true)}
          data-testid="lab-start"
        >
          {t.start}
        </button>
        <a class="button" href="?try=road" data-testid="lab-try-road">
          🎒 {lateText.tryField.road}
        </a>
        <a class="button" href="?try=field" data-testid="lab-try-field">
          🎋 {lateText.tryField.title}
        </a>
      </div>
      {result && (
        <section class="card stack" data-testid="lab-result">
          <h2 class="card__title">{t.resultTitle}</h2>
          <dl class="kv">
            {RESULT_KEYS.map((key) => (
              <Fragment key={key}>
                <dt>{t.result[key]}</dt>
                <dd data-testid={`lab-result-${key}`}>{result[key]}</dd>
              </Fragment>
            ))}
          </dl>
        </section>
      )}
      {playing && (
        <MinigamePlayer
          module={demoMinigame}
          plan={DEMO_PLAN}
          title={t.gameTitle}
          help={t.help}
          labels={t.labels}
          onFinish={(r) => {
            setResult(r);
            setPlaying(false);
          }}
        />
      )}
    </div>
  );
}
