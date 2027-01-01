/**
 * 나누어 받는 코드 묶음(M7-06). 첫 화면을 띄운 뒤 뒤에서 미리 받고,
 * 아직 덜 받았는데 열면 잠깐 기다린다. 새 버전이 올라가 묶음이 바뀌었으면 새로고침을 권한다.
 */
import { useEffect, useState } from 'preact/hooks';
import type { MinigameModule } from '../minigames/engine/types';
import type { PlayerProps } from './components/MinigamePlayer';
import { text } from './text.ko';

interface Chunk<T> {
  /** 받기 시작한다(여러 번 불러도 한 번만) */
  preload(): void;
  /** 받은 묶음. 아직이면 null, 못 받았으면 'failed' */
  use(): T | null | 'failed';
}

export function chunk<T extends object>(load: () => Promise<T>): Chunk<T> {
  let now: T | null | 'failed' = null;
  let going = false;
  const waiting = new Set<() => void>();
  const settle = (value: T | 'failed') => {
    now = value;
    going = false;
    for (const wake of [...waiting]) wake();
  };
  const preload = () => {
    if (going || (now !== null && now !== 'failed')) return;
    going = true;
    load().then(settle, () => settle('failed'));
  };
  return {
    preload,
    use() {
      const [, render] = useState(0);
      useEffect(() => {
        const wake = () => render((n) => n + 1);
        waiting.add(wake);
        // 그리는 사이에 다 받았을 수 있다
        if (now === null || now === 'failed') preload();
        else wake();
        return () => void waiting.delete(wake);
      }, []);
      return now;
    },
  };
}

/** 설명 글(data/words.ts)이 채워지고 첫 화면 밖의 일(core/reducerLate)을 더한 뒤에 연다 */
const worded = <T extends object>(load: () => Promise<T>) =>
  chunk(() =>
    Promise.all([
      load(),
      import('../data/words').then((w) => w.wordsReady),
      import('../core/reducerLate'),
    ]).then(([m]) => m),
  );
export const windowsChunk = worded(() => import('./village/windows'));
export const scenesChunk = worded(() => import('../minigames/scenes'));
/** 마을 밖(M8-06a에서 나눔) */
const fieldChunk = worded(() => import('./field/FieldScreen'));

/** 시작 화면(M9-01). 저장이 있는 사람만 받는다 */
export const titleChunk = chunk(() => import('./title/TitleScreen'));

/** 첫 화면이 뜬 뒤에 나머지를 받아 둔다 */
export function preloadChunks() {
  windowsChunk.preload();
  scenesChunk.preload();
  fieldChunk.preload();
}

export function ChunkWait({ failed }: { failed: boolean }) {
  return (
    <div class="chunk-wait" role="status" data-testid="chunk-wait">
      {failed ? (
        <>
          <p>{text.boot.chunkFailed}</p>
          <button
            type="button"
            class="button button--primary"
            onClick={() => location.reload()}
            data-testid="chunk-reload"
          >
            {text.boot.reload}
          </button>
        </>
      ) : (
        <p>{text.boot.chunkWait}</p>
      )}
    </div>
  );
}

type Scenes = typeof import('../minigames/scenes');

/** 판 하나를 연다. `scene`이 묶음에서 장면을 고른다 */
export function ScenePlayer<Plan, Result>({
  scene,
  ...rest
}: { scene(scenes: Scenes): MinigameModule<Plan, Result> } & Omit<
  PlayerProps<Plan, Result>,
  'module'
>) {
  const scenes = scenesChunk.use();
  if (scenes === null || scenes === 'failed') return <ChunkWait failed={scenes === 'failed'} />;
  return <scenes.MinigamePlayer module={scene(scenes)} {...rest} />;
}

const coarsePointer = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** 노가다 판. 제목·도움말·판 속 말은 묶음에 든 글을 쓴다 */
export function JobPlayer<Plan, Result>({
  job,
  extra,
  title,
  ...rest
}: {
  job: string;
  /** 노가다 이름 대신 쓸 제목(명장 시험) */
  title?: string;
  /** 판 속 말에 더할 것 */
  extra?: Readonly<Record<string, string>>;
  scene(scenes: Scenes): MinigameModule<Plan, Result>;
} & Pick<PlayerProps<Plan, Result>, 'plan' | 'onFinish'>) {
  const scenes = scenesChunk.use();
  if (scenes === null || scenes === 'failed') return <ChunkWait failed={scenes === 'failed'} />;
  const words = scenes.jobTexts[job]!;
  return (
    <ScenePlayer
      {...rest}
      title={title ?? words.title}
      help={coarsePointer() ? words.helpTouch : words.helpPointer}
      labels={{ ...words.labels, ...extra }}
    />
  );
}

export function JobGuideDialog(props: Parameters<Scenes['JobGuideDialog']>[0]) {
  const scenes = scenesChunk.use();
  if (scenes === null || scenes === 'failed') return <ChunkWait failed={scenes === 'failed'} />;
  return <scenes.JobGuideDialog {...props} />;
}

export function SummaryDialog(props: Parameters<Scenes['SummaryDialog']>[0]) {
  const scenes = scenesChunk.use();
  if (scenes === null || scenes === 'failed') return <ChunkWait failed={scenes === 'failed'} />;
  return <scenes.SummaryDialog {...props} />;
}

/** 쓰러진 날의 장면(M9-76d) */
export function FellShow(props: Parameters<Scenes['FellShow']>[0]) {
  const scenes = scenesChunk.use();
  if (scenes === null || scenes === 'failed') return <ChunkWait failed={scenes === 'failed'} />;
  return <scenes.FellShow {...props} />;
}

type FieldProps = Parameters<typeof import('./field/FieldScreen').FieldScreen>[0];

/** 마을 밖 필드. 첫 화면 뒤에 받는다 */
export function FieldScreen(props: FieldProps) {
  const field = fieldChunk.use();
  if (field === null || field === 'failed') return <ChunkWait failed={field === 'failed'} />;
  return <field.FieldScreen {...props} />;
}
