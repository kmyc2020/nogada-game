# PROGRESS — 진행 상황

> 새 세션은 `CLAUDE.md`의 재개 절차대로 이 파일의 **진행 중인 작업과 상태**, **다음 할 일**과 `git log --oneline -15`를 먼저 확인한다.
> 작업 하나를 끝낼 때마다, 세션을 끝낼 때, 사용 한도가 다가올 때 이 파일을 갱신하고 커밋·push한다.
> 최종 갱신: 2026-12-14 · M0 · 세션 브랜치 `claude/gallant-maxwell-svzv1u`

## 현재 마일스톤
**M0 계획 수립 — 문서 작성 완료, 사용자 승인 대기**
- 다음 마일스톤: M1 핵심 루프 최소 버전 (`docs/PLAN.md` §8)

## 마지막으로 완료한 작업
- M0-02 계획 문서 3종 작성: `docs/PLAN.md`, `CLAUDE.md`, `PROGRESS.md` (2026-12-14, 세션 브랜치와 main에 push)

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
1. **사용자 승인 대기** — `docs/PLAN.md` §10.1 항목 1~8. 승인 전에는 코드를 작성하지 않는다.
2. 승인 후 M1-01(프로젝트 골격)부터 순서대로 진행한다.
3. M1-03(배포) 차례가 되면 사용자 작업 B-1·B-2가 끝났는지 확인한다. 안 끝났으면 M1-03을 보류로 적고 M1-04로 넘어갔다가, 끝나면 돌아온다.

## 막힌 문제와 결정 필요 사항
### A. 사용자 승인 대기
- [ ] 계획 승인 (`docs/PLAN.md` §10.1): 세계관·명칭, 노가다 구성, 돈 불리기 구성, 보조 시스템, 경제 목표, 기술 스택, 마일스톤·M1 범위, 배포 정책

### B. 사용자 작업 필요
- [ ] B-1 저장소 public 전환 (M1-03 전) — Settings → General → Danger Zone → Change repository visibility
- [ ] B-2 Settings → Pages → Build and deployment → Source를 "GitHub Actions"로 (B-1 후)
- [ ] B-3 (선택) 세션 환경 네트워크 허용 목록에 `kmyc2020.github.io` 추가 — 세션이 배포 화면을 직접 확인하게 하려면

### C. 막힌 문제
- 없음

## 브랜치 메모
main에 합쳐지지 않은 `claude/*` 브랜치의 상태(이어받을 것 / 폐기)를 적는다.
- 없음 (`claude/gallant-maxwell-svzv1u`는 main과 같은 상태)

## 실기기 확인 기록
| 마일스톤 | 버전 | PC (마우스·키보드) | 폰 (터치·세로) | PC→폰 저장 이동 | 확인일 | 비고 |
|---|---|---|---|---|---|---|
| M1 | v0.1.0 | 대기 | 대기 | 대기 | | |

## 작업 로그
### 2026-12-14
- [M0-01] 사전 질문 4건 확정: 배포(저장소 public 전환 + GitHub Pages), 세션 이어받기(main 직접 push 허용), 게임 시간(행동 기반 하루), 분량(엔딩 + 자유 플레이). 저장소가 private + GitHub Free로 보여 Pages를 쓰려면 public 전환이 필요함을 확인.
- [M0-02] `docs/PLAN.md`, `CLAUDE.md`, `PROGRESS.md` 작성 → `claude/gallant-maxwell-svzv1u`와 main에 push. 사용자 승인 대기.
