# PROGRESS — 진행 상황

> 새 세션은 `CLAUDE.md`의 재개 절차대로 이 파일의 **진행 중인 작업과 상태**, **다음 할 일**과 `git log --oneline -15`를 먼저 확인한다.
> 작업 하나를 끝낼 때마다, 세션을 끝낼 때, 사용 한도가 다가올 때 이 파일을 갱신하고 커밋·push한다.
> 최종 갱신: 2026-12-22 · M5 마감·설비·마을 사업(v0.5.0), 다음은 M6-03 먼물섬 · 세션 브랜치 `claude/gallant-maxwell-svzv1u`

## 현재 마일스톤
**M1 핵심 루프 최소 버전** (`docs/PLAN.md` §8) — 세션 작업 완료(앱 버전 0.1.0, 배포판 `v0.1.0 · fcf9da8` 확인), 완료 기준 9번(사용자 실기기 확인, B-5)과 태그(B-6)만 남음
**M2 노가다 다양화** — 세션 작업 완료(앱 버전 0.2.0), 완료 기준 5번(사용자 실기기 확인, B-5)과 태그(B-7)만 남음
**M3 가게·농사·제작** — 세션 작업 완료(앱 버전 0.3.0), 실기기 확인(B-5)과 태그(B-8)만 남음
**M4 지역 확장·일꾼** — 세션 작업 완료(앱 버전 0.4.0), 실기기 확인(B-5)과 태그(B-9)만 남음
**MV 걸어 다니는 2D 마을** — 완료(앱 버전 0.4.6)
**M5 탐험·전투·동료** — 세션 작업 완료(앱 버전 0.5.0), 실기기 확인(B-5)과 태그(B-10)만 남음
**M6 마을 사업·엔딩** — 진행 중
- M0 계획 수립 완료, 2026-12-14 사용자 승인

