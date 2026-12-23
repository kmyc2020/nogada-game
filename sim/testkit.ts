/** 목표치 판정 테스트의 공용 도구. 판정 테스트는 저마다 작은 시뮬을 돌려 느리므로 파일을 나눠 나란히 돌린다(MT-01) */
import { type GameData } from '../src/data';
import { loadGameData } from '../src/data/load';
import { rawGameData } from '../src/data/raw';
import type { RawGameData } from '../src/data/schema';
import { evaluate, runSim } from './evaluate';
import { profiles, targets } from './schema';

interface EditableRaw {
  items: { id: string; basePrice: number }[];
  tools: { tools: { id: string; price: number }[]; supplies: { item: string }[] };
}

/** 데이터를 고쳐서 다시 검증·로드한다 */
export function tweak(mutate: (raw: EditableRaw) => void): GameData {
  const raw = structuredClone(rawGameData);
  mutate(raw as unknown as EditableRaw);
  return loadGameData(raw as RawGameData);
}

const small = (d: GameData) =>
  runSim(d, {
    seeds: 3,
    days: 10,
    profiles: profiles.filter((p) => p.id !== 'expert'),
    // 무작위형은 불변식 점검용이라 판정 테스트에서는 뺀다(따로 테스트한다)
    bots: ['labor', 'balanced', 'saver', 'trader'],
    hourlyRounds: 20,
  });

/** 작은 시뮬을 돌리는 판정 테스트의 시간 한도(ms) */
export const SIM_TIMEOUT = 60_000;

/**
 * 60일째를 보는 저축형 비교는 뺀다: 균형형이 첫 설비·밭에 돈을 들이는 10일째에는 뜻이 없고,
 * 시드 3개로는 흔들린다. G2 도달일 비율도 뺀다: 첫 레어를 하루 일찍 만난 것만으로 5일 가운데 하루가 움직인다(M8-07a).
 * 둘 다 `npm run sim:quick`과 전체 시뮬이 더 많은 시드로 판정한다(M8-02a).
 */
const shortTargets = targets.filter((t) => t.id !== 'dominance.saver' && t.id !== 'dominance.g2');

export const failedIds = (d: GameData) =>
  evaluate(d, small(d), shortTargets)
    .filter((c) => !c.pass)
    .map((c) => c.target.id);
