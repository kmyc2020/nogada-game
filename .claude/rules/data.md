---
paths:
  - 'src/data/**'
---

# 콘텐츠 데이터

- 스크립트로 고칠 때는 `json.dumps(…, indent=2)` 뒤 prettier(`fields.json`만 한 줄로 쓴 뒤 prettier). 반대로 하면 파일이 통째로 바뀐다
- 바꾼 뒤 `npm run validate:data`. 밸런스 수치를 바꿔도 시뮬은 돌리지 않는다(`.claude/rules/sim.md`)
- 필드 설명의 원본은 `schema.ts` 주석이다. 필드를 더하면 주석을 달고 `validate.ts`(서로 가리키는 ID 검사)·`raw.ts`도 함께 고친다
- ID·조건·효과 쓰는 법과 콘텐츠 더하는 순서는 `docs/DATA.md`
- 배포된 ID는 바꾸거나 지우지 않는다. 안 쓰게 되면 `deprecated: true`
- 새 물건은 있는 것 셋 이상과 이어지게 한다(FUN §4)
- 첫 화면에 필요 없는 데이터는 따로 받는 묶음에 둔다(첫 화면 JS 200KB, `check:bundle`이 막음)