## 마지막으로 완료한 작업
- M5-08·M6-01·M6-02 탐험형 봇과 M5 마감, 설비, 마을 사업 (2026-12-22): **탐험형 봇**(`sim/adventure.ts` — 장비·강화·동료·산길, 목표 5개), G4 심사를 순자산 → 번 돈 10만으로. **마을 사업소**(광장 `place.works`, `ui/windows/works.tsx`): 설비 4종(어선·광구 지분·온실·자동 건조장)과 마을 사업 5종(다리·장터 지붕·얼음 창고·등대·축제) — 돈과 물건을 나누어 내면 공사장 → 완공으로 마을 그림이 바뀜(`world/works.ts`), 배당·효과. G6 장터 어른(번 돈 65만·바위굴·사업 3건). 저장 v12(`works`). 시뮬 봇이 설비·사업에 투자(`sim/worksBot.ts`). E2E `works.spec.ts`
- M5-07 장비 재료 의뢰 (2026-12-22): 의뢰 틀 9개(털뭉치·가시·이끼·물비늘·등딱지·이무기 비늘을 사 주는 의뢰와, 납품하면 엄니 조각·안개 구슬을 덤으로 주는 의뢰 `gift`), 의뢰인 사냥꾼·솜틀집. G4 조건 재점검은 M5-08 탐험형 봇으로
- M5-06 물길 바위굴 (2026-12-22, **사용자 지시 "5~6단계 콘텐츠 추가까지 쭉 밀기"** — M5·M6 남은 작업을 중간 승인 없이 이어서 하고, 마음에 안 드는 것은 해 본 뒤 고친다. 섬 물질 M6-04도 승인으로 봄): 물빛나루 바닷가 바위굴(`trail.grotto`, 그림 `cave`), 새 적 꽃게·문어·자라, 우두머리 여울 이무기, 전리품 3종, 5단계 장비 강화 재료, 등급 G5 큰상인(번 돈 40만·안개골 우두머리·일꾼 4명), 조건 DSL `boss`·기록 `workers.count`
- M5-05 동료 (2026-12-22, 사용자 지시 "동료 만들기"): 동물 5마리(`pets.json`), 산길 만남 장면(먹이 주기), 마을 '동료 마당'(`ui/windows/yard.tsx`, 먹이·단계·데리고 다니기·동료 집·놀이터), 뒤따르는 동료(`world/scene.ts`), 싸움 재주(동료 단추 F, `core/duel.ts` stepPet), 마을 도움, 저장 v11(`pets`). E2E `pets.spec.ts`
- M5-03 장비·M5-04 탐험 (2026-12-22, 사용자 지시 "장비 탐험 만들기"): 대장간 2곳(`ui/windows/smith.tsx`, 무기 15·갑옷 5, 강화 +5, `gear.json`), 산길 2곳(`ui/windows/trail.tsx`, `minigames/explore`, `jobs/explore.json`), 우두머리 2(첫 승리: 솔재 길 −1시간 / 짐 +20칸), 화약 던지기, 저장 v10(`gear`·`explore`·기록 `money.earned`), 할 일 표시 2종, 탐험 봇 `npm run sim:explore`. M5-06·07 가운데 우두머리 둘과 여는 때도 함께 끝냄
- MV-07 스틱과 행동 단추 (2026-12-22): 왼쪽 스틱(`gfx/stick.ts`), 오른쪽 공격·구르기·던지기·사용(`ui/village/Hud.tsx` ActionPad)을 마을과 전투에 같은 자리로. 마을 몸짓 `world/acts.ts`, 전투 돌 던지기 `core/duel.ts`. 지도·가방 단추는 위로. 넓은 화면에서 전투 판이 창에 갇히던 것 고침
- MV-01~06 2D 마을 전환 (2026-12-22): 글·버튼 메뉴 화면을 모두 없애고, 밀짚모자 주인공이 물빛나루·솔재를 걸어 다니며 가게에 들어가는 게임으로 바꿈. 지도 데이터 `maps.json`(장소 29곳), 걷기·길찾기 `src/world`, 장소 창 `src/ui/windows`, 틀 `src/ui/village`. 계절·날씨·밤·장날·심은 작물·내 가게 진열·일꾼이 마을에 보임. 할 일 안내(`core/todo.ts`)를 누르면 그곳으로 걸어감. 판 안의 사람(낚시꾼·짐꾼·손님)도 같은 그림. 경제 규칙·저장 구조(v9)는 그대로. 단위 618, E2E 247 통과
- M4-08 M4 마감 (2026-12-22): 시뮬 봇이 G4에서 보따리 장사(하루 왕복 한 번, `sim/tradeBot.ts`)·일꾼 고용·운송 수단 구매를 함. 평판이 모자라면 가게를 알맞은 값에 열어 올림. 전체 시뮬 기본을 시드 30 × 80일로, 목표 6개 추가 — 23/23 통과(G4 50일, 교역 비중 28%, 첫 일꾼 회수 2.5~8.4일). 이 과정에서 찾은 문제를 고침: 일꾼이 손해라 고용비·일당 낮추고 회복률 올림, 솔재 창고가 좁아 광부가 채우면 짐을 못 들이던 것(창고 비율 0.5 → 1), 운송 수단 값 내림. 완료 기준 1~3과 4의 마이그레이션·E2E 확인, 실기기 확인은 B-5. 앱 버전 0.4.0
- M4-07 G4 승급·해금 (2026-12-22): 심사 조건 = 순자산 9만 + 평판 20 + 판 제작품 50개, 심사비 8천 냥. 조건 DSL에 `reputation`, 기록 `crafts.sold`(공방에서 만든 물건을 장터·흥정·가게·의뢰로 넘긴 수, 저장 구조 변화 없음). 시뮬 목표 'G4 도달일 중앙값 40~55일' 추가, 봇은 평판이 모자라면 확실한 의뢰만 맡고 가게 값을 알맞게 매김. 단위 +3
- M4-06 대장간·목공방 (2026-12-22): 솔재 대장간(못·낫·놋그릇·은비녀·금가락지)과 물빛나루 목공방(걸상·소반·참나무 궤) — 설비 도구 4개(한 판 2·4묶음), 새 시장 분류 '세간·연장', 레시피 8개, 의뢰 3개, 대장간 일손 일터. 공방 미니게임을 그대로 쓰고 설비마다 공정(쇠 달굼·다듬새)이 다름. 코드 추가 없이 데이터로만. 단위 +1
- M4-04 일꾼·M4-05 자원량 (2026-12-22): 일터 4곳(앞바다 어장·너른 들·솔재 광맥·공방 일손)에 G4부터 최대 6명 고용. 밤마다 흔한 물건을 그 지역 창고에 쌓고(차면 멈춤) 일당을 받음, 오래 일하면 숙련(10일·30일). 한곳에 몰리면 자원량이 줄어 1인 생산이 떨어지고 쉬면 회복. 공방 일손은 정해 준 레시피를 창고 재료로 만듦. 일당을 못 주면 늦게 온 일꾼부터 그만둠. 화면은 마을 '일꾼' 카드와 정산 리포트. **저장 v9**(`workers`·`resources`, fixture `v8.json`). 단위 +9, E2E `workers.spec.ts`, 전체 E2E 221 통과
- M4-09 천천히 누른 탭 무시 고침 (2026-12-22): 판에서 0.3~0.5초로 누르면 탭도 길게 누르기도 아니라 무시되던 틈을 없앰(탭 인정 0.5초까지). 밭 돌보기·공방·흥정 '다음 손님'은 더 길게 눌러도 탭으로 받음. 전체 E2E 215 통과
- M4-03 운송 수단과 보따리 장사 화면 (2026-12-22): 도구 칸 `slot.vehicle`(장사 수레 80칸 9천 냥, 달구지 200칸·1시간 단축·운임 −20% 2만8천 냥), 두 곳 시세 견주기 표(마지막으로 본 값 + 3일마다 5가지를 싣는 소식지), 실을 짐마다 그곳 값과 '팔면 받을 돈(어림)'. 솔재 시세 배율·운임 조정. 단위 +3, E2E 보강
- M4-02 솔재 콘텐츠 (2026-12-22): 특산물 6종(도라지·더덕·잣·말린 버섯·소나무·참나무 목재, 새 시장 분류 `herb`·`wood`, 솔재 장터에서만 사들임 `regions[].specialties`), 솔재 막장(금광석·홍옥 원석), 통나무 짐·솔재 좌판, G4 의뢰 틀 5개. 특산물은 솔재가 열리기 전 시세표에 안 보임. 헷갈리지 않게 기존 G2 층 이름을 '뒷산 깊은 층'으로 바꿈(ID 그대로). 시뮬을 여러 프로세스로 나눠 돌림(빠른 모드 60초 → 28초, 결과 같음)
- M4-01 지역 시스템 일반화 (2026-12-22): 재고를 지역마다 따로 보관(`inventory` = 지금 있는 지역, `depots` = 다른 지역), 액션 `travel/go`(짐 고르기·시간·운임·적재량, `core/region.ts`), 솔재 지역 데이터(4시간, 생선·가공품 비쌈, 광석·원석 쌈)와 임시 G4 등급(순자산 40만 — M4-07에서 확정). 가게는 주인이 없어도 가게 지역 창고에서 팔고, 의뢰·밭은 물빛나루에서만. **저장 v8**(`depots`·`visits`, fixture `v7.json`). 화면 `#/trade`(마을·장터에서 여는 '보따리 장사'), 상태줄 지역 표시. 단위 +6, E2E `trade.spec.ts`
- M3-10 M3 마감 (2026-12-17): 시뮬 확장 — 균형형이 밭(씨앗값을 예금에서 꺼냄, 가진 설비로 가공할 값까지 보고 작물 고름)·공방(설비 회수 기간 12일, 하루 재료 공급 추정, 가공 이익이 노가다 한 판보다 크면 하루 2판까지)·가게(썩지 않는 물건을 이익 최대 값에 진열, 기대 이익이 임대료+일당 × 1.3이면 열고 나흘 손해면 닫음)를 씀, 노동형도 의뢰를 맡음, 새 봇 **차입형**. 목표치 `gradeDay.median`·`gradeDay.reachRate`·`minDays`, 리포트 'G3 콘텐츠' 표. 전체 시뮬(60시드×60일) 17/17 — G3 중앙값 25일, 차입형 1.21(빌린 돈 0: 레버리지 지배 없음). 저장 fixture 형태·내용 검사를 v1~v6 전부로, E2E v4 불러오기. 앱 버전 0.3.0. check·전체 E2E 통과
- M3-09 G3 승급·해금·의뢰 확대 (2026-12-17): 조건 DSL `record`(누적 기록, `statIds.ts RECORD` — 지금 `quests.completed`), G3 조건 = 순자산 4만 + 완료한 의뢰 8건, 마을 등급 카드에 '완료한 의뢰 5 / 8' 진행 막대. 승급 안내가 기능도 보임(`Unlocks.features` — 은행·정기예금·대출·의뢰·밭·가게, '새 기능: 대출' 등). G3 의뢰 틀 6개(공방 가공품 4·밭 작물 2). 저장 구조 변화 없음. 단위 +3(DSL·G3 심사·G3 의뢰 틀), E2E `town.spec.ts` 1개
- M3-08 대출 (2026-12-17): `bank.json loan`(하루 1% 단리·기한 14일·이자 상한 50%·최소 1천 냥·신용 4단계 — 모든 단계 이율 > 예금 최고 이율을 데이터 검증), 능력치 `bank.loanRatio`(G3 +0.5). 코어 `core/loan.ts`(한도 = 순자산 × 비율 × 신용 배율, 정산 5단계 이자·연체 → 신용 −1·기한 미룸, 압류 없음), 액션 `bank/borrow`·`bank/repay`(이자부터, 하룻밤 이상 빌려 기한 안에 다 갚으면 신용 +1), 순자산에서 대출을 뺌. **저장 v7**(`bank.loan`·`bank.credit`, 리포트 `loanInterest`·`loanOverdue`, fixture v6). 화면: 마을 대출 카드(`LoanCard`), 정산 리포트 대출 이자·연체 알림(하루 손익에 반영), 재산 화면 대출 줄. 단위 9, E2E `loan.spec.ts` 2개. 레버리지 시뮬은 M3-10
- M3-07 가게 보기 (2026-12-17): 흥정 미니게임 재사용 — `jobs/haggle.json` 자리에 `shop` 필드(골목·큰길 가게 보기), 그 가게를 빌려야 시작(`stallBlock` → `no-shop`), 진열 칸 = 가게 칸 수(`haggleSlotsAt`), 손님 += `shop.json tending.extraCustomers` × 유동 인구(`shopExtraCustomers`). 일터 흥정 카드가 자리별 칸·손님 수를 보이고 빌리지 않은 가게 자리는 '가게를 빌리면 열림'. 마을 가게 카드에 가게 보기 안내. 시뮬 봇은 가게 보기 자리를 고르지 않음. 단위 2, E2E 1
- M3-06 가게 (2026-12-17): 데이터 `shop.json`(자리 2·점원 일당·판매 모델·평판 규칙), 평판 단계에 가게 손님 배율(능력치 `shop.customersMul`). 코어 `core/shop.ts` — 정산 1단계 자동 판매(포아송 손님, 진열 칸 고르기, 지불 의사 로그정규, 창고 재고에서 오래된 것부터, 판매 압력), 6단계 임대료·일당(현금 → 예금, 모자라면 가게 비움), 평판(적정 값 +1·바가지 −2), `expectedSlotSales`(가격-이익 곡선). 액션 `shop/rent`·`close`·`set-slot`·`clear-slot`·`hire`·`fire`(시간 0). **점원 고용을 M3-07에서 앞당김**. **저장 v6**(`shop`, 리포트 `shop`, fixture v5). 화면: 마을 가게 카드(`ShopCard` — 자리·진열 칸 편집·점원·판매 보고서), 정산 리포트 가게 줄. 시뮬 목표 `shop.optimum`(66개 모두 최적 1.3배). 단위 12, E2E `shop.spec.ts` 2개
- M3-05 공방 작업 미니게임 (2026-12-17): 턴제 공정 맞추기 — 6차례, 손질 3가지(이번 변화 + 다음 차례 이어짐), 저절로 변하는 양·목표 구간이 처음부터 보임, 평균 점수 → 품질(보통~명품). 코어 `core/jobs/workshop.ts`(계획·재생·품질), `JobReward.quality`·`consumeFilter`(상한 재료 제외), `startBlock`에 자리 ID. 장면 `minigames/workshop`(버튼·←→+Space), 일터 공방 카드 `WorkshopCard`(레시피·재료/설비 확인·묶음 수), 결과 카드 품질·점수, 플레이 기록. 봇 `sim/workshopBot.ts`(몇 수 앞 탐색). 단위(코어 8·장면 3), E2E `workshop.spec.ts`. 시뮬 봇의 공방 사용은 M3-10
- M3-04 공방 데이터 (2026-12-17): PLAN §4.3 ⑥ 미니게임을 턴제 공정 맞추기로 바꿈(사용자 원칙). `jobs/workshop.json`(설비 2·레시피 8), 설비 = 도구점 '건조대'·'부엌' 칸 도구 4개(묶음 1·2, 능력치 `workshop.rackBatch`·`kitchenBatch`) — 저장 구조 변화 없음, 가공품 8종(`craft` 분류), 품질 명품(×1.8). 코어 `core/workshop.ts`(묶음 수·재료 확인·상한 재료 제외·부가가치), 거부 사유 `no-facility`, 안내 문구. 단위 `core/workshop.test.ts`(레시피 데이터만으로 새 제품 — M3 완료 기준 3)
- M3-03 밭 돌보기 (2026-12-17): 사용자 원칙에 맞춰 PLAN §4.3 ⑤를 턴제 퍼즐로 바꿈 — 5×5 밭, 손 10번, 누를 때마다 한 차례(벌레 이동·잡초 성장이 미리 보임), 점수 = 아무것도 안 했을 때 대비 줄인 피해. 데이터 `jobs/farmcare.json`, 코어 `core/jobs/farmcare.ts`(계획·재생·점수), `JobReward.care` → `farm.applyCare`(자라는 칸마다 그날 몫, 하루 최고 점수), 시작 조건 `nothing-to-tend`. 장면 `minigames/farmcare`(마우스·터치·키보드), 밭 카드 '돌보기'·돌봄 평균·예상 품질, 안내 문구, 플레이 기록. 시뮬 봇 `sim/farmcareBot.ts`·프로필 `farmcare.mistake`. 저장 구조 변화 없음. 단위(코어 10·장면 4), E2E `farm.spec.ts` 돌보기 1개
- M3-02 농사 (2026-12-17): 데이터 `farm.json`(작물 6)·물건 `crop.*` 6·시장 분류 `crop`·신선도 `produce`·품질 배율 `market.json quality`, G3 등급(순자산 4만, 밭 4칸 — 나머지 조건은 M3-09). 코어 `core/farm.ts`(파종 때 씨앗+땅세 선납, 성장은 날짜 함수, 정산 `cropStep`이 시든 작물 처리, 돌보기 점수 → 수확량·품질), 액션 `farm/sow`·`farm/harvest`, 품질을 판매·재고 가치·흥정에 반영. **저장 v5**(`farm`, 리포트 `cropsWithered`, fixture v4). 화면: 일터 밭 카드(`FarmCard`), 장터 품질 배지, 정산 리포트 시든 작물. 시뮬 봇 `tendFarm`. 단위 `core/farm.test.ts`, E2E `farm.spec.ts`
- M3-01 계절 시스템 (2026-12-17): `game.json` 계절마다 `desc`·`prices[]`(시세 배율)·`catches[]`(제철 어종), 코어 `calendar.ts` `seasonPriceMultiplier`·`seasonCatchMultiplier`·`daysUntilNextSeason`, 시세 `priceOn`에 계절 배율, 낚시 판 계획에 제철 배율. 화면: 오늘 카드·장터 계절 줄(`SeasonLine`), 낚시 카드 제철 고기, 시세표 '계절 값 ±%', 정산 리포트 새 계절 알림. 저장 구조 변화 없음. 단위 `core/season.test.ts`, E2E `season.spec.ts`
- M2-16 도구·소모품 설명 (2026-12-17, 사용자 피드백): `tools.json` 칸·도구·소모품에 `desc`(필수 — 빠지면 검증 실패, 단위 테스트 4개), 도구점(칸: 쓰는 곳 + 칸 설명, 카드: 설명 + 능력치)·소모품 가게(설명 + 쓰는 곳)·재산 화면(가진 도구 설명). 등불 = 판 시작 때 안전한 칸을 미리 파 숫자 단서를 먼저 줌. E2E `town.spec.ts`에 설명 확인 추가. DATA.md 갱신
- M2-15 노가다 시작 전 안내 (2026-12-17, 사용자 피드백): `ui/components/JobGuideDialog.tsx`(목표·핵심 3줄·조작 PC/폰·팁·자세한 설명), 처음 '한 판 하기' 때 띄우고 '알겠어요, 시작'으로 판 열기, 본 노가다는 기기 설정 `seenGuides`(저장 구조 변화 없음), 카드의 '하는 법' 버튼으로 다시 보기. 문구 `text.ko.ts` `jobTexts` — 새 노가다에 문구가 없으면 `src/ui/jobTexts.test.ts` 실패. 창이 열릴 때 초점 이동으로 스크롤하지 않게(`Dialog`, 작은 화면에서 제목부터 보임). E2E `guide.spec.ts`(`?test=1&guide=1`)
- M2-14 좋은 낚싯대일수록 빨리 감김 (2026-12-17, 사용자 피드백): `tools.json` 감기 속도(`fishing.reelSpeed`) 유리섬유 ×1.25 추가·카본 ×1.2 → ×1.5. 진행 게이지 속도만 바뀌어 수입·시뮬 무관(BALANCE §5)
- M2-13 짐 나르기 조작 방향 (2026-12-17, 사용자 피드백): 짐이 기울면 **반대쪽**으로 눌러(끌어) 밀어 세운다 — `minigames/carry/index.ts`에서 입력을 받침 이동의 반대 부호로, 짐꾼 그림도 미는 쪽으로. 안내·도움말 문구(`text.ko.ts`)·README·장면 단위 테스트·E2E(키보드·마우스·터치) 갱신. 코어·시뮬·저장 변화 없음
- M2-12 M2 마감 (2026-12-16): 완료 기준 점검 — 1 짐 나르기·흥정·광맥 도구 실제 입력 E2E, 2 세계·경제 기능 단위 테스트, 3 전체 시뮬 12/12(G1 노가다 시간당 비 1.57, 파산 복구 p90 1일, 이자 비중 묶음별 p90 최대 13.3%), 4 v1~v3 저장 이어 하기, 5 실기기 확인은 B-5로 요청. 밸런스: 소문 매매 스프레드 15/8/5% 비교 — 이익 상한이 시장 깊이에 묶여 수치 변경 없음(BALANCE §4-10), 매매형 봇이 헛소문 물건을 보통 재고로 돌려 나눠 팔게 고침. 앱 버전 0.2.0. `npm run check`·전체 E2E(164 통과) 통과
- M2-11 시뮬 확장 (2026-12-16): 흥정 성과 모델 `sim/haggleBot.ts`(장터 값만 보고 부르고, 반응마다 내리고, 판마다 부르는 배율을 배움, 코어가 재생·검증) — 프로필에 `haggle` 숙련 추가. 균형형이 모든 노가다 도구·창고·미끼·화약을 회수 기간으로 판단(`sim/estimate.ts` 판 가치 추정·캐시). 새 봇 저축형(전부 예금)·매매형(소문 매매·하루 끝 흥정)·무작위형(불변식 점검, 거부 허용). 목표치 12개: 전략 우위 3(매매형·저축형 순자산비, G2 도달일비)·파산 복구(10일째 파산 뒤 하루 1천 냥까지 p90 ≤ 3일), 이자 비중 목표를 묶음별 p90으로. 리포트에 수입원 표(장터·품삯·의뢰·이자·흥정 수입·웃돈·소문 매매·소모품·빠른 작업)와 파산 복구 표. 전체 시뮬(200×60일, 3,000회) 12/12 통과, 거부 0(무작위형 제외). 발견: 소문 매매가 본전 근처·흥정 웃돈은 기회비용 수준(BALANCE §4-8·10 — M2-12 후보), 시뮬 불변식이 음수 판매 압력을 잘못 금지(고침), 창고 마지막 칸에 소모품을 사서 판 시작이 거부되던 봇 버그(고침). `sim:quick` 약 45초
- M2-10 저장 마이그레이션 점검 (2026-12-16): 저장은 M2-07~09에서 기능마다 v2·v3·v4로 올렸으므로 사슬을 점검. 단위 3개(지난 모든 버전 fixture 존재·최신보다 새 fixture 없음, 마이그레이션한 상태가 새 게임 상태와 같은 모양, 옛 저장 내용 보존 — v2 정기예금 만기 지급·v3 맡은 의뢰 납품), E2E 1개(더보기에서 v1 저장 파일 불러와 이어 하기, desktop·mobile·small). PLAN 이후 마일스톤의 '저장 v3/v4/v5' 표기를 '이전 마일스톤 저장에서 올라오는 마이그레이션'으로 고침
- M2-09 평판·숙련도·빠른 작업 (2026-12-16): 데이터 `reputation.json`(범위 −100~100, 단계 5개, 지금 단계 효과만 — 흥정 손님 수·지불 의사 배율 `haggle.priceMul`·새 의뢰 보수 배율 `quests.rewardMul`)·`mastery.json`(노가다마다 8·25·60판 단계, 낚시·광맥·짐 25판부터 빠른 작업, 흥정은 없음), 희귀품 `rare` 태그, 흥정 바가지(`params.gouge` 장터 값 × 1.25 이상 거래마다 평판 −1). 코어 `core/reputation.ts`·`core/mastery.ts`, 액션 `job/quick`(최근 직접 판 평균 × 0.8, 희귀품 제외, 경험치 없음, 소수점은 시드 난수), 이벤트 `mastery/leveled`, 거부 `no-recent`, 판 도중 의뢰 납품·포기 금지. **저장 v4**(`jobs.recent`, v3→v4 마이그레이션, fixture v3에 맡은 의뢰 포함). 화면: 일터 노가다 카드마다 숙련 줄·빠른 작업 미리 보기와 버튼·단계 오름 알림, 마을 의뢰 카드 평판 단계·효과·다음 단계, 재산 평판 단계, 흥정 장면 바가지 경고(빨간 눈금·붉은 문구). 시뮬 봇이 창고가 차면 물건 나오는 노가다를 고르지 않음(거부 0). 단위 +18, E2E 3개
- M2-08 의뢰 게시판 (2026-12-16): `quests.json`(의뢰인 6·틀 12, 하루 2~4건, 동시 3건, 기한 2~5일, 보수 기준가 × 1.3~1.8, 평판 +3/−5), `core/quests.ts`(시드+날짜 게시판, 맡기·납품·포기, 정산 9단계 기한 처리), **저장 v3**(`quests`, 리포트 `questsFailed`, v2→v3 마이그레이션, fixture v2에 정기예금 포함 — 스크립트가 거부된 액션을 오류로). 화면: 마을 의뢰 게시판 카드(평판, 장터 값 대비), 오늘 카드 납품·기한 안내, 정산 리포트 실패 안내, 재산 의뢰 기록·평판. 시뮬: 균형형 봇이 의뢰를 맡고 납품(보고서에 완료·실패 열). 단위 +17, E2E 2개
- M2-07 정기예금 (2026-12-16): `bank.json term`(7·14·28일, 하루 0.6·0.7·0.8%, 단리, 최소 1,000냥, 계좌 3개, G2), 만기 밤 정산에서 원금+이자 현금 지급(리포트 `termsMatured`), 중도 해지는 원금만, 예금 한도를 자유예금과 공유, 순자산에 원금 포함. **저장 v2**(`bank.terms[]`·`nextTermId`, 리포트 `termsMatured`, v1→v2 마이그레이션, fixture v1). 화면: 마을 '정기예금' 카드(상품 고르기·금액·만기 미리 보기·계좌 목록·두 단계 해지), 정산 리포트 만기 안내, 재산 화면 정기예금 줄. 정산 리포트 '하루 손익'이 이자를 두 번 더하던 표시 오류 수정. 균형형 봇이 28일 상품을 씀(전체 시뮬 이자 비중 최대 9.0%). 단위 +9, E2E 2개
- M2-06 사들이기·창고·미끼 (2026-12-16): 장터 사들이기(`market/buy`, `quoteBuy`, 스프레드 15%, 사면 판매 압력이 음수로 — 저장 스키마의 압력 ≥ 0 제한만 풂), 창고 용량(`core/storage.ts`, 능력치 `storage.capacity` 100칸, 거부 사유 `storage-full`, 도구 칸 '창고' 헛간·곳간), 낚시 미끼(갯지렁이 6냥 G1·새우 20냥 G2, `jobs/fishing.json baits`, 성과 `bait`, 한 판에 한 통). 화면: 장터 창고 칸·사들이기 목록과 수량·미리 보기, 시세판 '많이 사 감', 오른쪽 패널 창고 칸, 낚시 카드 미끼 고르기(기기 설정에 남김)·창고 가득 안내. 단위 +14(사들이기 5·창고 2·미끼 3·데이터 4), E2E 3개. 봇은 아직 사들이기·미끼를 쓰지 않음(M2-11)
- M2-05 날씨·사건·소문 (2026-12-16): 데이터 `world.json`(날씨 4·사건 5·소문 출처 2, 처음 3일 조용함), 코어 `core/world.ts`(`weatherOn`·`forecastFor`·`isJobClosedByWeather`·`eventsOn`·`eventPriceMultiplier`·`rumorsOn`·`sourceReliability`, 시드+날짜의 순수 함수 — 저장 구조 변화 없음), 시세에 사건 배율(`priceOn`이 시드를 받음), 오늘 날씨 효과를 `activeEffects`에 더함, 능력치 `fishing.extraCasts`·`carry.payMul`, 흥정 손님 최소 1명, 폭풍 날 낚시 거부(`weather-closed`), 시뮬은 닫힌 노가다를 건너뜀. 화면: 상태줄 날씨, 오늘 카드 날씨·내일 예보, 장터 '장터 소식'(사건·남은 날, 소문·출처·맞을 확률), 정산 리포트 다음 날 날씨·예보·소식 안내, 폭풍 날 낚시 카드 닫힘. 테스트 도우미 `core/testing/quietSeed.ts`, E2E용 데이터 로더 `tests/e2e/gameData.ts`. 단위 +15(world 10·데이터 5), E2E 3개. 디버그 E2E의 기존 타이밍 경합(새 페이지 로드 전 훅 읽기)도 고침
- M2-04 좌판 흥정 (2026-12-16): 데이터 `jobs/haggle.json`(좌판 자리 1·손님 유형 5), 진열대 도구 2(나무 1,200·차양 4,500)·능력치 `haggle.slots`·`haggle.customers`, 코어 `core/jobs/haggle.ts`(판 계획·진열 확인·흥정 진행 `applyHaggleMove`·재생 검증·판매 목록), 노가다 보상 `sell`(재고에서 빼고 판매 압력), 장면 `minigames/haggle`(손님·말풍선·인내심·진열 선반·값 슬라이더·−/+·부르기·받기·보내기, ←→↑↓·Enter·F·B), 일터 흥정 카드·진열 고르기(기기 설정에 남김), 플레이 기록 흥정 성과(지불 의사 대비 몫), 시뮬은 흥정을 건너뜀(M2-11). 지불 의사 1차 조정(중간 값 물건부터 낚시 한 판과 견줄 만하게). 단위 +25(코어 15·장면 6·데이터 4), E2E 3개(마우스·터치 끌기, 키보드, 새로고침 재개)
- M2-03 광맥 도구·화약·깊은 층 (2026-12-16): 도구 5개(쇠·강철 곡괭이, 기름 등잔·남포등, 가죽 안전모)와 능력치 4개(`mining.extraStrokes`·`hardHitsCut`·`lantern`·`helmets`), 소모품 가게(`tools.json supplies`, 마을 '소모품', 액션 `supply/buy`) — 화약(G2, 30냥): 광맥 판에서 '화약' 버튼·B 키로 칸을 고르고 같은 칸을 한 번 더 누르면 3×3 폭파(곡괭이질 없음, 범위 안 금 간 돌은 낙석·안전모가 막음), 성과 `blasts`를 코어가 재생·검증하고 재고에서 뺌(`JobReward.consume`). 솔재 깊은 층(G2, 8×8)·은광석·옥 원석. 장면: 화약 모드·3×3 미리보기·안전모 막은 칸 표시·장비 줄(⛑️·🧨), 일터 층별 판 크기·곡괭이 힘과 장비 줄. 시뮬 광맥 봇 화약 사용. 깊은 층 수치 1차 조정(시간당 약 100냥). 단위 +13(358), 장면 +4, E2E 3개(화약 마우스·터치, 키보드 B+Space, 안전모)
- M2-02 짐 나르기 (2026-12-16): 데이터 `jobs/carry.json`(일감 4개)·도구 4개(지게·손수레·짚신·장화)·능력치 3개, 코어 `core/jobs/carry.ts`(계획·균형 물리·검증·품삯), 노가다 보상에 돈(`JobReward.money`), 장면 `minigames/carry`(자동 걷기, 마우스 이동·끌기·←→로 받치기, 넘어짐 게이지, 턱·비탈 예고, 떨어지는 상자, 길가 풍경), 일터 짐 나르기 카드(일감별 상자·품삯·덤, 잠금 조건 설명), 도구 가게 칸 제목, 플레이 기록 carry 성과, 시뮬 받치기 봇(`sim/carryBot.ts`)·품삯 소득 집계. 품삯 1차 조정(상자당 11/9/8/8냥) 뒤 sim:quick 9/9. 단위 테스트 +20(345), E2E 3개(마우스·키보드·터치 실제 입력)
- M2-01 미니게임 엔진 확장 (2026-12-16): 상대 끌기(`dragDx`)·길게 누르기·키보드 방향 명령은 M1-11/M1-21에서 이미 구현. 추가: `InputFrame.moveDx`(누르지 않은 마우스 움직임 + 끌기, 판 밖에서 들어온 첫 움직임·누를 때 위치로 뛰는 거리·일시정지 뒤 첫 움직임은 세지 않음, 호스트 `pointerleave` 연결), 공용 격자 도우미 `engine/grid.ts`(`gridCellAt`·`gridCellRect`·`gridCellCenter`·`stepCursor`·`inRect`)로 광맥 장면의 칸 판정·커서 이동을 옮김. 단위 5개
- M1-18 M1 마감 (2026-12-16): 완료 기준 점검 — 1 check 통과, 2 시나리오 E2E(`tests/e2e/scenario.spec.ts`, desktop·mobile·small), 3 낚시·광맥 실제 입력 E2E, 4 6개 해상도 넘침 검사·주요 화면 스크린샷, 5 저장 왕복·손상·새로고침, 6 콘텐츠 분리 테스트, 7 시뮬 G2 5일(초보 6일)·불변식 0, 8 배포판 하단 해시 = main HEAD(세션이 직접 확인), 10 JS 90KB(gzip). 밸런스 1차: 유리섬유 낚싯대 800냥(회수 6.1일, 초보 균형형도 G1에서 구매). README(플레이 주소·하는 법·조작). 버전 0.1.0(태그 push는 세션 정책으로 거절 → B-6). 9번 실기기 확인은 B-5로 사용자에게 요청
- M1-17 디버그 패널과 플레이 기록 (2026-12-16): `?debug=1`이면 떠 있는 '디버그' 버튼 → 패널(돈 +1천/1만/10만, 물건·수량 주기, 1일/5일 자기, 시세 변동 멈추기, 등급 바꾸기). 코어 액션 `debug/grant`·`debug/market-freeze`·`debug/set-grade`(`meta.debugUsed` 표시, 거부 사유 `unknown-grade`). 플레이 기록 `store/playLog.ts`(판마다 시작 시점·도구·판 시간·성과·얻은 물건, 최근 500판, `nogada-game/playlog`) — 더보기 '플레이 기록'에서 내보내기·지우기, `npm run playlog -- <파일>`로 sim 프로필과 견준 요약(`sim/playlog.ts`). 엔진 핸들에 `elapsedMs`(일시정지 제외 판 시간). 단위 10개, E2E 2개 × 3프로젝트
- M1-16 경제 시뮬레이션 골격 (2026-12-15): `sim/`(실행기·성과 모델·집계·판정·리포트·CLI), 숙련 프로필 3종(`sim/profiles.json`, 추정값), 봇 노동형·균형형, 목표치 9개(`sim/targets.json`), `sim:quick`을 `npm run check`에 포함, `docs/BALANCE.md` 초안. 첫 측정 모두 통과: 균형형·보통 G2 5일(초보 6일), 노동형·보통 첫날 762냥, G1 노가다 시간당 산출 비 1.07, 이자 비중 4%, 낚싯대 회수 9.2일·3.0일, 불변식 위반 0. 일부러 어긋난 데이터 3종이 판정에서 걸리는 것을 단위 테스트로 확인
- M1-21 광맥 캐기 기본판 (2026-12-15, 사용자 피드백 대응): 일터에서 낚시·광맥 캐기 중 골라 한 판. 6×6 바위판, 숫자(둘레 광석 수)·금 무늬(그 돌이나 둘레에 금 간 돌, 무늬 없으면 안전)·단단한 돌·낙석, 표시(길게 누르기·오른쪽 클릭·표시 모드·F 키), 키보드(방향키+Space), 그만 캐기(두 번 누르기). 시간 제한 없음, 반사신경 불필요. 광석 4종(썩지 않음, 장터 판매). 저장 검사에서 광맥 판이 있는 저장을 손상으로 보던 문제를 E2E에서 찾아 고침. 단위(코어 13·장면 5·엔진 2·저장 1·데이터 3) + 실제 입력 E2E 5개(마우스·키보드·터치·낙석·새로고침 재개)
- M1-20 낚시 재설계 (2026-12-15, 사용자 피드백): 한 판 = 미끼 5개(실시간 제한 폐지, 감는 중 끊김 없음, 마지막 결과 뒤 저절로 끝남), 챔질 여유 1.2초(유리섬유 1.4·카본 1.6초), 이른 챔질은 입질만 0.8초 늦어짐(미끼 유지), 남은 미끼 표시·입질 물결과 큰 '!', 안내 문구 갱신. 단위: 느린 반응 봇(0.9초)도 놓침 0, 이른 챔질 시 미끼 유지, 판 끝 끊김 없음. E2E: 실제 마우스로 미끼 5개를 0.7초 늦은 챔질로 끝까지 플레이
- M1-15 하루 흐름과 첫 실행 (2026-12-14): 일터 맨 위 오늘 카드(남은 시간·오늘 수입/지출·할 일 힌트·잠자기 확인·어제 정산 보기), 정산 리포트 창(`ui/components/DayReportDialog.tsx`), 처음 안내 4장(`IntroDialog.tsx`, 첫 실행·더보기에서 다시 보기·저장 불러오기 연결), 공용 창 `Dialog.tsx`(초점·Esc), 창 여는 통로 `ui/uiContext.ts`. E2E 3개(오늘 카드 → 잠자기 확인 → 리포트 → 다음 날, 처음 안내 넘기기·새로고침, 안내에서 불러오기) + 기존 잠자기 E2E 갱신, 낚시 성과 주입 도우미에 어종 필터(시드에 따라 잡동사니만 나오던 불안정 해결)
- M1-14 도구와 승급 (2026-12-14): 코어 액션 `tool/buy`(사면서 장착 가능)·`grade/promote`(조건·심사비), 거부 사유 `already-owned`·`max-grade`·`requirements-not-met`, `core/progression.ts`에 `conditionProgress`·`promotionBlock`·`unlocksBetween`. 마을 화면(`ui/screens/TownScreen.tsx`: 등급 카드 — 조건 진행 막대·심사비·오르면 열리는 것·심사 받기 / 도구점 — 단계·효과·사서 장착·장착·잠김 조건 / 은행 — 잔액·한도·오늘 밤 이자·이율·넣기·빼기), 재산 화면(`AssetsScreen.tsx`: 순자산 내역·가진 도구·기록), 승급 알림(새로 열린 것 목록), 승급 가능 시 마을 탭 점, 상태줄 등급 testid. 단위 13개, E2E 3개(구매·장착, 승급과 해금, 예금 입출금·한도)
- M1-13 장터 화면 (2026-12-14): `ui/screens/MarketScreen.tsx` — 지역 장터·장날/다음 장날·수수료, 재고 묶음 카드(신선도·지금 개당 값), 판매 패널(수량 −/+/전부/입력, 예상 수입·개당 평균·마지막 한 개·수수료, 포화 경고, 판매 후 안내), 시세판(오늘·어제 대비·7일 추이 선·많이 풀림). E2E: 수량 골라 팔기(예상 수입 = 실제 수입), 많이 풀림 표시, 신선도별 묶음·장날, 빈 재고 안내. E2E 도우미 `tests/e2e/helpers.ts`
- M1-12 나루 낚시 (2026-12-14): 코어 `core/jobs/fishing.ts`(판 계획·`catchFor`·`biteWaitSec`·`checkFishingResult`·`fishingRewards`), 액션 `job/start`·`job/complete`·`job/cancel`과 거부 사유(`unknown-job`·`unknown-zone`·`no-tool`·`invalid-result`), 거부 문구 표(`text.reject`). 장면 `minigames/fishing`(던지기 힘 게이지 → 건드림·진짜 입질 → 챔질 판정 창 → 장력·진행·느슨함·줄 끊김, 낚싯대가 못 버티는 고기 처리, `inspect()` 테스트 훅). 일터 화면(`ui/screens/WorkScreen.tsx`: 자리 고르기·잠긴 자리 조건·한 판·결과 카드·끊긴 판 다시 시작/그만두기·임시 잠자기). 단위: 코어 33개 + 장면 봇 7개(잘하는 봇의 성과가 코어 검증 통과, 결정성, 조급함·늦음·끊김·달아남). E2E: 실제 입력(마우스·Space·터치)으로 한 마리 낚기, 빈손 판, 새로고침 후 같은 판, 잠긴 자리·해 짐·잠자기
- M1-11 미니게임 엔진 (2026-12-14): `src/minigames/engine/` — `types.ts`(Stage·Scene·InputFrame·MinigameModule/Handle, 논리 해상도 360×640), `stepper.ts`(고정 간격 1/60초 시계, 입력 시각 → 판 시간), `input.ts`(포인터·키보드 → 누름·뗌·탭·길게 누르기·끌기 변위·방향, 주 버튼 하나, pointercancel = 취소된 뗌), `stage.ts`(비율 맞춤·DPR 최대 2), `host.ts`(`defineMinigame`, 루프·일시정지·화면 숨김 자동 정지·결과 전달). UI: `components/MinigamePlayer.tsx`(전체 화면 판, 일시정지·계속·지금 끝내기, Esc), 입력 연습 화면 `#/lab`(더보기 → 조작 확인), 테스트 훅 `__nogadaTest.minigame`(active·finish(성과 주입)·pause·isPaused). E2E: 스테이지 맞춤·DPR, 마우스(클릭·오른쪽 무시·길게·끌기·Space), 터치(탭·CDP 끌기), 일시정지(버튼·Esc·화면 숨김, 멈춘 동안 입력 무시), 성과 주입
- M1-19 저장 화면 (2026-12-14): 더보기 → 저장 메뉴(`ui/screens/SaveMenu.tsx`) — 코드 복사(실패 시 코드 상자 전체 선택), 파일 내보내기(터치 기기 공유 시트 / PC 다운로드, ASCII 파일 이름), 불러오기(붙여넣기·파일 선택 → 미리보기 → 바꾸기, 실패 이유 문구), 자동 백업 목록과 되돌리기(미리보기 확인), 새 게임(2단계 확인, 직전 진행은 백업으로), 마지막 내보내기 후 경과 안내(`store/settings.ts`). E2E: 코드 왕복 상태 동일(desktop·mobile·small), 잘린 코드 거부, 파일 내보내기 → 불러오기(desktop), 새 게임 → 백업 복구
- M1-10 UI 골격과 반응형 레이아웃 (2026-12-14): `store/boot.ts`(저장 불러오기/새 게임/손상 시 복구 대기, 저장소 불가 감지), `store/useGame.ts`(컨텍스트·`useGame(selector, isEqual)`·shallowEqual·jsonEqual), `ui/router.ts`(해시 라우팅), `ui/layout/`(Shell·StatusBar·NavMenu·SidePanel — 768 미만 하단 탭 / 768~1023 왼쪽 메뉴 / 1024 이상 오른쪽 패널), 화면 틀 5개, 손상 저장 복구 화면, `?test=1` 테스트 훅. E2E: 6개 해상도 × 5화면 넘침 없음, 탭 44px, 새로고침·뒤로 가기, 새로고침 후 이어짐, 숨김 시 즉시 저장, 손상 저장 복구. 360×640·1280×800 스크린샷 확인. 번들 JS 56KB(gzip)
- M1-09 저장 (2026-12-14): `core/save/` — SaveFile 봉투, `NG1.` 코드(deflate + base64url + CRC32), `readSaveText`(형식 판별 → 체크섬 → 압축 해제 → 봉투 → 마이그레이션 → zod 상태 검증 → 데이터 참조 검사, 실패 이유 코드), 마이그레이션 틀, 미리보기·파일 이름. `store/` — localStorage 슬롯(접두어, 백업 3개 돌리기, 손상 감지), 자동 저장(1초 묶음·정산 즉시·visibilitychange·pagehide), `createGameStore`(dispatch·구독·상태 교체 시 백업), `browser.ts`(persist 요청·클립보드·공유/다운로드). fixture `tests/fixtures/saves/v1.json`과 생성 스크립트. **아직 UI에 연결 안 됨(M1-10)**
- M1-08 은행(자유예금) (2026-12-14): `core/bank.ts` — 해금 조건, 등급별 한도(`bank.depositCap` 능력치), 구간별 하루 이자(내림, 예금에 복리), 정산 5단계(이자 → 리포트·통계). `bank/deposit`·`bank/withdraw` 액션과 거부 사유(`deposit-cap`·`not-enough-deposit` 등)
- M1-07 시세 모델 (2026-12-14): `core/market.ts` — 시세 P = 기준가 × 지역 배율 × 장날 배율 × clamp(exp(X)), 새 게임 시세 초기화(`initMarket`, 정상 분포), 시장 깊이(분류·장날), 판매 포화 적분 수입 `quoteSale`(화면 예상 수입과 실제 판매가 같은 함수), `market/sell` 액션(묶음 지정, 수수료, 통계), 정산 7단계(압력 회복 → 평균 회귀 변동 → 다음 날 시세 기록, 7일 유지). 시세 변동이 플레이어 행동과 무관함을 테스트로 확인
- M1-06 시간과 일일 정산 (2026-12-14): `core/time.ts` — 달력(계절·해·장날·다음 장날까지), 활동 시간(`canSpendHours`·`spendHours`), 돈 흐름 기록(`earn`·`spend` → `today` 누계), 정산 파이프라인(`SETTLE_STEPS`, 번호 순 실행, 단계별 파생 난수 `ctx.rng(용도, 키)`), 신선도 단계(나이 증가·부패 폐기·묶음 병합), 리포트(`lastReport`, `day/settled` 이벤트). `day/sleep` 액션(진행 중인 판이 있으면 거부)
- M1-05 코어 상태·액션·난수 (2026-12-14): `src/core/` — `state.ts`(GameState·초기 상태·SAVE_VERSION 1), `actions.ts`·`events.ts`(현재 `tool/equip`만; 작업마다 추가), `reducer.ts`(immer, 처리기 표, `return ctx.reject(사유)`로 거부 → 상태 불변 + `action/rejected` 이벤트, 로그 상한 100), `rng.ts`(cyrb128 + sfc32 파생 난수, `deriveRng(시드, 용도, 일, 시, 키)`), `dsl.ts`(조건·효과 평가), `progression.ts`(등급·능력치·해금), `selectors.ts`(순자산·재고 평가·남은 시간), `inventory.ts`, `market.ts`(신선도·기준 시세만; 나머지는 M1-07). core 순수성 자동 검사 추가
- M1-04 데이터 스키마와 검증 (2026-12-14): `src/data/` JSON 9개(game·items·regions·grades·tools·stats·market·bank·jobs/fishing, M1 초기 콘텐츠 표 반영), zod 스키마(`schema.ts`, 조건·효과 DSL 포함), 교차참조 검증(`validate.ts`: 없는 ID·중복·접두어·deprecated 참조·등급 순서/순환·코어 필수 능력치 `core/statIds.ts`·구간·이율 구간 등), 로더(`index.ts` `getGameData()`), `npm run validate:data`(tsx)를 check에 포함, `docs/DATA.md`. 일부러 틀린 데이터 28종이 걸리는 테스트 + 새 어종 추가가 코드 수정 없이 반영되는 테스트
- M1-03 배포 파이프라인 (2026-12-14): `.github/workflows/deploy.yml`(main push 시 check → E2E → Pages 배포, 문서만 바뀌면 생략, 수동 실행 가능). 첫 화면 하단에 `v버전 · 커밋 해시 · 빌드 시각` 표시(Vite define). Actions 첫 실행 성공(약 70초, 커밋 5a6ad67). 배포 주소 https://kmyc2020.github.io/nogada-game/ — 사용자 PC·폰 확인 대기(B-4)
- M1-02 검사 도구 (2026-12-14): Vitest 5(`vitest.config.ts`, node 환경, `*.test.ts`), Playwright 1.66(`playwright.config.ts`: desktop 1280×800 / mobile Pixel 7 / small 360×640 터치, 미리 설치된 Chromium 자동 사용, trace off, 미리보기 서버 4173), `tsconfig.node.json`(설정·테스트·스크립트·시뮬용). 스크립트 `test`·`e2e`·`check`(= typecheck + format:check + test + build). 샘플: `src/ui/format.ts` 한국식 숫자 표기 + 단위 테스트 11개, E2E 스모크 2개 × 3프로젝트 통과
- 참고: `check`에 `validate:data`(M1-04)와 `sim:quick`(M1-16)은 해당 작업에서 추가한다

