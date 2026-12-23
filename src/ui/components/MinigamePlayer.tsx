import { useEffect, useRef, useState } from 'preact/hooks';
import { createStage } from '../../minigames/engine/stage';
import type { MinigameHandle, MinigameModule } from '../../minigames/engine/types';
import { setActiveMinigame } from '../testHooks';
import { text } from '../text.ko';

const t = text.minigame;

export interface PlayerProps<Plan, Result> {
  module: MinigameModule<Plan, Result>;
  plan: Plan;
  title: string;
  help: string;
  labels?: Readonly<Record<string, string>>;
  /** 9:16에 맞추지 않고 화면을 꽉 채운다(필드) */
  fluid?: boolean;
  /** elapsedMs: 판이 흐른 시간(일시정지 제외) — 플레이 기록용 */
  onFinish(result: Result, info: { elapsedMs: number }): void;
}

/**
 * 미니게임 공통 틀: 화면 전체를 덮는 판 + 일시정지.
 * 모바일 세로는 거의 전체 화면, PC·가로 화면은 가운데 스테이지(9:16)와 아래 조작 안내.
 * 판은 '지금 끝내기'로도 성과를 남기고 끝난다(중간 포기로 판을 다시 뽑을 수 없게).
 */
export function MinigamePlayer<Plan, Result>(props: PlayerProps<Plan, Result>) {
  const stageRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<MinigameHandle<Result> | null>(null);
  const [paused, setPaused] = useState(false);
  // 마운트 때의 값만 쓴다(판 도중 props가 바뀌어도 판을 다시 만들지 않는다)
  const initial = useRef(props);
  const onFinishRef = useRef(props.onFinish);
  onFinishRef.current = props.onFinish;

  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;
    const { module, plan, labels } = initial.current;
    const stage = createStage(host, { fluid: initial.current.fluid ?? false });
    const handle = module.mount(stage, plan, labels ? { labels } : {});
    handleRef.current = handle;
    handle.onPauseChange(setPaused);
    handle.onFinish((result) => {
      setActiveMinigame(null);
      onFinishRef.current(result, { elapsedMs: Math.round(handle.elapsedMs) });
    });
    setPaused(handle.paused);
    setActiveMinigame({
      id: module.id,
      finish: (result) => handle.finishNow(result as Result | undefined),
      pause: () => handle.pause(),
      isPaused: () => handle.paused,
      plan,
      inspect: () => handle.inspect(),
    });
    host.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (handle.paused) resumeAndFocus();
        else handle.pause();
      }
    };
    window.addEventListener('keydown', onKey);
    document.documentElement.classList.add('is-playing');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('is-playing');
      setActiveMinigame(null);
      handle.destroy();
      stage.destroy();
      handleRef.current = null;
    };
  }, []);

  const resumeAndFocus = () => {
    handleRef.current?.resume();
    stageRef.current?.focus({ preventScroll: true });
  };

  return (
    <div class="play" role="dialog" aria-modal="true" aria-label={props.title} data-testid="play">
      <header class="play__bar">
        <h2 class="play__title">{props.title}</h2>
        <button
          type="button"
          class="button"
          onClick={() => handleRef.current?.pause()}
          disabled={paused}
          data-testid="play-pause"
        >
          ⏸ {t.pause}
        </button>
      </header>
      <div
        ref={stageRef}
        class="play__stage"
        tabIndex={-1}
        aria-label={t.stageLabel}
        data-testid="minigame-stage"
      />
      <p class="play__help">{props.help}</p>
      {paused && (
        <div class="play__paused" role="alertdialog" aria-labelledby="play-paused-title">
          <div class="card stack">
            <h3 id="play-paused-title" class="card__title">
              {t.pausedTitle}
            </h3>
            <p class="muted">{t.pausedBody}</p>
            <div class="button-row">
              <button
                type="button"
                class="button button--primary"
                onClick={resumeAndFocus}
                data-testid="play-resume"
              >
                {t.resume}
              </button>
              <button
                type="button"
                class="button"
                onClick={() => handleRef.current?.finishNow()}
                data-testid="play-finish"
              >
                {t.finishNow}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
