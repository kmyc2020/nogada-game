# DATA — 콘텐츠 데이터 형식

게임의 콘텐츠(물건·노가다·도구·지역·등급)와 밸런스 수치는 모두 `src/data/*.json`에 있다. 코드는 규칙만 알고, 이름과 숫자는 데이터에서 읽는다.

- 형식 정의: `src/data/schema.ts`(zod) — 이 문서와 다르면 스키마가 기준이다.
- 교차참조 검사: `src/data/validate.ts` — 없는 ID, 중복, 분류 규칙, 등급 순서·순환, 코어 필수 능력치.
- 검사 명령: `npm run validate:data` (`npm run check`에 포함). 단위 테스트 `src/data/validate.test.ts`가 일부러 틀린 데이터가 걸리는지 확인한다.
- JSON에는 주석을 쓸 수 없으므로, 설명이 필요하면 `"note"` 필드를 쓴다(대부분의 항목에 허용).
- 모든 객체는 **정의된 필드만** 허용한다. 필드 이름 오타는 검증에서 걸린다.

## 단위

| 대상 | 단위 |
|---|---|
| 돈(가격·심사비·운임·한도) | 냥, 정수 |
| 게임 시간 | 시(hour, 정수). 하루 활동 시간은 `game.json`의 `dayStartHour`~`dayEndHour` |
| 기간 | 일(day, 정수) |
| 미니게임 실제 시간 | 초(`…Sec`) 또는 밀리초(`…Ms`) |
| 비율·확률 | 0~1 실수 (예: 수수료 0.03 = 3%) |
| 이율 | 하루 기준 (`dailyRate` 0.005 = 하루 0.5%) |

## ID 규칙

- 콘텐츠 ID: `분류.이름` — 영문 소문자·숫자·밑줄, 점으로 구분, 두 마디 이상. 예) `fish.black_rockfish`, `tool.rod.carbon`, `zone.dock`.
- 첫 마디는 종류를 나타낸다.

  | 종류 | 접두어 | 예 |
  |---|---|---|
  | 물건 | 시장 분류와 같음 (`fish`, `junk` …) | `fish.goby` |
  | 지역 | `region.` | `region.mulbitnaru` |
  | 등급 | `grade.` | `grade.g2` |
  | 도구 슬롯 | `slot.` | `slot.rod` |
  | 도구 | `tool.` | `tool.rod.fiberglass` |
  | 노가다 | `job.` | `job.fishing` |
  | 낚시 구역 | `zone.` | `zone.breakwater` |
  | 광맥 층 | `mine.` | `mine.backhill` |
  | 짐 일감 | `errand.` | `errand.rice_sacks` |
  | 좌판 자리 | `stall.` | `stall.ferry_market` |
  | 흥정 손님 유형 | `customer.` | `customer.cook` |
  | 지도 장소 | `place.` | `place.market` |
  | 계절 | `season.` | `season.spring` |
  | 날씨 | `weather.` | `weather.rain` |
  | 사건 | `event.` | `event.feast` |
  | 소문 출처 | `source.` | `source.traders` |

- 능력치 ID: 코어 규칙의 이름이라 마디 안에서 camelCase를 허용한다. 예) `fishing.tensionMax`, `bank.depositCap`.
- 모든 콘텐츠 ID는 종류가 달라도 서로 겹치면 안 된다.
- **한 번 배포된 ID는 바꾸거나 지우지 않는다.** 저장 파일이 ID를 참조하기 때문이다. 더 쓰지 않을 항목은 `"deprecated": true`를 붙이고(물건·지역·도구), 필요하면 저장 마이그레이션을 추가한다. 다른 콘텐츠가 deprecated 항목을 새로 참조하면 검증에서 걸린다.
- 시장 분류(`fish`)·신선도 유형(`fresh`)처럼 사전의 키로 쓰는 짧은 이름은 영문 소문자·숫자·밑줄 한 마디다.

## 조건 DSL (`unlock`, `requires`)

| 형식 | 뜻 |
|---|---|
| `{ "grade": "grade.g2" }` | 그 등급 **이상** |
| `{ "netWorth": 4000 }` | 순자산 4,000냥 이상 |
| `{ "money": 1000 }` | 현금 1,000냥 이상 |
| `{ "flag": "flag.bridge_built" }` | 그 기록(일회성 사건·완공)이 있음 |
| `{ "stat": "fishing.maxPower", "min": 4 }` | 현재 능력치가 4 이상 |
| `{ "reputation": 30 }` | 평판이 30 이상 |
| `{ "record": "quests.completed", "min": 8 }` | 누적 기록이 8 이상. 기록 ID는 코어 `statIds.ts`의 `RECORD`(`quests.completed` 완료한 의뢰 수, `crafts.sold` 판 제작품 수 — 공방 레시피로 만드는 물건을 장터·흥정·가게·의뢰로 넘긴 수)와 `workers.count` 지금 둔 일꾼 수(상태에서 바로 셈)만 — 모르는 ID는 검증 실패 |
| `{ "boss": "trail.foggy" }` | 그 탐험지의 우두머리를 쫓아낸 적이 있음(M5-06) |
| `{ "all": [ … ] }` | 모두 참 |
| `{ "any": [ … ] }` | 하나 이상 참 |
| `{ "not": { … } }` | 거짓 |

- 해금 여부는 저장하지 않고 이 조건으로 매번 계산한다. 그래서 나중에 해금 항목을 추가해도 기존 저장에 자동 반영된다.
- 순자산 = 현금 + 예금 + 재고 평가액 + 도구 장부가(구입가의 50%) − 대출 (PLAN §4.6).

## 효과 DSL (`effects`)

| 형식 | 뜻 |
|---|---|
| `{ "stat": "fishing.maxPower", "add": 1 }` | 더하기 |
| `{ "stat": "fishing.tensionMax", "mul": 1.2 }` | 곱하기 |

- 최종 능력치 = `(기본값 + Σadd) × Πmul`.
- 효과의 출처: 장착한 도구, 지금까지 오른 모든 등급(누적), (이후) 숙련도·설비·마을 사업.
- 능력치의 **의미**는 코어 규칙이 정한다(`src/core/statIds.ts`). 데이터는 기본값과 변화량만 정한다.

## 파일별 필드

### `game.json` — 달력과 시작 상태

| 필드 | 설명 |
|---|---|
| `calendar.dayStartHour` / `dayEndHour` | 하루 활동 시간(08~20 → 12시간) |
| `calendar.seasonLength` | 계절 하나의 일수 |
| `calendar.seasons[]` | `{ id, name, emoji, desc, prices[], catches[] }` 순서대로 돈다(M3-01). `desc`는 플레이어에게 보이는 계절 설명(필수). `prices[]`는 계절 시세 배율 `{ category, mul }`·`{ item, mul }`(겹치면 곱함, 시세 공식의 S). `catches[]`는 제철 어종 `{ item, mul }` — 그 계절에 시작한 낚시 판의 어종 가중치에 곱한다 |
| `start.money` | 시작 현금 |
| `start.gradeId` | 시작 등급(첫 등급이어야 함) |
| `start.regionId` | 시작 지역 |
| `start.tools[]` | 처음 가진(장착한) 도구. 슬롯마다 하나 |
| `netWorth.inventoryRatio` | 순자산 계산 때 재고 평가 비율(시세 × 신선도 × 이 값) |
| `netWorth.toolBookValueRatio` | 순자산 계산 때 도구 장부가 비율(구입가 × 이 값) |

### `items.json` — 물건

| 필드 | 설명 |
|---|---|
| `id`, `name`, `emoji` | ID, 표시 이름, 그림 |
| `color` | (선택) `#rrggbb`. 같은 그림을 쓰는 물건을 구분할 때 |
| `category` | 시장 분류(`market.json`의 `categories` 키). ID 첫 마디와 같다 |
| `basePrice` | 기준가(냥) |
| `perish` | (선택) 신선도 유형(`market.json`의 `freshness` 키). 없으면 상하지 않는다 |
| `volume` | 창고 부피 |
| `tags[]` | 분류 보조(의뢰·사건 조건용) |
| `wild` | (선택) 자연에서만 얻는 물건. 장터에서 사들일 수 없다 |
| `keep` | (선택) 이웃이 잃어버린 물건. 팔 수 없고 도감·시세표에 나오지 않는다 |
| `deprecated` | (선택) 더 쓰지 않음 |

### `regions.json` — 지역