## 진행 중인 작업과 상태
- 없음

<!--
작업 도중 멈출 때는 아래 형식으로 적는다.
- 작업: M1-07 시세 모델
- 브랜치: claude/xxxx (main 반영: 아니오)
- 끝난 부분: 시세 갱신 공식, 단위 테스트 6개
- 남은 부분: 판매 포화 적분 수입, 포화 회복
- 깨진 테스트·알려진 문제: market.test.ts의 '장날 배율' 1건 실패 (원인: 장날 판정이 0일 기준)
- 다음에 바로 할 일: src/core/market.ts의 sellRevenue() 작성 → npm run test -- market 통과 확인
-->

## 다음 할 일
0. 사용자 피드백(2026-12-17) 4건은 M2-13~16으로 반영 완료 — 사용자가 다시 해 보고 소감을 주면 우선 반영
1. M5·M6 남은 작업을 순서대로 끝까지(사용자 지시 2026-12-22): M5-07 → M5-08 → M6-05(G5·G6)·M6-01 → M6-02 → M6-03 → M6-04 → M6-05 큰장·M6-06 → M6-07. 새 기능은 마을의 장소·장면으로 만든다(글 화면 금지)
- 사용자 실기기 확인(B-5)·플레이 소감이 오면 M2 작업보다 먼저 반영한다
- 사용자 플레이 피드백 때 설정 → 플레이 기록 내보내기 파일을 받으면 `npm run playlog -- <파일>`로 `sim/profiles.json`을 보정한다
- 결정 필요(A-2): 하루 실제 플레이 시간이 계획(6분)보다 긴 11~14분 추정 — `docs/BALANCE.md` §4-2
- 밸런스 메모(M1-16에서 확인): 낚시 — 완벽 봇 나루터 앞 판당 4.9마리·기준가 합 93냥(가까이)~107냥(멀리), 반응 속도 무관. 광맥 — 뒷산 얕은 층 판 가치 평균 164냥, 숫자+금 무늬를 읽는 봇 95냥(낙석 0%), 숫자만 63냥, 아무 데나 37냥. 첫날 수입 목표 700~1,000냥(보통 실력)과 비교해 조정. 광석은 썩지 않아 한꺼번에 팔면 포화가 커질 수 있음(시장 분류 ore 깊이 1.5배)

