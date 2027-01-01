import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { holdSlide, setOverPlace, type Place } from '../../audio/cue';
import type { Action } from '../../core/actions';
import { createStage } from '../../minigames/engine/stage';
import type { MinigameHandle, MinigameModule, ReportReply } from '../../minigames/engine/types';
import { setActiveMinigame } from '../testHooks';
import { taughtOf } from '../taught';
import { text } from '../text.ko';

const t = text.minigame;

/** 판이 벌어지는 곳의 자연 소리(M9-03). 필드는 스스로 정한다 */
const GROUNDS: Readonly<Record<string, Place>> = {
  fishing: { ground: 'shore', sea: 1 },
  mining: { ground: 'cave', sea: 0 },
  dive: { ground: 'under', sea: 0 },
  spa: { ground: 'snow', sea: 0 },
  frost: { ground: 'snow', sea: 0 },
  ice: { ground: 'snow', sea: 0 },
  flick: { ground: 'snow', sea: 0 },
};

/** 열려 있는 판들. 숲에서 칼을 맞대면 숲 위에 판이 하나 더 열린다(M9-20c) */
const opened: Parameters<typeof setActiveMinigame>[0][] = [];

export interface PlayerProps<Plan, Result> {
  module: MinigameModule<Plan, Result>;
  plan: Plan;
  title: string;
  help: string;
  labels?: Readonly<Record<string, string>>;
  /** 9:16에 맞추지 않고 화면을 꽉 채운다(필드) */
  fluid?: boolean;
  /** 머리글에 더 놓는 단추(필드의 지도) */
  tools?: ComponentChildren;
  /** 다른 창이 떠 있는 동안 멈춰 둔다('멈춤' 창은 띄우지 않는다) */
  hold?: boolean;
  /** 끝이 없는 판(필드): '지금 끝내기'를 숨긴다 */
  noFinish?: boolean;
  /** 판이 끝나기 전에 일어난 일(필드) */
  onReport?(action: Action): ReportReply;
  /** 장면 속 모습을 들여다보는 길을 넘겨준다(지도의 내 자리) */
  onInspect?(inspect: () => Readonly<Record<string, unknown>> | null): void;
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
  useEffect(() => {
    holdSlide(paused);
    return () => holdSlide(false);
  }, [paused]);
  // 마운트 때의 값만 쓴다(판 도중 props가 바뀌어도 판을 다시 만들지 않는다)
  const initial = useRef(props);
  const onFinishRef = useRef(props.onFinish);
  onFinishRef.current = props.onFinish;
  const onReportRef = useRef(props.onReport);
  onReportRef.current = props.onReport;
  const hold = props.hold ?? false;
  const holdRef = useRef(hold);
  holdRef.current = hold;

  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;
    const { module, plan, labels } = initial.current;
    const ground = GROUNDS[module.id.replace('job.', '')];
    if (ground) setOverPlace(ground);
    const stage = createStage(host, { fluid: initial.current.fluid ?? false });
    const once = labels?.['how.once'];
    const q = new URLSearchParams(location.search);
    // 시험에서는 이 기기가 기억하는 설명을 `how=1`일 때만 편다
    const quiet = q.get('how') === '0' || (once && q.get('test') === '1' && q.get('how') !== '1');
    const handle = module.mount(stage, plan, {
      ...(labels && { labels: quiet ? { ...labels, 'how.quiet': '1' } : labels }),
      ...(once && { taught: taughtOf(once) }),
      ...(initial.current.onReport && {
        onReport: (action: Action) => onReportRef.current!(action),
      }),
    });
    handleRef.current = handle;
    handle.onPauseChange(setPaused);
    handle.onFinish((result) => {
      setActiveMinigame(null);
      onFinishRef.current(result, { elapsedMs: Math.round(handle.elapsedMs) });
    });
    setPaused(handle.paused);
    initial.current.onInspect?.(() => handle.inspect());
    if (holdRef.current) handle.pause();
    const me: (typeof opened)[number] = {
      id: module.id,
      finish: (result) => handle.finishNow(result as Result | undefined),
      pause: () => handle.pause(),
      isPaused: () => handle.paused,
      plan,
      inspect: () => handle.inspect(),
    };
    opened.push(me);
    setActiveMinigame(me);
    host.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !holdRef.current) {
        e.preventDefault();
        if (handle.paused) resumeAndFocus();
        else handle.pause();
      }
    };
    window.addEventListener('keydown', onKey);
    document.documentElement.classList.add('is-playing');
    return () => {
      window.removeEventListener('keydown', onKey);
      opened.splice(opened.indexOf(me), 1);
      // 아래에 판이 남아 있으면 그 판으로 돌아간다. 소리는 그 판이 스스로 다시 맞춘다
      if (opened.length === 0) {
        document.documentElement.classList.remove('is-playing');
        setOverPlace(null);
      }
      setActiveMinigame(opened.at(-1) ?? null);
      handle.destroy();
      stage.destroy();
      handleRef.current = null;
    };
  }, []);

  const resumeAndFocus = () => {
    handleRef.current?.resume();
    stageRef.current?.focus({ preventScroll: true });
  };

  // 창이 떠 있는 동안 멈췄다가 닫히면 이어 간다
  const wasHeld = useRef(hold);
  useEffect(() => {
    if (hold === wasHeld.current) return;
    wasHeld.current = hold;
    if (hold) handleRef.current?.pause();
    else resumeAndFocus();
  }, [hold]);

  return (
    <div class="play" role="dialog" aria-modal="true" aria-label={props.title} data-testid="play">
      <header class="play__bar">
        <h2 class="play__title">{props.title}</h2>
        <div class="play__tools">
          {props.tools}
          <button
            type="button"
            class="button"
            onClick={() => handleRef.current?.pause()}
            disabled={paused}
            data-testid="play-pause"
          >
            ⏸ {t.pause}
          </button>
        </div>
      </header>
      <div
        ref={stageRef}
        class="play__stage"
        tabIndex={-1}
        aria-label={t.stageLabel}
        data-testid="minigame-stage"
      />
      <p class="play__help">{props.help}</p>
      {paused && !hold && (
        <div class="play__paused" role="alertdialog" aria-labelledby="play-paused-title">
          <div class="card stack">
            <h3 id="play-paused-title" class="card__title">
              {t.pausedTitle}
            </h3>
            <p class="muted">{props.noFinish ? t.pausedField : t.pausedBody}</p>
            <div class="button-row">
              <button
                type="button"
                class="button button--primary"
                onClick={resumeAndFocus}
                data-testid="play-resume"
              >
                {t.resume}
              </button>
              {handleRef.current?.canReview && (
                <button
                  type="button"
                  class="button"
                  onClick={() => {
                    handleRef.current?.review();
                    stageRef.current?.focus({ preventScroll: true });
                  }}
                  data-testid="play-how"
                >
                  {t.review}
                </button>
              )}
              {!props.noFinish && (
                <button
                  type="button"
                  class="button"
                  onClick={() => handleRef.current?.finishNow()}
                  data-testid="play-finish"
                >
                  {t.finishNow}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
