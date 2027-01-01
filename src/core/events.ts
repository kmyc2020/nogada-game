/**
 * reducer가 내보내는 이벤트: 정산 리포트·알림·로그용 출력.
 * 이벤트는 상태를 바꾸지 않는다. 작업이 늘면 종류를 추가한다.
 */

import type { EveId } from '../data/together';
import type { PetGrade } from './pets';
import type { PetAttr } from './pets';
import type { PetFavor } from '../data/schema';
import type { OutfitPart, Rarity, RoadEventId, SelfStat } from '../data';
import type { FightResult } from './field';
import type { Shape } from './forge';
import type { Unlocks } from './progression';
import type { PetHelp } from './pets';
import type { FirstRoundBonus } from './variety';
import type { LegendNews } from './legends';
import type { DayReport } from './state';

/** 액션이 거부된 이유(코드). 화면 문구는 ui/text.ko.ts에서 고른다 */
export type RejectReason =
  | 'unknown-tool'
  | 'tool-not-owned'
  | 'not-enough-money'
  | 'not-enough-time'
  | 'locked'
  | 'invalid-amount'
  | 'job-in-progress'
  | 'no-active-job'
  | 'unknown-item'
  | 'not-enough-items'
  | 'spoiled'
  | 'deposit-cap'
  | 'not-enough-deposit'
  | 'unknown-job'
  | 'unknown-zone'
  | 'no-tool'
  | 'invalid-result'
  | 'already-owned'
  | 'max-grade'
  | 'requirements-not-met'
  | 'unknown-grade'
  | 'weather-closed'
  | 'storage-full'
  | 'term-limit'
  | 'unknown-term'
  | 'unknown-quest'
  | 'quest-taken'
  | 'quest-limit'
  | 'no-recent'
  | 'unknown-crop'
  | 'out-of-season'
  | 'no-free-plot'
  | 'nothing-to-harvest'
  | 'nothing-to-tend'
  | 'not-worn'
  /** 씨 받기(M8-07d): 잘 돌보지 않은 칸 / 가진 씨보다 나아지지 않음 */
  | 'poor-care'
  | 'no-better-seed'
  | 'no-facility'
  | 'unknown-spot'
  | 'wrong-region'
  | 'boss-first'
  | 'own-in-use'
  | 'lord-waiting'
  | 'own-full'
  | 'shop-rented'
  | 'no-shop'
  | 'unknown-slot'
  | 'bad-price'
  | 'clerk-hired'
  | 'no-clerk'
  | 'loan-cap'
  | 'no-loan'
  | 'no-route'
  | 'cargo-limit'
  | 'depot-full'
  | 'road-blocked'
  | 'unknown-worksite'
  | 'worker-limit'
  | 'unknown-worker'
  | 'max-plus'
  | 'unknown-pet'
  | 'pet-grown'
  | 'pet-locked'
  | 'pet-with'
  | 'pets-full'
  | 'skills-full'
  | 'pet-shy'
  | 'egg-offer'
  | 'egg-meal'
  | 'cry-rest'
  | 'favor-done'
  | 'favor-idle'
  | 'sky-done'
  | 'post-full'
  | 'no-essence'
  | 'cap-max'
  | 'rank-max'
  | 'not-last-level'
  | 'no-legend-meal'
  | 'pet-dislikes'
  | 'pet-down'
  | 'pet-well'
  | 'yard-max'
  | 'unknown-work'
  | 'no-happening'
  | 'already-done'
  | 'no-spot'
  | 'tool-lent'
  | 'same-dish'
  | 'no-favor'
  | 'no-companion'
  | 'unknown-trait'
  | 'already-ate'
  | 'pet-young'
  | 'plain-meal'
  | 'unknown-stat'
  | 'no-points'
  /** 필드(M8-08a): 나가 있는 동안에는 할 수 없음 / 필드에 나가 있지 않음 / 아직 날이 밝음 */
  | 'in-field'
  | 'not-in-field'
  | 'too-early'
  | 'unknown-field'
  | 'door-closed'
  | 'door-sealed'
  | 'nothing-here';