## 막힌 문제와 결정 필요 사항
### A. 사용자 승인 대기
- **A-4 2D 마을 소감**: '오 좋은데' + 스틱·행동 단추 요청(2026-12-22) → MV-07로 반영. 남은 것: 걷는 느낌, 가게 창에서 사고파는 느낌, 아직 글이 많다고 느끼는 곳
- **A-5 탐험 소감**(구현을 막지 않음): 산길 싸움이 재미있는지, 너무 쉽거나 어려운지, 장비 값이 알맞은지, 동료 만나고 키우는 것이 마음에 드는지(M5-05)
- A-3 전투 시험장: 사용자가 "장비 탐험 만들기"를 지시해 통과로 봄(2026-12-22). 재미·난이도 소감은 탐험까지 해 본 뒤 A-5로
- 없음 (A-1 첫 플레이 피드백 대응은 2026-12-15 제안대로 승인 → M1-20·M1-21)
- A-2 (구현을 막지 않음, 의견 요청) 하루 실제 플레이 시간: 시뮬 추정 하루 12판 ≈ 11~14분(PLAN §5.5 가정 6분). 하루 판 수를 줄일지(예: 활동 시간 8시간 또는 한 판 2시간), 계획의 시간 가정을 고칠지. 광맥 캐기 플레이 소감과 함께 판단

