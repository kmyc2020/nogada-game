/**
 * GameState: JSON으로 직렬화할 수 있는 순수 데이터만 담는다(클래스·Date·함수 금지).
 * 파생값(순자산·해금·능력치)은 저장하지 않고 selector로 계산한다.
 * 구조를 바꾸면 SAVE_VERSION을 올리고 저장 마이그레이션과 fixture 테스트를 추가한다(CLAUDE.md 규칙 8).
 */
import type { TrailRecord } from './explore';
import { NEW_FIELDS, type FieldsState } from './field';
import { NO_HAPPENING, type TodayHappening } from './happenings';
import type { NeighborsState } from './neighbors';
import type { ShelfItem } from './shelf';
import type { GameData, OutfitPart } from '../data';
import { NEW_LORDS, type LordsState } from './lords';
import { NEW_KITCHEN, type KitchenState } from './cooking';
import type { GameEvent } from './events';
import { NEW_FAME, type FameState } from './fame';
import { NEW_FAIR, type FairState } from './fair';
import { NEW_HOME, type HomeState } from './home';
import { NEW_INN, type InnState } from './inn';
import { NEW_WATCH, type WatchState } from './watchNight';
import { NEW_CARDS, type CardsState } from './cards';
import { NEW_TAVERN, type TavernState } from './tavern';
import { NEW_FEUD, type FeudState } from './feud';
import { NEW_GROVE, type GroveState } from './grove';
import { NO_AFFAIR, type AffairState } from './affairs';
import { NO_NOTE, type NoteState } from './notes';
import { NEW_FOLK, type FolkState } from './folk';
import { NEW_TOGETHER, type TogetherState } from './together';
import { NEW_NIGHT, type NightState } from './night';
import type { WaysState } from './ways';
import { NEW_CASES, type CasesState } from './cases';
import { NEW_FEAST, type FeastState } from './feastState';
import { NEW_SAIL, type SailState } from './sailState';
import { NEW_PALACE, type PalaceState } from './palaceState';
import { NEW_SAND, type SandState } from './sandState';
import { NEW_FROST, type FrostState } from './frostState';
import { NEW_FETE, type FeteState } from './fete';
import { NEW_DIARY, type DiaryState } from './diaryState';
import { NEW_COURT, type CourtState } from './court';
import { NEW_TRADE, type TradeDayReport, type TradeState } from './trade';
import { NEW_GUESTS, type GuestState } from './guests';
import { NEW_EXAMS, type ExamState } from './exams';
import { NEW_WANDERERS, type WanderersState } from './wanderers';
import { NEW_LEGENDS, type LegendsState } from './legends';
import { NEW_SELF, type SelfState } from './growth';
import { initMarket } from './market';
import type { PetsState } from './pets';
import { NEW_RING, type RingState } from './ring';
import type { PetsDayReport } from './postWork';
import { NEW_TALK, type TalkState } from './talkState';
import type { WorksDayReport, WorksState } from './works';

export const SAVE_VERSION = 83;

/** 꽂아 둔 것(M9-02): 만들 도구 / 강화할 장비 / 깨울 전설 / 지을 사업 / 사귈 펫 */
export interface Pin {
  kind: 'tool' | 'plus' | 'awake' | 'work' | 'pet';
  id: string;
}

/** 재고 한 묶음: 같은 물건·경과 일수·품질끼리 합친다 */
export interface Lot {
  itemId: string;
  qty: number;
  /** 얻은 뒤 지난 일수(신선도) */
  age: number;
  /** 품질 단계. 0 = 보통 (제작품 품질은 M3) */
  quality: number;
}

/** 지역·품목별 시세 상태 (M1-07) */
export interface MarketCell {
  /** 평균 회귀 무작위 변동 X (시세 = 기준 × exp(X)) */
  x: number;
  /** 최근 판매 압력 Q */
  pressure: number;
  /** 최근 시세 기록(오래된 것부터, 냥) */
  history: number[];
}