/** 손에 넣은 귀한 것 하나 */
export interface FoundItem {
  itemId: string;
  grade: Rarity;
  /** 공방에서 나온 걸작·보물이면 그 품질 */
  quality?: number;
}

export interface NoteFound {
  type: 'note/found';
  id: string;
  money: number;
  items: { itemId: string; qty: number }[];
  prize: string | null;
}
export type GameEvent =
  | { type: 'action/rejected'; action: string; reason: RejectReason }
  /** 경험치와 레벨 (M8-07b). points = 이번에 얻은 점수 */
  | { type: 'self/gained'; xp: number }
  | { type: 'self/leveled'; level: number; points: number }
  | { type: 'self/spent'; stat: SelfStat; qty: number; points: number }
  | { type: 'self/reset' }
  | { type: 'self/auto'; on: boolean }
  /** 분야 명성(M8-07d). tier = 새 단 */
  | { type: 'fame/gained'; field: string; points: number }
  | { type: 'fame/raised'; field: string; tier: number }
  | { type: 'tool/equipped'; slotId: string; toolId: string; previousToolId: string | null }
  | { type: 'tool/unequipped'; slotId: string; toolId: string }
  | { type: 'tool/bought'; toolId: string; price: number; quality?: number }
  | { type: 'gear/upgraded'; toolId: string; plus: number; price: number }
  | { type: 'gear/repaired'; toolId: string; price: number; byHand?: boolean; keen?: boolean }
  | { type: 'gear/broke'; toolId: string }
  | { type: 'outfit/bought'; setId: string; part: OutfitPart; price: number }
  | { type: 'guise/found' }
  | { type: 'guise/enter' }
  | { type: 'guise/used' }
  | { type: 'outfit/worn'; setId: string | null }
  | { type: 'gear/pathed'; pathId: string }
  /** 갈래가 한 단 자랐다 */
  | { type: 'gear/skilled'; pathId: string; tier: number }
  | { type: 'gear/fused'; toolId: string; guestId: string | null; price: number }
  /** 무기의 넋이 바뀌었다(M9-105). won = 대장간에서 막 이겼다 */
  | { type: 'gear/souled'; toolId: string; soulId: string | null; won: boolean }
  | { type: 'gear/alloyed'; toolId: string; alloyId: string; price: number }
  | { type: 'gear/awakened'; toolId: string; by: 'item' | 'boss' }
  | { type: 'gear/engraved'; toolId: string; traitId: string; price: number }
  | { type: 'gear/forged'; toolId: string; shape: Shape; keep: boolean; price: number }
  /** fresh: 이 짝을 처음 이뤘다 */
  | {
      type: 'gear/gemmed';
      toolId: string;
      itemId: string | null;
      pair: string | null;
      fresh: boolean;
    }
  /** level = 단계가 올랐으면 새 단계 */
  | { type: 'pet/fed'; petId: string; itemId: string; qty: number; level: number | null }
  | { type: 'pet/treated'; petId: string; itemId: string; way: string; rank: number }
  | { type: 'pet/taken'; petId: string | null }
  | { type: 'pet/teamed'; pets: number }
  /** 약을 먹였다(M9-73). up이면 쓰러졌던 펫이 일어났다 */
  | { type: 'pet/healed'; no: number; itemId: string; hp: number; up: boolean }
  /** 강아지가 새 모습이 됐다. first면 처음 이룬 모습 */
  | { type: 'pet/pup-grown'; no: number; to: 'friend' | 'guard' | 'sled'; first: boolean }
  /** 자라는 데 필요한 적을 함께 이겼다 */
  | { type: 'pet/deed'; no: number; foe: string }
  /** 용이 이 펫을 인정했다(M9-80b) */
  | { type: 'pet/nod'; no: number }
  /** 펫이 처음 쓰러졌다. 달래가 넣어 둔 약 한 병이 나온다 */
  | { type: 'pet/first-down'; no: number; itemId: string }
  /** 물약이나 음식으로 자리가 며칠 늘었다(M8-10e) */
  | { type: 'pet/widened'; add: number; days: number }
  /** 따라오던 펫이 자랐다 */
  | { type: 'pet/leveled'; petId: string; level: number }
  /** 최종 보스가 알을 남겼다(M8-06c) */
  | { type: 'pet/egg'; petId: string; itemId: string }
  /** 용이 울어 이튿날의 하늘을 불렀다(M8-06e) */
  | { type: 'pet/cried'; petId: string; sky: string }
  | { type: 'pet/warmed'; petId: string; bowls: number }
  /** 이긴 자리에서 펫이 따라나섰거나 알에서 깨어났다. follows = 데리고 다닌다(아니면 마당으로) */
  | { type: 'pet/joined'; petId: string; no: number; attr: PetAttr; follows: boolean }
  /** money = 판 값, essence = 남긴 정수(등급마다), exp = 물려준 경험치 */
  | {
      type: 'pet/sent';
      kinds: string[];
      money: number;
      essence: Record<string, number>;
      heir: string | null;
      exp: number;
      level: number | null;
    }
  | { type: 'pet/posted'; petId: string; postId: string | null }
  | { type: 'pet/arranged'; pets: number }
  | { type: 'pet/fused'; grade: string }
  | { type: 'pet/raised'; petId: string; cap: number }
  /** 놀아 주었다(M9-04): 익힌 재주와 찾아낸 빛깔이 있으면 그 ID */
  | { type: 'pet/played'; pet: number; hearts: number; skill: string | null; coat: string | null }
  | { type: 'pet/showed'; pet: number; money: number }
  /** 펫이 큰 부탁을 들어줬다(M9-05). n = 한 만큼, field = 흰 범이 알려 준 숲 */
  | {
      type: 'pet/favored';
      petId: string;
      kind: PetFavor['kind'];
      n: number;
      door: string | null;
      field: string | null;
    }
  | { type: 'sky/taken'; isle: string; first: boolean; items: { itemId: string; qty: number }[] }
  | { type: 'pet/born'; pet: number }
  | { type: 'pet/promoted'; petId: string; grade: PetGrade }
  | { type: 'pet/yard-built'; yard: number; price: number }
  | { type: 'supply/bought'; itemId: string; qty: number; price: number }
  | {
      type: 'grade/promoted';
      fromGradeId: string;
      gradeId: string;
      fee: number;
      /** 이번 승급으로 새로 열린 것 */
      unlocks: Unlocks;
    }
  | {
      type: 'travel/arrived';
      from: string;
      to: string;
      hours: number;
      fare: number;
      /** 싣고 온 물건 수 */
      units: number;
    }
  /** 수레 길(M9-84). to = 고개 너머 장이면 null, money = 돈주머니까지 */
  | {
      type: 'cart/finished';
      from: string;
      to: string | null;
      done: boolean;
      money: number;
      sacks: number;
      sold: { itemId: string; qty: number }[];
      lost: { itemId: string; qty: number }[];
      minutes: number;
      /** 지금까지 가장 크게 번 나들이 */
      best: boolean;
    }
  | { type: 'day/settled'; report: DayReport }
  /** 필드(M8-08a). first = 처음 와 본 필드 */
  | { type: 'field/entered'; fieldId: string; from: string; first: boolean }
  | {
      type: 'field/fought';
      foeId: string;
      outcome: FightResult['outcome'];
      items: { itemId: string; qty: number }[];
      scroll: boolean;
      /** 우두머리 문이면 문 ID */
      door?: string;
      firstWin?: boolean;
      /** 그 문의 성난 것을 처음 이겼다(M9-20c) */
      firstFury?: boolean;
      /** 특이한 적이거나 제 적이 지키는 문이면 그 등급. 산길 우두머리는 돌아왔을 때 `trip.won`으로 센다 */
      rank?: 'odd' | 'elite' | 'boss' | 'hunt' | 'final';
    }
  | { type: 'field/picked'; items: { itemId: string; qty: number }[]; rare: boolean }
  /** 쓰러졌다(M9-76d). left = 보따리가 남았다, up = 쑥뜸 덕에 바로 일어났다, fetched = 달래가 업고 왔다, first = 처음 업혔다, healed = 나은 펫 */
  | {
      type: 'field/fell';
      fieldId: string;
      left: boolean;
      up: boolean;
      fetched: boolean;
      first: boolean;
      healed: number;
    }
  | { type: 'field/bundle-found'; items: { itemId: string; qty: number }[] }
  | { type: 'field/met'; petId: string; itemId: string; friend: boolean }
  | {
      type: 'field/road-met';
      event: RoadEventId;
      choice: string;
      items: { itemId: string; qty: number }[];
    }
  /** 끝없는 굴의 한 층을 비움(M8-11a). essence = 보스를 이기고 받은 정수 */
  | {
      type: 'abyss/cleared';
      floor: number;
      best: boolean;
      essence?: { grade: string; qty: number };
      /** 초최종 보스가 준 해 조각과, 처음 이겼는지 */
      prize?: { itemId: string; qty: number };
      first?: boolean;
    }
  | { type: 'abyss/entered'; floor: number }
  /** 이어 달리기에서 하나를 이김(M8-11b). won = 다섯을 다 이김, best = 가장 적게 맞은 기록 */
  | {
      type: 'trial/passed';
      n: number;
      hits: number;
      won: boolean;
      best: boolean;
      first: boolean;
    }
  | { type: 'field/rested'; heal: number }
  | { type: 'field/ate'; itemId: string; heal: number }
  | { type: 'field/lit'; door: string }
  /** 큰 사냥의 흔적을 찾음(M8-06a) */
  | { type: 'hunt/trace'; door: string; field: string; found: number; need: number }
  | { type: 'field/spotted'; secret: string }
  | { type: 'field/way-done'; id: string; prize: string | null }
  | {
      type: 'field/secret-taken';
      secret: string;
      first: boolean;
      items: { itemId: string; qty: number }[];
      /** 여기에 있는 전설을 놓쳤을 때의 소식 */
      legend?: LegendNews;
    }
  | { type: 'field/camped'; fieldId: string }
  | { type: 'farm/sown'; cropId: string; plots: number; cost: number; mate?: string }
  | { type: 'farm/seeded'; cropId: string; strain: number }
  /** 접붙이기: itemId = 에픽 싹이 되었으면 그 물건 (M8-07f) */
  | { type: 'farm/grafted'; cropId: string; itemId: string | null }
  /** 전설 실마리 하나를 알게 됐다(번호 0 소문 … 3 방법) */
  | { type: 'legend/clue'; id: string; clue: number; from: 'neighbor' | 'fame' | 'find' | 'omen' }
  | {
      type: 'farm/harvested';
      items: { itemId: string; qty: number; quality: number }[];
      plots: number;
      /** 동료가 더 거둔 것(items에 들어 있다, M5-05) */
      help?: PetHelp[];
      /** 반짝이는 싹에서 열린 귀한 것(M8-07a, items에 들어 있다)과 돌봄이 모자라 못 연 칸 수 */
      finds?: FoundItem[];
      faded?: number;
      /** 전설의 징조(M8-07f) */
      omen?: LegendNews;
    }
  | { type: 'shop/rented'; spotId: string }
  | { type: 'shop/closed'; spotId: string }
  | { type: 'shop/slot-set'; slot: number; itemId: string; quality: number; price: number }
  | { type: 'shop/slot-cleared'; slot: number }
  | { type: 'shop/clerk'; hired: boolean }
  | { type: 'worker/hired'; siteId: string; workerId: number; fee: number }
  | { type: 'grand/seated'; pairs: string[]; clashes: string[]; guests: number }
  | { type: 'grand/star'; stars: number; gift: number }
  | { type: 'neighbor/backed'; id: string; stage: number }
  | { type: 'house/opened'; regionId: string }
  | { type: 'house/headed'; regionId: string; left: boolean }
  | { type: 'house/sent'; to: string; qty: number }
  | { type: 'worker/heard'; workerId: number; story: number; last: boolean }
  | { type: 'worker/fired'; siteId: string; workerId: number }
  | { type: 'worker/recipe-set'; siteId: string; recipeId: string | null }
  | { type: 'works/bought'; assetId: string; price: number }
  | { type: 'works/rested'; assetId: string; resting: boolean }
  /** started = 이번에 다 모여 공사를 시작했다 */
  | { type: 'project/funded'; projectId: string; amount: number; started: boolean }
  | { type: 'ending/seen' }
  /** 오늘의 일 한 조각을 마쳤다. given = 물물교환으로 낸 것 */
  | {
      type: 'happening/done';
      id: string;
      part: number;
      given: { itemId: string; qty: number }[];
      items: { itemId: string; qty: number }[];
      reputation: number;
    }
  /** 이어지는 사건(M9-30h): 다음 단계로(now면 그날 바로) / 끝났다 */
  | { type: 'affair/moved'; id: string; step: string; now: boolean }
  | {
      type: 'affair/ended';
      id: string;
      end: string;
      money: number;
      items: { itemId: string; qty: number }[];
      reputation: number;
    }
  /** 별명을 얻었다(M9-40d) */
  | { type: 'talk/named'; ids: string[] }
  /** 쪽지(M9-30i): 주웠다 / 팠지만 없다(near면 가깝다) / 찾았다. prize = 이번에 얻은 집 장식 */
  | { type: 'note/taken'; id: string }
  | { type: 'note/dug'; near: boolean }
  | NoteFound
  /** 야시장에서 나왔다(M9-30i). prize = 씨름으로 처음 얻은 집 장식, gift = 다시 이겨 받은 것 */
  | {
      type: 'night/finished';
      deals: { want: { itemId: string; qty: number }; give: { itemId: string; qty: number } }[];
      won: boolean | null;
      prize: string | null;
      gift: { itemId: string; qty: number } | null;
    }
  /** 곶감 서리를 마쳤다(M9-91). got = 창고에 들어간 줄 */
  | { type: 'folk/walled'; got: number }
  /** 좌판 들고 튀기가 끝났다(M9-111). paid = 튕겨 준 엿값 / 장부에 적었다. mine = 지금 걸린 그림이 내 말대로 */
  | { type: 'folk/stalled'; paid: number }
  | { type: 'folk/paged'; mine: boolean }
  /** 달래와 저녁의 일을 마쳤다 / 저녁 국을 먹었다. healed = 나은 펫의 수(M9-76) */
  | { type: 'together/did'; id: EveId }
  | { type: 'together/fed'; healed: number }
  /** 온천 알까기를 이겼다(M9-117). full = 창고가 차서 선물을 못 받았다 */
  | { type: 'flick/prize'; first: boolean; item: string | null; full: boolean }
  /** 언 강의 방을 이겼다. item = 곰이 그날 낚은 물고기 */
  | { type: 'river/prize'; first: boolean; item: string | null; full: boolean; kit?: true }
  /** 썰매로 끝까지 내려갔다. item = 강아지가 파낸 것, best = 가장 덜 부딪힌 판을 새로 씀 */
  | { type: 'sled/prize'; item: string | null; full: boolean; best: boolean; first: boolean }
  /** 막둥이가 돌아왔다. item = 물에서 건져 준 것, fresh = 처음 낚은 것의 수, first = 처음 끝까지 갔다 */
  | { type: 'rod/prize'; item: string | null; full: boolean; fresh: number; first: boolean }
  /** 맞수를 이겼다(M9-82). round = 몇째 판, first = 처음 이긴 판(다 이긴 뒤의 재미 판이면 false) */
  | { type: 'rival/beaten'; id: string; round: number; first: boolean; gifts: string[] }
  /** 명절을 함께 놀았다(M9-40c). prize = 처음이라 받은 집 장식 */
  | { type: 'big/readied'; id: string; reputation: number }
  /** 수상한 사건(M9-40f). first = 처음 푼 것이라 고마움을 받았다 */
  | {
      type: 'case/solved';
      id: string;
      stars: number;
      first: boolean;
      friend: string | null;
      reputation: number;
    }
  | { type: 'fete/enjoyed'; id: string; ate: boolean; prize: string | null }
  /** 판결했다(M9-40h). prize = 이번에 받은 집 장식 */
  | { type: 'court/judged'; id: string; right: boolean; way: number; prize: string | null }
  | { type: 'court/ruled'; id: string; option: string }
  /** 둘 가운데 하나를 골랐다. friend = 그쪽을 바라던 이웃 */
  | { type: 'court/picked'; id: string; to: number; friend: string }
  /** 집에서 잔치를 열었다(M9-40g). first = 처음 다녀간 이웃 */
  | { type: 'feast/held'; guests: string[]; first: string[] }
  /** 섬에 처음 닿았다(M9-60a) */
  | { type: 'sail/found'; isle: string }
  | { type: 'sail/delivered'; isle: string; kept: number; money: number }
  /** 산호 마을이 조금 밝아졌다. prize: 다 밝혀 받은 집 장식 */
  | { type: 'palace/helped'; folk: string; lit: number; prize: string | null }
  /** 이웃의 생일을 축하했다. hearts = 오른 호감 */
  | { type: 'neighbor/greeted'; id: string; gift: string; hearts: number }
  /** 이웃의 부탁을 들었다 / 들어줬다(step = 지금까지 들어준 수, finished = 마지막 부탁) */
  | { type: 'neighbor/heard'; id: string; step: number }
  /** 호감이 올랐다. hearts = 하트가 새로 찼으면 그 수 (M8-07e) */
  | { type: 'neighbor/closer'; id: string; points: number; hearts: number | null }
  /** 하트 이야기를 들었다(번호는 0부터) / 귀한 것을 보여 줬다 */
  | { type: 'neighbor/told'; id: string; heart: number }
  /** 큰 장날 겨루기를 끝냈다. first = 이 상대를 처음 이겨 상을 받았다 */
  | {
      type: 'fair/finished';
      who: string;
      won: boolean;
      first: boolean;
      /** 그 장날의 첫 겨루기라 실마리도 듣는다 */
      opening: boolean;
      field: string;
      fame: number;
      host: string;
    }
  /** 펫 겨루기를 끝냈다. pet = 재주를 배운 펫 */
  /** 물의 주인(M9-20a). came이 아니면 미끼와 하늘 가운데 무엇이 맞았는지 */
  | { type: 'lord/called'; zone: string; came: boolean; bait: boolean; sky: boolean }
  | {
      type: 'lord/finished';
      zone: string;
      won: boolean;
      first: boolean;
      money: number;
      size: number;
      /** 지금까지 가장 큰지 */
      record: boolean;
      gift: { item: string; qty: number } | null;
    }
  | {
      type: 'ring/finished';
      who: string;
      won: boolean;
      first: boolean;
      money: number;
      hearts: number;
      pet: number;
      gift: { item: string; qty: number } | null;
      tip: string | null;
      /** 하트가 차서 익힌 재주 */
      learned: { pet: number; skill: string }[];
    }
  /** 주막 씨름을 끝냈다. first = 이 장사를 처음 꺾었다. tip = 져서 새로 들은 버릇 */
  | {
      type: 'inn/finished';
      who: string;
      won: boolean;
      first: boolean;
      money: number;
      field: string;
      fame: number;
      host: string;
      tip: string | null;
    }
  /** 떠돌이 고수와 칼 맞대기를 끝냈다. first = 처음 꺾고 한 수를 배웠다. tip = 져서 새로 알게 된 버릇 */
  | {
      type: 'wander/finished';
      who: string;
      won: boolean;
      first: boolean;
      money: number;
      field: string;
      fame: number;
      tip: string | null;
    }
  /** 그림패 한 판을 마쳤다(M9-20d). hearts = 그 이웃과 친해진 만큼, tip = 져서 들은 버릇 */
  | {
      type: 'card/finished';
      who: string;
      neighbor: string;
      won: boolean;
      first: boolean;
      hearts: number;
      tip: string | null;
    }
  /** 뒤뜰에서 거뒀다(M9-30e) */
  | { type: 'grove/gathered'; items: { itemId: string; qty: number; quality: number }[] }
  /** 짐승과 정이 들었다. liked = 좋아하는 것을 먹었다, hearts = 지금 하트 */
  | { type: 'grove/closer'; id: number; liked: boolean; hearts: number; up: boolean }
  /** 넉살과 하루 장사를 마쳤다(M9-30c). season = 이번에 그 철을 이겼다 */
  | {
      type: 'feud/finished';
      mine: number;
      his: number;
      won: boolean;
      money: number;
      who: string;
      season: string | null;
      hearts: number;
    }
  /** 경매를 마쳤다(M9-30d). price = 산 값(개), inside = 들어 있던 개수 */
  | {
      type: 'auction/finished';
      lots: { itemId: string; inside: number; price: number | null }[];
      /** 든 것에서 낸 것을 뺀 값(냥) */
      gain: number;
    }
  /** 저녁 주막을 마쳤다(M9-30b). guests = 그날 손님의 차례, regular = 이번에 단골이 되었다 */
  | {
      type: 'tavern/finished';
      guests: { id: string; verdict: 0 | 1 | 2 | null; money: number; regular: boolean }[];
      hits: number;
      money: number;
      field: string;
      fame: number;
      host: string;
      hearts: number;
      /** 들은 비법 재료 */
      rumor: { dish: string; item: string } | null;
    }
  /** 명장 시험을 마쳤다(M9-20d) */
  | { type: 'exam/finished'; id: string; passed: boolean }
  /** 달 없는 밤을 보냈다(M9-20c). first = 이 세기의 밤을 처음 지켰다 */
  | {
      type: 'watch/finished';
      won: boolean;
      first: boolean;
      /** 이번 밤의 세기(0부터) */
      level: number;
      lights: number;
      money: number;
      neighbors: string[];
      hearts: number;
    }
  | { type: 'neighbor/shown'; id: string; itemId: string }
  | { type: 'shelf/changed'; itemId: string; put: boolean }
  /** 요리 (M8-02b): fresh = 처음 만든 음식 */
  | {
      type: 'cook/made';
      itemId: string;
      tier: number;
      score: number;
      /** 나온 그릇 수(명장 시험의 넉넉한 손이면 둘) */
      bowls: number;
      fresh: boolean;
      hints?: { itemId: string; mask: number }[];
    }
  | { type: 'meal/eaten'; itemId: string; tier: number }
  | {
      type: 'neighbor/helped';
      id: string;
      step: number;
      given: { itemId: string; qty: number }[];
      finished: boolean;
    }
  | { type: 'project/delivered'; projectId: string; need: number; qty: number; started: boolean }
  | { type: 'bank/borrowed'; amount: number; owed: number }
  | {
      type: 'bank/repaid';
      amount: number;
      interestPaid: number;
      owed: number;
      /** 다 갚아 신용이 올랐으면 새 단계 */
      creditUp?: number;
    }
  | { type: 'bank/deposited'; amount: number; balance: number }
  | { type: 'bank/withdrew'; amount: number; balance: number }
  | { type: 'bank/term-opened'; termId: number; productId: string; amount: number }
  | { type: 'bank/term-cancelled'; termId: number; amount: number }
  | { type: 'mastery/leveled'; jobId: string; level: number; name: string; quick: boolean }
  | { type: 'quest/accepted'; questId: number; templateId: string; dueDay: number }
  | {
      type: 'quest/delivered';
      questId: number;
      templateId: string;
      reward: number;
      reputation: number;
      /** 덤으로 받은 물건(M5-07) */
      gift?: { item: string; qty: number };
    }
  | { type: 'quest/abandoned'; questId: number; templateId: string; reputation: number }
  | { type: 'job/started'; jobId: string; zoneId: string }
  | {
      type: 'job/completed';
      /** 전설의 징조(M8-07f) */
      omen?: LegendNews;
      jobId: string;
      zoneId: string;
      /** 얻은 물건(계획의 어종 순서) */
      items: { itemId: string; qty: number }[];
      /** 바로 받은 돈(짐 나르기 보수). 없으면 0 */
      money?: number;
      /** 쓴 소모품(화약 등). 없으면 생략 */
      consumed?: { itemId: string; qty: number }[];
      /** 손님에게 판 묶음(좌판 흥정). 없으면 생략 */
      sold?: { itemId: string; age: number; quality: number; qty: number }[];
      /** 얻은 물건의 품질(공방, M3-05). 없으면 생략 */
      quality?: number;
      /** 귀한 손님(M8-07d): 보물 짐을 온전히 날랐거나 놓침, 귀한 것 모으는 이에게 팖 */
      guest?: { money: number; done: boolean };
      /** 까다로운 손님(M9-30a). regular면 이번에 단골이 됨 */
      guests?: { id: string; mood: number | null; hit: boolean; regular: boolean }[];
      /** 밭 돌보기 점수와 돌본 칸 수(M3-03). 없으면 생략 */
      care?: {
        score: number;
        plots: number;
        /** 꿀벌이 하루 앞당긴 칸 수 */
        pollen: number;
        /** 달 토끼가 이튿날 익게 한 칸 수 */
        moon: number;
      };
      hours: number;
      /** 탐험(M5-04): 어떻게 끝났는지. firstWin이면 우두머리를 처음 쫓아냄 */
      trip?: { siteId: string; won: boolean; lost: boolean; rare: boolean; firstWin: boolean };
      /** 동료가 보탠 것(M5-05). items·money에 들어 있다 */
      help?: PetHelp[];
      /** 하루 첫 판 덤(M8-02a). items·money에 들어 있다 */
      first?: FirstRoundBonus;
      /** 손재주로 더 얻은 것(M8-07b). items에 들어 있다 */
      hand?: FirstRoundBonus;
      /** 쓰지 않고 남은 미끼·화약(M8-07b) */
      kept?: { itemId: string; qty: number }[];
      /** 탐험에서 먹이를 준 동료(M5-05). friend면 이번에 친해짐 */
      met?: { petId: string; friend: boolean }[];
      /** 손에 넣은 귀한 것(M8-07a). items에 들어 있다 */
      finds?: FoundItem[];
      /** 빠른 작업으로 받은 판(M2-09) */
      quick?: true;
    }
  | { type: 'job/cancelled'; jobId: string }
  | { type: 'debug/applied'; action: string }
  | { type: 'market/bought'; regionId: string; itemId: string; qty: number; cost: number }
  | {
      type: 'market/sold';
      regionId: string;
      itemId: string;
      age: number;
      quality: number;
      qty: number;
      /** 실제로 받은 돈(수수료 뺀 값) */
      revenue: number;
      fee: number;
    };

const QUIET = new Set<GameEvent['type']>([
  'self/gained',
  'fame/gained',
  'field/picked',
  'field/ate',
  'field/road-met',
  'field/lit',
  'field/spotted',
]);

/** 상태 로그에 남기지 않는 이벤트(거부 등) */
export function isLoggable(event: GameEvent): boolean {
  return event.type !== 'action/rejected' && !QUIET.has(event.type);
}