| 필드 | 설명 |
|---|---|
| `unlock` | 해금 조건 |
| `jobs[]` | 이 지역에서 할 수 있는 노가다 ID |
| `priceMultipliers` | 시장 분류별 지역 시세 배율 `{ "fish": 0.9 }` (없는 분류는 1) |
| `travel[]` | `{ to, hours, fare, farePerVolume }` 다른 지역으로 이동하는 데 드는 시간·기본 운임·실은 부피 1마다 더 내는 운임. 돌아오는 길이 반드시 있어야 한다. 시간·운임·적재량은 능력치 `travel.hoursCut`·`travel.fareMul`·`cargo.capacity`가 바꾼다 |
| `specialties[]` | 이 지역 장터에서만 더 사들일 수 있는 시장 분류(특산물). 이 지역이 열리기 전에는 시세표에 보이지 않는다 |
| `storageRatio` | 이 지역 창고 용량 = 창고 칸 능력치 × 이 비율(재고는 지역마다 따로 보관) |

### `grades.json` — 등급

| 필드 | 설명 |
|---|---|
| `order` | 1부터 빈틈없이 |
| `fee` | 승급 심사비(냥) |
| `requires` | 승급 조건. 첫 등급에는 없고, 나머지는 필수. 자기보다 높거나 같은 등급을 요구할 수 없다(순환 방지) |
| `effects[]` | 이 등급에 오르면 생기는 효과(누적) |

- 승급 안내('오르면 열리는 것')는 데이터에서 자동으로 계산한다: 지역·노가다·자리·도구, 능력치 변화, 기능(은행 `bank.deposit.unlock`·정기예금·대출·의뢰 게시판·밭 `farm.json unlock`·가게 `shop.json unlock`·일꾼 `workers.json unlock`).
- 지금 G3(가게 주인) 조건: 순자산 4만 냥 **그리고** 완료한 의뢰 8건.

### `tools.json` — 도구 슬롯과 도구

| 필드 | 설명 |
|---|---|
| `slots[]` | `{ id, name, job?, desc }` 슬롯과 그 슬롯을 쓰는 노가다(창고처럼 노가다와 무관하면 `job`을 비운다). `desc`는 이 칸의 도구가 무엇을 좋게 하는지(도구점 칸 제목 아래에 '쓰는 곳: 노가다' 뒤로 보임) |
| `tools[].desc` | 플레이어에게 보이는 설명(필수, 1~200자): 이 도구가 무엇을 얼마나 좋게 하는지 쉬운 말로. 도구점 카드·재산 화면에 보인다. `note`는 개발용 메모로 화면에 나오지 않는다 |
| `tools[].slot` | 장착 슬롯 |
| `tools[].tier` | 같은 슬롯 안의 단계(겹치면 안 됨) |
| `tools[].price` | 가격(냥). 시작 지급 도구는 0 |
| `tools[].unlock` | 구매 가능 조건 |
| `tools[].effects[]` | 장착했을 때의 효과 |
| `supplies[]` | 마을에서 파는 소모품 `{ item, price, job, desc, unlock }`(M2-03). `desc`(필수)는 소모품 가게에 보이는 설명(어떻게 쓰고 무엇이 좋은지). 산 것은 재고에 들어가고 노가다에서 쓰면 줄어든다. `price`는 물건의 `basePrice`(되파는 기준가)보다 비싸야 하고, 물건은 상하지 않아야 한다 |

### `stats.json` — 능력치

`{ id, name, default, unit?, note? }`. `src/core/statIds.ts`의 `STAT`에 있는 ID는 반드시 있어야 한다.

`storage.capacity`(M2-06)는 창고 칸 수다. 쓰는 칸 = 가진 물건의 `volume` × 수량의 합. 칸이 다 차면 장터 사들이기·소모품 사기·물건이 나오는 노가다(낚시·광맥)를 시작할 수 없다(이미 가진 물건을 버리지는 않는다).

### `market.json` — 시세 모델 (PLAN §5.3)

| 필드 | 설명 |
|---|---|
| `fee` | 판매 수수료(장세) 비율 |
| `baseDepth` | 시장 깊이 D. 클수록 많이 팔아도 값이 덜 떨어진다 |
| `pressureRecovery` | 정산 때 판매 압력이 줄어드는 비율 ρ (0.5 = 하루에 절반 회복) |
| `historyDays` | 시세 추이를 기록하는 일수 |
| `priceFactorRange` | 무작위 변동 배율 exp(X)의 [최소, 최대]. 1을 포함해야 한다 |
| `marketDay` | 장날: `interval`일마다, `firstDay`부터. 시세 배율 `priceMultiplier`, 깊이 배율 `depthMultiplier` |
| `buy` | 장터 사들이기(M2-06): `unlock`, `spread`(사는 값이 파는 값보다 비싼 비율), `categories`(사들일 수 있는 시장 분류). 한계 단가 = 시세 × (1 + spread) × exp(−압력 / 깊이), 사면 압력이 그만큼 줄어(음수 가능) 사는 값·파는 값이 함께 오른다 |
| `newsletter` | 소식지(M4-03): `interval`일마다 다른 지역 물건 `items`가지의 그날 시세를 알려 준다(시드로 정해짐, 저장하지 않음). `interval` ≤ `historyDays` |
| `categories.<분류>` | `name`, 변동성 `volatility`(σ), 평균 회귀 속도 `meanReversion`(θ), (선택) 깊이 배율 `depthMultiplier` |
| `freshness.<유형>` | `multipliers[]` 경과 일수별 가격 배율(커질 수 없음). 배열 길이를 넘기면 상한다 |
| `quality[]` | (M3-02) 품질 단계 `{ name, mul }`: 보통 1 · 상품 1.3 · 특상품 1.6 · 명품 1.8(M3-04, 공방만 닿음). 0번이 보통(배율 1). 재고 묶음의 `quality` 번호로 판매값·재고 가치·흥정 지불 의사에 곱한다 |

### `farm.json` — 농사 (M3-02)

| 필드 | 설명 |
|---|---|
| `unlock` | 농사를 열 조건(지금 G3) |
| `rentPerPlotDay` | 밭 한 칸 하루 땅세(냥). 파종 때 자라는 날만큼 한 번에 낸다 |
| `sowHours`, `harvestHours` | 파종·수확에 드는 게임 시간 |
| `keepDays` | 익은 뒤 수확하지 않고 버틸 수 있는 날. 지나면 밤 정산에서 시든다 |
| `careYieldBonus` | 돌보기 평균 점수 1일 때 수확량 증가 비율 |
| `qualityThresholds[]` | 돌보기 평균이 이 값 이상이면 품질 1, 2(상품·특상품) |
| `crops[]` | `{ id, item, name, seasons[], growthDays, seedPrice, yield:[최소,최대] }` — `item`은 `crop` 분류 물건, `seasons`는 파종할 수 있는 계절 ID |

밭 칸 수는 능력치 `farm.plots`(기본 0, 등급·도구 효과로 늘림).

### `shop.json` — 가게 (M3-06)

| 필드 | 설명 |
|---|---|
| `unlock` | 가게를 열 조건(지금 G3) |
| `spots[]` | `{ id, name, region, rent, traffic, slots, desc }` — 하루 임대료(밤 정산), 유동 인구 배율(손님 수에 곱함), 진열 칸 수. 그 지역에 있어야 빌린다 |
| `clerk.wage` | 점원 일당(냥). 점원이 있어야 밤 정산 때 판다 |
| `sales.customers` | 유동 인구 1인 자리의 하루 평균 손님 수(포아송 평균). 실제 평균 = × `traffic` × 능력치 `shop.customersMul`(평판 단계) × 장날이면 `sales.marketDay` |
| `sales.wtpMu`, `sales.wtpSigma` | 손님 지불 의사 = 지금 장터 한계 값(품질·신선도·판매 압력 반영) × exp(μ + σZ). 값이 이 이하면 산다 |
| `sales.qty` | 손님 한 명이 사려는 개수 [최소, 최대] |
| `reputation` | 하루에 `minSold`개 이상 팔았을 때 판 값 ÷ 시세가 `fairRatio` 이하면 `fairGain`, `gougeRatio` 이상이면 `gougeLoss` |
| `tending.extraCustomers` | 가게 보기(흥정 판, M3-07)에서 좌판보다 더 오는 손님 = 이 값 × 자리 유동 인구, 반올림 |
| `maxPriceRatio` | 진열 값 상한 = 기준가 × 이 배율 × 품질 배율 |

