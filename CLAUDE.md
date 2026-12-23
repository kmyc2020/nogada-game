# CLAUDE.md — 세션 작업 규칙

노가다 미니게임으로 돈을 벌어 불리고, 번 돈으로 탐험하는 1인용 브라우저 게임(가제 「물빛나루 장돌뱅이」). PC·모바일, 현질 없음.
글 메뉴가 아니라 **걸어 다니는 2D 마을**이다. 새 기능도 글 화면이 아니라 마을의 장소나 캔버스 장면으로 만든다.
배포: https://kmyc2020.github.io/nogada-game/ (main에 올리면 자동)

## 문서 — 통째로 읽지 않는다
| 파일 | 언제 |
|---|---|
| `PROGRESS.md` | 시작할 때 늘. 지금 상태와 다음 할 일만 있다 |
| `docs/PLAN.md` §8 | 맡은 작업 줄과 그 줄이 가리키는 절만(`grep -n '^##'`로 찾는다) |
| `docs/LOOP.md` · `docs/FUN.md` | M8 후반을 만들 때, 그 절만 |
| `docs/PROCESS.md` | 일하는 방법을 바꾸거나 돌아볼 때 |
| `docs/DATA.md` · `BALANCE.md` · `HISTORY.md` | 필요할 때 검색만 |

저장·데이터·화면·시뮬을 만질 때의 규칙은 `.claude/rules/`에 있고 그 파일을 열면 저절로 보인다.

## 시작
1. `git fetch origin --prune && git merge --ff-only origin/main`, `git branch -r --no-merged origin/main`(이전 세션이 남긴 `claude/*`가 있으면 PROGRESS "브랜치 메모"와 견줘 이어받을지 정한다), `npm ci`
2. PROGRESS.md와 `git log --oneline -15`를 본다. 둘이 다르면 git이 맞다
3. **이 대화에서 끝낼 조각 하나**를 정해 PROGRESS에 적는다. 반쯤 끝난 일이 있으면 그것이 먼저다. 계획에 없는 일은 PLAN §8에 ID를 더하고 시작한다
4. PROGRESS에 '사용자 승인 대기'나 '멈춤'이 있으면 그 일은 하지 않는다

## 한 조각의 흐름
1. **화면 먼저**: 새 장면·새 놀이는 저장·보상·시뮬 없이 해 볼 수 있는 작은 판부터 배포해 보인다. 재미가 확인된 뒤 규칙·저장·봇·문서를 붙인다
2. **고치는 동안은 걸린 것만**(1분 안): `npm run check:fast` / `npm run sim:focus -- <목표 ID>` / `npx playwright test <파일> --project small --trace off`
3. 고장을 고칠 때는 **그 고장을 되살리는 시험부터** 쓴다. 같은 문제를 두 번 고쳐도 안 되면 멈추고, 배운 것을 적어 새 대화에서 다시 한다
4. 규칙·저장·경제를 바꾼 큰 조각은 올리기 전에 `/code-review medium` 한 번. 틀린 동작만 고치고 취향 지적은 넘긴다
5. 세션 브랜치에 push → GitHub '전체 검사' 통과 → **같은 커밋**을 main에 push. 기다리는 동안 같은 시험을 또 돌리지 않는다. 실패하면 그것 하나만 되살려 고친다. 재시도로 덮지 않는다
6. 보고 끝에 **해 볼 것**을 준다: 주소, 1분 안에 새것에 닿는 길, 물어볼 것 한두 가지. PROGRESS '안 해 본 것'에 올린다
7. **안 해 본 것이 셋 넘게 쌓이면** 새 설계를 더하기 전에 해 봐 달라고 먼저 말한다(그래도 이어 가자고 하면 따른다)

## 대화 길이
- 한 조각 = 한 대화. 조각이 끝났거나 `[대화 길이 알림]`이 오면, 기록을 push한 뒤 **먼저 새 대화로 옮기자고 말하고** 붙여 넣을 첫 문장을 준다
- 긴 출력은 파일로 받아 필요한 줄만 본다. 문서는 절만 읽는다. `update-config` 스킬은 부르지 않는다(12만 토큰)

## 지킬 것
1. **원작 콘텐츠 금지**: 원작이나 다른 상업 게임의 이름·그림·글·배치를 쓰거나 찾아보지 않는다. 이름은 우리말 일반명사로 새로 짓는다
2. **현질 구조 금지**: 결제·광고·뽑기·시간 단축·실시간 대기·출석 보상·기간 압박·도박을 만들지 않는다. 게임 시간은 플레이로만 흐른다
3. **PC와 모바일**: 마우스·키보드와 터치, 가로와 세로 모두 되어야 끝이다
4. **콘텐츠와 수치는 `src/data/*.json`에**. 배포된 ID는 바꾸거나 지우지 않는다(`deprecated`)
5. **저장 호환**: GameState를 바꾸면 저장 버전·변환·fixture(`.claude/rules/save.md`)
6. 시험을 지우거나 느슨하게 해서 통과시키지 않는다
7. 의존성은 꼭 필요할 때만, PLAN §6.3 표에 까닭과 함께
8. 범위나 핵심 규칙이 바뀌면 사용자 승인을 먼저 받고, PLAN의 그 절과 §11에 한 줄 적는다
9. 저장소는 공개다. 토큰·개인정보를 올리지 않는다

## 코드
- TypeScript strict. 이름은 영어, 주석·문서·화면 글은 한국어. 화면 글은 `src/ui/text.ko.ts`·`villageText.ts`
- `core` 순수 규칙(DOM·`Date.now()`·`Math.random()` 금지, 난수는 `core/rng`) / `data` JSON과 스키마 / `minigames` 캔버스 판, 성과만 돌려줌(보상은 코어) / `world` 마을 장면 / `gfx` 사람 그림 / `ui` Preact(`village` 틀, `windows` 장소 창) / `store` 상태·자동 저장 / `sim` 경제 시뮬
- 돈은 정수(냥), 표시는 만·억. localStorage 키는 `nogada-game/`로 시작

## 올리기 (사용자가 main 직접 push를 허가함, 2026-12-14)
```bash
git fetch origin main && git merge origin/main   # main이 앞서 있을 때만
git push -u origin <세션 브랜치>                  # '전체 검사'가 돈다
git push origin HEAD:main                        # 통과한 뒤, 같은 커밋
gh api "repos/kmyc2020/nogada-game/actions/runs?per_page=2"
```
- 커밋은 한국어로, 작업 ID를 앞에: `[M1-07] 시세 모델과 판매 포화 계산`. 덜 된 것은 제목에 `(작업 중)`을 넣고 세션 브랜치에만
- main에 force push 금지. PR은 사용자가 요청할 때만. 문서만 바꿨으면 검사 없이 올려도 된다(`npm run check:docs`는 돌린다)

## 기록
- 조각이 끝날 때, 멈출 때, 30분 넘게 걸리면 중간마다: PROGRESS 갱신 → 커밋 → push. 끝난 일은 PLAN §8 체크, HISTORY에 한 줄, PROGRESS에서 지움
- 멈출 때는 끝난 것 / 남은 것 / 깨진 것 / **해 보고 버린 길** / 바로 다음 할 일(파일·함수·명령)을 적는다
- 사용자가 같은 것을 두 번 바로잡으면 규칙으로 적는다. 글로 막히지 않으면 검사나 훅으로 만든다. 문서가 한도를 넘으면 더하기 전에 지운다
