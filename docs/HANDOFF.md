# HANDOFF — 다른 AI가 이어서 "게임에 넣기"를 할 때

> 사용자: "너 한도 다 털렸을때 다른 ai가 통합정도는 걍 할수 있지 않냐?" (2026-12-27)
> 맛보기(`?try=`)는 다 만들어졌고 통과했다. 남은 일은 진짜 게임의 자리에 붙이고 저장·보상을 더하는 것이다. 새 재미를 짜는 일이 아니다.

## 0. 붙여 넣는 글 (사용자가 새 AI에게 그대로)

```text
GitHub 저장소 kmyc2020/nogada-game 을 이어서 작업해 줘. 한국어 존댓말로 답해.
1. main 과 claude/admiring-edison-agc65z 가지를 받아. 뒤 가지에 main 에 없는 '(작업 중)' 커밋이 있으면 그것부터 이어서 해.
2. CLAUDE.md, PROGRESS.md, docs/HANDOFF.md 를 이 순서로 읽어. 다른 문서는 HANDOFF 가 가리키는 절만 읽어.
3. HANDOFF §3 표에서 아직 안 끝난 맨 위의 '맡겨도 됨' 하나만 골라서 끝까지 해: 코드 → 걸린 시험 → 폰(360x640)과 PC(1280x800) 화면 직접 확인 → 문서 → 가지에 push → GitHub '전체 검사' 통과 → 같은 커밋을 main 에 push(저절로 배포).
4. 규칙·숫자·조작·재미를 새로 정하거나 바꾸지 마. 문서에 없는데 재미가 달라지는 것이 나오면 멈추고 나에게 물어. 사소한 것(크기·색·자리)은 묻지 말고 정해.
5. 시험을 지우거나 느슨하게 하지 마. main 에 force push 하지 마. 경제 시뮬은 돌리지 마. docs/STORY-SECRET.md 의 내용은 나에게 말하지 마.
6. 끝나면 무엇이 바뀌었는지와 1분 안에 해 볼 주소를 짧게 알려 줘. main 에 못 올렸으면 못 올렸다고 분명히 말해.
```

그 AI에게 있어야 하는 것: 저장소 쓰기 권한, Node 22, 크로미움을 띄울 수 있는 환경. 화면을 못 보는 AI에게는 맡기지 않는다. 시험은 '돌아감'만 알려 주고, 잘리거나 겹친 화면은 못 잡는다.

## 1. 일하는 차례 (하나마다)

1. `npm ci`. 맛보기를 끝까지 한 번 해 본다: `npx vite build && npx vite preview --port 4191` → `http://localhost:4191/?test=1&try=<이름>`
2. 그 놀이의 지시서 `docs/design/jobs/<이름>.md`를 읽는다. 본보기는 이미 넣은 톱질이다: 커밋 `6cbd76c`와 그 앞의 `[M9-82]`들, `docs/design/jobs/saw.md` §12
3. 붙이는 틀은 늘 같다

   | 층 | 하는 일 | 본보기 |
   |---|---|---|
   | 규칙 | 지금 할 수 있나, 이기면 무엇이 바뀌나. 순수 함수. 난수는 `core/rng` | `core/rivals.ts`, `reducerLate.ts` |
   | 데이터 | 숫자와 자리는 JSON과 스키마 | `data/rivals.json`·`rivals.ts` |
   | 판 | 맛보기 장면에 '진짜 판'용 인자만 더한다. 맛보기는 그대로 돌아야 한다. 판은 **성과만** 돌려주고 보상은 코어가 준다 | `minigames/rival/` |
   | 창 | 시작 단추와 결과. 글은 늦게 받는 파일에 | `ui/windows/rival.tsx`, `ui/rivalText.ts` |
   | 바로 서는 주소 | 준비된 저장으로 진짜 자리 앞에 선다 | `ui/try/TryVillage.tsx`·`index.ts` |