### B. 사용자 작업 필요
- [x] B-1 저장소 public 전환 (2026-12-14 확인: visibility=public) (M1-03 전) — Settings → General → Danger Zone → Change repository visibility
- [x] B-2 (사용자 완료 보고, 2026-12-14) Settings → Pages → Build and deployment → Source를 "GitHub Actions"로 (B-1 후)
- [x] B-4 (2026-12-15 사용자 보고: 배포판 접속·플레이 됨, 입력 연습 잘 됨. 2026-12-16 세션이 배포판 하단 커밋 해시 = main HEAD 직접 확인) 배포판 확인: PC와 폰에서 https://kmyc2020.github.io/nogada-game/ 를 열어 제목과 하단 커밋 해시가 보이는지 확인 (M1-03 완료 조건의 사용자 확인 부분). 가능하면 더보기 → **입력 연습 열기**에서 폰 터치(탭·길게 누르기·좌우 끌기)와 PC 마우스·Space가 잘 세어지는지도 확인(M1-11, 위험 R2 조기 확인)
- [x] B-3 (2026-12-16 확인: 세션에서 `kmyc2020.github.io` 접속 가능) 세션 환경 네트워크 허용 목록에 `kmyc2020.github.io` 추가
- [ ] B-6 `v0.1.0` 태그 만들기 — 세션에서 태그 push가 네트워크 정책으로 거절됨(HTTP 403, 2026-12-16). GitHub 저장소 → Releases → "Draft a new release" → 태그 `v0.1.0`, 대상 커밋 `fcf9da8`([M1-18] M1 마감)로 만들면 된다. 이후 마일스톤 태그도 같은 방식이 필요할 수 있음
- [ ] B-7 `v0.2.0` 태그 만들기 — 세션에서 태그 push가 다시 거절됨(연결 끊김, 2026-12-16). B-6과 같은 방법: GitHub 저장소 → Releases → "Draft a new release" → 태그 `v0.2.0`, 대상 커밋 `ea0984a`([M2-12] M2 마감)
- [ ] B-8 `v0.3.0` 태그 만들기 — B-6과 같은 방법: GitHub 저장소 → Releases → "Draft a new release" → 태그 `v0.3.0`, 대상 커밋 `1d0fe0e`([M3-10] M3 마감)
- [ ] B-9 `v0.4.0` 태그 만들기 — B-6과 같은 방법, 태그 `v0.4.0`, 대상 커밋 `98529bf`([M4-08] M4 마감)
- [ ] B-10 `v0.5.0` 태그 만들기 — B-6과 같은 방법, 태그 `v0.5.0`, 대상 커밋은 제목이 `[M5-08·M6-01·M6-02]`로 시작하는 커밋(M5 마감)
- [ ] B-5 **실기기 확인 (M1~M4, 배포판은 이제 v0.4.7)** — PC와 폰에서 https://kmyc2020.github.io/nogada-game/ 로 직접 플레이: 새 게임 → 낚시·광맥 캐기·짐 나르기 → 장터 판매 → 예금 → 잠자기 → 낚싯대 구매 → 좌판상 승급 → (M2) 좌판 흥정·화약·솔재 깊은 층·의뢰 게시판·정기예금·소문 보고 사들이기 → (M3, 디버그 `?debug=1`로 등급을 올려도 됨) 밭 심기·돌보기, 공방 가공, 가게 진열·점원, 대출 → (M4) 솔재로 길 떠나기·짐 싣고 팔기, 일꾼 고용, 대장간·목공방 → 더보기에서 저장 내보내기 → 다른 기기(PC→폰)에서 불러와 이어 하기. 플레이 소감(재미·답답한 점·하루 길이 A-2)과 함께, 가능하면 설정 → 플레이 기록 → **기록 내보내기** 파일을 전달(시뮬 보정용). 결과는 아래 '실기기 확인 기록'에 적는다