손님은 진열 칸 하나를 고르고(빈 칸이면 그냥 간다), 판 만큼 장터 판매 압력이 오른다. 임대료·일당은 현금 → 예금 순으로 내고, 둘 다 모자라면 가게를 비운다(빚을 만들지 않음).

### `workers.json` — 일꾼과 자원량 (M4-04·M4-05)

| 필드 | 설명 |
|---|---|
| `unlock` | 일꾼을 고용할 수 있는 조건(지금 G4). 모두 합친 인원 한도는 능력치 `workers.max`(등급 효과) |
| `yieldPower` | α: 자원량이 줄 때 1인 생산이 떨어지는 세기. 생산 ∝ (R/K)^α |
| `levels[]` | `{ days, name, output, wage }` 일한 날 수로 오르는 숙련 단계(첫 단계는 0일, 오름차순)와 생산·일당 배율 |
| `sites[]` 공통 | `{ id(worksite.*), kind, name, worker, emoji, region, unlock?, hireFee, wage, output, desc }` — `region`에 가야 고용하고, 만든 것은 그 지역 창고에 쌓인다(차면 멈춤). `output`은 새내기 한 명의 하루 생산 |
| `kind: "gather"` | `resource { name, capacity K, growth g }`와 `products[{ item, weight }]`. 하루 뒤 자원량 = R + g·R·(1 − R/K) − 채취량. 밭 작물(`farm.json crops`)은 심는 철에만 나오며, 철마다 나오는 것이 하나는 있어야 한다. 흔한 물건만 넣는다(희귀품은 직접 노가다로만) |
| `kind: "craft"` | 공방 일손. `output`은 레시피 묶음 수. 그 지역 창고의 재료로 플레이어가 정한 레시피를 만든다(설비 필요, 보통 품질) |

직접 하는 노가다는 자원량과 상관없다. 일당은 현금 → 예금 순으로 내고, 모자라면 늦게 온 일꾼부터 그만둔다.

### `works.json` — 설비와 마을 사업 (M6-01·M6-02)

| 필드 | 뜻 |
|---|---|
| `region`, `unlock` | 사업소가 있는 지역과 여는 조건 |
| `assets[]` | `{ id(asset.*), name, emoji, desc, price, upkeep, unlock, effects[], site?, make?, auto? }` — `site`: 일터 한 사람 생산·자원량 배율, `make`: 밤마다 그 지역 창고로 들여오는 물건(자리가 있는 만큼), `auto`: 앞 레시피부터 밤마다 `batches`묶음까지 저절로 만듦. 넷 중 하나는 있어야 한다 |
| `projects[]` | `{ id(project.*), name, emoji, desc, result, unlock, money, needs[], days, dividend, effects[], lastDays?, finale? }` — `needs`는 `item` 하나이거나 `category`+`name`+`emoji`(그 분류 아무거나), `quality` 이상. 다 모인 날부터 `days`일 공사, 완공 뒤 밤마다 `dividend`. `lastDays`가 있으면 효과가 그 날수만 이어진다. `finale`은 엔딩을 여는 마지막 사업(하나)이며, 사업소 목록이 아니라 `maps.json`의 자기 장소(`window: { type: 'works', site: <사업 ID> }`, `art.kind: 'lot'`)에서 짓는다 |

마을에 보일 자리는 `maps.json` `works[]`(`{ id, kind, x, y, w, h }`)나 `window.site`가 그 사업인 장소에 있어야 한다(없으면 검증 실패). 조건 DSL `{ "project": id }`(완공), 기록 `projects.done`(완공 수).

### `combat.json` — 전투 (M5-01)

탐험(`jobs/explore.json`)과 산길 창의 '연습'에서 쓴다. 규칙은 `core/duel.ts`, 장면은 `minigames/duel`, 봇 대결은 `npm run sim:combat`(적·무기·장비 조합별 승률·시간). 길이는 화면 픽셀(360×640 기준), 시간은 ms, 빠르기는 px/초, 각도는 도.

| 필드 | 뜻 |
|---|---|
| `player` | 몸 크기 `radius`, 이동 `speed`, 치는 동안 느려지는 배율 `slow`, 모으는 시간 `chargeMs`, 구르기 `dash`(빠르기·시간·안 맞는 시간 `safeMs`·다시 쓸 때까지 `cooldownMs`), 돌 던지기 `throw`(피해·빠르기·다시 쓸 때까지), 맞은 뒤 안 맞는 시간 `safeMs`, 빈틈 배율 `openMul`, 몸을 만 적에게 주는 배율 `guardMul` |
| `weapons[].light`, `heavy` | 치기·모아치기: 피해, 닿는 거리 `reach`, 넓이 `arc`, 맞는 순간 `hitAt`, 전체 시간 `duration`, 밀어내기 `push`, 파고들기 `lunge`, 가시 뚫기 `pierce`, 준비 끊기 `interrupt`(비틀거리는 시간) |
| `gears[]` | 시험장에서 고르는 장비 수준: 연습에서만 쓰는 값: 체력, 피해 배율(탐험은 `tools.json`의 장비와 `gear.json` 강화로 정한다) |
| `food` | 주먹밥: 개수, 회복량 |
| `enemies[].moves[]` | `kind`별 행동: `swipe`(둘레 후려치기), `throw`(던지기), `leap`(뛰어 덮치기), `charge`(돌진, `bounces`번 튕김), `rest`(쉬기 = 빈틈), `curl`(몸 말기). `windup`은 맞을 자리를 보여 주는 준비 시간 |
| `enemies[].phrases[]` | 행동 묶음과 비중. 같은 묶음은 바로 이어지지 않는다 |
| `enemies[].rage` | 체력이 `below` 비율 이하일 때 쓰는 묶음 |

### `gear.json` — 장비 강화와 대장장이 (M5-03)

무기·갑옷은 `tools.json`의 도구다(칸에 `gear: true`: `slot.weapon`·`slot.armor`, ID는 `tool.weapon.*`·`tool.armor.*`). 도구점에는 나오지 않고 대장간 창에서 판다. 만드는 재료와 만드는 지역은 도구의 `made`, 무기 버릇은 `style`(`combat.json`의 무기).

| 필드 | 뜻 |
|---|---|
| `upgrade.moneyRatio[]` | +1~+5에 드는 돈 = 장비 값 × 이 비율 |
| `upgrade.rate` | 칸마다 강화 한 번에 세지는 비율 |
| `upgrade.materials[칸][단계]` | 드는 재료와 +1~+5별 수량. 강화는 늘 성공한다 |
| `qualityRate` | 재료(벼린 쇠) 품질 한 단계마다 장비가 세지는 비율 |
| `smiths[]` | 지역마다 파는 가장 높은 단계 `maxTier` |

### `pets.json` — 동료 (M5-05)

규칙은 `core/pets.ts`, 싸움 재주는 `core/duel.ts`(stepPet). 재주·도움 배열은 1~5단계 값이다.

| 필드 | 뜻 |
|---|---|
| `grow[]` | 2~5단계가 되는 밥값의 합(누적). 밥값 = 먹이의 `basePrice` |
| `yard[]` | 마당 단계: 값과, 데리고 다니지 않는 동료가 돕는 정도 `share`(0~1) |
| `pets[].meet` | 만나는 산길 `site`, 갈림길 `fork`(0부터), 친해지는 데 필요한 먹이 수 `gifts` |
| `pets[].likes` | 좋아하는 물건 `items`와 분류 `categories` |
| `pets[].trick` | 싸움 재주 `kind`(bark·splash·swirl·dig·ram), 다시 쓰기까지 `cooldownMs`, 이어지는 시간 `ms`, 세기 `power` |
| `pets[].help` | 마을 도움 `kind`(pay 보수·extra 하나 더·harvest 수확·news 시세)와 비율 `rate`, 돕는 노가다 `jobs` |
| `ways.minTier`·`minLevel` | 별식으로 쳐 주는 음식 등급, 별식을 먹는 동료 단계 (M8-02c, PLAN §4.16) |
| `ways.kinds[]` | 자라는 방향. `color` 목도리 색, `size` 몸 크기 배율. `power`·`ms`·`cooldown`(싸움 재주)과 `help`(마을 도움)는 [1단, 2단] 배율 |

### `jobs/dive.json` — 섬 물질 (M6-04)

규칙은 `core/jobs/dive.ts`, 장면은 `minigames/dive`, 봇은 `sim/diveBot.ts`. 물질 도구(`slot.dive`)는 없어도 할 수 있다.

