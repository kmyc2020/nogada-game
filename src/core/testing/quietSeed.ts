/**
 * 테스트용 도우미: 처음 days일 동안 사건이 없고 날씨가 노가다를 닫거나 능력치를 바꾸지 않는 시드.
 * 공식을 숫자로 검산하는 테스트가 날씨·사건(M2-05)에 흔들리지 않게 한다. 게임 코드에서는 쓰지 않는다.
 */
import type { GameData } from '../../data';
import { eventsOn, weatherOn } from '../world';

export function quietSeed(data: GameData, days: number, prefix = 'quiet'): string {
  for (let i = 0; i < 100000; i++) {
    const seed = `${prefix}-${i}`;
    let ok = true;
    for (let day = 1; day <= days && ok; day++) {
      const w = weatherOn(data, seed, day);
      ok = eventsOn(data, seed, day).length === 0 && w.effects.length === 0 && !w.closes?.length;
    }
    if (ok) return seed;
  }
  throw new Error('조용한 시드를 찾지 못했습니다');
}
