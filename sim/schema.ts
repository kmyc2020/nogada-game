/** 시뮬레이션 설정 파일(프로필·목표치) 스키마 */
import { z } from 'zod';
import profilesJson from './profiles.json';
import targetsJson from './targets.json';

const ratio = z.number().min(0).max(1);

export const profileSchema = z.object({
  id: z.string(),
  name: z.string(),
  fishing: z.object({
    distance: ratio,
    distanceJitter: ratio,
    landRate: ratio,
    landPenaltyPerPower: ratio,
  }),
  mining: z.object({ randomPickRate: ratio, crackCaution: ratio }),
  /** 짐 나르기 받치기 봇 숙련(sim/carryBot.ts) */
  carry: z.object({
    reactionMs: z.number().nonnegative(),
    maxSpeed: z.number().positive(),
    lookahead: z.number().nonnegative(),
    overshoot: z.number().nonnegative(),
    aimNoise: z.number().nonnegative(),
  }),
  /** 좌판 흥정 봇(sim/haggleBot.ts) */
  haggle: z.object({
    ask: z.number().positive(),
    askJitter: ratio,
    step: ratio,
    take: z.number().positive(),
    avoidGouge: z.boolean(),
  }),
  /** 밭 돌보기 봇(sim/farmcareBot.ts): 한 수 앞을 내다보지 않고 아무 칸이나 누르는 확률 */
  farmcare: z.object({ mistake: ratio }),
  /** 공방 작업 봇(sim/workshopBot.ts): 차례마다 아무 손질이나 고르는 확률 */
  workshop: z.object({ mistake: ratio }),
  /** 물질 봇(sim/diveBot.ts): 남겨 두는 숨과 아무 데나 가는 확률 */
  dive: z.object({ spare: z.number().int().nonnegative(), mistake: ratio }),
  /** 노가다 ID → 한 판의 실제 플레이 시간(초) */
  secondsPerRound: z.record(z.string(), z.number().positive()),
  /** 하루마다 판 밖에서 쓰는 실제 시간(팔기·정산 등, 초) */
  dayOverheadSec: z.number().nonnegative(),
});

export type Profile = z.infer<typeof profileSchema>;

export const BOT_IDS = [
  'labor',
  'balanced',
  'saver',
  'trader',
  'leverage',
  'explorer',
  'random',
] as const;
export type BotId = (typeof BOT_IDS)[number];

export const METRICS = [
  'g2Day.median',
  'g2Day.p90',
  'g2Day.reachRate',
  'gradeDay.median',
  'gradeDay.reachRate',
  'day1Earned.median',
  'firstFind.median',
  'gradedShare.median',
  'level.median',
  'endingLevel.median',
  'interestShare.max',
  'interestShare.p90max',
  'recoveryDays.median',
  'recoveryDays.p90',
  'jobHourlyRatio',
  'rodPayback.min',
  'rodPayback.max',
  'invariantViolations',
  'netWorthVsBalanced.median',
  'g2DayVsBalanced.min',
  'shopOptimumInterior',
  'tradeShare.median',
  'incomeGrowth.median',
  'hirePayback.min',
  'hirePayback.max',
  'adventureShare.median',
  'lootVsJob.median',
  'bossTries.median',
  'endingDay.median',
  'lateGradeDay.median',
  'endingHours.median',
  'endingVsBalanced.min',
  'capitalShare.median',
] as const;
export type Metric = (typeof METRICS)[number];

export const targetSchema = z.object({
  id: z.string(),
  label: z.string(),
  metric: z.enum(METRICS),
  bot: z.enum(BOT_IDS).optional(),
  profile: z.string().optional(),
  grade: z.string().optional(),
  rarity: z.enum(['rare', 'epic', 'legend']).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  /** 이만큼 긴 시뮬에서만 판정한다(빠른 모드 16일로는 G3를 잴 수 없음) */
  minDays: z.number().int().positive().optional(),
  /** 순자산을 견줄 날(없으면 마지막 날). 시뮬이 더 짧으면 마지막 날 */
  atDay: z.number().int().positive().optional(),
});

export type Target = z.infer<typeof targetSchema>;

export const profiles: Profile[] = z
  .object({ profiles: z.array(profileSchema).min(1) })
  .parse(profilesJson).profiles;

export const targets: Target[] = z
  .object({ targets: z.array(targetSchema) })
  .parse(targetsJson).targets;