| 필드 | 설명 |
|---|---|
| `params.cols`·`rows` | 바다의 칸 수. 0번 줄은 물 위 |
| `params.dives` | 한 판에 들어가는 횟수 |
| `params.digCost`·`jellyCost`·`bubbleGain` | 돌무더기 캐기·해파리에 드는 숨, 공기 방울이 채우는 숨(한 칸 움직임은 늘 1). 숨의 크기는 능력치 `dive.breath` |
| `params.heavyFrom` | 이만큼 담으면 올라갈 때 숨이 한 칸에 1씩 더 든다 |
| `sites[]` | 자리: `id`(`reef.` 접두어), `region`, `unlock`, `bands[]` — 깊이 구간 `depth`(모든 줄이 정확히 한 구간에 들어야 함), 보이는 것 `items`, 돌무더기 `piles`, 칸 종류의 확률 `chance`(합 1 이하, 나머지는 빈 물) |

### `jobs/explore.json` — 탐험 (M5-04)

규칙은 `core/explore.ts`(능력치·강화·잠금)와 `core/jobs/explore.ts`(산길 계획·성과 검증·전리품), 장면은 `minigames/explore`. 승률·시간·전리품 값은 `npm run sim:explore`.

| 필드 | 뜻 |
|---|---|
| `params` | 가방 음식 칸 `packFood`, 화약 `packBombs`, 모닥불 회복 `restHeal`, 희귀 재료 확률 `rareChance`와 늦어도 나오는 횟수 `rareBy` |
| `foods[]` | 가져갈 수 있는 물건과 회복량 |
| `sites[]` | 산길: 지역, 여는 조건 `unlock`, 그림 분위기 `theme`(`wood`·`mist`·`cave`, 색은 `minigames/duel/draw.ts` LAND), 희귀 재료 `rare` |
| `sites[].rooms[]` | 방: `fight`(적, 체력·피해 배율, 전리품), `gather`(덤불·바위), `rest`(모닥불) |
| `sites[].stages[]` | 갈림길마다 나올 수 있는 방 |
| `sites[].boss`, `reward` | 우두머리와 첫 승리 보상(능력치 효과) |

### `maps.json` — 걸어 다니는 마을 지도 (MV, PLAN §4.7)

게임 규칙과 무관한 그림·자리 데이터다. 좌표 단위는 px(주인공 키 약 40).

| 필드 | 뜻 |
|---|---|
| `walk` | 걷는 `speed`(px/초)와 몸 `radius`, 스틱을 끝까지 밀 때 `pushMul`·먼 곳을 눌러 갈 때 `runMul` 배율, 구르기 `roll` |
| `maps[]` | 지역마다 한 장: `region`, `width`·`height`, `spawn`(처음 서는 자리) |
| `maps[].areas[]` | 땅 네모. 뒤에 적은 것이 앞을 덮는다. `hill`·`sea`는 걷지 못한다(그 위의 `pier`·`road`는 걷는다) |
| `maps[].props[]` | 나무·바위 같은 꾸밈 |
| `maps[].places[]` | 들어가는 곳: `window`(여는 창 종류와 노가다·가게 자리 `site`), `at`(문 앞), `art`(건물 그림과 네모 = 벽), `scene`(창 위쪽 그림), `keeper`(주인 생김새·대사·서 있는 자리) |
| `maps[].crews` | 고용한 일꾼이 서 있을 자리(일터 ID별) |
| `maps[].walkers[]` | 오가는 주민의 길. `marketDay`면 장날에만 |

검증: 자리·지역·일터 ID가 있는지, 모든 노가다·가게 자리가 지도에 있는지. 모든 문 앞까지 걸어갈 수 있는지는 `src/world/walk.test.ts`가 본다. 사람 생김새(`look`)는 옷 색 `shirt`, 모자 `hat`(`none`·`straw`·`gat`·`scarf`·`helmet`), 수염 `beard`.

### `bank.json` — 은행

| 필드 | 설명 |
|---|---|
| `deposit.unlock` | 자유예금 해금 조건 |
| `deposit.tiers[]` | `{ upTo, dailyRate }` 잔액 구간별 하루 이율. `upTo`는 커지는 순서, 마지막만 `null`(끝 없음) |

| `term` | 정기예금(M2-07): `unlock`, `minAmount`(최소 가입 금액), `maxAccounts`(동시에 들 수 있는 계좌 수), `products[]` |
| `term.products[]` | `{ id, name, days, dailyRate }`. ID 접두어 `term.`. 기간이 짧은 순서로, 길수록 이율이 같거나 높아야 하고, 모든 이율이 자유예금의 가장 높은 이율보다 높아야 한다(검증) |
| `loan` | 대출(M3-08): `unlock`, `dailyRate`(하루 이율, 단리), `termDays`(기한: 빌린 날을 1일째로 이날 밤까지), `interestCap`(쌓인 이자 상한 = 원금 × 이 값), `minAmount`(한 번에 빌리는 최소 금액) |
| `loan.credit` | `start`(처음 신용 단계 번호), `tiers[]`(낮은 단계부터 `{ id, name, rateAdd, capMul, note }` — 이율 가산·한도 배율). 모든 단계의 이율(dailyRate + rateAdd)이 예금·정기예금의 가장 높은 이율보다 높아야 한다(검증 — 빌려서 맡기기만 해도 돈이 붙지 않게) |

예금 한도는 능력치 `bank.depositCap`(등급 효과로 늘어남)이 정한다. 자유예금과 정기예금 원금의 합이 이 한도를 넘을 수 없다.

대출 한도 = 순자산(대출을 뺀 값) × 능력치 `bank.loanRatio`(등급 효과, G3 0.5) × 신용 `capMul` — 갚을 돈(원금 + 쌓인 이자)의 상한. 밤마다 `floor(원금 × (dailyRate + rateAdd))`가 이자로 쌓이고(정산 리포트에 비용으로 셈), 갚을 때는 이자부터 깎는다. 기한 밤까지 다 갚지 않으면 신용 한 단계 내림·기한을 `termDays` 미룸(압류·게임 오버 없음). 하룻밤 이상 빌린 대출을 연체 없이 다 갚으면 신용 한 단계 오름.

정기예금 이자는 단리로 만기에 한 번: `floor(원금 × 하루 이율 × 기간)`. 가입한 날을 1일째로 세어 `기간`일째 밤 정산에서 원금과 이자를 현금으로 받는다. 이율·기간은 가입할 때 계좌에 적어 두므로(저장 v2의 `bank.terms[]`) 나중에 데이터를 바꿔도 이미 든 계좌는 그대로다. 중도 해지는 원금만 돌려준다. 저장 파일이 참조하는 상품 ID는 지우지 않는다.

### `jobs/fishing.json` — 나루 낚시

| 필드 | 설명 |
|---|---|
| `unlock` | 노가다 해금 조건 |
| `toolSlot` | 이 노가다가 쓰는 도구 슬롯(슬롯의 `job`과 서로 맞아야 함) |
| `round` | `casts` 한 판에 던질 수 있는 횟수(미끼 수, 실시간 제한 없음), `hours` 소모하는 게임 시간 |
| `params` | 미니게임 판정 수치(던지기 주기, 입질 대기, 건드림 횟수, 이른 챔질 때 입질이 늦어지는 시간(`earlyPressDelaySec`), 장력 증감, 안전 구간, 진행 속도, 느슨함 허용 시간, 고기가 당기는 세기(`pullPerPowerPerSec`, 힘 1당)·잠잠한 시간(`pullCalmSec`)·당기는 시간(`pullSurgeSec`), 큰 고기 감속(`progressSlowPerPower`)). 구간 값은 `[최소, 최대]` |
| `zones[]` | 낚시 구역: `region`, `unlock`, `catches[]` |
| `zones[].catches[]` | `{ item, weightNear, weightFar, power }` — 던진 거리 0(가까이)~1(멀리)에 따라 가중치가 `weightNear`→`weightFar`로 바뀐다. `power`가 낚싯대의 `fishing.maxPower`보다 크면 끌어올릴 수 없다 |

#### 미끼 `baits[]` (M2-06)

`{ item, catches[] }`. `item`은 `tools.json supplies`의 낚시(`job.fishing`) 소모품이어야 하고, 낚시 소모품은 모두 미끼 정의가 있어야 한다. `catches[]`는 `{ item, mul }`·`{ category, mul }`·`{ minPower, mul }`(고기 힘이 이 이상) 중 하나로 고른 어종의 가중치 배율이며 겹치면 곱한다. 한 판에 미끼 한 통을 쓰고, 미끼는 판 성과(`bait`)로 돌려주면 코어가 그 미끼의 계획으로 검증한다.