### C. 막힌 문제
- 없음

### D. 참고 (조치 불필요)
- `npm audit`: 개발 의존성 `@preact/preset-vite`가 쓰는 `vite-prerender-plugin` 경로에 moderate 5건. 사전 렌더링 기능을 쓰지 않고 배포 번들에 포함되지 않음. preset 업데이트 시 재확인

## 브랜치 메모
main에 합쳐지지 않은 `claude/*` 브랜치의 상태(이어받을 것 / 폐기)를 적는다.
- 없음 (`claude/gallant-maxwell-svzv1u`는 main과 같은 상태)

## 실기기 확인 기록
| 마일스톤 | 버전 | PC (마우스·키보드) | 폰 (터치·세로) | PC→폰 저장 이동 | 확인일 | 비고 |
|---|---|---|---|---|---|---|
| M1 | v0.1.0 | 대기 | 대기 | 대기 | | 2026-12-16 요청(B-5) |
| M2 | v0.2.0 | 대기 | 대기 | 대기 | | 2026-12-16 요청(B-5) |
| M3 | v0.3.0 | 대기 | 대기 | 대기 | | 2026-12-17 요청(B-5) |
| M4 | v0.4.0 | 대기 | 대기 | 대기 | | 2026-12-22 요청(B-5) |

## 작업 로그
### 2026-12-14
- [M0-01] 사전 질문 4건 확정: 배포(저장소 public 전환 + GitHub Pages), 세션 이어받기(main 직접 push 허용), 게임 시간(행동 기반 하루), 분량(엔딩 + 자유 플레이). 저장소가 private + GitHub Free로 보여 Pages를 쓰려면 public 전환이 필요함을 확인.
- [M0-02] `docs/PLAN.md`, `CLAUDE.md`, `PROGRESS.md` 작성 → `claude/gallant-maxwell-svzv1u`와 main에 push.
- [M0-03] 사용자가 계획(§10.1 1~8번)을 제안대로 승인. M1-01 시작.
- [M1-01] 프로젝트 골격 완료(typecheck·build·format:check 통과, 모바일·PC 스크린샷 확인). `npm run check`는 M1-02에서 생기므로 이번 main push는 위 세 검사로 대신함. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-02] 검사 도구 완료: `npm run check`·`npm run e2e`(3프로젝트 6개) 통과. 사용자 B-1(public 전환)·B-2(Pages 설정) 완료 확인. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-03] 배포 파이프라인 완료: workflow push 정상(R7 해소), Actions 실행 성공 → Pages 배포. 사용자 화면 확인 요청(B-4). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-04] 데이터 스키마와 검증 완료: zod·tsx 추가, `npm run check` 통과(단위 테스트 47개). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-05] 코어 상태·액션·난수 완료: immer 추가, `npm run check` 통과(단위 테스트 104개). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-06] 시간과 일일 정산 완료: `npm run check` 통과(단위 테스트 117개). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-07] 시세 모델 완료: `npm run check` 통과(단위 테스트 140개). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-08] 은행(자유예금) 완료: `npm run check` 통과(단위 테스트 154개). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-09] 저장 완료: fflate 추가, `npm run check` 통과(단위 테스트 193개). CLAUDE.md 규칙 8에 fixture 절차 추가. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-10] UI 골격과 반응형 레이아웃 완료: `npm run check`(201개)·`npm run e2e`(30 통과, desktop 전용 12 건너뜀) 통과. PLAN에 M1-19 저장 화면 추가. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-19] 저장 화면 완료: `npm run check`(201개)·`npm run e2e`(40 통과, 14 건너뜀) 통과. 참고: Playwright 출력 경로에 한글이 있으면 `setInputFiles(경로)`가 무시되어 E2E는 파일 내용을 버퍼로 넘김. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-11] 미니게임 엔진 완료: `npm run check`(220개)·`npm run e2e`(52 통과, 17 건너뜀) 통과. 360×640·1280×800 스크린샷 확인. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-12] 나루 낚시 완료: `npm run check`(261개)·`npm run e2e`(65 통과, 22 건너뜀) 통과. 번들 JS 72.5KB(gzip). 360×640·1280×800 스크린샷 확인. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-13] 장터 화면 완료: `npm run check`(261개)·`npm run e2e`(77 통과, 22 건너뜀) 통과. 360×640·1280×800 스크린샷 확인. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-14] 도구와 승급 완료: `npm run check`(277개)·`npm run e2e`(86 통과, 22 건너뜀) 통과. 번들 JS 78.7KB(gzip). 360×640·1280×800 스크린샷 확인. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-15] 하루 흐름과 첫 실행 완료: `npm run check`(277개)·`npm run e2e`(95 통과, 22 건너뜀) 통과. 360×640·1280×800 스크린샷 확인. 브랜치 claude/gallant-maxwell-svzv1u → main
### 2026-12-15
- 사용자 첫 플레이 피드백 기록(A-1): 낚시 반사신경 판정·실시간 판 끊김·노가다 하나뿐인 지루함. 원인 코드 확인, 재설계 제안 후 승인 대기. 입력 연습은 정상(B-4 일부 확인)
- 사용자 승인: 첫 플레이 피드백 대응(낚시 판 구조·챔질 완화·광맥 캐기 M1 당김). PLAN에 M1-20·M1-21 추가
- [M1-20] 낚시 재설계 완료: `npm run check`(278개)·`npm run e2e`(96 통과, 24 건너뜀) 통과. 360×640 스크린샷 확인. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-21] 광맥 캐기 기본판 완료: `npm run check`·`npm run e2e` 통과, 360×640·1280×800 스크린샷 확인(금 무늬 함정·결과 카드 가림을 스크린샷에서 찾아 고침). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-16] 경제 시뮬레이션 골격 완료: `npm run check`(310개 + 빠른 시뮬 목표 9개) 통과, 전체 시뮬(시드 200 × 60일) 결과는 docs/BALANCE.md. 브랜치 claude/gallant-maxwell-svzv1u → main
### 2026-12-16
- [M1-17] 디버그 패널과 플레이 기록 완료: `npm run check`(빠른 시뮬 9/9)·`npm run e2e`(108 통과, 33 건너뜀) 통과. 360×640·1280×800 스크린샷 확인. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M1-18] M1 마감: 시나리오 E2E 추가, 유리섬유 800냥(전체 시뮬 9/9), README, 버전 0.1.0·태그 v0.1.0, 배포판 해시 직접 확인. `npm run check`·`npm run e2e` 통과. 실기기 확인 요청(B-5). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-01] 미니게임 엔진 확장 완료: `npm run check`(325개) 통과, 광맥·낚시·엔진 E2E 통과. 태그 v0.1.0 push는 403 거절 → B-6. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-02] 짐 나르기 완료: 데이터·코어·장면·일터 UI·도구 가게·플레이 기록·시뮬 받치기 봇, 품삯 1차 조정(11/9/8/8냥, 시간당 낚시의 약 70%), check·E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-03] 광맥 도구·화약·깊은 층 완료: 곡괭이·등불·안전모, 소모품 가게·화약 3×3, 솔재 깊은 층, 시뮬 화약 봇, 깊은 층 수치 조정, check·E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-04] 좌판 흥정 완료: 손님 유형·지불 의사·역제안·인내심·진열 칸, 장면·일터 카드·진열 고르기, 진열대 도구, 지불 의사 1차 조정, check·E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-05] 날씨·사건·소문 완료: 시드+날짜로 정해지는 날씨 효과·사건 시세 배율·소문과 출처 신뢰도, 화면 4곳, check·E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-06] 사들이기·창고·미끼 완료: 스프레드 사들이기, 창고 칸, 미끼 소모품, 장터·낚시 카드 화면, 미끼 값 조정, check·E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-07] 정기예금 완료: 저장 v2(마이그레이션·fixture), 만기·해지·한도 공유, 마을 카드·리포트·재산 화면, 봇 정기예금, 전체 시뮬 9/9, check·E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-08] 의뢰 게시판 완료: 저장 v3, 게시판 생성·맡기·납품·포기·기한·평판, 마을 카드·오늘 카드·리포트·재산 화면, 봇 의뢰, 전체 시뮬 9/9, check·E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-09] 평판·숙련도·빠른 작업 완료: 저장 v4, 평판 단계·바가지, 숙련 단계·빠른 작업, 일터·마을·재산·흥정 화면, 봇 창고 확인, 전체 시뮬 9/9, check·E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-10] 저장 마이그레이션 점검 완료: 버전별 fixture·모양·내용 보존 단위 테스트, 옛 저장 불러오기 E2E, PLAN 저장 버전 표기 정리. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-11] 시뮬 확장 완료: 흥정 봇·도구 투자 판단·저축형·매매형·무작위형, 목표치 12개(전략 우위·파산 복구·이자 p90), 전체 시뮬 12/12, check 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-12] M2 마감: 완료 기준 1~4 점검, 소문 매매 스프레드 비교(수치 변경 없음), 매매형 봇 수정, 버전 0.2.0, check·전체 E2E 통과. 실기기 확인 요청(B-5), 태그 B-7. 브랜치 claude/gallant-maxwell-svzv1u → main

