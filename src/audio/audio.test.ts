import { describe, expect, it } from 'vitest';
import { duelCue } from '../minigames/duel/sound';
import { cueOf } from './events';
import { natureOf, seaNear } from './nature';

const sky = (weather: string, hour = 10, season = 'season.spring') => ({ weather, hour, season });
const village = { ground: 'village' as const, sea: 0 };

describe('자연 소리(M9-03)', () => {
  it('비가 오면 빗소리가 깔리고 새는 숨는다', () => {
    const wet = natureOf(village, sky('weather.rain'));
    expect(wet.beds.rain).toBeGreaterThan(0);
    expect(wet.calls.bird).toBeUndefined();
    expect(natureOf(village, sky('weather.clear')).calls.bird).toBeGreaterThan(0);
  });
  it('밤에는 풀벌레가 울고, 겨울밤에는 조용하다', () => {
    expect(natureOf(village, sky('weather.clear', 20)).calls.cricket).toBeGreaterThan(0);
    const winter = natureOf(village, sky('weather.clear', 20, 'season.winter'));
    expect(winter.calls.cricket).toBeUndefined();
  });
  it('굴과 물속에는 바깥 날씨가 들리지 않는다', () => {
    for (const ground of ['cave', 'under'] as const) {
      const { beds, calls } = natureOf({ ground, sea: 0 }, sky('weather.storm'));
      expect(beds.rain + beds.wind).toBe(0);
      expect(calls.thunder).toBeUndefined();
    }
  });
  it('눈사태는 깔리는 소리로만 들리고, 그 판을 나가면 그친다', () => {
    const at = (slide?: number) =>
      natureOf({ ground: 'snow', sea: 0, ...(slide ? { slide } : {}) }, sky('weather.clear')).beds;
    expect(at(1).slide).toBeGreaterThan(at(0.3).slide);
    expect(at().slide).toBe(0);
  });
  it('물가에 다가갈수록 파도가 커진다', () => {
    const areas = [{ kind: 'sea', x: 0, y: 900, w: 960, h: 260 }];
    const at = (y: number) => seaNear(areas, { x: 300, y });
    expect(at(900)).toBe(1);
    expect(at(700)).toBeGreaterThan(at(600));
    expect(at(200)).toBe(0);
    expect(seaNear([], { x: 0, y: 0 })).toBe(0);
  });
});

describe('일어난 일 → 소리(M9-03)', () => {
  it('여럿이 한꺼번에 일어나면 가장 큰 일 하나만 들린다', () => {
    expect(cueOf([{ type: 'market/sold' }, { type: 'mastery/leveled' }])).toBe('great');
    expect(cueOf([{ type: 'market/sold' }])).toBe('coin');
    expect(cueOf([])).toBeNull();
  });
  it('활을 들면 휘두르는 소리 대신 시위 소리가 난다', () => {
    const swing = { type: 'swing', heavy: true } as never;
    expect(duelCue(swing, true)).toBe('bow');
    expect(duelCue(swing, false)).toBe('swing');
  });
});
