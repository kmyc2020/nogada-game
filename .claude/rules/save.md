---
paths:
  - 'src/core/save/**'
  - 'src/core/state.ts'
  - 'tests/fixtures/saves/**'
---

# 저장 호환

GameState 구조를 바꾸는 순서(어기면 하던 사람의 저장이 깨진다)

1. 바꾸기 **전에** `npx tsx scripts/make-save-fixture.ts`로 지금 버전의 견본 `tests/fixtures/saves/v<n>.json`을 남긴다
2. `SAVE_VERSION`을 올리고 `src/core/save/migrations.ts`에 변환을 더한다
3. 저장 스키마 `stateSchema.ts`를 고친다
4. 모든 옛 견본이 최신까지 올라오는 시험을 통과시킨다

- 이미 있는 견본 파일은 고치지 않는다
- 파생값(순자산·해금·능력치)은 저장하지 않는다. 상태에는 순수한 JSON만 둔다