### `jobs/mining.json` — 광맥 캐기

| 필드 | 설명 |
|---|---|
| `unlock` | 노가다 해금 조건 |
| `toolSlot` | (선택) 곡괭이 슬롯. M1 기본판은 도구 없이 캔다 |
| `round.hours` | 한 판에 소모하는 게임 시간(실시간 제한 없음) |
| `params.size` | 바위판 한 변의 칸 수(정사각형) |
| `params.strokes` | 한 판의 곡괭이 힘(칠 수 있는 횟수) |
| `params.hardHits` | 단단한 돌을 깨는 데 필요한 횟수 |
| `params.rockfallKeepRatio` | 낙석 때 남기는 비율(캔 순서 앞에서부터, 올림) |
| `params.startRevealed` | 판을 시작할 때 미리 파 놓은 안전한 칸 수(숫자 단서가 있는 칸을 먼저 고른다). 능력치 `mining.lantern`(등불)만큼 더한다 |
| `params.blastItem`·`blastRadius`·`maxBlasts` | 화약으로 쓰는 물건, 무너뜨리는 반경(1 = 3×3), 한 판에 쓸 수 있는 최대 수(가진 수가 적으면 가진 만큼) |
| `layers[]` | 광맥 층: `region`(지역의 `jobs`에 `job.mining`이 있어야 함), `unlock`, `size`·`strokes`(선택, 없으면 `params` 값), `oreCount`·`crackCount`(구간 `[최소, 최대]`), `hardRatio`(금 가지 않은 칸이 단단할 확률), `ores[]` |
| `layers[].ores[]` | `{ item, weight }` — 광석 칸마다 가중치로 고른다. 광맥 물건은 상하지 않아야 한다(`perish` 없음) |

도구 능력치(M2-03): `mining.extraStrokes`(곡괭이 힘에 더함), `mining.hardHitsCut`(단단한 돌을 덜 침, 최소 1번), `mining.lantern`(미리 판 칸), `mining.helmets`(한 판에 낙석을 막는 횟수 — 막은 금 간 돌은 무너진 빈 칸이 된다). 화약은 범위 안의 금 간 돌이 아닌 칸을 모두 깨고(단단한 돌 포함, 곡괭이질 없음) 그다음 범위 안의 금 간 돌을 건드린다(안전모가 없으면 낙석). 곡괭이 힘을 다 써도 화약이 남으면 판이 이어진다.

판의 숫자 단서 = 이웃 8칸의 광석 수, 가는 금 무늬 = 그 칸이나 이웃 8칸에 금 간 칸(무늬 없는 칸은 안전). `oreCount`·`crackCount`의 최댓값과 `startRevealed`의 합은 판 칸 수를 넘을 수 없다.

### `jobs/carry.json` — 짐 나르기 (M2-02)

| 필드 | 설명 |
|---|---|
| `unlock` | 노가다 해금 조건 |
| `toolSlot` | (선택) 도구 슬롯. 지게·신발은 능력치로만 작용하므로 비워 둔다 |
| `round.hours` | 한 판에 소모하는 게임 시간 |
| `params.walkSec` | 길을 걷는 실제 시간(초). 판의 길이이며 넘어져도 판이 끝나지 않는다 |
| `params.gravity`·`gravityPerBox` | 받침에서 벗어난 만큼 더 기우는 세기(rad/s² per rad), 상자 3개를 넘는 상자마다 늘어나는 비율 |
| `params.damping` | 기울기 속도 감쇠 |
| `params.dropLean` | 받침과 짐의 기울기 차이(rad)가 이 값을 넘으면 맨 위 상자 하나가 떨어진다(π/2 미만) |
| `params.pointerSensitivity` | 마우스·끌기 1 논리 px당 받침 이동(rad) |
| `params.keySpeed` | ←·→ 키를 누르는 동안의 받침 이동 속도(rad/s) |
| `params.swayAccel`·`bumpImpulse`·`slopeAccel` | 걸음 흔들림 가속도, 턱 한 번의 기울기 속도 변화, 비탈의 일정한 가속도 |
| `params.warnSec` | 턱·비탈을 미리 알려 주는 시간 |
| `params.recoverSec` | 상자가 떨어진 뒤 추스르는 시간(흔들림 없음) |
| `params.fullBonusRatio` | 하나도 안 떨어뜨렸을 때 덤 = 상자 수 × 상자당 품삯 × 이 비율(반올림) |
| `errands[]` | 일감: `region`, `emoji`(그림 칸), `unlock`(보통 `carry.capacity` 능력치 조건), `boxes`, `payPerBox`(냥), `wobble`(흔들림 배율), `bumps`·`slopes`(턱·비탈 개수 구간 `[최소, 최대]`) |

능력치 `carry.stability`는 기우는 세기·흔들림·비탈을, `carry.grip`은 턱 충격을 나눈다. `carry.capacity`는 일감 해금에만 쓴다. 품삯은 돈으로 바로 받는다(장터 판매 포화 없음).

### `jobs/farmcare.json` — 밭 돌보기 (M3-03)

| 필드 | 설명 |
|---|---|
| `unlock`, `round.hours` | 열 조건, 한 판에 드는 게임 시간 |
| `params.size` | 밭 한 변(칸 수 = size²) |
| `params.actions` | 한 판의 손(행동) 수 = 흐르는 차례 수 |
| `params.dry`·`weeds`·`bugs` | 처음 놓이는 마른 흙·잡초 싹·벌레 수 구간(합의 최대가 칸 수 이하, 최소 합 > 0) |
| `params.weedGrowTurns` | 싹 → 큰 잡초, 큰 잡초 → 옆 칸에 싹까지의 차례 수 |
| `params.bigWeedTaps` | 큰 잡초를 뽑는 데 드는 손 수 |
| `params.penalty` | 끝난 밭의 칸마다 피해(마른 흙·싹·큰 잡초·갉힌 횟수당·남은 벌레, 칸당 최대 1). 점수 = 1 − 피해 합 ÷ 아무것도 안 했을 때의 피해 합 |
| `fields[]` | 돌볼 밭 `{ id(field.*), name, region, unlock }`. 지역의 `jobs`에 `job.farmcare`가 있어야 한다 |

### `jobs/workshop.json` — 공방 (M3-04)

| 필드 | 설명 |
|---|---|
| `unlock`, `round.hours` | 열 조건, 한 판에 드는 게임 시간 |
| `facilities[]` | `{ slot, batchStat }` 공방 설비. `slot`은 `tools.json`의 칸(그 칸의 `job`이 `job.workshop`), `batchStat`은 그 칸 도구가 올리는 능력치 = 한 판에 되풀이하는 레시피 묶음 수(0이면 설비 없음) |
| `recipes[]` | `{ id(recipe.*), name, facility(칸 ID), region, unlock, inputs[{item, qty}], output{item, qty}, desc }` — 한 묶음의 재료와 제품. 한 판은 설비 묶음 수와 재료가 허락하는 수 중 작은 만큼 만든다. 상한 재료는 쓰지 않는다. 제품은 재료와 달라야 하고, 기준가 부가가치(제품 ÷ 재료)는 1.1~1.6(단위 테스트가 확인) |

레시피는 데이터만 더하면 새 제품을 만들 수 있다(코드 수정 없음 — `core/workshop.test.ts`).

공방 작업 미니게임(M3-05):

| 필드 | 설명 |
|---|---|
| `params.turns` | 한 판의 차례 수 |
| `params.gaugeMax`, `params.start` | 눈금 최댓값, 처음 눈금 구간 |
| `params.bandHalf`, `params.falloff` | 목표 구간 = 목표 ± bandHalf, 구간을 falloff만큼 벗어나면 그 차례 0점 |
| `params.qualityThresholds[]` | 평균 점수가 이 값 이상이면 품질 1·2·3(오름차순, `market.json quality` 개수보다 적게) |
| `facilities[].gauge` | 눈금 이름(마름·불기운) |
| `facilities[].drift` | 차례마다 저절로 변하는 양 구간(판마다 시드로 정해 미리 보여 줌) |
| `facilities[].bands[]` | 차례마다 목표 눈금(길이 = turns) |
| `facilities[].actions[]` | 손질 3개 `{ name, emoji, delta, later }` — 이번 차례 변화와 다음 차례에 이어지는 변화 |

