# CLAUDE.md — 세션 작업 규칙

모든 Claude Code 세션은 이 파일을 먼저 따른다. 설계 근거와 세부 사항은 `docs/PLAN.md`에 있다.

## 프로젝트
- **한 줄 요약**: 노가다 미니게임으로 돈을 벌고, 예금·시세 매매·가게·일꾼·마을 사업으로 돈을 불리고, 도구·등급·지역 해금으로 성장하고, 번 돈으로 장비·동료를 갖춰 탐험하는(M5 예정) 1인용 브라우저 경제 시뮬레이션. 글 메뉴가 아니라 간단한 2D 마을을 걸어 다니며 가게에 들어가 논다(PLAN §4.7). 새 기능도 글 화면이 아니라 마을의 장소·캔버스 장면으로 만든다(가제 「물빛나루 장돌뱅이」). 2000년대 한국 플래시 게임 '시장놀이' 장르의 재미 구조만 참고한 오리지널 작품이며 PC·모바일을 함께 지원하고 현질 구조가 없다.
- **계획서**: `docs/PLAN.md` — 게임·경제 설계, 아키텍처, 마일스톤 체크리스트(작업 ID). 작업 전에 맡은 마일스톤(§8)과 관련 설계 절을 읽는다.
- **진행 상태**: `PROGRESS.md` — 현재 마일스톤, 진행 중 작업, 다음 할 일, 막힌 문제, 작업 로그.
- **저장소·배포**: `kmyc2020/nogada-game` → GitHub Pages `https://kmyc2020.github.io/nogada-game/` (main push 시 GitHub Actions가 검사 후 자동 배포. 저장소 public 전환 후부터 동작).

## 단계 게이트
- `PROGRESS.md`의 "막힌 문제와 결정 필요 사항"에 **사용자 승인 대기** 항목이 있으면, 그 승인에 의존하는 구현을 시작하지 않는다. 계획(PLAN.md)이 승인되기 전에는 코드를 쓰지 않는다.

## 세션 시작: 재개 절차 (순서대로)
1. 최신 상태를 받는다.
   ```bash
   git fetch origin --prune
   git merge --ff-only origin/main    # 실패하면 git merge origin/main 후 충돌 해결
   ```
2. main에 합쳐지지 않은 이전 세션 작업을 찾는다.
   ```bash
   git branch -r --no-merged origin/main
   ```
   - `origin/claude/*`가 나오면 `git log --oneline origin/main..<브랜치>`와 `git show <브랜치>:PROGRESS.md`로 상태를 확인한다.
   - 이어받을 작업이면 현재 브랜치에 merge한다. PROGRESS.md "브랜치 메모"에 '폐기'로 적힌 브랜치는 무시한다.
   - 얕은 클론이라 비교가 안 되면 `git fetch --unshallow` 후 다시 확인한다.
3. `PROGRESS.md`를 읽는다: 현재 마일스톤, 진행 중인 작업과 상태, 다음 할 일, 막힌 문제.
4. `git log --oneline -15`로 최근 커밋을 확인한다. PROGRESS.md와 다르면 git 기록을 사실로 보고 PROGRESS.md부터 바로잡는다.
5. 반쯤 끝난 작업이 있으면 **새 작업보다 먼저** 그 상태를 점검한다: 남긴 메모와 코드 대조 → `npm ci` → `npm run check` → 깨진 곳부터 고친 뒤 이어간다.
6. 코드가 있으면 `npm ci`로 의존성을 설치한다.