/** 하루 정산 결과. 정산 리포트 화면이 보여 준다 */
export interface DayReport {
  /** 끝난 날 */
  day: number;
  /** 그날 번 돈·쓴 돈(냥) */
  earned: number;
  spent: number;
  /** 정산 때 상해서 버린 물건 */
  spoiled: { itemId: string; qty: number }[];
  /** 예금 이자(냥, 만기된 정기예금 이자 포함) — M1-08 */
  interest: number;
  /** 이날 만기된 정기예금(원금·이자는 현금으로) — M2-07 */
  termsMatured: { productId: string; amount: number; interest: number }[];
  /** 이날 기한이 지나 실패한 의뢰 — M2-08 */
  questsFailed: { templateId: string; itemId: string; qty: number }[];
  /** 이날 거두지 않아 시든 작물(작물 → 칸 수) — M3-02 */
  cropsWithered: { cropId: string; plots: number }[];
  /** 이날 밤 대출에 붙은 이자(M3-08) */
  loanInterest: number;
  /** 이날 대출 기한을 넘겨 신용이 내려갔는지(M3-08) */
  loanOverdue: boolean;
  /** 이날 밤 가게 판매·임대료 (M3-06). 가게를 빌리지 않았으면 null */
  shop: ShopDayReport | null;
  /** 이날 밤 일꾼 생산·일당 (M4-04). 일꾼이 없었으면 null */
  workers: WorkerDayReport | null;
  /** 이날 밤 일터의 펫이 한 일 (M8-08f). 둔 펫이 없으면 null */
  pets: PetsDayReport | null;
  /** 이날 밤 설비 유지비·생산과 사업 배당 (M6-01). 아무 일도 없었으면 null */
  works: WorksDayReport | null;
  /** 이날 밤 큰장·밑천·상단에서 들어온 것 (M9-30f). 없었으면 빠진다 */
  trade?: TradeDayReport | undefined;
  /** 간판을 단 주막에서 받은 몫(M9-76g). 없었으면 빠진다 */
  inn?: number | undefined;
  /** 정산 뒤 현금·예금 */
  money: number;
  deposit: number;
  /** 다음 날 정보 */
  next: { day: number; seasonId: string; isMarketDay: boolean };
}

/** 가게 진열 칸 하나 (M3-06): 어떤 물건(품질)을 얼마에 파는지. 물건은 창고 재고에서 나간다 */
export interface ShopSlot {
  itemId: string;
  quality: number;
  /** 개당 값(냥) */
  price: number;
}

/** 가게 판매 보고서 한 줄(진열 칸별) */
export interface ShopSlotReport {
  itemId: string;
  quality: number;
  price: number;
  /** 이 칸을 보러 온 손님 */
  visitors: number;
  sold: number;
  revenue: number;
  /** 비싸서 그냥 간 손님 */
  missedPrice: number;
  /** 물건이 떨어져 못 산 손님 */
  missedStock: number;
}

/** 하루 가게 정산 (M3-06) */
export interface ShopDayReport {
  spotId: string;
  /** 점원이 있어 문을 열었는지 */
  open: boolean;
  customers: number;
  /** 빈 진열 칸을 보고 그냥 간 손님 */
  browsed: number;
  slots: ShopSlotReport[];
  revenue: number;
  rent: number;
  wage: number;
  /** 바가지·적정 값으로 바뀐 평판 */
  reputation: number;
  /** 세를 못 내 가게를 비웠는지 */
  evicted: boolean;
}

/** 일꾼 한 명 (M4-04) */
export interface Worker {
  /** 번호(1부터, 다시 쓰지 않는다) */
  id: number;
  siteId: string;
  /** 일한 날 수(숙련 단계) */
  days: number;
  /** 누구인지(workers.json people의 ID, M9-30f) */
  who: string;
  /** 들은 사연 수 */
  heard: number;
}