### `jobs/haggle.json` — 좌판 흥정 (M2-04)

| 필드 | 설명 |
|---|---|
| `unlock` | 노가다 해금 조건(G2) |
| `toolSlot` | (선택) 진열대는 능력치로만 작용하므로 비워 둔다 |
| `round.hours` | 한 판에 소모하는 게임 시간 |
| `params.customers` | 한 판에 오는 손님 수 구간. 능력치 `haggle.customers`를 더한다 |
| `params.marketDayCustomers` | 장날에 더 오는 손님 수 |
| `params.priceMin`·`priceMax` | 값 슬라이더 범위(손님이 왔을 때 장터 값에 대한 배율) |
| `params.startPrice` | 손님이 오면 처음 놓이는 값(배율, 범위 안) |
| `params.bands` | 반응 구간 `[a, b]`(1 < a < b): 부른 값 ÷ 지불 의사가 a 이하면 '조금 비싸다', b 이하면 '비싸다', 넘으면 '너무 비싸다' |
| `params.gouge` | 바가지(M2-09): `ratio`(1보다 큼) — 손님이 왔을 때 장터 값의 이 배율 이상에 판 거래 하나마다 평판이 `reputation`(0 이하)만큼 바뀐다. 흥정 화면은 값이 이 선을 넘으면 붉게 경고하고 슬라이더에 빨간 눈금을 그린다 |
| `stalls[]` | 좌판 자리: `id`, `name`, `region`(지역의 `jobs`에 `job.haggle`이 있어야 함), `unlock`, (선택) `shop` — 가게 보기(M3-07): 이 가게 자리(`shop.json spots`, 같은 지역)를 빌렸을 때만 열리고, 진열 칸 = 가게 칸 수, 손님 += `shop.json tending.extraCustomers` × 유동 인구(반올림) |
| `customers[]` | 손님 유형: `name`, `emoji`, `look`(판에 서 있는 생김새, `maps.json`과 같은 형식), `weight`(나타나는 비중), `greeting`(와서 하는 말 — 유형의 힌트), `hint`(설명), `wtp`(지불 의사 배율 구간), `qty`(사려는 개수 구간), `patience`(버티는 횟수), `counterStart`·`counterStep`(역제안 = 지불 의사 × (start + step × (버틴 횟수 − 1)), 지불 의사를 넘지 않음), `walkAway`(부른 값 ÷ 지불 의사가 이보다 크면 인내심이 두 번 줄어듦, 1보다 커야 함), `prefers`(시장 분류 → 고르는 비중, 없는 분류는 1, 0이면 보지 않음) |

손님의 숨은 지불 의사(개당) = 손님이 왔을 때의 장터 값(오늘 시세 × 신선도 × 판매 포화) × `wtp` 구간에서 뽑은 배율(내림, 최소 1). 판 물건은 장터에 판 것처럼 판매 압력을 더하므로 같은 판의 다음 손님 장터 값도 내려간다. 장터 수수료는 없다. 능력치 `haggle.slots`는 진열 칸 수, `haggle.priceMul`(M2-09, 평판·숙련)은 지불 의사에 곱하는 배율이다.

### `world.json` — 날씨·사건·소문 (M2-05)

모두 저장 시드와 날짜만으로 정해지고 저장하지 않는다(같은 저장이면 같은 날 같은 날씨·사건·소문). 플레이어 행동은 영향을 주지 않는다.

| 필드 | 설명 |
|---|---|
| `calm.days`·`calm.weather` | 새 게임 처음 며칠은 이 날씨로 고정하고 사건을 일으키지 않는다 |
| `weather.forecastAccuracy` | 내일 예보가 맞을 확률(틀리면 다른 날씨 하나를 말함). 화면에 그대로 보여 준다 |
| `weather.kinds[]` | 날씨: `name`, `emoji`, `effects`(그날 적용되는 능력치 효과 — 효과 DSL), `closes`(그날 할 수 없는 노가다 ID), `prices`(그날만의 시세 배율), `ages`(그날 밤 더 상하는 분류와 더 묵는 날 수), `note`(화면 설명) |
| `weather.cards` | 계절 ID → 날씨 ID → 카드 장수(M8-07c). 철마다 섞어 하루에 한 장씩 쓴다. 합이 한 철의 날 수(20)와 같아야 한다 |
| `moon` | 달: `period`일에 한 바퀴, `full`·`new`는 그 안에서 보름·그믐인 날(1부터) |
| `sky.hintDays`·`sky.kinds[]` | 하늘의 날(M8-07c): `first`일에 처음, `every`일마다. `look`은 마을 그림(`world/sky.ts`), `hint`는 며칠 전부터·`today`는 그날 이웃이 하는 말. 일을 막는 날씨가 겹치면 가장 가까운 날의 카드와 바꾼다 |
| `events.startChance` | 날마다 새 사건이 시작할 확률(여러 사건이 겹칠 수 있음) |
| `events.kinds[]` | 사건: `name`, `emoji`, `weight`(고르는 비중), `duration`(이어지는 일수 구간), `prices`(`{item, mul}` 또는 `{category, mul}` — 그 기간 시세 배율, 겹치면 곱), `news`(일어났을 때 문구), `rumor`(소문 문구) |
| `rumors.leadDays` | 진짜 소문이 사건보다 며칠 먼저 도는지 구간 |
| `rumors.chance` | 사건이 소문으로 미리 알려질 확률 |
| `rumors.falseChance` | 날마다 헛소문이 생길 확률 |
| `rumors.sources[]` | 출처: `name`, `trueWeight`(진짜 소문이 이 출처로 도는 비중), `falseWeight`(헛소문 비중). 화면의 '맞을 확률'은 이 값들로 계산한다 |

날씨 효과에 쓰는 능력치: `fishing.extraCasts`(낚시 미끼 추가), `carry.payMul`(짐 품삯 배율), `carry.stability`, `haggle.customers`(음수면 손님이 줄되 최소 1명), `fishing.shadows`(흐림: 큰 그림자), `fishing.haze`·`luck.epicMul`(안개), `fishing.sway`(바람: 멀리 던질수록 밀림), `workshop.dryMul`(바람·땡볕: 건조대 묶음), `farmcare.extraDry`(땡볕).

### `happenings.json` — 오늘의 일 (M8-01, PLAN §4.12)
- `fromDay`: 첫 일이 생기는 날. `noRepeat`: 같은 일이 되풀이되지 않는 날 수.
- `kinds[]`: `id`(`happening.*`), `news`(아침 소식이자 마을 사람의 말), `weight`, `unlock`, `after`(어제 날씨가 이 가운데 하나), `not`(오늘 날씨가 이러면 없음), `event`(이 사건이 시작하는 날에는 반드시).
- `spots`: 지역 ID → `at`(마을 지도 자리), `places`(까치가 앉는 건물). 적힌 지역에서만 생긴다.
- `play.kind`마다 다르다: `school`(낚시 구역과 그림자 수), `leak`(광맥 층·잠기는 줄 비율·더 묻는 광석), `moving`(일감·남는 짐 수·짐 종류의 무게와 품삯), `mushroom`(물건·마을 포기 수·산길과 갈림길), `barter`(`tiers` 차례로 바꾸는 물건, `gain` 거래마다 늘어나는 값어치, `base` 등급별 첫 값어치, `maxQty` 되도록 넘지 않을 개수), `magpie`(되찾아 주는 동료), `calf`(울타리 자리), `crate`(두드리는 횟수). 선물은 `gifts[]` 가운데 열린 것 하나.

### `cooking.json` — 요리 (M8-02b, PLAN §4.15)

- `unlock` 부뚜막이 열리는 조건, `slots` 한 번에 넣는 재료 수.
- `groups`: 재료의 종류. `items`에 적힌 물건이 먼저고, 없으면 `categories`로 정한다. 어디에도 없으면 재료가 아니다. `keep` 물건은 재료가 될 수 없다.
- `tiers`: 등급 이름과 재료 값 기준(`min`, 냥). 0부터 커지는 차례.
- `dishes`: 위에서부터 `needs`(종류 → 적어도 몇 개)가 모두 맞는 첫 음식이 나온다. 좁은 조건을 위에 두고, 맨 마지막에만 `needs`가 빈 음식을 둔다. `item`은 `keep: true`인 `meal.*` 물건.
- `dishes[].way`: 동료에게 별식으로 줄 때의 방향(`pets.json ways.kinds`의 id).
- `effects`: 능력치마다 `add` 또는 `mul`을 **등급 수만큼** 적는다. 0(더하기)·1(곱하기)은 그 등급에 효과가 없다는 뜻.
- `fire`: 불 보기의 물리와 점수(한 틱 = 1/60초). `need` = 만점에 필요한 시간 비율, `bonus` = 만점일 때 더 쳐 주는 재료 값, `auto` = 알아서 끓일 때의 점수.