## 작업 규칙
1. **한 번에 하나의 작업만** 한다. 작업 단위 = PLAN.md 체크리스트의 작업 ID(예: `M1-07`). 시작할 때 PROGRESS.md "진행 중인 작업"에 적고, 끝나면 PLAN.md 체크박스를 체크한다. 계획에 없는 작업이 필요하면 PLAN.md에 ID를 추가한 뒤 시작한다.
2. **작업 단위로 커밋하고 즉시 push**한다(아래 브랜치 규칙). 커밋 메시지는 한국어로, 작업 ID를 앞에 붙인다: `[M1-07] 시세 모델과 판매 포화 계산`.
3. **원작 콘텐츠 금지**: 원작의 캐릭터·이름·맵·그래픽·텍스트·UI 배치를 쓰거나 흉내 내지 않는다. 원작 자료를 찾아보지 않는다. 다른 상업 게임의 고유명사·에셋도 쓰지 않는다. 이름은 우리말 일반명사를 조합해 새로 짓는다.
4. **현질 구조 금지**: 유료 재화, 결제, 광고, 확률형 뽑기, 시간 단축, 실시간 에너지·대기, 출석·연속 접속 보상, 기간 한정 압박, 도박형 미니게임을 만들지 않는다. 게임 시간은 플레이 행동으로만 흐른다.
5. **PC와 모바일 양쪽 동작 확인**: 마우스·키보드와 터치, PC 가로와 모바일 세로 양쪽에서 동작해야 완료다. 세션에서는 Playwright `desktop`·`mobile` 프로젝트로 확인하고, 실기기 확인은 마일스톤 끝에 사용자에게 요청해 PROGRESS.md에 기록한다.
6. **콘텐츠는 데이터 파일에**: 아이템·노가다·도구·상점·지역·등급과 밸런스 수치는 `src/data/*.json`에 둔다. 코드에 콘텐츠 이름이나 밸런스 수치를 하드코딩하지 않는다. 데이터를 바꾸면 `npm run validate:data`.
7. **코어는 순수하게**: `src/core/`는 DOM·window·localStorage·`Date.now()`·`Math.random()`을 쓰지 않는다. 난수는 `core/rng`(시드 기반)만 쓴다. 미니게임은 성과만 돌려주고 보상은 코어가 계산한다.
8. **저장 호환성**: GameState 구조를 바꾸면 저장 버전을 올리고 마이그레이션과 fixture 테스트를 추가한다. 순서: 구조를 바꾸기 **전에** `npx tsx scripts/make-save-fixture.ts`로 현재 버전 fixture(`tests/fixtures/saves/v<n>.json`)를 남긴다 → `SAVE_VERSION`을 올리고 `src/core/save/migrations.ts`에 변환 추가 → 저장 스키마(`stateSchema.ts`) 갱신. 기존 fixture 파일은 고치지 않는다. 배포된 데이터 ID는 바꾸거나 지우지 않는다(`deprecated` 처리).
9. **밸런스 수치를 바꾸면** `npm run sim:quick`으로 목표치를 확인한다. 목표치 자체나 큰 조정은 근거와 함께 `docs/BALANCE.md`에 기록한다.
10. **의존성 추가**는 꼭 필요할 때만 하고, PLAN.md §6.3 표에 이유와 함께 적는다.
11. **계획 변경**: 설계를 바꿔야 하면 PLAN.md를 고치고 §11 변경 이력에 적는다. 범위·핵심 규칙이 바뀌는 변경은 사용자 승인을 먼저 받는다.
12. **비밀 정보 금지**: 저장소는 public(전환 예정)이다. 토큰·개인정보를 커밋하지 않는다.

## 브랜치·push 규칙 (사용자 명시 허가, 2026-12-14)
- 세션은 배정된 `claude/*` 브랜치에서 작업한다.
- **사용자는 main 브랜치로의 직접 push를 명시적으로 허가했다.** 조건: 작업 단위가 끝났고 `npm run check`가 통과했을 것(문서만 바뀐 경우 생략 가능).
- push 순서:
  ```bash
  git push -u origin <세션 브랜치>
  git fetch origin main
  git merge origin/main         # main이 앞서 있을 때만. merge했다면 npm run check 다시 실행
  git push origin HEAD:main
  ```
