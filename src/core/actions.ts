/**
 * 게임 상태를 바꾸는 유일한 수단. UI·시뮬레이터가 dispatch한다.
 * 작업이 늘면 종류를 추가하고 reducer.ts의 처리기 표에 등록한다.
 */
import type { SpaFoe } from '../data/flick';
import type { IceSite, RiverRoom } from '../data/river';
import type { CatchId, RodPart } from '../data/rod';
import type { HatKind } from '../data/sled';
import type { CartReport } from './cart';
import type { FeastPlan } from './feast';
import type { FrostNews } from './frostState';
import type { Cheat } from './cheats';
import type { Serving } from './tavern';
import type { PetGearSlot } from '../data/schema';
import type { OutfitPart, SelfStat } from '../data';
import type { CookResult, Ingredient, Swap } from './cooking';
import type { FightResult } from './field';
import type { Strike } from './forge';
import type { JobResult } from './jobs';
import type { NightDeal } from './night';
import type { CargoLot } from './region';
import type { Pin } from './state';
import type { BigLoad } from './wild';

export type Action =
  | { type: 'tool/equip'; toolId: string }
  /** 벗어 둘 수 있는 칸(방패·옷)을 비운다(M9-20b) */
  | { type: 'tool/unequip'; slotId: string }
  /** 갖고 싶은 것 하나 꽂기. null이면 뺀다(M9-02) */
  | { type: 'pin/set'; pin: Pin | null }
  /** 스탯 찍기·모두 되돌리기·알아서 찍기 (M8-07b) */
  | { type: 'self/spend'; stat: SelfStat; qty: number }
  | { type: 'self/reset' }
  | { type: 'self/auto'; on: boolean }
  /** 도구를 산다. equip이면 사자마자 장착한다(판 도중에는 거부) */
  | { type: 'tool/buy'; toolId: string; equip?: boolean }
  /** 장비를 한 단계 강화한다(대장장이가 있는 지역에서, 늘 성공) — M5-03 */
  | { type: 'gear/upgrade'; toolId: string }
  /** 대장간에서 고치기(M8-09a). 직접 고치기는 공방 판(job/start의 mend.<도구>)이다 */
  | { type: 'gear/repair'; toolId: string }
  /** 무기에 버릇을 새긴다(다시 새기면 바뀐다, M8-01) */
  | { type: 'gear/engrave'; toolId: string; traitId: string }
  /** 일옷 한 가지를 사서 바로 입는다(M9-20b) */
  | { type: 'outfit/buy'; setId: string; part: OutfitPart }
  /** 도적 옷으로 꾸민다(M9-109). null이면 벗는다 */
  | { type: 'outfit/guise'; guise: 'bandit' | null }
  /** 가진 것을 한 번에 갈아입는다. null이면 모두 벗는다 */
  | { type: 'outfit/wear'; setId: string | null }
  | { type: 'outfit/auto'; on: boolean }
  /** 무기 종류마다 갈래를 고른다. 언제든 바꾼다(M9-20b) */
  | { type: 'gear/path'; pathId: string }
  /** 전설 둘의 힘을 합친다. guestId가 null이면 도로 나눈다(M9-20b) */
  | { type: 'gear/fuse'; toolId: string; guestId: string | null }
  /** 대장간에서 넋을 이겨 이 무기에 밀어 넣었다(M9-105) */
  | { type: 'gear/soul-won'; toolId: string; soulId: string }
  /** 이긴 넋을 이 무기로 옮긴다. null이면 뺀다. 공짜다 */
  | { type: 'gear/soul'; toolId: string; soulId: string | null }
  /**
   * 달구고 두드리기(M9-20a): 친 차례대로 모양을 다시 계산한다. 값은 늘 내고,
   * keep이 아니면 있던 모양을 그대로 둔다
   */
  | { type: 'gear/forge'; toolId: string; strikes: Strike[]; keep: boolean }
  /** 보석을 at번째 자리에 박거나(있던 것은 돌아온다) null이면 뺀다(M8-09b) */
  | { type: 'gear/alloy'; toolId: string; alloyId: string }
  /** 전설 장비 깨우기(M8-06d): 초전설 재료 하나를 쓴다 */
  | { type: 'gear/awaken'; toolId: string; itemId: string }
  | { type: 'gear/gem'; toolId: string; at: number; itemId: string | null }
  /** 동료 (M5-05, 시간을 쓰지 않음): 먹이 주기 / 데리고 다니기(null = 마당에서 쉬게) / 마당 넓히기 */
  | { type: 'pet/feed'; pet: number; itemId: string; qty: number }
  /** 별식 먹이기(M8-02c): 귀한 음식을 주면 자라는 방향이 정해진다 */
  | { type: 'pet/treat'; pet: number; itemId: string; age: number; quality: number }
  /** 함께하며 맨 앞에 세운다. 자리가 차 있으면 맨 뒤가 쉰다. null이면 모두 쉰다 */
  | { type: 'pet/take'; pet: number | null }
  /** 하나만 마당으로 보낸다 */
  | { type: 'pet/leave'; pet: number }
  /** 빈자리에 뒤에서 함께한다 / 남은 자리를 알아서 채운다 / 자리를 늘리는 물약을 마신다 (M8-10e) */
  | { type: 'pet/join'; pet: number }
  | { type: 'pet/team' }
  | { type: 'pet/tonic' }
  /** 다친 펫에게 고약을, 쓰러진 펫에게 부활약을(M9-73) */
  | { type: 'pet/heal'; pet: number }
  /** 강아지가 자라거나, 이룬 두 갈래를 오간다(M9-75) */
  | { type: 'pet/pup'; pet: number; to: 'friend' | 'guard' | 'sled' }
  | { type: 'pet/lock'; pet: number; on: boolean }
  /**
   * 펫 보내기(M8-08f): 정수로 남기거나(essence) 펫 장수에게 판다(sell).
   * heir = 보내는 펫들이 쌓은 경험치를 물려받을 펫
   */
  | { type: 'pet/send'; pets: number[]; to: 'essence' | 'sell'; heir: number | null }
  /** 같은 정수 셋을 윗등급 하나로 */
  | { type: 'pet/fuse'; grade: string }
  /** 정수로 레벨 상한을 올린다 */
  | { type: 'pet/raise'; pet: number }
  /** 끝 레벨의 펫을 윗등급으로 올린다. itemId = 바칠 그 등급 재료 (M8-10b) */
  | { type: 'pet/promote'; pet: number; itemId: string }
  /** 알에게 음식 한 그릇(M8-06c). 세 그릇이면 깨어난다 */
  | { type: 'pet/hatch'; egg: string; itemId: string; age: number; quality: number }
  /** 용 울음: 날씨나 하늘의 날을 이튿날로 부른다 */
  | { type: 'pet/cry'; sky: string }
  | { type: 'pet/build' }
  /** 펫과 놀기와 재주(M9-04): 놀아 주었다(시간을 쓴다) / 배울 재주를 고른다 / 끼우거나 뺀다 / 장날에 뽐낸다 */
  | { type: 'pet/play'; pet: number; hearts: number }
  | { type: 'pet/goal'; pet: number; skill: string }
  | { type: 'pet/skill'; pet: number; skill: string; on: boolean }
  | { type: 'pet/show'; pet: number }
  /** 하루 한 번 큰 부탁(M9-05). door = 불새가 다시 불러낼 문 */
  | { type: 'pet/favor'; pet: number; door: string | null }
  /** 하늘 날기(M9-05 ③): 떠나고, 섬에 내려 보물을 꺼낸다 */
  | { type: 'sky/fly'; pet: number }
  | { type: 'sky/take'; isle: string }
  /** 펫 장비. at = 장비의 자리(null이면 새로 만든다) */
  | { type: 'pet/gear-make'; slot: PetGearSlot; at: number | null }
  | { type: 'pet/gear-wear'; at: number; pet: number | null }
  | { type: 'pet/gear-gem'; at: number; itemId: string | null }
  /** 이름과 빛깔(null이면 처음으로), 둥지 */
  | { type: 'pet/name'; pet: number; name: string | null }
  | { type: 'pet/coat'; pet: number; coat: string | null }
  | {
      type: 'pet/nest';
      pets: [number, number];
      kind: string;
      coat: string | null;
      skill: string | null;
    }
  | { type: 'pet/meet-young' }
  /** 첫 5분이 끝났다(M9-72): 이름 지은 강아지가 따라오고, 달래의 첫 부탁을 받았다 */
  | { type: 'first/meet'; name: string | null }
  /** 온천의 얼음 알까기(M9-117) */
  | { type: 'flick/start' }
  | { type: 'flick/won'; id: SpaFoe }
  /** 언 강의 얼음 위의 싸움(M9-61). 설명은 방마다 처음 한 번 */
  | { type: 'river/start'; room: RiverRoom; site?: IceSite }
  | { type: 'river/gulped'; room: RiverRoom }
  | { type: 'river/won'; room: RiverRoom; site?: IceSite }
  /** 눈 고개 썰매(M9-63). 끝까지 내려간 것만 적는다 */
  | { type: 'sled/start' }
  | { type: 'sled/landed'; bumps: number; hats: HatKind[] }
  /** 막둥이의 하루(M9-113)에서 돌아왔다. at = 닿은 장면, ended = 그만두지 않고 마쳤다 */
  | { type: 'rod/back'; at: RodPart; ended: boolean; bag: CatchId[] }
  /** 온천에서 이웃의 이야기를 끝까지 들었다. 상은 없다 */
  | { type: 'spa/heard' }
  /** 북쪽 얼음 고장에서 막 한 일(M9-60d). 돈도 시간도 들지 않는다 */
  | { type: 'frost/did'; news: FrostNews }
  /** 전시관을 둘러봤다. 새로 찬 만큼 평판이 오른다 (M9-40e) */
  | { type: 'museum/visit' }
  /** 일터에 둔다. post가 null이면 마당으로 부른다 (M8-08f) */
  | { type: 'pet/post'; pet: number; post: string | null }
  /** 일터를 분야와 힘에 맞춰 한 번에 채운다 */
  | { type: 'pet/arrange' }
  /** 일터에서 할 것(레시피·음식·물건)을 정한다 */
  | { type: 'pet/order'; post: string; order: string | null }
  /** 마을에서 소모품(화약 등)을 qty개 산다. 판 도중에는 거부(판 계획이 가진 수를 본다) */
  | { type: 'supply/buy'; itemId: string; qty: number }
  /** 다음 등급 심사를 받는다: 조건 확인 → 심사비 → 등급 오름 */
  | { type: 'grade/promote' }
  /** 다른 지역으로 떠난다(M4-01): 지금 창고에서 고른 짐을 싣고, 시간과 운임을 쓴다 */
  | { type: 'travel/go'; to: string; cargo?: CargoLot[] }
  /** 수레 길을 마쳤다(M9-84). 판이 끝난 뒤 한 번. 떠나기 전 상태에서 다시 셈한다 */
  | ({ type: 'cart/finish' } & CartReport)
  /**
   * 필드 (M8-08a). enter = 마을 문을 나선다(먹을 것·화약을 챙겨서), go = 이어진 필드나 마을로 걷는다,
   * fight·door = 적·우두머리와 싸운 결과, pick = 줍기, meet = 만난 동물에게 먹이, rest = 모닥불에서 쉬기,
   * eat = 걸으며 먹기, light = 문 앞에 가 보기, scroll = 귀환 주문서, camp = 야영(다음 날 그 자리),
   * walk = 저문 뒤 걸어서 돌아가기(다음 날 늦게 시작)
   */
  /** cargo = 지고 가는 장삿짐(M8-08b ②) */
  | { type: 'field/enter'; to: string; foods: string[]; bombs: number; cargo?: CargoLot[] }
  | { type: 'field/go'; to: string; big?: BigLoad }
  /** 숲의 주인(M9-98)과 있었던 일: 처음 봤다 / 이만큼 다쳤다(0~1) / 받혔다 / 이 단계로 마주쳤다 */
  | { type: 'field/lord'; hurt?: number; gored?: true; rank?: number }
  /** big = 산삼을 지고 있었다. 지면 보따리에 함께 남는다 */
  | { type: 'field/fight'; foe: number; result: FightResult; big?: BigLoad }
  | { type: 'field/door'; door: string; result: FightResult; big?: BigLoad }
  | { type: 'field/pick'; node: number }
  /** 쓰러진 자리에 두고 온 보따리를 되찾는다(M9-76d) */
  | { type: 'field/bundle'; no: number }
  | { type: 'field/meet'; itemId: string }
  /** 길에서 만난 일에서 하나를 고른다. 너구리와 싸웠으면 그 결과도 */
  | { type: 'field/road'; choice: string; result?: FightResult; big?: BigLoad }
  | { type: 'field/rest' }
  | { type: 'field/eat' }
  | { type: 'field/light'; door: string }
  /** 숨은 곳을 처음 봤다 / 열어서 안의 것을 꺼낸다 */
  | { type: 'field/spot'; secret: string }
  | { type: 'field/secret'; secret: string }
  /** 철에만 열리는 길을 끝까지 다녀왔다(M9-50b) */
  | { type: 'field/way'; id: string }
  /** 이 필드의 노가다 자리에서 한 판 시작. 끝은 job/complete */
  | { type: 'field/work' }
  /** 이정표 돌: 가 본 문 앞으로 바로 간다 */
  | { type: 'field/warp'; door: string; foods: string[]; bombs: number }
  | { type: 'field/scroll'; big?: BigLoad }
  /** 끝없는 굴(M8-11a): 고른 층으로 들어가기 / 시작할 때 힘 고르기 / 힘을 하나 골라 다음 층으로 / 올라가기 */
  | { type: 'abyss/enter'; floor: number }
  | { type: 'abyss/pick'; boon: string }
  | { type: 'abyss/down'; boon: string | null }
  | { type: 'abyss/up' }
  /** 다섯 문 이어 달리기를 시작한다(M8-11b) */
  | { type: 'abyss/trial' }
  /** 무지개 옷을 입거나 벗는다 */
  | { type: 'self/robe'; on: boolean }
  /** 거울 속 그림자와 싸우고 왔다(M9-89). left = 그림자에게 남은 체력을 백으로 */
  | { type: 'self/shadow'; won: boolean; left: number }
  /** 진화한 모습을 감추거나 드러낸다 */
  | { type: 'self/plain'; on: boolean }
  | { type: 'field/camp' }
  | { type: 'field/walk'; big?: BigLoad }
  /** 하루를 끝내고 정산한다. 남은 시간과 상관없이 언제든 할 수 있다 */
  | { type: 'day/sleep' }
  /** 현재 지역 장터에 재고 한 묶음(물건·경과 일수·품질)에서 qty개를 판다 */
  | { type: 'market/sell'; itemId: string; age: number; quality?: number; qty: number }
  /** 현재 지역 장터에서 qty개를 사들인다(G2, 스프레드). 산 것은 오늘 들어온 신선한 묶음 */
  | { type: 'market/buy'; itemId: string; qty: number }
  /** 자유예금 넣기·빼기(냥, 정수). 현금 이동이므로 하루 수입·지출에 넣지 않는다 */
  | { type: 'bank/deposit'; amount: number }
  | { type: 'bank/withdraw'; amount: number }
  /** 정기예금 가입(현금에서, G2). 이율은 가입할 때의 값으로 고정 */
  | { type: 'bank/term-open'; productId: string; amount: number }
  /** 대출 (M3-08, G3): 빌리기(한도 안, 현금으로) / 갚기(현금에서, 이자부터) */
  | { type: 'bank/borrow'; amount: number }
  | { type: 'bank/repay'; amount: number }
  /** 정기예금 중도 해지: 원금만 현금으로 */
  | { type: 'bank/term-cancel'; termId: number }
  /** 의뢰 (M2-08): 오늘 게시판의 의뢰(키)를 맡기 / 납품 / 포기 */
  | { type: 'quest/accept'; key: string }
  | { type: 'quest/deliver'; questId: number }
  | { type: 'quest/abandon'; questId: number }
  /** 밭 (M3-02): 빈 칸 plots개에 작물을 심는다(씨앗값 + 밭세를 한꺼번에) / 익은 것을 모두 거둔다 */
  /** mate = 번갈아 심을 짝 작물, moss = 칸마다 이끼 거름 하나 (M8-07f) */
  | { type: 'farm/sow'; cropId: string; plots: number; mate?: string; moss?: boolean }
  | { type: 'farm/harvest' }
  /** 씨 받기(M8-07d): 익은 한 칸을 거두지 않고 더 좋은 씨로 받는다 */
  | { type: 'farm/seed'; plantingId: number }
  /** 접붙이기(M8-07f): scion 칸을 잘라 stock 칸에 붙인다. 하루에 한 번 */
  | { type: 'farm/graft'; stock: number; scion: number }
  /** 가게 (M3-06, 시간을 쓰지 않음): 자리 빌리기 / 비우기 / 진열 칸 정하기·비우기 / 점원 고용·내보내기 */
  | { type: 'shop/rent'; spotId: string }
  | { type: 'shop/close' }
  | { type: 'shop/set-slot'; slot: number; itemId: string; quality: number; price: number }
  | { type: 'shop/clear-slot'; slot: number }
  | { type: 'shop/hire' }
  | { type: 'shop/fire' }
  /** 일꾼 (M4-04, 시간을 쓰지 않음): 그 지역에 가서 고용 / 내보내기 / 공방 일손에게 시킬 레시피(null = 쉬기) */
  | { type: 'worker/hire'; siteId: string; who?: string }
  /** 일꾼의 사연을 듣는다(M9-30f) */
  | { type: 'worker/listen'; workerId: number }
  | { type: 'worker/fire'; workerId: number }
  | { type: 'worker/recipe'; siteId: string; recipeId: string | null }
  /** 설비 (M6-01, 시간을 쓰지 않음): 사기 / 쉬게 하기·다시 돌리기 */
  | { type: 'works/buy'; assetId: string }
  | { type: 'works/rest'; assetId: string; resting: boolean }
  /** 마을 사업 (M6-02): 돈 대기 / 물건 내기(need = 물건 칸 번호). 다 모이면 공사를 시작한다 */
  | { type: 'ending/see' }
  | { type: 'project/fund'; projectId: string; amount: number }
  | { type: 'project/deliver'; projectId: string; need: number; qty: number }
  /** 오늘의 일 (M8-01, 시간을 쓰지 않음): 마을에서 하는 일의 조각 하나 */
  | { type: 'happening/do'; part: number }
  /** 이어지는 사건에서 고른다(M9-30h). step은 보고 있던 단계 */
  | { type: 'affair/pick'; step: string; pick: number }
  /** 떠내려온 쪽지(M9-30i, 시간을 쓰지 않음): 줍는다 / 여기를 파 본다 / 도로 띄워 보낸다 */
  /** 마을 사람의 말을 들었다(M9-40d). ouch = 막대기나 돌에 맞은 비명, aside = 둘이 하는 말을 엿들음 */
  | { type: 'talk/heard'; key: string; ouch?: true; aside?: true }
  /** 새로 얻은 별명을 적는다 / 별명을 달거나 뗀다 */
  | { type: 'talk/count' }
  | { type: 'talk/name'; id: string | null }
  | { type: 'note/take' }
  | { type: 'note/dig'; x: number; y: number }
  | { type: 'note/drop' }
  /** 마을 사람의 사건(M9-91): 오늘은 미룬다 / 곶감 서리를 마쳤다(strings = 들고 나온 줄) */
  | { type: 'folk/later' }
  | { type: 'folk/wall'; strings: number }
  /** 넉살과 좌판을 들고 튀었다 / 할머니 장부 첫 장을 적었다(M9-111). seen = 들은 말 */
  | { type: 'folk/stall'; won: boolean }
  | { type: 'folk/page'; mine: boolean; seen: string[] }
  /** 달래와 저녁의 일을 마쳤다 / 저녁 국을 먹었다(M9-76) */
  /** sign: 간판에 적은 국 이름(간판 다는 날에만) */
  | { type: 'together/done'; id: string; sign?: number }
  | { type: 'together/soup' }
  /** 맞수와 겨뤘다(M9-82). made = 이긴 나무로 만든 것(1부터). 진 것은 저녁까지 벌칙만 한다 */
  | { type: 'rival/won'; id: string; made: number | null }
  | { type: 'rival/lost'; id: string }
  /** 도깨비 야시장(M9-30i): 들어간다 / 나온다. won = 씨름의 결과(안 했으면 null) */
  | { type: 'night/enter' }
  | { type: 'night/finish'; deals: NightDeal[]; won: boolean | null }
  /** 다가오는 큰 날씨를 마을과 함께 준비했다(M9-50a) */
  | { type: 'big/ready' }
  /** 수상한 사건을 풀었다(M9-40f). stars = 이번에 받은 별 */
  | { type: 'case/solve'; id: string; stars: number }
  /** 집에서 잔치를 연다(M9-40g) */
  | { type: 'feast/hold'; plan: FeastPlan }
  /** 내 배로 바다(M9-60a, 시간을 쓰지 않음): 섬에 닿았다 / 놀이를 해냈다 / 물건을 맞바꾼다 / 안개를 걷었다 */
  | { type: 'sail/find'; isle: string }
  | { type: 'sail/win'; isle: string }
  | { type: 'sail/trade'; isle: string }
  | { type: 'sail/fog'; fog: number[] }
  /** 뱃길 장사: kept = 온전한 상자 */
  | { type: 'sail/deliver'; isle: string; kept: number }
  /** 바닷속 용궁: 이 주민의 부탁을 들어주었다(하루 한 번) */
  | { type: 'palace/help'; folk: string }
  /** 모래 고장(M9-60c): 낙타 행렬을 따라간다(하루 첫걸음만 시간이 든다) / 그곳의 일을 마쳤다 / 물로 바꾼다 */
  | { type: 'sand/go' }
  | { type: 'sand/do'; what: 'well' | 'run' | 'star' | 'dig'; score?: number }
  | { type: 'sand/swap'; id: string }
  /** 명절(M9-40c, 시간을 쓰지 않음): 놀고 왔다. ate = 음식을 먹었다, played = 놀이를 다 놀았다 */
  | { type: 'fete/enjoy'; ate: boolean; played: boolean }
  /** 고을 원님(M9-40h, 시간을 쓰지 않음): 판결한다. blame = 거짓말한 쪽(null이면 둘 다 참말), way = 어떻게 시킬지 */
  | { type: 'court/judge'; id: string; blame: 0 | 1 | null; way: 0 | 1 | 2 }
  /** 원님이 마을의 작은 일을 정한다(언제든 바꾼다) */
  | { type: 'court/rule'; id: string; option: string }
  /** 철이 바뀔 때 마을이 묻는 둘 가운데 하나를 고른다 */
  | { type: 'court/pick'; id: string; to: 0 | 1 }
  /** 이웃의 생일을 축하한다. gift = 늘 줄 수 있는 것(core/fete FREE_GIFTS)이나 물건 ID */
  | { type: 'neighbor/greet'; id: string; gift: string }
  /** 이웃 (M8-01, 시간을 쓰지 않음): 부탁을 듣는다 / 부탁 물건을 건넨다 */
  | { type: 'neighbor/hear'; id: string }
  | { type: 'neighbor/help'; id: string }
  /** 새로 찬 하트의 이야기를 듣는다 / 귀한 것을 보여 준다(물건은 그대로) (M8-07e) */
  | { type: 'neighbor/listen'; id: string }
  | { type: 'neighbor/show'; id: string; itemId: string; quality: number }
  /** 큰 장날 (M8-04): 겨루기에 나간다(시간을 쓴다) / 끝낸다. who = 겨루기나 명인의 ID */
  | { type: 'fair/enter'; who: string }
  | { type: 'fair/finish'; won: boolean }
  /** 펫 겨루기(M9-06): team의 첫째가 앞장선다 */
  /** 물의 주인 부르기와 겨루기의 끝(M9-20a) */
  | { type: 'lord/call'; zone: string; bait: string }
  | { type: 'lord/finish'; won: boolean }
  | { type: 'ring/enter'; who: string; team: number[] }
  | { type: 'ring/finish'; won: boolean }
  | { type: 'inn/enter'; who: string }
  | { type: 'inn/finish'; won: boolean }
  /** 달 없는 밤(M9-20c): 준비를 보탠다 / 망루에 오른다 / 날이 밝거나 등불이 다 꺼졌다 */
  | { type: 'watch/give' }
  | { type: 'watch/enter'; neighbors: string[]; pets: number[] }
  | { type: 'watch/finish'; lights: number }
  /** 명장 시험(M9-20d) */
  /** 그림패(M9-20d) */
  | { type: 'card/enter'; who: string }
  | { type: 'card/finish'; won: boolean }
  | { type: 'card/deck'; deck: Record<string, number> }
  /** 저녁 주막(M9-30b): 낸 음식을 그날 손님의 차례대로 */
  /** 뒤뜰(M9-30e): 나무·짐승·벌통. spot·hive는 자리 번호 */
  | { type: 'grove/plant'; spot: number; kind: string }
  | { type: 'grove/graft'; spot: number; kind: string }
  | { type: 'grove/fell'; spot: number }
  | { type: 'grove/buy'; kind: string; name: string | null }
  | { type: 'grove/name'; id: number; name: string | null }
  | { type: 'grove/part'; id: number }
  | { type: 'grove/stroke'; id: number }
  | { type: 'grove/feed'; id: number; itemId: string }
  | { type: 'grove/hive'; flower: string }
  | { type: 'grove/move'; hive: number; flower: string }
  | { type: 'grove/gather' }
  /** 큰장 자리에 앉힌다. 다른 자리에 있던 이면 서로 바꾸고, null이면 비운다(M9-30f) */
  | { type: 'grand/seat'; spot: number; who: string | null }
  /** 이웃 가게에 밑천을 한 단 더 댄다 */
  | { type: 'neighbor/back'; id: string }
  /** 이 마을에 지점을 연다 */
  | { type: 'house/open' }
  /** 이 마을 지점을 맡긴다. null이면 비운다(일꾼은 쉼터로 돌아온다) */
  | { type: 'house/head'; pick: { worker: number } | { neighbor: string } | null }
  | { type: 'house/send'; to: string; cargo: CargoLot[] }
  /** 넉살과 장사 겨루기(M9-30c): mine·his = 그날 남긴 돈(판의 냥) */
  | { type: 'feud/enter' }
  | { type: 'feud/finish'; mine: number; his: number }
  /** 경매(M9-30d): 궤짝마다 산 값(개). 못 샀으면 null */
  | { type: 'auction/enter' }
  | { type: 'auction/finish'; bids: (number | null)[] }
  | { type: 'tavern/enter' }
  | { type: 'tavern/finish'; serves: Serving[] }
  | { type: 'exam/enter'; id: string }
  | { type: 'exam/finish'; passed: boolean }
  /** 떠돌이 고수와 칼 맞대기. known = 수첩에 적힌 초식(비트) */
  | { type: 'wander/enter' }
  | { type: 'wander/finish'; won: boolean; known: number }
  /** 집 꾸미기 (M8-04, 시간을 쓰지 않음): 꾸미개를 산다 / 방의 [칸, 줄]에 놓는다(null = 치운다) */
  | { type: 'room/buy'; piece: string }
  | { type: 'room/put'; piece: string; at: readonly [number, number] | null }
  /** 집을 한 단계 넓힌다(M9-40b) */
  | { type: 'home/widen' }
  /** 집 전시대에 올리고 내리기 (M8-07e) */
  | { type: 'shelf/put'; itemId: string; age: number; quality: number }
  | { type: 'shelf/take'; index: number }
  /**
   * 요리 (M8-02b, 시간을 쓰지 않음): 고른 재료를 끓인다. result는 불을 본 기록이고,
   * null이면 맡겨 둔다(만들어 본 음식만). swap = 재료 하나를 다른 종류로 친다(M8-07d) /
   * 음식을 먹는다(하루에 하나)
   */
  | { type: 'cook/make'; picks: Ingredient[]; result: CookResult | null; swap?: Swap }
  | { type: 'meal/eat'; itemId: string; age: number; quality: number }
  /** 물 한 바가지: 바뀐 몸만 돌아온다(M9-107) */
  | { type: 'meal/water' }
  /** 내 요리(M9-20a): 맛을 섞어 끓이기(result가 null이면 맡기기. 지어 본 것만) / 이름과 그림 붙이기 / 지우기 */
  | { type: 'cook/own'; picks: Ingredient[]; result: CookResult | null }
  | { type: 'cook/name'; slot: number; name: string; emoji: string }
  | { type: 'cook/forget'; slot: number }
  /** 빠른 작업 (M2-09): 미니게임 없이 최근 평균의 일부를 바로 받는다 */
  | { type: 'job/quick'; jobId: string; zoneId: string }
  /** 노가다 한 판을 시작한다(시간은 끝낼 때 쓴다). 판 계획은 (시드, 날짜, 시각, 구역)으로 정해진다. 구역 = 낚시 자리·광맥 층 */
  | { type: 'job/start'; jobId: string; zoneId: string; dark?: boolean }
  /** 진행 중인 판을 성과로 끝낸다: 검증 → 보상 → 시간 소모 */
  | { type: 'job/complete'; result: JobResult }
  /** 진행 중인 판을 없던 일로 한다(새로고침 등으로 끊긴 판). 시간을 쓰지 않고, 다시 시작하면 같은 판이 나온다 */
  | { type: 'job/cancel' }
  // ── 디버그(?debug=1). 쓰면 meta.debugUsed가 켜진다(기록·통계 구분용) ──
  /** 돈·물건을 준다(물건은 오늘 얻은 것으로) */
  | { type: 'debug/grant'; money?: number; items?: { itemId: string; qty: number }[] }
  /** 시세 변동을 멈추거나 다시 움직이게 한다(판매 포화 회복은 그대로) */
  | { type: 'debug/market-freeze'; frozen: boolean }
  /** 등급을 바로 바꾼다(심사·심사비 없이) */
  | { type: 'debug/set-grade'; gradeId: string }
  /** 치트를 켜고 끈다(M9-32) */
  | { type: 'debug/cheat'; id: Cheat; on: boolean }
  /** 내 레벨을 그만큼 올린다 */
  | { type: 'debug/level'; levels: number };

export type ActionType = Action['type'];
