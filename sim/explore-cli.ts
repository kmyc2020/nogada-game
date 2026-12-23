/**
 * 탐험 자동 시험: 산길·장비·실력마다 우두머리까지 가서 이기는 비율과 전리품 값을 본다.
 * 실행: `npm run sim:explore [판 수]`. `SITE=trail.snowpeak`을 앞에 붙이면 그 산길만 본다.
 * `ELITE=1`이면 돌문마다 준비 세 단계로 잰다(목표는 LOOP §6.4)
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

/** 산길마다 그 무렵의 장비 단과 스탯 점수(권장 레벨의 절반쯤) */
const LEVELS: Record<string, { tier: number; points: number }> = {
  'field.bamboo': { tier: 1, points: 4 },
  'field.flatrock': { tier: 1, points: 4 },
  'field.mudflat': { tier: 2, points: 6 },
  'trail.foggy': { tier: 3, points: 16 },
  'trail.grotto': { tier: 4, points: 24 },
  'trail.moonshade': { tier: 5, points: 24 },
  'trail.snowpeak': { tier: 5, points: 24 },
};

if (process.env.ELITE) {
  for (const field of data.fields.fields)
    for (const door of field.doors) {
      if (!door.id.includes(process.env.ELITE.replace('1', ''))) continue;
      const { tier, points } = LEVELS[field.id] ?? LEVELS[field.site]!;
      const third = Math.floor(points / 3);
      const base = {
        points: { might: third, body: third, nimble: third },
        ...(PET && { pet: PET, petLevel: Number(PET_LEVEL ?? 1) }),
      };
      const preps: [string, (style: string) => Outfit][] = [
        ['없이', (s) => ({ ...base, ...kit(tier, 0, [])(s) })],
        ['반쯤', (s) => ({ ...base, ...kit(tier, 2, food(3))(s) })],
        ['다', (s) => ({ ...base, ...kit(tier, 4, food(4, 4), 3)(s) })],
      ];
      const line = preps.map(([name, make]) => {
        const by = Object.entries(DUEL_SKILLS).map(([skillName, skill]) => {
          let won = 0;
          let ms = 0;
          let n = 0;
          for (const style of ['sword', 'spear', 'club'])
            for (let i = 0; i < RUNS; i++) {
              const o = { door: door.id, straight: true };
              const r = runOuting(data, field.site, make(style), skill, `e${i}`, o);
              if (!r.fought) continue;
              n += 1;
              won += r.outcome === 'won' ? 1 : 0;
              ms += r.duelMs;
            }
          return `${skillName}${String(Math.round((won / n) * 100)).padStart(4)}%${String(Math.round(ms / n / 1000)).padStart(3)}초`;
        });
        return `${name} ${by.join(' ')}`;
      });
      console.log(`${door.id.padEnd(20)} ${line.join(' | ')}`);
    }
  process.exit(0);
}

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