- main에 force push·히스토리 재작성 금지. push가 거절되면 fetch → merge → check → 다시 push.
- 검사를 통과하지 못한 미완성 작업(WIP)은 **세션 브랜치에만** push하고, PROGRESS.md에 브랜치 이름과 상태를 적는다.
- 마일스톤 완료 시 버전 태그(`v0.1.0` 등) push를 허용한다.
- PR은 사용자가 요청할 때만 만든다.
- main push 뒤에는 배포 워크플로 결과를 확인한다: `gh api "repos/kmyc2020/nogada-game/actions/runs?branch=main&per_page=1"`. 실패했으면 다음 작업보다 먼저 고친다.

## 진행 기록 규칙 (PROGRESS.md)
- **작업 하나를 끝낼 때마다** PROGRESS.md를 갱신하고 커밋·push한다(작업 커밋에 함께 넣어도 된다).
- **세션을 끝낼 때, 사용 한도가 다가올 때** 반드시 갱신·커밋·push한다. 한도는 미리 알기 어려우므로 30분 넘게 걸리는 작업은 하위 단계마다 WIP 커밋 + PROGRESS.md 갱신 + push를 한다.
- **작업 도중 멈출 때**는 "진행 중인 작업과 상태"에 다음을 구체적으로 남긴다: 끝난 부분 / 남은 부분 / 깨진 테스트·알려진 문제 / 다음에 바로 할 일(파일·함수·명령 수준) / WIP가 있는 브랜치와 main 반영 여부.
- 날짜별 작업 로그에 한 줄 이상 추가한다(작업 ID, 결과, 브랜치).
- 사용자만 할 수 있는 일(실기기 확인, 설정 변경, 승인)은 "막힌 문제와 결정 필요 사항"에 올린다.

## 검증
| 명령 (M1-01·M1-02 이후 유효) | 내용 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run check` | 타입 검사 + 데이터 검증 + 단위 테스트 + 빠른 시뮬 + 빌드. main push 전 필수 |
| `npm run e2e` | Playwright `desktop`·`mobile`·`small` 프로젝트 |
| `npm run sim` | 전체 경제 시뮬레이션 → `sim/out/summary.md` |
| `npm run sim:explore` | 탐험 봇: 장비·실력별 승률·시간·전리품 값(장비·적·전리품을 바꿨을 때) |

- 클라우드 세션의 Playwright: `playwright install`을 실행하지 않는다. 미리 설치된 Chromium(`/opt/pw-browsers/chromium`)을 쓰고(설정 파일이 `PW_CHROMIUM_PATH` 환경 변수로 받는다), 실행할 때 `--trace off`(디버깅할 때만 on).
- UI를 바꾸면 360×640과 1280×800 스크린샷을 직접 보고 확인한다(세션 확인용은 deviceScaleFactor 1).
- 세션 환경에서는 `*.github.io`에 접속할 수 없다(네트워크 정책). 배포는 Actions 결과로 확인하고, 화면 확인은 사용자에게 요청한다.

## 코드 규칙 요약 (상세: PLAN.md §7)
- TypeScript strict. 식별자는 영어, 주석·문서·UI 문구는 한국어. UI 문구는 `src/ui/text.ko.ts`·`villageText.ts`에 모은다.
- 폴더 책임: `core`(순수 규칙) / `data`(JSON + 스키마) / `minigames`(캔버스, 성과만 반환) / `world`(걸어 다니는 마을 장면) / `gfx`(사람 그림) / `ui`(Preact: `village` 틀, `windows` 장소 창) / `store`(상태·자동 저장) / `sim`(경제 시뮬레이션).
- 입력은 Pointer Events로 마우스·터치를 함께 처리한다. hover에만 의존하는 기능 금지, 터치 대상 최소 44px.
- 돈은 정수(냥), 표시는 한국식 단위(만·억). localStorage 키는 `nogada-game/` 접두어.

## 세션 종료 체크리스트
- [ ] 작업 커밋을 세션 브랜치에 push했고, 검사를 통과했다면 main에도 push했다
- [ ] PLAN.md 체크박스와 PROGRESS.md(진행 중 작업, 다음 할 일, 로그)를 갱신해 push했다
- [ ] 사용자에게 보고했다: 한 일, 확인 요청할 것, 결정이 필요한 것