4. 세는 것만 저장하면 되면 `state.stats`에 적는다(저장 버전을 안 올려도 된다). 새 칸이 필요하면 `.claude/rules/save.md`의 네 단계를 **그 차례대로**. 견본은 바꾸기 전에 만든다
5. 설명은 처음 한 번만(`ctx.teach`). 이미 해 본 사람에게 또 띄우지 않는다
6. 시험: 규칙 시험, **첫날 상태에서 실제로 닿아 끝까지** 되는 시험, 이어짐만 보는 e2e 하나
7. `npm run check:fast`, `npm run check:bundle`, `npm run check:docs`, `npx playwright test <파일> --project small --trace off`(먼저 `npx vite build`, preview는 끈다)
8. 문서: 지시서에 §12(정한 것·안 넣은 것), `PROGRESS.md`, `docs/MILESTONES.md`(🔨는 하나만), `docs/PLAN.md` §8 그 줄, `docs/HISTORY.md` 한 줄, 아래 §3의 표
9. `npm version <새 버전> --no-git-tag-version` → 커밋 `[M9-NN] 한국어 제목 (vX.Y.Z)` → 가지에 push → `bash scripts/ship.sh <커밋>`(검사를 기다렸다 같은 커밋을 main에 올리고 배포까지 본다. 25분쯤. `gh`가 있어야 한다). 그동안 코드를 더 push하면 검사가 취소된다

## 2. 자주 걸리는 것

- **첫 화면 코드가 한도에 거의 찼다**(198.3 / 200KB). 창·판·글은 늦게 받는 묶음에. 첫 화면 파일(`ui/village/*`, `core/reducer.ts`)에서 늦게 받는 파일을 바로 import하지 않는다
- `core`는 `minigames`를 import하지 않는다. `minigames/horde/horde.ts`에서 새 규칙 파일을 값으로 불러오면 빌드한 화면만 안 열린다
- 음수 반지름의 `arc`, `render` 안에서 연기 더하기, `g.filter`(사파리에 없음)
- 사용자는 컨트롤과 멀티가 약하다: 너그럽게, 깰 수 없는 것 금지, 남은 횟수는 늘 보이게, 같은 단추는 늘 같은 일. PC는 마우스로 겨누고 클릭
- **전투 펫만** 싸움에 나간다. 결제·광고·뽑기·실시간 대기·도박, 다른 상업 게임의 이름·그림은 안 된다
- 사용자에게 놀라는 대목을 미리 말하지 않는다(지시서 §10에 적힌 물음만)

## 3. 남은 일곱과 맡겨도 되는지

맡길 때는 쉬운 것부터 이 차례로 한다(MILESTONES의 차례와 다르다). `정한 범위`는 처음 넣을 때 여기까지만 한다는 뜻이다. 설계의 나머지는 사용자가 해 본 뒤에 한다.

| 차례 | 놀이 | 맡기기 | 까닭 |
|---|---|---|---|
| 1 | 끌려가는 배 M9-83 | **맡겨도 됨** | 규칙·물고기·시험이 끝났다. 장면을 낚시에 품는 일만 남음 |
| 2 | 얼음 알까기 M9-117 | **맡겨도 됨** | 판이 홀로 서고 성과가 알 하나뿐. 가장 쉽다 |
| 3 | 도적 옷 M9-109 | **맡겨도 됨** | 소굴 땅을 그대로 쓴다. 입고 벗는 칸 하나를 저장 |
| 4 | 넋 무기 M9-105 | 잘하는 AI에게만 | 저장·대장간·모든 싸움에 닿는다. 1~3을 잘 끝낸 AI에게만 |
| 5 | 먹으면 바뀌는 몸 M9-107 | 맡기지 않음 | 숲(`field`)과 보스(`duel`)에는 몸이 붙을 자리가 아직 없다. 자리를 새로 짜야 한다 |
| 6 | 우기는 잔치 M9-111 | 맡기지 않음 | 앞에 와야 할 이야기(넉살의 넷째 사건과 끝)가 아직 없다 |
| 7 | 얼음 위의 싸움 M9-61 | 맡기지 않음 | 넣을 고장 자체를 새로 짓는 일이다 |