### `rarity.json` — 등급과 귀한 것 (M8-07a, PLAN §4.17)

- `grades`: 다섯 등급의 `id`·이름·색. 물건의 등급은 `items.json`의 `rarity`(`rare`·`epic`…), 없으면 일반.
- `rare`: `base`(운 0일 때 확률)·`perLuck`(운 1마다)·`max`·`firstBy`(처음 레어는 늦어도 이 판째). `epic`: 같은 뜻에 `perMiss`(못 만난 판마다 더함)·`unlock`(열리는 조건).
- `luck`: 일 → 운 능력치. `luck.all`은 모든 일에 더해진다. 도구·숙련·음식·이웃·사업·동료의 `effects`에 넣는다. 미끼는 `baits[].luck`.
- `finds[]`: `item`이 `sites`(광맥 층·낚시 자리·작물·탐험지·물질 자리)에서 나온다. 낚시는 `power`(감당할 힘)도 적는다.
- 일마다의 규칙: `farm`(`plotShare` 칸마다 확률의 몫, `minCare` 함께 열리는 돌봄 평균), `workshop`(걸작이 나오는 품질과 그때의 등급), `fishing`(`reach` 닿는 거리, `rush` 에픽 고비), `mining.epicCells`, `dive.minRow`(등급별 가장 얕은 줄).
- `shelf`: 집 전시대에 올려 둔 물건의 등급마다 그 분야 일의 운에 더하는 값(M8-07e).
- `quickShare`: 빠른 작업의 확률 몫. `collector`: 모으는 이의 의뢰(`chance` 하루에 붙을 확률, `rewardMul` 기준가 배율).
- `links`: 이어짐 검사 기준. `itemUses` 귀한 것마다 팔기 말고 쓸 곳, `luckSources` 일마다 운을 올리는 길. 새 귀한 것을 넣으면 공방·장비·음식 재료·동료 먹이·부탁·사업 가운데 쓸 곳을 함께 넣어야 `validate:data`가 통과한다.

### `level.json` — 내 레벨과 스탯 (M8-07b, PLAN §4.18)

- `next`: 다음 레벨까지 = `base + perLevel × 지금 레벨`. 레벨은 저장하지 않고 경험치에서 센다(식을 바꾸면 옛 저장의 레벨도 따라 바뀐다).
- `xp`: 한 일마다 얻는 경험치. `round`는 [못한 판, 잘한 판], `quest`는 등급 순서마다 `perGrade`씩 올라 `max`까지, `first`는 제 손으로 처음 얻은 물건·처음 만든 음식·새 동료(산 물건은 치지 않는다).
- `stats[]`: `id`(`might`·`body`·`nimble`·`craft`·`eye`, 저장에 남으므로 바꾸지 않는다), `lines`(화면 문구 — 수치를 바꾸면 함께 고친다), `per`(한 점마다: `mul`은 배율에, `add`는 값에 더하고 `cap`에서 멈춘다), `talents`(`at` 점수에 닿으면 켜지는 `effects`).
- 재주는 모두 능력치다(`combat.stoneDelay`·`combat.heavyStop`·`combat.heavyEcho`·`combat.steady`·`combat.endure`·`combat.dashes`·`combat.counter`·`combat.dashCut`·`supply.save`·`workshop.extraBatch`·`workshop.firstUp`·`luck.firstMul`·`haggle.insight`…). 장비·펫·음식에 같은 능력치를 붙이면 같은 재주가 생긴다.

### `fame.json` — 분야 명성과 비법 행위 (M8-07d, PLAN §4.20)

- `points`: 자랑거리마다 오르는 명성. `first`는 그 종류를 처음 얻었을 때, `again`은 다시 얻었을 때(등급별). `fine`은 품질 `fineQuality` 이상인 것을 만들거나 거두었을 때, `quest`는 그 분야 물건 의뢰를 마쳤을 때, `boss`는 우두머리를 이겼을 때. 처음이 아닌 자랑은 하루에 `repeatPerDay`까지만 오른다.
- `tiers[]`: 낮은 단부터. `title`의 `{0}`은 분야 이름, `min`은 필요한 명성, `offer`는 이름 보고 온 의뢰가 하루에 붙을 확률과 보수 배율.
- `fields[]`: `id`(`fame.*`, 저장에 남으므로 바꾸지 않는다), `jobs`(이 노가다에서 얻은 귀한 것), `categories`(이 분류 물건의 의뢰), `tricks[]`(1단부터 차례로 배우는 비법 행위의 이름과 설명. 규칙은 코드에 있다).
- 다른 파일에 있는 값: 낚시 `params.chum`(밑밥에 모이는 그림자), 농사 `seeds`(`minCare` 넘게 돌본 칸만 씨로, `max` 단계, 단계마다 `yieldPer`·`luckPer`), 짐 `params.treasure`(보물 짐이 올 확률 [평판 0, 평판 최대]과 덤으로 더 받는 품삯 배율), 흥정 `params.collector`(귀한 것 모으는 이. `chance`는 레어 이상을 가졌을 때 올 확률 [평판 0, 평판 최대]).

### `legends.json` — 전설과 실마리 (M8-07f, PLAN §4.22)

- `chance`: 세 조건이 맞은 판에서 만날 확률 `base`와 못 만날 때마다 더하는 `perMiss`. `book`: 도감에 적히는 수첩 이름.
- `fame[]`: 그 분야가 이 단에 오를 때마다 실마리 하나. `fameAll`: 이 단에 오르면 남은 실마리 모두.
- `legends[]`: `id`(`legend.*`, 저장에 남으므로 바꾸지 않는다), `item`(전설 등급 물건), `job`, `site`(자리. 밭은 `plots` 칸 수), `power`(낚시: 낚싯대가 버텨야 하는 힘), `when`(`moon`·`weather`·`rainbow`·`fromHour` 가운데 하나 이상), `how`(`bait` 미끼 / `trick` 배워야 하는 단 / `moss`+`care` 거름과 돌봄 / `breath`+`row` 남길 숨과 문의 깊이).
- 글: `clues[4]`(소문·자리·때·방법 실마리), `exact[3]`(다 모으면 적히는 자리·때·방법), `omen`(징조), `miss[3]`(그 조건만 어긋났을 때).
- `farm.json`의 `moss`(거름 물건, `yield` 수확량, `luckMul` 귀한 싹), `pairs[]`(섞어 심기 짝. `yield`·`care`·`luckMul`·`days` 가운데 돕는 것 하나), `graft`(접붙이기 확률 `base`와 못 될 때마다 `perMiss`).

### `neighbors.json` — 이웃과 부탁 (M8-01b, PLAN §4.13. 호감 M8-07e, §4.21)
- `bond`: 한 일마다 오르는 호감 — `favor`(부탁 하나), `quest`(그 이웃네 의뢰 하나), `fame`(분야 명성이 한 단 오름. 넉살은 장사 평판이 처음으로 한 단 오름), `show`(귀한 것을 처음 보여 줌). `hearts`: 하트 다섯이 차는 호감. 내려가는 일은 없다.
- `people[]`: `id`(`neighbor.*`), `name`·`role`·`emoji`, `look`(옷·모자), `region`, `path`(걸어 다니는 꺾인 점들. 점과 점 사이가 모두 걸을 수 있는 땅이어야 한다 — `walk.test.ts`가 확인), `unlock`(만나는 조건), `later`(다음 부탁까지 하는 말), `friend`(다 들어준 뒤 하는 말).
- `favors[]`: `ask`(부탁), `thanks`, `needs[]`(`items` 가운데 아무거나 섞어 `qty`개. 품질은 따지지 않고 적힌 차례·오래된 것부터 낸다), `withPet`(동료와 함께), `lost`(`item`이 `site` 산길의 `❗` 길에 나온다. 그 물건은 `keep`이어야 함).
- `field`(분야 명성 `fame.*`, 없으면 null = 장사 평판), `loves`(보여 주면 좋아하는 물건 갈래), `clients`(이 이웃네 의뢰인. 모든 의뢰인은 이웃 꼭 하나와 이어져야 한다), `hearts[5]`(하트마다 들려주는 `text`, 셋째에는 `gift` 단골 값).
- `reward`: 마지막 부탁 뒤의 능력. `effects`는 능력치 효과 DSL.
- 능력치: `gear.engrave`(버릇 새기기), `explore.secret`(숨은 자리), `explore.tonic`(쓰러지면 `job.hours`만 잃음), `workshop.kitchenBatch`, `fishing.nightBoat`(해 진 뒤 하루 한 번 0시간 낚시), `haggle.ask`(한 판에 마지막 값을 묻는 횟수), `home.shelf`(전시대 칸), `price.*`(단골 값 배율: 도구·장비·준비물·씨앗·마당·설비·임대료).
- 해금 조건의 기록 이름으로 `rounds.<노가다>`(직접 한 판)와 `favors.<이웃>`(들어준 부탁)을 쓸 수 있다.
- `gear.json engrave`: `slot`(새길 수 있는 자리), `moneyRatio`(무기 값의 비율), `items`(재료), `traits[]`(`charge`·`heavy`·`throw`·`throwCooldown` 배율). `jobs/explore.json params.secret`: `nodes`(궤짝 수), `qtyMul`, `rareChance`.

