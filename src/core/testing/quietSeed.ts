/**
 * 테스트용 도우미: 처음 days일 동안 사건이 없고 날씨가 장사와 일거리를 흔들지 않는 시드
 * (노가다를 닫거나 시세를 바꾸지 않고, 능력치는 낚시와 귀한 것 운만 바꾼다).
 * 공식을 숫자로 검산하는 테스트가 날씨·사건(M2-05)에 흔들리지 않게 한다. 게임 코드에서는 쓰지 않는다.
 */
import { fateOf } from '../calendar';
import type { GameData } from '../../data';
import { eventsOn, weatherOn } from '../world';

export function quietSeed(data: GameData, days: number, prefix = 'quiet'): string {
  for (let i = 0; i < 100000; i++) {
    const seed = `${prefix}-${i}`;
    let ok = true;
    for (let day = 1; day <= days && ok; day++) {
      const w = weatherOn(data, fateOf(seed), day);
      ok =
        eventsOn(data, seed, day).length === 0 &&
        w.effects.every((e) => /^(fishing|luck)\./.test(e.stat)) &&
        !w.closes &&
        !w.prices;
    }
    if (ok) return seed;
  }
  throw new Error('조용한 시드를 찾지 못했습니다');
}
