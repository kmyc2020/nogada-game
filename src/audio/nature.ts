/** 자연 소리를 고르는 규칙(M9-03): 장소와 날씨와 시각 → 깔리는 소리의 크기와 가끔 들리는 소리 */
import type { Place, Sky } from './cue';

/** 늘 깔리는 소리. 크기는 0~1 */
export type Bed = 'rain' | 'sea' | 'wind' | 'stream' | 'slide';
/** 가끔 들리는 소리. 값은 평균 몇 초에 한 번인가 */
export type Call = 'bird' | 'gull' | 'cricket' | 'owl' | 'drip' | 'thunder' | 'cicada' | 'bubble';

export interface Nature {
  beds: Record<Bed, number>;
  calls: Partial<Record<Call, number>>;
}

const WIND: Record<string, number> = {
  'weather.storm': 0.8,
  'weather.blizzard': 1,
  'weather.wind': 0.7,
  'weather.snow': 0.25,
  'weather.cloudy': 0.2,
};
const RAIN: Record<string, number> = { 'weather.rain': 0.7, 'weather.storm': 1 };
const NIGHT = 18;

export function natureOf(
  { ground, sea, slide = 0 }: Place,
  { weather, hour, season }: Sky,
): Nature {
  const beds: Nature['beds'] = { rain: 0, sea: 0, wind: 0, stream: 0, slide };
  if (ground === 'under') return { beds, calls: { bubble: 2.5 } };
  if (ground === 'cave') return { beds: { ...beds, stream: 0.15 }, calls: { drip: 2 } };

  const rain = RAIN[weather] ?? 0;
  const wind = WIND[weather] ?? 0.08;
  const winter = season === 'season.winter' || ground === 'snow';
  const night = hour >= NIGHT || ground === 'night';
  // 비바람이 치면 새도 벌레도 숨는다
  const quiet = rain > 0 || wind >= 0.7;
  beds.rain = ground === 'snow' ? 0 : rain;
  beds.sea = ground === 'shore' ? Math.max(0.7, sea) : sea * (wind >= 0.7 ? 1 : 0.8);
  beds.wind = ground === 'snow' || ground === 'mist' ? Math.max(0.35, wind) : wind;
  if (ground === 'mist') beds.stream = 0.25;

  const calls: Nature['calls'] = {};
  if (weather === 'weather.storm') calls.thunder = 14;
  if (!quiet) {
    if (night && !winter) calls.cricket = 1.6;
    if (night && ground !== 'village' && ground !== 'shore') calls.owl = 12;
    if (!night && !winter) calls.bird = ground === 'wood' ? 3.5 : 7;
    if (!night && sea > 0.45) calls.gull = 9;
    if (!night && (weather === 'weather.heat' || season === 'season.summer')) calls.cicada = 8;
  }
  return { beds, calls };
}

/** 바다와 얼마나 가까운가: 물가면 1, HEAR만큼 떨어지면 0 */
const HEAR = 420;
export function seaNear(
  areas: readonly { kind: string; x: number; y: number; w: number; h: number }[],
  me: { x: number; y: number },
): number {
  const far = areas
    .filter((a) => a.kind === 'sea')
    .map((a) =>
      Math.hypot(
        Math.max(a.x - me.x, 0, me.x - a.x - a.w),
        Math.max(a.y - me.y, 0, me.y - a.y - a.h),
      ),
    );
  return Math.max(0, 1 - Math.min(HEAR, ...far) / HEAR);
}