### 3.1 끌려가는 배
- **끝난 것**: `src/core/jobs/mishap.ts`(언제·누가·값·검사·기록)와 시험, `fishing.ts`의 `FishingPlan.mishap`·`FishingResult.mishap`, `jobs/index.ts`의 보상, `fishing.json`·`items.json`의 물고기 셋
- **`minigames/fishing/index.ts`**: `castIndex >= plan.mishap.cast`이고 아직 안 일어났고 감는 중(`reeling`, 진행 0.3 넘음)이면 `dark` 3초(장력 멈춤, "꾹: 계속 감기 · 떼기: 놓아주기"). 1초 넘게 떼면 `gone` 3.2초 뒤 감던 고기를 이어 감는다(`let`). 계속 감으면 `createMishapScene`(`from: 2`)을 안에 품어 `update`·`render`를 넘기고 그쪽의 `finish`를 가로챈다. 이기면(`won`) 그 던지기는 빈손이고 남은 던지기를 이어 한다. 세 번 뒤집히면(`lost`) 판이 끝난다. `who: 'friend'`는 싸움 없이 잉어를 던져 주고 간다(`visit`, 3.6초). 도중에 '지금 끝내기'는 `let`. 성과는 `mishapValid`를 지켜야 한다(이긴 던지기에는 catch 없음, 지면 모든 catch가 그 앞)
- **`minigames/mishap/index.ts`**: 인자 `who`·`soft`·`lives`·`pet`. `small` 기운 55, 날뛰기 없음, 작게 / `big` 80 / `master`·`brother` 100(맛보기 그대로). 바위 사이는 `startDrag(rng, falls + soft, …)`. 전에 진 놈은 머리에 내 노가 꽂힌 채 온다(`soft > 0`). 펫은 데리고 있는 펫을 `gfx/pet.ts drawPet`으로, 없으면 그리지도 단추를 두지도 않는다. 맛보기의 강아지는 그대로
- **글**: `ui/jobTexts.ts`의 낚시 글에 `mishapText.labels`(앞에 `m.`)와 `how.*`를 합친다. **결과 창**: `ui/village/jobs.tsx finishFishing`에 구경값 한 줄(사건 `job/completed`의 `money`를 쓴다. 다시 셈하지 않는다)과 졌을 때 도움말 한 줄

### 3.2 얼음 알까기
- 판 `minigames/flick/`(`FlickPlan { seed, from, won, only }` → `FlickResult { won }`), 설계 ICE §9
- **정한 범위**: 상대는 만들어진 셋 가운데 할아범과 꼬마 둘. 자리는 **눈마루 온천**(`ui/windows/spa.tsx`)의 단추 하나("알까기 한 판"). 서리 마을이 생기면 그리로 옮기고, 곰은 그때 나온다
- 이기면 그 상대의 알(납작·통통). 가진 알은 다음 판의 `won`으로. 그 뒤로는 상대마다 게임 하루 한 번 흔한 재료나 국 하나. 져도 잃는 것 없음. 돈을 걸지 않는다. 시간은 온천과 같은 만큼
- 저장: `state.stats`의 `flick.granpa`·`flick.kid`(이긴 수)와 오늘 받은 표시. 하루 표시에 새 칸이 필요하면 저장 버전을 올린다

### 3.3 도적 옷
- 판 `minigames/mask/`(소굴의 실제 지도 위에서 돈다), 설계 MAKE §8.1·8.2의 첫 줄, 지시서 `mask.md`
- **정한 범위**: 옷은 도적 옷 하나. 얻는 곳은 **소굴의 두목(`door.bandit_chief`)을 처음 이긴 날** 자루에서(설계의 '솔깃 둘째 사건'이 아직 없어서. 그 사건을 만들면 옮긴다). 이미 이긴 저장도 갖는다
- 옷장(`ui/windows/wardrobe.tsx`)에서 겉에 걸친다. 일옷의 효과는 그대로. 걸친 채 소굴 문에 들어가면 싸움 대신 이 판이 열린다. 하루 한 번. 끝까지 가면 두목의 술통 값, 들키면 쫓겨나고 잃는 것 없음. 옷에는 숫자를 달지 않는다
- 저장: `outfit.guise`·`outfit.guises`(새 칸, 버전 올림)

### 3.4 넋 무기
- 규칙 `core/souls.ts`·`duelSoul.ts`(싸움은 `DuelPlan.kit.soul`만 넣으면 돈다), 대장간 판 `minigames/soul/smithy.ts`·`forge.ts`, 설계 MAKE §1.1·2.1·9, 지시서 `soul.md`
- **정한 범위**: 넋 셋(엄니 `door.boar`, 혀 `door.toad`, 비늘 `door.imugi`)과 칼·창·방망이. 활, 길들이기, 한 몸, 버릇, 나머지 열다섯은 넣지 않는다
- 그 보스를 이기면 넋을 얻고(이미 이긴 저장은 모두), 대장간 창에서 대장간 한 판을 이기면 무기에 든다. 한 번 이긴 넋은 공짜로 옮기고 뺄 수 있다. 저장을 열었다고 모아치기가 저절로 바뀌면 안 된다
- 저장: `gear.souls`·`gear.soulOf`(MAKE §9). 대장간 판은 지금 엄니만 있다. 혀와 비늘은 MAKE §2.3의 표대로 '어질하게 하는 법'만 바꾼다
- 필드(`minigames/field`)와 굴의 무리 방에서도 같은 모아치기가 나와야 한다. 무리 방은 `HordePlan.soul`. 한 군데만 되면 올리지 않는다
