/**
 * 소리를 부르는 쪽(M9-03). 소리를 만드는 `speaker.ts`는 뒤에서 받으므로, 아직이면 아무 일도 하지 않는다.
 * 규칙(core)은 소리를 모른다: 장면과 화면만 부른다.
 */
export type Cue =
  | 'tap'
  | 'no'
  | 'coin'
  | 'item'
  | 'good'
  | 'great'
  | 'bell'
  | 'swing'
  | 'bow'
  | 'hit'
  | 'heavy'
  | 'block'
  | 'crack'
  | 'hurt'
  | 'dash'
  | 'throw'
  | 'blast'
  | 'zap'
  | 'roar'
  | 'magic'
  | 'eat'
  | 'won'
  | 'lost'
  | 'splash'
  | 'nibble'
  | 'bite'
  | 'reel'
  | 'snap'
  | 'pick'
  | 'dig'
  | 'knock'
  | 'sizzle'
  | 'bubble'
  | 'thud'
  | 'grab'
  /** 강아지가 한 번 짖는다 */
  | 'woof'
  /** 얼음 기둥의 다섯 음 */
  | 'ice0'
  | 'ice1'
  | 'ice2'
  | 'ice3'
  | 'ice4';

/** 서 있는 곳. sea는 바다와 얼마나 가까운가(0~1) */
export type Ground = 'village' | 'wood' | 'shore' | 'mist' | 'cave' | 'night' | 'snow' | 'under';
export interface Place {
  ground: Ground;
  sea: number;
  /** 뒤에서 덮쳐 오는 눈사태가 얼마나 가까운가(0~1). 끊기지 않고 깔린다 */
  slide?: number;
}
export interface Sky {
  weather: string;
  hour: number;
  season: string;
}

export interface Speaker {
  /** up: 반음 몇 개를 올리는가 */
  cue(name: Cue, up?: number): void;
  /** 자연 소리를 지금 있는 곳에 맞춘다 */
  tune(place: Place, sky: Sky): void;
  /** 자연 소리를 통째로 끊었다 잇는다(M9-87) */
  hush?(on: boolean): void;
  /** 소리 설정이 바뀌었다 */
  refresh(): void;
}

let speaker: Speaker | null = null;
let base: Place = { ground: 'village', sea: 0 };
let over: Place | null = null;
let sky: Sky = { weather: 'weather.clear', hour: 10, season: '' };

let held = false;

const tune = () => {
  const place = over ?? base;
  speaker?.tune(held ? { ...place, slide: 0 } : place, sky);
};

export const cue = (name: Cue, up = 0): void => speaker?.cue(name, up);
export const hushNature = (on: boolean): void => speaker?.hush?.(on);
export const refreshSound = (): void => speaker?.refresh();

export function plugSpeaker(next: Speaker): void {
  speaker = next;
  tune();
}
/** 판을 멈춘 동안에는 뒤쫓아 오는 눈사태도 그친다 */
export function holdSlide(on: boolean): void {
  if (held === on) return;
  held = on;
  tune();
}
/** 마을에서 서 있는 곳 */
export function setPlace(place: Place): void {
  base = place;
  tune();
}
/** 판이나 필드에 있는 동안의 곳. null이면 마을로 돌아온다 */
export function setOverPlace(place: Place | null): void {
  over = place;
  tune();
}
export function setSky(next: Sky): void {
  sky = next;
  tune();
}