### `quests.json` — 의뢰 게시판 (M2-08)

게시판은 저장 시드와 날짜로 정해지고 저장하지 않는다. 맡은 의뢰만 내용(수량·보수·기한)을 저장에 적어 둔다(저장 v3 `quests.active[]`) — 데이터를 바꿔도 이미 맡은 의뢰는 그대로다.

| 필드 | 설명 |
|---|---|
| `unlock` | 게시판 해금 조건 |
| `perDay` | 하루에 붙는 의뢰 수 `[최소, 최대]`. 해금된 틀에서 `weight` 비중으로 겹치지 않게 뽑는다 |
| `maxActive` | 동시에 맡을 수 있는 의뢰 수 |
| `rewardRound` | 보수를 이 단위(냥)로 반올림 |
| `reputation` | `complete`(납품 때 평판 +), `fail`(기한 지남·포기 때 평판, 0 이하). 평판 범위는 `reputation.json` |
| `clients[]` | 의뢰인: `id`(`client.` 접두어), `name`, `emoji` |
| `templates[]` | 의뢰 틀: `id`(`quest.` 접두어), `client`, `item`, `unlock`, `weight`, `qty`(수량 구간), `days`(기한 구간, 맡은 날이 1일째), `rewardMul`(보수 배율 구간, 1보다 커야 함) |

- `region`: 게시판이 있는 지역. 여기서만 맡고 납품하고, 보수도 이 지역 기준가로 정한다(M4-01). 밭도 `farm.json region`에서만 심고 거둔다.
- 보수 = 수량 × 지역 기준가(시세 변동·사건과 무관) × 배율(구간에서 시드로) × 능력치 `quests.rewardMul`(평판 단계, M2-09), `rewardRound` 단위 반올림.
- `gift`(선택, M5-07): 납품하면 덤으로 받는 물건과 수. 맡은 의뢰에 적어 두지 않고 틀에서 읽는다.
- 이름 보고 온 의뢰(M8-07d): 이름난 분야마다 그날 게시판에 없는 그 분야 틀 하나가 더 붙는다. `named: true`인 틀은 여느 날 게시판에는 나오지 않고 이때만 나온다(음식). `tier`는 받아 주는 음식의 가장 낮은 등급이고, 보수도 그 등급의 재료 값으로 정한다. 맡으면 저장의 `minTier`에 적는다(0 = 아무거나).
- G3 틀(마른 고등어·마른 망둑어·오이지·김치·무·감자)은 공방·밭에서 나는 물건을 찾는다(보수 배율 1.35~1.7).
- 같은 틀의 의뢰 내용은 그날 등급과 상관없이 같다(틀마다 따로 난수를 뽑는다). 등급이 오르면 새 틀이 게시판에 섞인다.
- 납품은 상하지 않은 재고에서 오래된 것부터 꺼낸다. 맡기·납품·포기에는 시간이 들지 않는다.
- 기한 = 맡은 날 + `days` − 1일. 그날 밤 정산(9단계 '의뢰')까지 납품하지 않으면 실패로 평판이 `fail`만큼 바뀐다(벌금 없음). 평판이 주는 효과는 `reputation.json`.
- 의뢰 틀을 더 쓰지 않으려면 지우지 말고 `weight`를 아주 작게 하거나 `unlock`을 닫는다(저장의 맡은 의뢰가 틀 ID를 참조).

### `reputation.json` — 평판 단계 (M2-09)

| 필드 | 설명 |
|---|---|
| `min`·`max` | 평판 범위(0을 포함). 저장의 `player.reputation`은 이 안으로 잘린다 |
| `tiers[]` | 단계: `id`(`rep.` 접두어), `name`, `min`(이 값 이상이면 이 단계), `effects`(효과 DSL — **지금 단계의 효과만** 적용), `note`(화면 설명). `min` 오름차순, 첫 단계의 `min` = 범위 `min` |

평판이 오르는 길: 의뢰 납품. 내리는 길: 의뢰 실패·포기, 좌판 바가지(`jobs/haggle.json` `params.gouge`). 단계 효과에 쓰는 능력치: `haggle.customers`, `haggle.priceMul`(손님 지불 의사 배율), `quests.rewardMul`(새로 붙는 의뢰 보수 배율 — 이미 맡은 의뢰는 그대로).

### `mastery.json` — 숙련도와 빠른 작업 (M2-09)

| 필드 | 설명 |
|---|---|
| `quick.ratio` | 빠른 작업이 주는 몫: 최근 판 평균 × 이 배율 |
| `quick.recentRounds` | 자리마다 기억하는 최근 판 수 |
| `quick.minRecent` | 빠른 작업에 필요한 최근 판 수(`recentRounds` 이하) |
| `quick.excludeTags` | 빠른 작업에서 빼는 물건 태그(희귀품 `rare` — 최고 성과는 직접 플레이로만) |
| `jobs[]` | 노가다마다 `job`(노가다 ID, 겹치지 않음), `levels[]` |
| `levels[]` | `xp`(이 판 수부터, 오름차순), `name`, `effects`(오른 단계의 효과가 모두 쌓임), `quick`(true면 이 단계부터 빠른 작업 — 노가다마다 하나까지, 흥정에는 둘 수 없음) |

- 경험치 = 직접 끝낸 판 수(`jobs.mastery[노가다 ID]`). 빠른 작업은 경험치를 주지 않는다.
- `firstRound`(M8-02a): 하루 첫 판 덤. `rate` = 노가다 ID → 그날 처음 직접 한 판에서 더 얻는 비율(없으면 덤 없음), `excludeTags` = 늘지 않는 물건의 꼬리표. 오늘 직접 한 판 수는 저장의 `today.jobs`.
- 최근 판 기록(저장 v4 `jobs.recent["노가다/자리"]`)은 **소모품을 쓰지 않고 팔지도 않은** 직접 한 판만 남긴다(미끼·화약으로 불린 판이 빠른 작업 기준이 되지 않게).
- 빠른 작업 보상: 물건마다 평균 × `ratio`의 정수 부분 + 소수 부분은 (시드·날짜·시각·자리) 난수로 올림, 품삯은 내림. 판과 같은 게임 시간이 들고, 시작 조건(시간·창고·날씨·도구)은 판과 같다.

`items.json`의 `rare` 태그: 참돔·감성돔·자수정 원석·옥 원석(빠른 작업에서 빠짐).

## 콘텐츠 추가 절차

예: 새 어종 가자미를 나루터 앞에 추가한다.

1. `items.json`에 물건을 추가한다.
   ```json
   { "id": "fish.flounder", "name": "가자미", "emoji": "🐟", "category": "fish",
     "basePrice": 55, "perish": "fresh", "volume": 1, "tags": ["sea"] }
   ```
2. `jobs/fishing.json`의 `zone.dock` `catches`에 추가한다.
   ```json
   { "item": "fish.flounder", "weightNear": 5, "weightFar": 7, "power": 2 }
   ```
3. `npm run validate:data` → (M1-16 이후) `npm run sim:quick`으로 밸런스 목표치 확인.
4. 커밋. 코드 수정은 필요 없다.

새 종류의 파일(예: `events.json`)이나 새 필드를 추가할 때는 `schema.ts`·`validate.ts`·`raw.ts`와 이 문서를 함께 고친다.
