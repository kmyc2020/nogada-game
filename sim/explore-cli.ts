/**
 * 탐험 자동 시험: 산길·장비·실력마다 우두머리까지 가서 이기는 비율과 전리품 값을 본다.
 * 실행: `npm run sim:explore [판 수]`. `SITE=trail.snowpeak`을 앞에 붙이면 그 산길만 본다
 */
import { getGameData } from '../src/data';
import { DUEL_SKILLS } from './duelBot';
import type { Outfit } from './exploreBot';
import { runOuting } from './fieldBot';

const data = getGameData();
const RUNS = Number(process.argv[2] ?? 60);
/** `npm run sim:explore 60 pet.puppy 3`처럼 동료와 단계를 줄 수 있다 */
const [, , , PET, PET_LEVEL] = process.argv;
const food = (n: number, tea = 0) => [
  ...Array.from({ length: tea }, () => 'supply.herbtea'),
  ...Array.from({ length: n - tea }, () => 'supply.riceball'),
];
const kit =
  (tier: number, plus: number, foods: string[], bombs = 0) =>
  (style: string) =>
    ({
      weapon: `tool.weapon.${style}${tier}`,
      weaponPlus: plus,
      armor: `tool.armor.vest${tier}`,
      armorPlus: plus,
      foods,
      bombs,
    }) satisfies Outfit;
const PLANS: Record<string, [string, (style: string) => Outfit][]> = {
  'trail.backhill': [
    ['무기1 갑옷없음 밥2', (s) => ({ weapon: `tool.weapon.${s}1`, foods: food(2) })],
    ['1단 밥4', kit(1, 0, food(4))],
    ['1단+3 밥4', kit(1, 3, food(4))],
    ['2단 밥4', kit(2, 0, food(4))],
    ['2단+3 차4 화약3', kit(2, 3, food(4, 4), 3)],
  ],
  'trail.foggy': [
    ['2단 차2밥2', kit(2, 0, food(4, 2))],
    ['2단+5 차4', kit(2, 5, food(4, 4))],
    ['3단 차2밥2', kit(3, 0, food(4, 2))],
    ['3단+3 차4 화약3', kit(3, 3, food(4, 4), 3)],
    ['4단+3 차4', kit(4, 3, food(4, 4))],
  ],
  'trail.grotto': [
    ['3단+3 차4', kit(3, 3, food(4, 4))],
    ['4단 차4', kit(4, 0, food(4, 4))],
    ['4단+5 차4', kit(4, 5, food(4, 4))],
    ['5단 차4 화약3', kit(5, 0, food(4, 4), 3)],
    ['5단+5 차4 화약3', kit(5, 5, food(4, 4), 3)],
  ],
  'trail.moonshade': [
    ['4단+3 차4', kit(4, 3, food(4, 4))],
    ['5단 차4', kit(5, 0, food(4, 4))],
    ['5단+5 차4 화약3', kit(5, 5, food(4, 4), 3)],
  ],
  'trail.snowpeak': [
    ['4단+3 차4', kit(4, 3, food(4, 4))],
    ['5단 차4', kit(5, 0, food(4, 4))],
    ['5단+5 차4 화약3', kit(5, 5, food(4, 4), 3)],
  ],
};

for (const [siteId, outfits] of Object.entries(PLANS)) {
  if (process.env.SITE && process.env.SITE !== siteId) continue;
  console.log(`\n${data.trailById[siteId]!.name}`);
  for (const [name, make] of outfits)
    for (const style of ['sword', 'spear', 'club']) {
      const cells = Object.entries(DUEL_SKILLS).map(([skillName, skill]) => {
        let won = 0;
        let reached = 0;
        let value = 0;
        let cost = 0;
        let ms = 0;
        for (let i = 0; i < RUNS; i++) {
          const kit = {
            ...make(style),
            ...(PET && { pet: PET, petLevel: Number(PET_LEVEL ?? 1) }),
          };
          {
            // '닿음'은 우두머리 문까지, '준비'는 걸린 시간(분)
            const r = runOuting(data, siteId, kit, skill, `x${i}`);
            if (r.outcome === 'won') won += 1;
            if (r.fought) reached += 1;
            value += r.value;
            cost += r.minutes;
            ms += r.ms;
          }
        }
        const spentLabel = '분';
        const pct = (n: number) => String(Math.round((n / RUNS) * 100)).padStart(3);
        const avg = (n: number) => String(Math.round(n / RUNS)).padStart(3);
        return `${skillName} 승${pct(won)} 닿음${pct(reached)} 값${avg(value)} ${spentLabel}${avg(cost)} ${avg(ms / 1000)}초`;
      });
      console.log(`  ${name} ${style.padEnd(5)}\t${cells.join(' | ')}`);
    }
}