/** 일터 하나의 하루 생산 */
export interface WorkerSiteReport {
  siteId: string;
  workers: number;
  made: { itemId: string; qty: number }[];
  /** 공방 일손이 쓴 재료 */
  used: { itemId: string; qty: number }[];
  /** 다 못 만든 까닭: 창고가 참 / 재료 모자람 / 만들 것을 안 정함 */
  stopped: 'storage' | 'input' | 'recipe' | null;
}

export interface WorkerDayReport {
  sites: WorkerSiteReport[];
  wage: number;
  /** 일당을 못 받아 그만둔 사람 수 */
  left: number;
}

/** 대출 (M3-08). 원금과 쌓인 이자를 따로 둔다(갚을 때 이자부터) */
export interface Loan {
  principal: number;
  interest: number;
  /** 처음 빌린 날 */
  startDay: number;
  /** 이날 정산까지 다 갚지 않으면 연체(신용 한 단계 내림, 기한 미룸) */
  dueDay: number;
  /** 이번 대출에서 연체한 적이 있는지(다 갚아도 신용이 오르지 않음) */
  overdue: boolean;
}

/** 정기예금 한 계좌 (M2-07). 이율은 가입할 때의 값을 남긴다(데이터를 바꿔도 이미 든 계좌는 그대로) */
export interface TermDeposit {
  /** 계좌 번호(1부터, 해지·만기 뒤에도 다시 쓰지 않는다) */
  id: number;
  productId: string;
  amount: number;
  /** 하루 이율(단리) */
  dailyRate: number;
  days: number;
  /** 가입한 날. 이날부터 days번째 정산(startDay + days − 1일의 정산)에서 만기 */
  startDay: number;
}

/**
 * 맡은 의뢰 하나 (M2-08). 게시판의 의뢰는 시드와 날짜로 정해지고, 맡을 때 내용(수량·보수·기한)을
 * 그대로 적어 둔다(데이터를 바꿔도 이미 맡은 의뢰는 그대로)
 */
export interface Quest {
  /** 의뢰 번호(1부터, 다시 쓰지 않는다) */
  id: number;
  templateId: string;
  clientId: string;
  itemId: string;
  qty: number;
  /** 납품하면 받는 냥 */
  reward: number;
  acceptedDay: number;
  /** 이날 정산까지 납품하지 않으면 실패 */
  dueDay: number;
  /** 음식 의뢰(M8-07d): 이 등급 이상. 다른 의뢰는 0 */
  minTier: number;
}

/** 직접 한 판 하나의 산출(빠른 작업 기준, M2-09) */
export interface RecentRound {
  /** 물건 ID → 수량 */
  items: Record<string, number>;
  /** 바로 받은 품삯(냥) */
  money: number;
}

/** 밭 한 칸에 심은 작물 (M3-02). 익는 날은 심은 날 + 작물의 자라는 날 수 */
export interface Planting {
  /** 심은 칸 번호(1부터, 다시 쓰지 않는다. 수확량 난수 키) */
  id: number;
  cropId: string;
  sownDay: number;
  /** 자라는 날마다의 돌봄 점수 0~1(심은 날부터 순서대로, 돌보지 않은 날은 0) — M3-03이 채운다 */
  care: number[];
  /** 반짝이는 싹(M8-07a): 잘 돌보면 함께 열리는 귀한 작물 */
  find: string | null;
  /** 받은 씨로 심었으면 씨의 단계(M8-07d) */
  strain: number;
  /** 이끼 거름을 줬는지, 섞어 심은 짝 작물 (M8-07f) */
  moss?: true | undefined;
  mate?: string | undefined;
  /** 꿀벌이 꽃가루를 옮겨 하루 빨리 자라게 했는지(한 번만, M8-08e) */
  pollen?: true | undefined;
}

export interface ActiveJob {
  jobId: string;
  zoneId: string;
  day: number;
  hour: number;
  /** 밤배로 하는 판: 남은 시간이 없어도 되고 시간을 쓰지 않는다 (M8-07e) */
  night?: true | undefined;
  /** 밤낚시: 등불을 켜고 밤 물에서 한다 (M8-07f) */
  dark?: true | undefined;
  /** 숲의 노가다 자리에서 하는 판(M8-08c ③). 얻은 것은 창고가 아니라 배낭에 든다 */
  field?: true | undefined;
}

