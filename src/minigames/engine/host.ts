/**
 * 장면 실행기: 스테이지 + 입력 + 고정 간격 루프 + 일시정지 + 결과 전달을 묶는다.
 * 각 미니게임은 `defineMinigame(id, createScene)`으로 모듈을 만들고 장면(Scene)만 구현한다.
 */
import { gameSpeed } from '../../gfx/comfort';
import { DEFAULT_INPUT_CONFIG, InputTracker, mapKey } from './input';
import { mapPadKey, PadTracker } from './pad';
import { FixedStepper } from './stepper';
import type {
  MinigameHandle,
  MinigameModule,
  MinigameOptions,
  Scene,
  SceneContext,
  Stage,
} from './types';

export function defineMinigame<Plan, Result>(
  id: string,
  createScene: (plan: Plan, ctx: SceneContext<Result>) => Scene<Result>,
  /** pad: 여러 손가락·여러 키를 함께 받는다(input.pad) */
  config: { pad?: boolean } = {},
): MinigameModule<Plan, Result> {
  return {
    id,
    mount: (stage, plan, opts) =>
      runScene(stage, (ctx) => createScene(plan, ctx), opts ?? {}, config.pad ?? false),
  };
}

/** 입력을 받지 않는 요소(입력란·버튼 등)에 포커스가 있으면 키보드를 가로채지 않는다 */
function isFormTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(target.tagName);
}

function runScene<Result>(
  stage: Stage,
  create: (ctx: SceneContext<Result>) => Scene<Result>,
  opts: MinigameOptions,
  usePad: boolean,
): MinigameHandle<Result> {
  const finishListeners: ((r: Result) => void)[] = [];
  const pauseListeners: ((p: boolean) => void)[] = [];
  let result: { value: Result } | null = null;
  let paused = false;
  let destroyed = false;
  let raf = 0;

  const finish = (value: Result) => {
    if (result || destroyed) return;
    result = { value };
    stop();
    for (const cb of finishListeners) cb(value);
  };

  const scene = create({
    finish,
    report: (action) => opts.onReport?.(action) ?? { ok: true },
    labels: opts.labels ?? {},
  });
  const input = new InputTracker({
    ...DEFAULT_INPUT_CONFIG,
    centerX: stage.width / 2,
    centerY: stage.height / 2,
  });
  const pad = usePad ? new PadTracker() : null;
  const stepper = new FixedStepper(undefined, undefined, gameSpeed());

  const render = () => {
    stage.beginFrame();
    scene.render(stage.ctx, stage);
  };

  const frame = (now: number) => {
    raf = 0;
    if (paused || result || destroyed) return;
    stepper.advance(now, (step) => {
      const frame = input.drain(step.realEnd, step.toSim);
      scene.update(stepper.stepMs, pad ? { ...frame, pad: pad.read() } : frame, stepper.simTime);
      return !result;
    });
    render();
    if (!result) raf = requestAnimationFrame(frame);
  };

  const start = () => {
    if (raf || paused || result || destroyed) return;
    stepper.syncTo(performance.now());
    raf = requestAnimationFrame(frame);
  };

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  // ── 입력 연결 ──────────────────────────────────────
  const host = stage.host;
  const accepts = () => !paused && !result && !destroyed;
  const capture = (e: PointerEvent) => {
    try {
      host.setPointerCapture(e.pointerId);
    } catch {
      // 합성 이벤트 등 캡처할 수 없는 포인터는 그냥 둔다
    }
  };
  const onPointerDown = (e: PointerEvent) => {
    if (!accepts()) return;
    const p = stage.toLogical(e.clientX, e.clientY);
    if (e.pointerType === 'mouse' && e.button === 2) {
      input.secondary(p.x, p.y, e.timeStamp);
      e.preventDefault();
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const mouse = e.pointerType === 'mouse';
    if (mouse) pad?.hover(p.x, p.y);
    pad?.pointerDown(e.pointerId, p.x, p.y, mouse);
    if (input.pointerDown(e.pointerId, p.x, p.y, e.timeStamp)) {
      capture(e);
    } else if (pad) capture(e);
    e.preventDefault();
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!accepts()) return;
    const p = stage.toLogical(e.clientX, e.clientY);
    if (e.pointerType === 'mouse') pad?.hover(p.x, p.y);
    pad?.pointerMove(e.pointerId, p.x, p.y);
    input.pointerMove(e.pointerId, p.x, p.y, e.timeStamp);
  };
  const onPointerUp = (e: PointerEvent) => {
    pad?.pointerUp(e.pointerId);
    if (!accepts()) return;
    const p = stage.toLogical(e.clientX, e.clientY);
    input.pointerUp(e.pointerId, p.x, p.y, e.timeStamp);
  };
  const onPointerCancel = (e: PointerEvent) => {
    pad?.pointerUp(e.pointerId);
    input.pointerCancel(e.pointerId, e.timeStamp);
  };
  const onPointerLeave = (e: PointerEvent) => input.pointerLeave(e.pointerId);
  const onKeyDown = (e: KeyboardEvent) => {
    const key = mapKey(e.key);
    const padKey = pad ? mapPadKey(e.code) : null;
    if (!key && !padKey) return;
    if (!accepts() || isFormTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (padKey) pad?.keyDown(e.code);
    if (key) input.keyDown(key, e.timeStamp, e.repeat);
  };
  const onKeyUp = (e: KeyboardEvent) => {
    pad?.keyUp(e.code);
    const key = mapKey(e.key);
    if (!key) return;
    input.keyUp(key, e.timeStamp);
  };
  const onBlur = () => {
    pad?.reset();
    input.releaseAll(performance.now());
  };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden' && opts.autoPause !== false) handle.pause();
  };
  const preventMenu = (e: Event) => e.preventDefault();

  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerCancel);
  host.addEventListener('lostpointercapture', onPointerCancel);
  host.addEventListener('pointerleave', onPointerLeave);
  host.addEventListener('contextmenu', preventMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibility);

  const setPaused = (value: boolean) => {
    if (paused === value || result || destroyed) return;
    paused = value;
    input.reset();
    pad?.reset();
    if (paused) stop();
    else start();
    for (const cb of pauseListeners) cb(paused);
  };

  const handle: MinigameHandle<Result> = {
    get paused() {
      return paused;
    },
    get finished() {
      return result !== null;
    },
    get elapsedMs() {
      return stepper.simTime;
    },
    pause: () => setPaused(true),
    resume: () => setPaused(false),
    finishNow: (value) => finish(value === undefined ? scene.currentResult() : value),
    inspect: () => scene.inspect?.() ?? null,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stop();
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerCancel);
      host.removeEventListener('lostpointercapture', onPointerCancel);
      host.removeEventListener('pointerleave', onPointerLeave);
      host.removeEventListener('contextmenu', preventMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    },
    onFinish(cb) {
      if (result) cb(result.value);
      else finishListeners.push(cb);
    },
    onPauseChange(cb) {
      pauseListeners.push(cb);
    },
  };

  render();
  if (document.visibilityState === 'hidden' && opts.autoPause !== false) setPaused(true);
  else start();
  return handle;
}
