---
paths:
  - 'src/ui/**'
  - 'src/world/**'
  - 'src/minigames/**'
  - 'src/gfx/**'
  - 'src/styles/**'
  - 'tests/e2e/**'
---

# 화면과 판

- 입력은 Pointer Events 하나로 마우스·터치를 함께. hover에만 있는 정보 금지, 누르는 곳은 44px 이상, 가로 스크롤 없음
- 판 안에 실시간 제한을 두지 않는다. 반사신경만 재는 판정 금지(사용자 원칙). 방향·감기처럼 손에 닿는 느낌은 숫자로 확인되지 않으니 꼭 해 봐 달라고 한다
- 미니게임은 성과만 돌려준다. 보상·시간·숙련은 코어가 계산한다
- 화면을 바꾸면 360×640과 1280×800 스크린샷을 직접 본다(deviceScaleFactor 1)
- E2E: `playwright install` 금지(설치된 Chromium을 설정이 쓴다), 늘 `--trace off`. 새 E2E는 여러 부분이 이어지는지 볼 때만 쓰고 계산은 단위 테스트로
- 가끔 실패하면 `--repeat-each 30`으로 되살려 원인을 고친다