/** 용이 부른 하늘: id는 날씨(weather.*)나 하늘의 날(sky.*) */
export interface CalledSky {
  day: number;
  id: string;
}

export interface GameState {
  meta: {
    saveVersion: number;
    seed: string;
    /** 새 게임을 만든 실제 시각(ms). 참고용이며 게임 규칙에는 쓰지 않는다 */
    createdAt: number;
    /** 디버그 기능을 쓴 적이 있으면 true (기록·통계 구분용) */
    debugUsed: boolean;
    /** 용 울음이 부른 날씨나 하늘의 날과 그날(M8-06e). 시드가 정한 날씨보다 먼저 본다 */
    called: CalledSky | null;
  };
  clock: {
    /** 1부터 */
    day: number;
    /** 활동 시각(시). dayStartHour ~ dayEndHour */
    hour: number;
    /** 분(0~59). 필드에서만 한 시간보다 잘게 흐른다 (M8-08a) */
    minute: number;
  };
  player: {
    gradeId: string;
    money: number;
    regionId: string;
    reputation: number;
  };
  /** 지금 있는 지역의 창고 */
  inventory: Lot[];
  /** 다른 지역의 창고(지역 ID → 묶음). 지금 있는 지역은 여기 없다 — M4-01 */
  depots: Record<string, Lot[]>;
  /** 떠날 때 본 시세(지역 ID → 날·물건별 값). 다른 지역의 시세는 이것만 안다 — M4-01 */
  visits: Record<string, { day: number; prices: Record<string, number> }>;
  tools: {
    owned: string[];
    /** 슬롯 ID → 도구 ID */
    equipped: Record<string, string>;
  };
  /** 장비 (M5-03): 도구 ID → 강화 단계 / 벼린 품질(0이면 적지 않는다) */
  gear: {
    plus: Record<string, number>;
    quality: Record<string, number>;
    /** 새긴 버릇(M8-01): 도구 ID → 버릇 ID */
    trait: Record<string, string>;
    /** 닳은 만큼(M8-09a): 도구 ID → 1~100. 100이면 망가졌다. 새것이면 적지 않는다 */
    wear: Record<string, number>;
    /** 잘 든 날(M8-09a): 도구 ID → 남은 나들이 수 */
    keen: Record<string, number>;
    /** 박은 보석(M8-09b): 도구 ID → 물건 ID들. 앞의 둘이 짝을 이룬다. 비었으면 적지 않는다 */
    gems: Record<string, string[]>;
    /** 입힌 쇠(M8-09b): 도구 ID → 쇠 ID */
    alloy: Record<string, string>;
    /** 깨어난 전설 장비와 작업 도구(M8-06d)의 도구 ID */
    awake: string[];
    /** 최종 보스에게서 깨어난 장비를 못 얻을 때마다 쌓이는 확률(%). 도구 ID마다, 얻으면 지운다 */
    awakeMiss: Record<string, number>;
    /** 두드린 모양(M9-20a): 도구 ID → [무겁게, 날카롭게, 길게]의 단계 */
    shape: Record<string, [number, number, number]>;
    /** 고른 갈래(M9-20b): 무기 종류 → 갈래 ID */
    path: Record<string, string>;
    /** 갈래마다 쌓인 익힘 */
    skill: Record<string, number>;
    /** 합친 전설(M9-20b): 힘을 받은 도구 ID → 힘을 내준 도구 ID */
    fused: Record<string, string>;
    /** 대장간에서 이긴 넋(M9-105): 넋 ID → 이긴 날 */
    souls: Record<string, number>;
    /** 넋이 든 무기: 도구 ID → 넋 ID */
    soulOf: Record<string, string>;
  };
  /** 일옷(M9-20b): 산 것(`옷 ID/자리`), 입은 것(자리 → 옷 ID), 일하러 들어갈 때 저절로 갈아입기 */
  outfit: {
    guise: 'bandit' | null;
    guises: 'bandit'[];
    owned: string[];
    worn: { [P in OutfitPart]?: string | undefined };
    auto: boolean;
  };
  /** 탐험 (M5-04): 탐험지 ID → 다녀온 기록 */
  explore: Record<string, TrailRecord>;
  /** 마을 밖 필드 (M8-08a) */
  fields: FieldsState;
  /** 동료 (M5-05): 만난 동료의 기록, 데리고 다니는 동료, 마당 단계 */
  pets: PetsState;
  /** 은행: 자유예금, 정기예금, 대출(M3-08, 없으면 null), 신용 단계(bank.json loan.credit.tiers 번호) */
  bank: {
    deposit: number;
    terms: TermDeposit[];
    nextTermId: number;
    loan: Loan | null;
    credit: number;
  };
  /** 의뢰 (M2-08): 맡은 의뢰, 오늘 게시판에서 이미 맡은 의뢰의 키(정산 때 비움), 다음 번호 */
  quests: { active: Quest[]; taken: string[]; nextId: number };
  /** 밭 (M3-02): 심은 칸들, 다음 칸 번호 */
  farm: {
    plantings: Planting[];
    nextId: number;
    /** 작물 ID → 받아 둔 씨의 단계(M8-07d) */
    strains: Record<string, number>;
    /** 접붙이기가 안 된 횟수(M8-07f). 되면 0 */
    graftMisses: number;
  };
  /** 가게 (M3-06): 빌린 자리(없으면 null), 진열 칸(칸 수 = 자리의 칸 수, 빈 칸 null), 점원 */
  shop: { spotId: string | null; slots: (ShopSlot | null)[]; clerk: boolean };
  /** 일꾼 (M4-04): 고용한 순서대로, 다음 번호, 공방 일손에게 시킨 레시피(일터 ID → 레시피 ID) */
  workers: { crew: Worker[]; nextId: number; recipes: Record<string, string> };
  /** 설비와 마을 사업 (M6-01) */
  works: WorksState;
  /** 오늘의 일 (M8-01) */
  happening: TodayHappening;
  /** 이웃 (M8-01): 말을 나눈 이웃 ID → 들어준 부탁 */
  neighbors: NeighborsState;
  /** 집 전시대에 올려 둔 것 (M8-07e) */
  shelf: ShelfItem[];
  /** 요리(M8-02b): 만들어 본 음식, 오늘 먹은 음식 */
  kitchen: KitchenState;
  /** 노가다마다 에픽을 못 만나고 직접 한 판 수(M8-07a) */
  finds: Record<string, number>;
  /** 내 레벨과 스탯(M8-07b) */
  self: SelfState;
  /** 분야 명성(M8-07d) */
  fame: FameState;
  /** 전설의 실마리와 못 만난 판 수(M8-07f) */
  legends: LegendsState;
  /** 큰 장날의 기록과 집 꾸미기(M8-04) */
  fair: FairState;
  inn: InnState;
  wanderers: WanderersState;
  watch: WatchState;
  /** 명장 시험(M9-20d) */
  exams: ExamState;
  /** 그림패(M9-20d) */
  cards: CardsState;
  /** 내 가게의 까다로운 손님(M9-30a) */
  guests: GuestState;
  /** 저녁 주막(M9-30b) */
  tavern: TavernState;
  /** 넉살과 장사 겨루기, 경매(M9-30c·d) */
  feud: FeudState;
  /** 뒤뜰: 과수원·목장·벌치기(M9-30e) */
  grove: GroveState;
  /** 큰장 자리·이웃 밑천·내 상단(M9-30f) */
  trade: TradeState;
  /** 며칠 이어지는 사건(M9-30h) */
  affair: AffairState;
  /** 떠내려온 쪽지(M9-30i) */
  note: NoteState;
  /** 도깨비 야시장(M9-30i) */
  night: NightState;
  /** 마을 사람의 사건(M9-91) */
  folk: FolkState;
  /** 달래와 함께하는 저녁의 일(M9-76) */
  together: TogetherState;
  /** 마을 사람과 나눈 말과 별명(M9-40d) */
  talk: TalkState;
  /** 걸어 다니는 우리 집(M9-40b) */
  home: HomeState;
  /** 명절과 이웃 생일(M9-40c) */
  fete: FeteState;
  /** 그림일기와 큰 날씨(M9-50a) */
  diary: DiaryState;
  /** 수상한 사건(M9-40f) */
  cases: CasesState;
  /** 철에만 열리는 길(M9-50b) */
  ways: WaysState;
  /** 고을 원님과 철마다 하나 고르기(M9-40h) */
  court: CourtState;
  /** 내가 여는 잔치(M9-40g) */
  feast: FeastState;
  /** 내 배로 바다(M9-60a) */
  sail: SailState;
  palace: PalaceState;
  /** 모래 고장(M9-60c) */
  sand: SandState;
  /** 북쪽 얼음 고장(M9-60d) */
  frost: FrostState;
  /** 펫 겨루기(M9-06) */
  ring: RingState;
  /** 물의 주인(M9-20a): 낚시 자리마다 */
  lords: LordsState;
  /** 자원량 (M4-05): 일터 ID → 남은 양. 없으면 가득 */
  resources: Record<string, number>;
  /** 오늘 하루 누계. 정산 때 리포트로 옮기고 0으로 되돌린다 */
  today: {
    earned: number;
    spent: number;
    /** 노가다 ID → 오늘 직접 끝낸 판 (M8-02a, 하루 첫 판 덤) */
    jobs: Record<string, number>;
    /** 분야 ID → 처음이 아닌 자랑으로 오늘 오른 명성 (M8-07d) */
    fame: Record<string, number>;
    /** 오늘 밤배를 탔는지 (M8-07e) */
    nightBoat: boolean;
    /** 오늘 접붙였는지 (M8-07f) */
    graft: boolean;
    /** 오늘 이름을 새겼는지(장인 비법 3단, M8-09b) */
    named: boolean;
  };
  /** 가장 최근 정산 리포트(첫날에는 null) */
  lastReport: DayReport | null;
  /** 지역 ID → 물건 ID → 시세 상태 */
  market: Record<string, Record<string, MarketCell>>;
  jobs: {
    active: ActiveJob | null;
    /** 노가다 ID → 숙련 경험치 (M2-09: 직접 끝낸 판 하나에 1) */
    mastery: Record<string, number>;
    /** `노가다/자리` → 소모품 없이 직접 한 최근 판들(빠른 작업 기준, M2-09) */
    recent: Record<string, RecentRound[]>;
  };
  /** 갖고 싶어 꽂아 둔 것 하나(M9-02) */
  pin: Pin | null;
  /** 일회성 사건·완공 기록 */
  flags: Record<string, true>;
  /** 누적 통계(수입·판 기록·도감) */
  stats: Record<string, number>;
  /** 최근 이벤트(개수 상한 LOG_LIMIT) */
  log: GameEvent[];
}

