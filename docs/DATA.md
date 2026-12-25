# DATA — 콘텐츠 데이터 형식

게임의 콘텐츠(물건·노가다·도구·지역·등급)와 밸런스 수치는 모두 `src/data/*.json`에 있다. 코드는 규칙만 알고, 이름과 숫자는 데이터에서 읽는다.

- 형식 정의: `src/data/schema.ts`(zod) — 이 문서와 다르면 스키마가 기준이다.
- 교차참조 검사: `src/data/validate.ts` — 없는 ID, 중복, 분류 규칙, 등급 순서·순환, 코어 필수 능력치.
- 검사 명령: `npm run validate:data` (`npm run check`에 포함). 단위 테스트 `src/data/validate.test.ts`가 일부러 틀린 데이터가 걸리는지 확인한다.
- JSON에는 주석을 쓸 수 없으므로, 설명이 필요하면 `"note"` 필드를 쓴다(대부분의 항목에 허용).
- `talk.json`(마을 사람의 말)·`nicknames.json`(별명)은 첫 화면에 필요 없어 `schema.ts` 밖이다. 형식은 `src/data/talk.ts`, 때(`WHEN`)는 `core/talk.ts`, 별명의 셈은 `core/nicknames.ts`, 가리키는 ID는 `core/talk.test.ts`가 본다. 한마디는 말풍선 두 줄(약 38자)까지.
- `diary.json`(그림일기 서른 장의 글, M9-50a)도 첫 화면 밖이다. 형식은 `src/data/diary.ts`, 처음 해낸 때는 `core/diary.ts`, 그림은 `world/diaryArt.ts`. 큰 날씨(태풍·가뭄·풍년)는 `world.json`의 `big`이고 규칙은 `core/bigWeather.ts`: 정해진 날씨 카드에 이름만 얹는다.
- `courtCases.json`(고을 원님의 다툼)도 첫 화면 밖이다. 형식은 `core/courtCases.ts`. `tag`는 '무엇:어떻다' 꼴이고 물증과 구경꾼(`to: 2`)의 것은 사실, 두 사람의 것은 주장이다. 묻기 전에는 드러나지 않고 물음 넷 가운데 셋을 어떻게 골라도 답이 하나인지는 `core/court.test.ts`가 본다. 원님 자리·철마다 고르는 둘은 `court.json`, 그 글은 `ui/courtText.ts`, 그림과 자리는 `world/court.ts`.
- `overheard.json`(이웃 둘이 나누는 말)·`feast.json`(내가 여는 잔치: 음식 갈래, 놀이·꾸밈 값, 이웃의 입맛)도 같은 까닭으로 `schema.ts` 밖이다. 형식은 `src/data/talk.ts`·`src/data/feast.ts`, 규칙은 `core/talk.ts`·`core/feast.ts`, ID 검사는 `core/feast.test.ts`
- `sail.json`(내 배로 바다의 섬 열과 맞바꾸기, M9-60a)도 첫 화면 밖이다. 형식은 `src/data/sail.ts`, 규칙은 `core/sail.ts`, 글은 `ui/sailText.ts`, 판은 `minigames/sail`(바다 `index.ts`, 섬에 내린 뒤 `visit.ts`, 그림 `art.ts`). 섬에서 받는 집 장식만 `fete.json`의 `isles`. 맞바꾸는 두 쪽의 값은 `core/sail.test.ts`가 본다(주는 쪽이 더 비싸면 안 된다)
- `palace.json`(바닷속 용궁, M9-60b)도 첫 화면 밖이다. 형식은 `src/data/palace.ts`, 규칙은 `core/palace.ts`, 말은 `ui/palaceText.ts`, 판은 `minigames/palace`. 다 밝히면 받는 집 장식만 `fete.json`의 `palace`
- `sand.json`(모래 고장, M9-60c)도 첫 화면 밖이다. 형식은 `src/data/sand.ts`, 규칙은 `core/sand.ts`, 말은 `ui/sandText.ts`, 판은 `minigames/sand`. 물로 바꾸는 집 장식만 첫 화면 쪽 `sandPieces.json`
- `frost.json`(얼음 고장의 사람·물고기·단계, M9-60d)도 첫 화면 밖이다. 형식은 `src/data/frost.ts`, 규칙은 `core/frost.ts`, 글은 `ui/frostText.ts`. 다 데우면 받는 등불만 첫 화면 쪽 `frostPiece.json`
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
| `{ "sky": "sky.sea_road" }` | 오늘이 그 하늘의 날(M8-06d) |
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

**`src/data/schema.ts`의 주석을 본다.** 파일마다 스키마가 하나씩 있고 필드마다 설명이 붙어 있다. 같은 설명을 여기에 또 적지 않는다(둘이 어긋난다). 뜻이 뚜렷하지 않은 필드를 더하면 스키마에 주석을 단다.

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
3. `npm run validate:data` → 걸린 목표를 `npm run sim:focus -- <목표 ID>`로 확인.
4. 커밋. 코드 수정은 필요 없다.

새 종류의 파일(예: `events.json`)이나 새 필드를 추가할 때는 `schema.ts`(필드마다 주석)·`validate.ts`·`raw.ts`를 함께 고친다.
