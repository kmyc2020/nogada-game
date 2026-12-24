/**
 * 보기·조작 편의(M7-04). 이 기기에만 저장되고, 무엇을 골라도 보상은 똑같다.
 * 화면 글자는 html 글자 크기로, 마을 간판·말풍선은 `textScale()`로, 판은 `gameSpeed()`로 따른다.
 */
export interface Comfort {
  text: 'normal' | 'big' | 'huge';
  /** 판(낚시·대결·탐험 등)의 빠르기 */
  speed: 'normal' | 'slow' | 'slower';
  /** 흔들림·번쩍임·날리는 것 줄이기(기기 설정이 켜져 있으면 늘 줄인다) */
  calm: boolean;
  /** 글자와 테두리를 더 진하게 */
  contrast: boolean;
  /** 소리 크기(M9-03) */
  sound: 'normal' | 'soft' | 'off';
  /** 비·파도·바람·풀벌레 */
  nature: boolean;
}

export const DEFAULT_COMFORT: Comfort = {
  text: 'normal',
  speed: 'normal',
  calm: false,
  contrast: false,
  sound: 'normal',
  nature: true,
};

export const TEXT_SCALE = { normal: 1, big: 1.15, huge: 1.3 } as const;
export const SOUND_VOLUME = { normal: 0.8, soft: 0.35, off: 0 } as const;
export const GAME_SPEED = { normal: 1, slow: 0.8, slower: 0.6 } as const;

let now: Comfort = DEFAULT_COMFORT;

export const comfort = (): Comfort => now;
export const textScale = (): number => TEXT_SCALE[now.text];
export const gameSpeed = (): number => GAME_SPEED[now.speed];

const deviceCalm = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isCalm = (): boolean => now.calm || deviceCalm();

/** 저장된 값에서 아는 것만 골라 읽는다 */
export function readComfort(raw: unknown): Comfort {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const pick = <T extends string>(table: Record<T, number>, v: unknown): T =>
    typeof v === 'string' && Object.hasOwn(table, v) ? (v as T) : ('normal' as T);
  return {
    text: pick(TEXT_SCALE, r.text),
    speed: pick(GAME_SPEED, r.speed),
    calm: r.calm === true,
    contrast: r.contrast === true,
    sound: pick(SOUND_VOLUME, r.sound),
    nature: r.nature !== false,
  };
}

/** 화면에 적용한다 */
export function applyComfort(next: Comfort): void {
  now = next;
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.fontSize = next.text === 'normal' ? '' : `${16 * textScale()}px`;
  root.toggleAttribute('data-big-text', next.text !== 'normal');
  root.toggleAttribute('data-calm', isCalm());
  root.toggleAttribute('data-contrast', next.contrast);
}