### 2026-12-17
- [M2-13] 짐 나르기 조작 방향(기운 반대쪽으로 밀기) 완료: 장면 입력 부호·짐꾼 그림·안내 문구·README·단위·E2E 갱신, check·carry E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-14] 낚싯대 감기 속도(유리섬유 ×1.25·카본 ×1.5) 완료: 데이터·BALANCE 기록, check 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-15] 노가다 시작 전 안내 완료: 안내 창·기기 설정 기록·'하는 법' 다시 보기·문구 누락 테스트·E2E, check·전체 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M2-16] 도구·소모품 설명 완료: 데이터 `desc`(필수)·도구점·소모품 가게·재산 화면·검증 테스트·E2E, check·전체 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-01] 계절 시스템 완료: 계절 시세 배율·제철 어종·계절 설명, 화면 4곳, 단위·E2E, check 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-02] 농사 완료: 데이터·코어·저장 v5·밭 카드·품질 시세·시뮬 봇, check·전체 E2E(191) 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-03] 밭 돌보기 완료: 턴제 퍼즐로 설계 변경·데이터·코어·장면·밭 카드·시뮬 봇·E2E, check·전체 E2E 통과. 전체 시뮬(M3-01 기준) 13/13 BALANCE 기록. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-04] 공방 데이터 완료: 설비(도구 칸)·레시피·가공품·명품·코어 규칙·검증 테스트, check 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-05] 공방 작업 미니게임 완료: 턴제 공정 맞추기·코어·장면·공방 카드·봇·E2E, check·전체 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-06] 가게 완료: 자리·진열·점원·정산 판매·임대료·판매 보고서·저장 v6, check·전체 E2E 통과(농사 돌보기 E2E 한 번 불안정 실패 → 3회 반복 36/36 통과). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-07] 가게 보기 완료: 흥정 재사용·가게 자리 연결·칸 수·손님 추가, check·전체 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-08] 대출 완료: 단리·이자 상한·신용 4단계·연체·저장 v7·대출 카드, check·전체 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-09] G3 승급·해금·의뢰 확대 완료: 조건 `record`·G3 의뢰 8건·기능 해금 안내·G3 의뢰 틀 6개, check·전체 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M3-10] M3 마감 완료: 봇 확장(밭·공방·가게·노동형 의뢰·차입형), G3 목표치, 전체 시뮬 17/17, 저장 v1~v6 검사·v4 E2E, 버전 0.3.0, check·전체 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M4-01] 지역 시스템 완료: 지역별 창고·이동·솔재 지역·저장 v8·보따리 장사 화면 뼈대, check·관련 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M4-02] 솔재 콘텐츠 완료: 특산물 6종·막장·통나무 짐·좌판·의뢰 5개, 시뮬 병렬화, check·관련 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M4-03] 운송 수단·시세 견주기·소식지·받을 돈 어림 완료. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M4-09] 입력 틈 수정: 전체 E2E에서 밭 돌보기 모바일 1회 실패로 드러남, 단위 +1, 전체 E2E 215 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M4-04·M4-05] 일꾼 고용·생산·일당과 자원량 모델 완료(저장 v9), 전체 E2E 221 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M4-06] 대장간·목공방 완료(데이터만으로 설비 2·레시피 8·물건 8). 브랜치 claude/gallant-maxwell-svzv1u → main
- [M4-07] G4 승급 조건 확정(순자산 9만·평판 20·판 제작품 50개), 봇 도달일 중앙값 51일, check·마을 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M4-08] M4 마감: 교역·일꾼 봇, 전체 시뮬 23/23, 일꾼·창고·운송 수단 수치 조정, 버전 0.4.0, check·전체 E2E 통과. 실기기 확인 요청(B-5), 태그 B-9. 브랜치 claude/gallant-maxwell-svzv1u → main
- [계획 변경] 사용자 의견('번 돈을 어디에 쓰느냐')으로 새 M5 탐험·전투·동료를 넣고 마을 사업·엔딩을 M6, 완성도를 M7로 옮김. PLAN §4.9 추가, G5·G6 조건을 번 돈·업적 기준으로. 문서만 변경. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M5-01] 전투 규칙 코어(`core/combat.ts`)·데이터(`combat.json`)·시험장 화면(`#/arena`)·봇 대결(`npm run sim:combat`) 완료. 저장 구조 변경 없음. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M5-01 다시] 사용자 의견으로 턴제 전투를 지우고 실시간 전투로 교체: `core/duel.ts`·`minigames/duel`·`engine/pad.ts`(동시 입력)·`sim/duelBot.ts`. 저장 구조 변경 없음. check(단위 608)·전체 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [MV-01~06] 2D 마을 전환 완료: 옛 메뉴 화면 삭제, 장소 29곳·창 16종, E2E 전면 수정(마을 걷기 추가), 버전 0.4.5, check(단위 618)·전체 E2E 247 통과. 저장 구조 변경 없음. 브랜치 claude/gallant-maxwell-svzv1u → main
- [MV-07] 스틱·행동 단추 완료: 버전 0.4.6, 저장 구조 변경 없음. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M5-03·04] 장비·탐험 완료: 대장간 2곳, 산길 2곳과 우두머리 2, 저장 v10, 버전 0.4.7. check·전체 E2E 통과. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M5-04] 디버그 돈 주기가 '번 돈' 기록도 올리게 함(산길을 바로 시험해 볼 수 있게). 전체 E2E(265 + 고친 town 3) 통과, v0.4.7 배포 확인. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M5-05] 동료: 만남·먹이·단계·싸움 재주·마을 도움·동료 마당, 저장 v11, v0.4.8. 단위 +21, E2E +2(3기기) → 세션 브랜치와 main
- [M5-06] 물길 바위굴·여울 이무기·G5 큰상인 등급, v0.4.9. 저장 구조 변경 없음. 브랜치 claude/gallant-maxwell-svzv1u → main
- [M5-07] 장비 재료 의뢰(덤 `gift`), v0.4.10. 저장 구조 변경 없음. 브랜치 claude/gallant-maxwell-svzv1u → main
- 2026-12-22: M5-08·M6-01·M6-02 완료, 앱 0.5.0. 세션 브랜치·main