export const LOG_LIMIT = 100;

export interface NewGameOptions {
  seed: string;
  /** 실제 시각(ms). core는 Date.now()를 쓰지 않으므로 호출하는 쪽이 넘긴다 */
  now: number;
}

/** 아직 아무것도 하지 않은 새 게임인지: 첫 5분(M9-72)을 보여 줄 때다. 도중에 닫았다 열어도 다시 나온다 */
export const isFreshStart = ({ clock, pets, stats }: GameState): boolean =>
  clock.day === 1 &&
  pets.owned.length === 0 &&
  !stats['first.met'] &&
  !Object.keys(stats).some((k) => k.startsWith('rounds.'));

export function createInitialState(data: GameData, { seed, now }: NewGameOptions): GameState {
  const { start, calendar } = data.game;
  const equipped: Record<string, string> = {};
  for (const toolId of start.tools) {
    const tool = data.toolById[toolId];
    if (tool) equipped[tool.slot] = toolId;
  }
  return {
    meta: { saveVersion: SAVE_VERSION, seed, createdAt: now, debugUsed: false, called: null },
    clock: { day: 1, hour: calendar.dayStartHour, minute: 0 },
    player: { gradeId: start.gradeId, money: start.money, regionId: start.regionId, reputation: 0 },
    inventory: [],
    depots: {},
    visits: {},
    tools: { owned: [...start.tools], equipped },
    gear: {
      plus: {},
      quality: {},
      trait: {},
      wear: {},
      keen: {},
      gems: {},
      alloy: {},
      awake: [],
      awakeMiss: {},
      shape: {},
      path: {},
      skill: {},
      fused: {},
      souls: {},
      soulOf: {},
    },
    outfit: { guise: null, guises: [], owned: [], worn: {}, auto: true },
    explore: {},
    fields: structuredClone(NEW_FIELDS),
    pets: {
      owned: [],
      nextNo: 1,
      gifts: {},
      misses: {},
      with: [],
      extra: {},
      yard: 0,
      essence: {},
      posts: {},
      orders: {},
      tip: null,
      gear: [],
      nest: null,
      showed: 0,
      spa: 0,
      favor: { day: 0, done: [], flights: 0, door: null },
      sky: { day: 0, got: [], seen: [] },
    },
    bank: { deposit: 0, terms: [], nextTermId: 1, loan: null, credit: data.bank.loan.credit.start },
    quests: { active: [], taken: [], nextId: 1 },
    farm: { plantings: [], nextId: 1, strains: {}, graftMisses: 0 },
    shop: { spotId: null, slots: [], clerk: false },
    workers: { crew: [], nextId: 1, recipes: {} },
    works: { assets: {}, projects: {} },
    happening: { ...NO_HAPPENING },
    neighbors: {},
    shelf: [],
    kitchen: structuredClone(NEW_KITCHEN),
    finds: {},
    self: structuredClone(NEW_SELF),
    fame: structuredClone(NEW_FAME),
    legends: structuredClone(NEW_LEGENDS),
    fair: structuredClone(NEW_FAIR),
    inn: structuredClone(NEW_INN),
    wanderers: structuredClone(NEW_WANDERERS),
    watch: structuredClone(NEW_WATCH),
    exams: structuredClone(NEW_EXAMS),
    cards: structuredClone(NEW_CARDS),
    guests: structuredClone(NEW_GUESTS),
    tavern: structuredClone(NEW_TAVERN),
    feud: structuredClone(NEW_FEUD),
    grove: structuredClone(NEW_GROVE),
    trade: structuredClone(NEW_TRADE),
    affair: structuredClone(NO_AFFAIR),
    note: structuredClone(NO_NOTE),
    night: structuredClone(NEW_NIGHT),
    folk: structuredClone(NEW_FOLK),
    together: structuredClone(NEW_TOGETHER),
    talk: structuredClone(NEW_TALK),
    fete: structuredClone(NEW_FETE),
    diary: structuredClone(NEW_DIARY),
    cases: structuredClone(NEW_CASES),
    ways: { went: {} },
    court: structuredClone(NEW_COURT),
    feast: structuredClone(NEW_FEAST),
    sail: structuredClone(NEW_SAIL),
    palace: structuredClone(NEW_PALACE),
    sand: structuredClone(NEW_SAND),
    frost: structuredClone(NEW_FROST),
    home: structuredClone(NEW_HOME),
    ring: structuredClone(NEW_RING),
    lords: structuredClone(NEW_LORDS),
    resources: {},
    today: {
      earned: 0,
      spent: 0,
      jobs: {},
      fame: {},
      nightBoat: false,
      graft: false,
      named: false,
    },
    lastReport: null,
    market: initMarket(data, seed),
    jobs: { active: null, mastery: {}, recent: {} },
    pin: null,
    flags: {},
    stats: {},
    log: [],
  };
}
