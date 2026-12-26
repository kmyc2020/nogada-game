# 지시서: 펫 내보내기 첫 판 `?try=pack` (M9-70)

> **이 파일만 읽고 만든다.** 일하는 법은 [`../BUILD.md`](../BUILD.md) §1. 까닭이 궁금할 때만 `PET.md` 1~2장을 찾아본다. 둘이 다르면 **이 파일이 맞다.**
> 줄 번호는 2026-12-25의 것이다. 밀렸으면 함수 이름으로 찾는다. 숫자는 모두 손으로 정한 시작값이다.
> 저장·보상·필드·큰 재주·갈래·우르르 단추는 **만들지 않는다.** 화면에 없는 것을 더 넣지 않는다.

## 0. 다 만들면 이렇게 된다

싸움터 하나에서 싸움 셋을 잇는다. 펫마다 단추가 하나씩 있다. 누르면 뛰쳐나가 재주를 터뜨리고, 적은 방금 나온 놈을 본다. 나는 등 뒤에서 때린다. 위험한 펫은 다시 눌러 뺀다.

| 차례 | 내 펫 | 적 | 이 판에서 배우는 것 |
|---|---|---|---|
| 1 | 강아지 | 너구리(느림) | 내보내면 등을 보인다. 너무 때리면 눈치챈다 |
| 2 | + 염소 | 장닭(빠름) | 번갈아 내보낸다. 위험하면 뺀다. 이으면 두 겹 |
| 모닥불 | | | 다친 펫을 쉬게 하고 쓰러진 펫을 살린다 |
| 3 | + 숯돼지(전설) | 성난 멧돼지 | 셋을 함께. 휩쓸기에는 약한 놈만 뺀다 |

**재미의 가운데**: 누르는 순간 바로 한 방이 터지고, 등 뒤는 마음껏 때려도 안전하고, 언제 뺄지 조마조마하다. 이 셋이 안 느껴지면 나머지가 다 되어도 실패다.

## 1. 새 파일과 고칠 파일

| 파일 | 하는 일 | 걸음 |
|---|---|---|
| `src/core/duelMate.ts` 새로 | 규칙 전부. `duel.ts`에서는 **타입만** 가져온다(`import type`). 서로 물리지 않게 | 2~5 |
| `src/core/duelMate.test.ts` 새로 | §8의 시험 | 2~5 |
| `src/core/duel.ts` | §4의 열두 자리에 몇 줄씩만 | 2~5 |
| `src/minigames/engine/types.ts:64`, `pad.ts:8` | 글쇠 1~5 | 1 |
| `src/minigames/duel/controls.ts` | 펫 단추 자리와 긋기 | 1 |
| `src/minigames/duel/foeBody.ts` 새로 | 적의 몸·꼬리·등 고리 | 3 |
| `src/minigames/duel/mateArt.ts` 새로 | 펫·단추·눈·글자·소리 | 3~6 |
| `src/minigames/duel/index.ts` | 위의 것을 부르는 자리만 | 3~6 |
| `src/audio/cue.ts`, `speaker.ts` | 소리의 높낮이 | 6 |
| `src/minigames/pack/index.ts` 새로 | 싸움 셋과 모닥불을 잇는 장면 | 1, 7 |
| `src/minigames/scenes.ts` | `export { packMinigame } from './pack';` | 1 |
| `src/ui/packText.ts`, `src/ui/try/TryPack.tsx` 새로, `src/ui/try/index.ts` | 글과 맛보기 | 1, 7 |

**가장 중요한 약속**: 펫 팀이 없는 싸움(`p.kit.pack`이 없음)은 지금과 한 글자도 다르지 않다. `src/core/duel.test.ts`의 시험이 하나도 안 바뀐 채로 통과해야 한다.

## 2. 숫자

### 2.1 펫 셋 (`duelMate.ts`의 `PACK_MATES`)

내 최대 체력 100, 칼(`style.sword`) 기준으로 이미 셈한 값이다. 식을 만들지 말고 이 숫자를 그대로 적는다.

| | 강아지 `pet.puppy` 🐶 | 염소 `pet.goat` 🐐 | 숯돼지 `pet.charcoal_pig` 🐖 |
|---|---|---|---|
| `maxHp` 체력 | 46 | 46 | 184 |
| `bite` 한 입 / `biteMs` 간격 | 1 / 1600 | 4 / 2000 | 12 / 1500 |
| `tough` 맞을 때 곱함 | 1 | 0.85 | 0.6 |
| `keen` 눈썰미(ms) | 620 | 700 | `Infinity`(안 피함) |
| `pull` 끌기 | 1.3 | 0.7 | 1.5 |
| `pace` 걸음 | 1.15 | 1 | 0.95 |
| `open` 재주가 내는 틈 / `openMs` | `turn` 돌려세움 / 2500 | `slip` 미끄러짐 / 2000 | `fall` 넘어짐 / 1800 |
| `trickMs` 재주가 다시 차기까지 | 9000 | 6000 | 8000 |
| `trickHit` 재주의 피해 | 4 | 16 | 48 |
| `backMs` 뺀 뒤 다시 나가기까지 | 2500 | 2500 | 2000 |
| 그림 크기 / 빛 | 24 / 없음 | 28 / 없음 | 34 / `#ff6b1a`, `rank: 3` |
| 울음 | 멍멍! | 매애! | 꾸르릉! |

### 2.2 싸움 셋 (`src/minigames/pack/index.ts`의 `FIGHTS`)

| | 1 너구리 | 2 장닭 | 3 멧돼지 |
|---|---|---|---|
| `enemyId` | `foe.raccoon` | `foe.rooster` | `foe.boar` |
| `foe: { hp, damage }` | 0.65(=260), 1.3 | 0.8334(=300), 1.4 | 2.1154(=1100), 1.3 |
| `mates` | 강아지 | 강아지, 염소 | 강아지, 염소, 숯돼지 |
| `sweep` 휩쓸기 | false | **false** | true |
| 이름표(화면의 적 이름) | 자료 그대로 | 자료 그대로 | '성난 멧돼지' |

- 내 `kit`: `{ hp: 100, maxHp: 100, attackMul: 1, bombs: 0, foods: [🍙 30, 🍙 30], pack: {...} }`. 싸움마다 내 체력은 가득, 주먹밥 둘.
- 펫의 체력은 다음 싸움으로 이어진다. 1 → 2로 갈 때만 강아지가 28보다 낮으면 28로 올린다.
- 지면 **그 싸움부터** 다시. 펫의 체력은 그 싸움을 시작할 때의 것으로 돌린다.

### 2.3 규칙의 숫자 (`duelMate.ts` 맨 위에 상수로)

| 이름 | 값 | 뜻 |
|---|---|---|
| `CROUCH_MS` | 60 | 누른 뒤 웅크림 |
| `RUN` | 420 | 달리는 빠르기. 멀면 `max(RUN × pace, 거리 / 0.34초)`. **누르고 0.4초 안에 닿아야 한다** |
| `STAND` | 22 | 적의 반지름에 더해 서는 거리 |
| `MOVE_AGAIN` | 90 | 적이 이만큼 움직이면 다시 자리를 잡는다 |
| `SLOTS` | 180, 110, 250, 60, 300 | 적에서 본 자리. **내가 있는 쪽이 0도.** 나온 차례대로 |
| `BACK_ARC` | 100 | 보는 쪽에서 이만큼(도) 넘게 벗어나면 등 |
| `TURN_MS` | 180 | 반 바퀴 도는 시간(그림과 등 판정이 함께 쓴다) |
| `NOTICE` | light 0.12, heavy 0.30, stone 0.05 | 눈치. 보고 있는 펫의 `pull`로 나눈다. **틈 동안에는 절반만** |
| `NOTICE_REST` / `NOTICE_FADE` | 400ms / 0.45 | 이만큼 안 때리면 1초에 이만큼 빠진다 |
| `NOTICE_WARN` | 0.7 | 눈이 주황 |
| `NOTICE_NEW` | 0.5 | 새 펫이 들이대면 한 번에 빠지는 양 |
| `ON_ME_MIN` | 550 | 눈치채고 나를 칠 때 준비가 가장 짧은 값(ms) |
| `GRAZE` | 0.35 | 스치면 이만큼만 |
| `OTHER_BITE` | 1.5 | 적이 안 보는 펫의 한 입에 곱함 |
| `HOME_FAST` | 1.5 | 곁에 있으면 재주가 이만큼 빨리 찬다 |
| `CALL_MS` | 250 | 돌아오는 시간. 이동안 안 맞는다 |
| `WHIFF_MS` | 900 | 헛손질 뒤 비틀거림 |
| `LOST_MS` | 800 | 아무도 안 남으면 두리번거림 |
| `SWEEP` | 준비 1000, 반지름 +64, 나 14, 펫 40 | 네 번째 동작마다. 펫의 40에 `tough`를 곱한다 |
| `TOPPLE_MS` | 2000 | 휩쓸었는데 아무도 없으면 제풀에 넘어짐 |
| `TEAM` | turn 2, fall 2.2, slip 2, 벽에 박히면 2.6 | 합의 배수. 이은 겹마다 +0.5(네 번까지) |
| `TEAM_BITE` | 3 | 합에서 나가 있는 펫이 저마다 더 내는 피해(한 입의 배수) |
| `SLIDE` | 재주 110px, 합 160px, 빠르기 420 | 미끄러짐. 벽에 닿으면 멈추고 틈 +1000ms |

등의 피해: 등이면 ×1.5, 등이면서 빈틈이면 ×2.0(1.6과 곱하지 않는다).

## 3. `duelMate.ts`의 꼴

말이 헷갈리지 않게: 코드의 `foe.phase === 'gap'`은 적이 **숨을 고르는 때**다. 이 지시서의 **틈**(적이 무너진 때)은 `pack.opening`이다.

```ts
import type { DuelEvent, DuelState, Spot } from './duel'; // 타입만

export type OpenKind = 'turn' | 'slip' | 'fall';
export interface MateDef { id: string; emoji: string; sound: string; /* 2.1의 열 전부 */ }
export interface PackKit {
  mates: readonly { def: MateDef; hp: number; down: boolean }[];
  sweep: boolean;
}
export interface MateOrder { i: number; out: boolean }

export interface Mate {
  /** 곁 / 웅크림·달려감 / 자리를 지킴 / 돌아옴 / 쓰러짐 */
  mode: 'home' | 'rush' | 'stand' | 'back' | 'down';
  /** 나온 차례(클수록 나중). 곁에 있으면 0 */
  order: number;
  x: number; y: number;
  hp: number;
  /** 이 모습이 된 때 */
  from: number;
  /** 다시 나갈 수 있는 때 */
  readyAt: number;
  /** 재주가 찰 때까지 남은 ms. 0이면 찼다 */
  trickLeft: number;
  /** 스스로 쓰기 0.5초 전부터 빛나는 끝. 아니면 null */
  glowUntil: number | null;
  biteAt: number;
  /** 자리를 잡은 때의 적의 자리와, SLOTS의 몇째 자리인가 */
  anchor: Spot; slot: number;
}
export interface Pack {
  mates: Mate[];
  /** 나온 차례를 매기는 셈 */
  count: number;
  /** 눈치 0~1, 마지막으로 때린 때, 지금 나를 노리는가 */
  notice: number; hitAt: number; onMe: boolean;
  /** 이번 동작이 노리는 것(-1 = 나). 준비를 시작할 때 정해지고 새 펫이 끼어들 때만 바뀐다 */
  target: number;
  /** 노리던 펫이 빠졌다: 그 빈자리 */
  whiff: Spot | null;
  /** 천천히 도는 적의 얼굴 쪽(rad) */
  face: number;
  opening: { kind: OpenKind; from: number; until: number; links: number; used: boolean; lights: number; wall: boolean } | null;
  /** 앞 틈이 끝난 뒤 적이 끝낸 동작 수 / 마지막 휩쓸기 뒤의 동작 수 */
  sinceOpen: number; sinceSweep: number;
  /** 이번 동작이 준비를 마치고 실제로 나갔는가(끊기지 않았는가) */
  acted: boolean;
  slide: { dx: number; dy: number; left: number } | null;
  /** 던진 것은 300ms 뒤에 닿는다 */
  due: { at: number; damage: number; windup: number } | null;
  /** 이번 돌진에서 이미 받았다 */
  rammed: boolean;
  lostUntil: number;
  tally: { team: number; links: number; clean: number; down: number };
}

/** duel.ts가 빌려주는 손. 여기서 duel.ts의 함수를 직접 부르지 않는다 */
export interface PackHands {
  r: number; // 적의 반지름
  arena: { left: number; right: number; top: number; bottom: number };
  floor(ms: number): void; // 하던 것을 멈추고 주저앉음
  reaim(): void; // aimAt
  hurtFoe(amount: number): void; // 체력만 깎고, 0이면 이김. 알리는 것은 부르는 쪽의 사건이 한다
  mul: number; // p.foe.damage
  attack: boolean; // 지금 동작이 때리는 것인가(kind가 'rest'가 아님)
}
```

### 3.1 함수와 할 일

| 함수 | 할 일 |
|---|---|
| `startPack(kit, me)` | 모두 `home`(쓰러진 것은 `down`), `trickLeft` 0, `face` = π/2, `target` -1 |
| `lookedAt(pack)` | `onMe`면 -1. 아니면 `stand`인 펫 가운데 `order`가 가장 큰 것의 번호, 없으면 -1 |
| `preySpot(s)` | 적이 `windup`·`act`이면 `whiff ?? (target < 0 ? s.me : 그 펫)`. 아니면 `lookedAt`의 것 |
| `isBehind(s, from = s.me)` | `face`와 (from − 적)의 각이 100도보다 크면 true |
| `backMul(s, open)` | 등이 아니면 `open`. 등이면 `open > 1 ? max(2, open) : 1.5` |
| `pickTarget(s)` | 준비를 시작할 때 부른다. `whiff = null`, `rammed = false`, `target = lookedAt` |
| `windupOf(s, ms, attack)` | `target`이 -1이고 `onMe`고 `attack`이면 `max(ms, 550)`. 아니면 `ms` |
| `onAct(s, attack)` | 준비가 끝나 동작이 나가는 순간. `acted = true`. `attack && onMe && target === -1`이면 `notice = 0, onMe = false`(나를 한 번 쳤으니 다시 펫을 본다) |
| `countMove(s, kit)` | 동작 하나가 끝났을 때. `acted`면 `sinceOpen += 1`, 그리고 `acted = false`. `sinceSweep`은 **끊긴 동작까지** 늘 1 올린다(안 그러면 줄곧 끊어서 휩쓸기가 영영 안 나온다). `kit.sweep`이고 `stand`가 둘 이상이고 `sinceSweep >= 4`면 0으로 되돌리고 true(=이제 휩쓴다) |
| `noticeHit(s, how)` | `lookedAt`이 -1이면 아무 일 없음. `notice += NOTICE[how] / pull`(틈이면 절반). `hitAt = s.t`. 0.7을 처음 넘으면 `{type:'notice', level:'warn'}`, 1이 되면 `onMe = true`와 `level:'turn'` |
| `teamMul(s, heavy)` | 틈이 없거나 끝났거나 `used`면 1. 가볍게는 `lights`를 올려 셋째일 때만, 세게는 바로 **합**: `used = true`, 배수 = (`wall`이면 2.6, 아니면 `TEAM[kind]`) + 0.5 × `links` |
| `teamUp(s, hands, dir, amount)` | 합이 났을 때. 나가 있는 펫마다 `bite × TEAM_BITE`를 `hurtFoe`. 틈이 `slip`이면 `dir` 쪽으로 160px `slide`. `{type:'team', links, x, y, amount}`, `tally.team++` |
| `strike(s, hands, damage, windup)` | 노려진 펫이 맞는다(§3.4). `whiff`였으면 true를 돌려준다 |
| `sweepAll(s, hands)` | §3.5 |
| `stepPack(s, hands, dtMs, orders)` | §3.2 |

### 3.2 `stepPack`의 차례 (이 차례 그대로)

1. `orders`를 하나씩: `out`이면 `send(i)`, 아니면 `call(i)`.
2. `face`를 `foe.dir` 쪽으로 `π / TURN_MS × dtMs`만큼만 돌린다(짧은 쪽으로).
3. 마지막으로 때린 지 400ms가 지났으면 `notice -= 0.45 × 초`(0 아래로는 안 간다).
4. `slide`가 있으면 적을 420px/s로 민다. 싸움터 끝(반지름만큼 안쪽)에 닿으면 멈추고 `opening.until += 1000`, `opening.wall = true`, `hands.floor(opening.until - s.t)`, `{type:'bump', x, y}`. **이미 합을 한 뒤였으면** 세게 한 대의 0.6배(10)를 `hurtFoe`.
5. `due`가 있고 때가 됐으면 `strike` 하고 비운다.
6. 틈이 끝났으면 `opening = null`, `sinceOpen = 0`.
7. 펫마다 §3.3.

### 3.3 펫 하나의 한 걸음

- `trickLeft`를 `dtMs`만큼(곁에 있으면 1.5배) 줄인다. 0 아래로는 안 간다.
- `home`·`back`: 내 뒤의 자리로 걷는다. 자리는 번호대로 나에게서 (−26, 14), (26, 14), (0, 30). `back`이 된 지 250ms가 지나면 `home`.
- `rush`: 60ms 웅크린 뒤 제 자리로 달린다. 제 자리는 `적 + (r + 22) × (cos, sin)(적에서 나를 보는 각 + SLOTS[slot])`. `slot`은 나갈 때 **비어 있는 가장 작은 번호**를 받고 돌아올 때까지 그대로다. 싸움터 끝에서 12px 안으로 자른다. 자리에 닿으면 **들이댐**:
  1. `mode = 'stand'`, `order = ++count`, `anchor`를 적는다, `biteAt = s.t + biteMs`.
  2. `notice = max(0, notice − 0.5)`, `onMe = false`. `{type:'mateIn', i, x, y}`.
  3. `foe.phase`가 `windup`이고 휩쓸기가 아니면 `target = i`, `whiff = null`, `hands.reaim()`(남은 준비 시간은 그대로).
  4. `trickLeft`가 0이면 **바로 재주**(§3.6). `foe.phase`가 `act`면 끝날 때까지 기다렸다가 그 순간 쓴다.
- `stand`:
  - 적이 `anchor`에서 90px 넘게 멀어졌으면 자리를 다시 셈해 `RUN × pace`로 옮긴다. `stand`인 펫끼리 26px 안이면 서로 반씩 밀어낸다.
  - `biteAt`이 됐고 적과 (r + 22 + 30)px 안이고 적이 `act`가 아니면 문다: `bite × (lookedAt이 나면 1, 아니면 1.5)`를 `hurtFoe`, `{type:'mateBite', i, x, y, amount}`, `biteAt += biteMs`.
  - **스스로 쓰는 재주**: `trickLeft`가 0이고, 틈이 없고, `sinceOpen >= 2`고, 적이 `gap`이나 `recover`면 `glowUntil = s.t + 500`. 그때가 되면(적이 `act`면 기다린다) 재주. **그사이 다른 펫이 틈을 열었으면** 쓰지 않고 `glowUntil = null`로 되돌린다(셋이 한꺼번에 터뜨리지 않게).
- `down`: 내 등에 업혀 있다. 자리는 늘 나와 같다.

> **설계의 빈칸을 메운 것**: 스스로 쓰는 재주는 **틈이 없을 때만**, 그리고 앞 틈 뒤에 **적이 동작 둘을 끝낸 다음에만** 나간다. 안 그러면 셋이 돌아가며 적을 줄곧 넘어뜨려 놓아 싸움이 사라진다. 겹을 잇는 것은 늘 **내가 단추를 누른 것**뿐이다.

### 3.4 내보내기·불러들이기·맞기

- `send(i)`: `home`이고 `s.t >= readyAt`이면 `rush`. 아니면 아무 일 없음. `{type:'mateOut', i}`.
- `call(i)`: `rush`나 `stand`일 때만. `mode = 'back'`, `order = 0`, `glowUntil = null`, `readyAt = s.t + backMs`.
  - 적이 `windup`이고 `target === i`고 `hands.attack`이고 휩쓸기가 아니면 **딱 맞춰 뺌**: `whiff = {그 펫의 x, y}`, `{type:'mateBack', i, clean: true}`, `tally.clean++`. 아니면 `clean: false`.
  - 이제 `stand`도 `rush`도 하나도 없고 딱 맞춰 뺀 것이 아니면 `lostUntil = s.t + 800`.
- `strike(s, hands, damage, windup)`:
  - `whiff`가 있으면 `{type:'whiff', x, y}`를 알리고 **true**(부르는 쪽이 900ms 비틀거리게 한다).
  - `target < 0`이거나 그 펫이 `stand`가 아니면 false.
  - `windup > keen`이면 스침: `damage × mul × tough × 0.35`. 아니면 제대로: `damage × mul × tough`. 반올림, 적어도 1.
  - 체력을 깎고 `{type:'mateHurt', i, x, y, amount, full}`. 0이면 `mode = 'down'`, `order = 0`, `tally.down++`, `{type:'mateDown', i}`, `target = lookedAt`.

### 3.5 휩쓸기

- 적의 동작 목록에 없는 동작을 하나 만들어 쓴다: `SWEEP_MOVE = { id: 'move.pack_sweep', kind: 'swipe', name: '휩쓸기', windup: 1000, recover: 700, radius: r + 64, damage: 14 }`. `kind`가 `swipe`라서 붉은 원과 '❗휩쓸기' 글자는 지금 있는 것이 저절로 그린다.
- 끝나는 순간(`sweepAll`): `stand`인 펫 모두가 40 × `tough`(여기에는 `mul`을 곱하지 않는다). 눈썰미는 듣지 않는다. 약한 둘은 빨강까지 닳고 숯돼지는 조금만 닳아야 맞다.
- `stand`인 펫이 하나도 없으면 `{type:'topple'}`과 함께 틈 `fall`을 2000ms 연다. 합도 된다.
- 나는 원 안에 있으면 등 뒤라도 맞는다.

### 3.6 재주와 틈

`openUp(s, hands, kind, ms, i)`:
1. 살아 있는 틈이 있고 **다른 종류**면 `links = min(4, 앞의 links + 1)`. 같은 종류면 `links`는 그대로. 없었으면 0.
2. 끝은 `max(s.t + ms, 앞 틈의 끝)`(이어서 짧아지는 일이 없게). `opening = { kind, from: s.t, until: 그 끝, links, used: false, lights: 0, wall: false }`, `hands.floor(그 끝 − s.t)`. `tally.links = max(tally.links, links + 1)`.
3. `acted = false`(끊긴 동작은 '끝낸 동작'으로 세지 않는다). `{type:'opening', kind, links, i}`.

재주(`trick`): `trickLeft = trickMs`, `hurtFoe(trickHit)`, `openUp(...)`. 그리고
- `turn`(강아지): 적의 `dir`을 그 펫 쪽으로 돌린다. 틈 내내 그쪽을 본다.
- `slip`(염소): 염소에서 적을 보는 쪽으로 110px `slide`.
- `fall`(숯돼지): 더 하는 일 없음.

## 4. `duel.ts`에 넣을 열두 자리

`hands`는 `const handsOf = (p, s): PackHands => ({...})`로 한 번 만들어 쓴다. `mul`은 `p.foe?.damage ?? 1`, `attack`은 `foeMove(p, s).kind !== 'rest'`, `hurtFoe`는 `hp`를 깎고 0이면 `outcome = 'won'`. **`hit`는 내 한 대에만 쓴다**(펫의 피해까지 `hit`로 알리면 물 때마다 화면이 멈칫한다).

| # | 자리 | 넣는 것 |
|---|---|---|
| 1 | `DuelKit`(47) | `pack?: PackKit` |
| 2 | `DuelInput`(129) | `mates?: readonly MateOrder[]` (**없어도 되는 것**으로. 시뮬과 필드를 안 고치려고) |
| 3 | `DuelState`(413)와 `startDuel`(1191) | `pack: Pack \| null`, `pack: p.kit?.pack ? startPack(p.kit.pack, 내 자리) : null` |
| 4 | `DuelEvent`(156) | `mateOut` `mateIn` `mateBack` `mateBite` `mateHurt` `mateDown` `opening` `team` `whiff` `topple` `bump` `notice`. 그리고 `hit`에 `back?: true` |
| 5 | `prey`(704) | 맨 앞에 `s.pack ? preySpot(s) :` |
| 6 | `foeMove`(741) | `s.foe.queue[0] === SWEEP_MOVE.id`면 `{ ...SWEEP_MOVE, radius: duelEnemy(p).radius + 64 }` |
| 7 | `stepDuel`(1299), `stepPet` 다음 | `if (s.pack) stepPack(s, handsOf(p, s), dtMs, input.mates ?? [])`, 이어서 이겼으면 돌아간다 |
| 8 | `dealt`(1761) | 빈틈 배수를 `const open = foeIsOpen(p, s) ? openMul * talentsOf(p).open : 1`로 꺼내고 `(s.pack ? backMul(s, open) : open)`을 곱한다 |
| 9 | `landOn`(2024) | 피해를 셈하기 전에 `const team = s.pack ? teamMul(s, heavy) : 1`을 곱한다. `hit`를 알린 바로 뒤에 `noticeHit`과, `team > 1`이면 `teamUp`. `hit`에 `back`. `stepRocks`(1844)의 맞은 자리에는 `noticeHit(s, 'stone')`만 |
| 10 | `nextMove`(2576) | 맨 앞에 `const sweep = s.pack ? countMove(s, p.kit!.pack!) : false`. `if (f.queue.length > 0) return beginMove(p, s)` 바로 앞에 `if (sweep) { f.queue.unshift(SWEEP_MOVE.id); return beginMove(p, s); }`(차례가 비어 있어도 휩쓴다) |
| 11 | `beginMove`(2626) | `aimAt` 앞에 `pickTarget`. 준비 시간은 `windupOf`를 거친다 |
| 12 | `stepFoe`(2649)·`startAct`(2772) | 아래 |

**12번 자세히**
- `gap` 단계: `s.t < lostUntil`이면 움직이지 않고 `f.until = max(f.until, lostUntil + 200)`. 펫을 보고 있으면(`lookedAt >= 0`) **거의 서 있다**: 앞으로는 `d > r + 34 ? 1 : 0`, 옆으로 도는 0.6은 0.15로. 그래야 내가 등 뒤로 돌아갈 수 있다.
- `startAct`의 맨 앞: `if (s.pack) onAct(s, move.kind !== 'rest')`.
- `swipe`: 휩쓸기면 `touchMe` → `setPhase(recover)` → **맨 나중에** `sweepAll`(넘어짐이 `recover`에 덮이지 않게). 아니면 **`target >= 0`이고 내가 등 뒤면 `touchMe`를 부르지 않는다**(등 뒤는 안전하다). 그다음 `strike`. true면 `recover` 대신 `setPhase(s, 'stunned', 900)`.
- `throw`: 쏜 뒤 `whiff`면 900ms 비틀, 아니면 `due = { at: s.t + 300, ... }`.
- `leap`이 내려앉을 때(`stepFoe` 안): `touchMe` 다음에 `strike`. true면 900ms 비틀.
- `charge`(`stepFoe` 안): 노려진 펫과 r + 16px 안이고 `rammed`가 아니면 `strike` 하고 `rammed = true`. `whiff`면 `strike`를 부르지 않고 그냥 지나가 벽을 받는다(지금 있는 1600ms 비틀거림이 그대로 듣는다). 벽을 받는 순간 `{type:'whiff', x, y}`.
- `foeThreats`(1077)의 `swipe`: `target >= 0`이고 휩쓸기가 아니면 돌려주는 것에 `front: s.pack.face`를 더한다(`Threat`의 `circle`에 `front?: number`).

> **설계에서 바뀐 것**: 펫을 노린 할퀴기에 등 뒤의 나도 맞게 되어 있었다. 그러면 "그 사이에 마음껏 때린다"가 안 된다. 등 뒤는 안전하고 휩쓸기만 온 둘레를 친다.

## 5. 조작

- `PadKey`에 `'m1' | 'm2' | 'm3' | 'm4' | 'm5'`, `PAD_CODES`에 `Digit1`~`Digit5`.
- `Controls`에 더한다:
  - `mates: { out: boolean; can: boolean }[] = []`. 장면이 `read` 앞에 넣어 준다. **비어 있으면 모든 것이 지금과 같다.**
  - 자리(360×640): (150,581) (158,533) (181,490) (217,456) (260,435). r 23, 나가 있으면 25. `place`의 dx·dy를 `attack`과 같이 더한다.
  - `roleOf`: 다른 단추와 함께 견줘 가장 가까운 것이 받는다. 역할의 꼴은 `number`(펫 번호).
  - 누른 순간 `{ i, out: !mates[i].out }`. **긋기**: 그 손가락이 떼기 전에 다른 펫 단추(중심에서 r + 6 안)에 처음 들어가면 `{ i: 그 번호, out: 첫 단추와 같은 쪽 }`.
  - 글쇠 `m1`~`m5`는 톡과 같다. `mates`가 있을 때 `pet`(F)은 모두: 곁에 있고 나갈 수 있는 펫이 하나라도 있으면 모두 내보내고, 없으면 모두 불러들인다.
  - `take()`는 모인 것이 있을 때만 `mates`를 넣는다.
- 여럿을 한 번에 풀면 재주가 거의 함께 터져 바로 세 겹이 된다. 그 대신 틈이 하나로 겹쳐 짧다. 하나씩 이으면 길다. 이 차이가 노리는 것이니 고치지 않는다.

## 6. 그림

### 6.1 적의 몸 `foeBody.ts`

기준 그림은 `docs/design/img/foe-facing.svg`를 한 번 열어 본다. `r` = 적의 반지름, `a` = `pack.face`.

```ts
export const hasBody = (emoji: string) => emoji in FUR;
// 몸빛, 어두운 빛, 꼬리
const FUR = { '🦝': ['#8b8f96', '#4a4e55', 'ring'], '🐗': ['#8a5f45', '#57392a', 'stub'], '🦊': ['#ff6a1f', '#b8430d', 'bushy'] };
export function drawFacing(g, x, y, r, a, lit): void // 발밑의 고리 둘
export function drawFoeBody(g, emoji, r, a, now): void // 가운데가 (0, 0)
```

- **고리**(몸보다 먼저, 발밑 `(x, y + r × 0.6)`): 가로 1.55r, 세로 0.62배인 타원의 일부. 보는 쪽 빨강 `#d43d3d` 반각 26도 굵기 5. 반대쪽 노랑 `#ffe08a` 반각 72도 굵기 5, 투명도 .75. **내가 등 쪽에 서면**(`isBehind`) `#ffc400` 굵기 8, 투명도 1. 펫이 하나라도 나가 있을 때만 그린다.
- **몸**: 다리 넷(x = −.62, −.22, .22, .62 r. y = .42r에서 폭 .28r 높이 .42r, 어두운 빛) → 몸 타원 `r(1 − .12|sin a|)` × `.72r` → 등의 어두운 타원 (−.2r cos a, −.22r − .12r sin a)에 .62r × .34r, 투명도 .28.
- **얼굴**: 이모지 크기 1.75r를 (.62r cos a, .40r sin a − .12r)에. 🐗는 `cos a > .1`일 때만 좌우를 뒤집는다.
- **꼬리**: 자리 (tx, ty) = (−r cos a, −.55r sin a), 각은 `atan2(ty − .25r, tx)`. 너구리는 .75 자리에서 길이 1.15r 폭 .48r의 둥근 막대에 어두운 띠 셋(.30, .62, .94r에서 폭 .16r). 멧돼지는 가는 곡선 .5r 끝에 털 뭉치 .12r. 여우는 타원 .72r × .32r에 흰 끝.
- **차례**: `sin a < −.35`면 얼굴 → 몸 → 꼬리(등을 보임). 아니면 꼬리 → 몸 → 얼굴.
- `index.ts`의 `drawFoe`(1439): `s.pack`이 있을 때 ① 좌우를 뒤집는 기준을 `f.dir` 대신 `pack.face`로 ② `hasBody`면 바깥에서는 뒤집지 않고 끝의 `foeAt` 대신 `drawFoeBody` ③ 장닭은 `foeAt` 그대로.
- 틈의 꼴(`drawFoe`의 `rot`): `turn` 좌우로 0.08 떨림 / `slip` `sin(now/60) × 0.35` / `fall` 0.9π로 뒤집혀 다리가 버둥(다리 길이를 `sin(now/70)`로).
- 붉은 원에 `front`가 있으면 동그라미 대신 그쪽 반각 100도의 **부채꼴**로 그린다(`drawThreats`의 `circle`).

### 6.2 펫 (`mateArt.ts`)

- `drawPet`(`src/gfx/pet.ts:36`)을 쓴다. 크기와 빛은 2.1. 적과 나를 그린 **뒤에** y 차례로. 폭은 48px를 넘지 않는다.
- 곁·돌아옴: 걷는 모습. 웅크림: 60ms 동안 세로 0.7배. 달려감: `moving`, 뒤에 흰 먼지 조각.
- 자리를 지킴, 저마다 다르게(**셋이 같아 보이면 실패다**):
  - 강아지: 적을 보며 좌우로 `sin(now/140) × 6`px 뛰고 1.2초마다 '멍!'(12px). `turn` 틈 동안에는 적의 다리를 물고 늘어진다(적 쪽으로 r × .7, 몸이 `sin(now/45)`로 떨림).
  - 염소: 가만히 고개를 숙이고 발을 긁는다. 스스로 재주를 쓰기 전 0.5초 동안 40px 물러났다가 곧장 받는다.
  - 숯돼지: 적에게 딱 붙어 밀며 `sin(now/200) × 3`px. 둘레에 불티 조각이 1초에 다섯.
- 한 입: 140ms 동안 적 쪽으로 16px 들어갔다 나온다. 스스로 쓰기 전 0.5초: 몸 둘레에 노란 빛.
- 맞음: 맞은 쪽 반대로 14px 튕겼다 돌아오고 털 조각 여섯. 쓰러짐: 굴러와(500ms) 내 등에 업힌다(나에게서 (0, −16), 옆으로 눕혀 0.8배). 딱 맞춰 뺌: 돌아오는 길에 잔상 셋.

### 6.3 펫 단추

- 바탕 `#fff6e0` 원. 그 위에 펫 그림(크기 26). 나가 있으면 밝고, 곁이면 투명도 .85. 쓰러졌으면 잿빛 바탕에 '✕ ✕'.
- 바깥 고리(r − 2, 굵기 5) = 체력. `#4fae5a`, 30% 아래면 `#e5533d`이고 바탕도 `#ffd9d2`, 1.2초마다 두근(1 → 1.08배).
- 안쪽 고리(r − 7, 굵기 3, 흰색) = 재주가 찰 때까지. 차면 사라지고 오른쪽 위 귀퉁이에 금빛 점(r 4).
- 다시 나갈 수 없는 동안(`readyAt`) 투명도 .5.
- 새 펫이 온 싸움의 첫 300ms: 새 단추가 0 → 1.3 → 1배.
- 싸움 1에서만 단추 아래에 '내보내기'/'불러들이기'(12px). PC면 숫자.
- 단추 밑에 나나 적이 있으면 투명도 .5.

### 6.4 눈

- 펫이 나가 있을 때만 적 머리 위(적의 y − r − 26)에 26 × 13의 눈. 눈동자는 보는 쪽으로 5px. **흰자가 아래에서부터 주황(`#f08c1a`)으로 차오른다** = 눈치. 막대를 따로 두지 않는다.
- 0.7을 넘으면 눈동자가 0.6초마다 나를 힐끔. 1이면 눈이 1.5배로 커지며 빨강, 200ms.
- 지금 있는 '❗동작 이름'은 눈보다 20px 위로 올린다.

### 6.5 큰 글자 (한 번에 하나, 650ms, 적의 머리 위 40px, 흰 테두리)

| 일 | 글 | 크기 | 빛 |
|---|---|---|---|
| 합 | 합! | 30 | `#e8590c` |
| 겹 1·2·3·4 | 두 겹! 세 겹! 네 겹! 다섯 겹! | 26 32 38 38 | `#e59a00` |
| 딱 맞춰 뺌 → 적이 칠 때 | 헛손질! | 28 | `#d43d3d` |
| 다 빼서 넘어짐 | 꽈당! | 30 | `#d43d3d` |
| 펫 체력 30% 아래 | 빼! (그 펫의 머리 위) | 22 | `#d43d3d` |

그림이 겹치는 차례(아래 → 위): 땅 → 등 고리 → 펫의 효과 → **붉은 예고** → 적 → 나 → 펫 → 눈 → 조각 → 글자.

## 7. 감각표 (하나도 빼지 않는다)

소리의 높낮이: `cue(name, up = 0)`으로 넓힌다(반음 단위). `speaker.ts`에 `let bend = 1`을 두고 `play`가 `bend = 2 ** (up / 12)`로 바꿨다가 되돌린다. `tone`과 `puff`는 `hz`와 `to`에 `bend`를 곱한다. `Speaker.cue`의 꼴도 함께.

| 일 | 멈칫 ms | 흔들림 | 소리 | 그림 |
|---|---|---|---|---|
| 가볍게 맞힘 | 0 | 0 | `hit` | 흰 조각 4 |
| 세게 맞힘 | 60 | 7 | `heavy` | 조각 9 |
| 등을 맞힘 | 35 | 3 | `hit` +1 | 노란 조각, 숫자 `#e59a00` 1.3배 |
| 들이댐 | 40 | 4 | `tap` −4, 숯돼지면 `roar` | 적 머리 위 ❗ 300ms |
| 합 | 120 | 12 | `heavy`와 `bell` | 화면이 1.04배로 당겨졌다 200ms에 돌아옴. 펫 모두가 적에게 뛰어들었다 나옴 |
| 겹 | 80 + 20 × 겹 | 8 + 2 × 겹 | `bell` +2 × 겹 | 적 둘레에 고리가 겹의 수만큼 |
| 딱 맞춰 뺌 | 90 | 4 | `dash`와 `good` | 잔상 셋 |
| 눈이 주황 / 휙 | 0 / 60 | 0 / 4 | `tap` −5 / `crack` | 6.4 |
| 내가 맞음 | 70 | 9 | `hurt` | 가장자리 붉게 250ms |
| 펫이 맞음 | 30 | 3 | `hurt` +2 | 6.2 |
| 휩쓸기 | 60 | 9 | `heavy` −4 | 땅에 원이 퍼짐 |
| 벽에 박힘 | 90 | 10 | `thud` | 벽 쪽에 흙 조각 12 |
| 펫이 쓰러짐 | 250 | 10 | `hurt` −5 | 6.2 |
| 부활약 | 0 | 0 | `bubble`, 0.4초 뒤 `great` | 벌떡, 한 바퀴 |
| 셋째 싸움 이김 | 300 | 15 | `blast`, 0.3초 뒤 `won` | 하얀 빛 한 번 |

- `s.pack`이 있으면 지금의 멈칫(`STOP_LIGHT_MS` 35, `STOP_HEAVY_MS` 90) 대신 이 표를 쓴다. 멈칫이 겹치면 긴 것 하나만.
- `isCalm()`이면 흔들림과 당김은 0.
- 소리는 `s.pack`이 있으면 `hearDuel(e, …)` 대신 `mateArt.ts`의 `hearMate(e)`를 부른다. 표에 있는 사건만 여기서 내고 나머지는 `hearDuel`로 넘긴다(`sound.ts`의 표는 그대로).
- 펫이 준 피해의 숫자는 작게(14px, `#8a6a49`). 내 숫자와 헷갈리면 안 된다.

## 8. 만드는 걸음

한 걸음이 끝날 때마다 **확인**을 하고 커밋한다(`[M9-70] … (작업 중)`, 세션 가지에만). 확인이 안 되면 다음 걸음으로 가지 않는다.

### 걸음 1 — 껍데기와 단추
1. `packText.ts`, `TryPack.tsx`(본보기 `TryIce.tsx`를 베낀다. `fluid`는 뺀다), `try/index.ts`에 `pack` 한 줄, `scenes.ts` 한 줄.
2. 판의 꼴: `PackPlan { seed: string; config: CombatConfig }`, `PackResult { ms; team; links; clean; down }`. `config`는 `combatOf(data.combat)`(본보기 `TryDuel.tsx:21`)에서 `foe.boar`의 `name`만 '성난 멧돼지'로 바꾼 것. 무기는 `style.sword`, `gearId: ''`. `labels`는 `{ ...lateText.arena.labels, ...packText.labels }`(앞의 것이 없으면 싸움의 글자가 비어 나온다).
3. `pack/index.ts`: `createPackScene(plan, ctx)`가 안에서 `createDuelScene`을 부른다. 본보기는 `src/minigames/field/index.ts:536`(`{ autoStart: true, controls, overMs: 1100 }`). `Controls` 하나를 끝까지 이어 쓴다.
4. 글쇠와 단추(§5). 단추는 임시로 동그라미와 이모지만.
- **확인**: `?try=pack`에서 너구리와 싸울 수 있고 1을 누르면 콘솔에 `{i:0,out:true}`. `npx vitest run src/minigames/engine src/core/duel.test.ts` 통과.

### 걸음 2 — 내보내기와 눈길 (`duelMate.ts` 1차)
`send`·`call`·`rush`·`stand`·`lookedAt`·`preySpot`·`pickTarget`·`face`, §4의 1~3, 5, 7, 11번과 12번의 `gap` 단계.
- **시험**: ① 나가 있으면 적의 `dir`이 펫 쪽 ② 둘이 나가면 나중 놈, 그놈을 빼면 앞 놈, 다 빼면 나 ③ 준비 중에는 노리는 것이 안 바뀐다 ④ 준비 중에 새 펫이 닿으면(재주가 덜 찼을 때) 그 펫으로 바뀐다 ⑤ 60 + 340ms 안에 닿는다 ⑥ 다 빼면 800ms 동안 적이 안 움직인다 ⑦ 팀이 없으면 `s.pack === null`.
- **확인**: 화면에서 강아지를 내보내면 너구리가 그쪽으로 돌아선다.

### 걸음 3 — 등이 보이게
`foeBody.ts`, 고리, 부채꼴, `isBehind`·`backMul`(§4의 8번), 12번의 `swipe`.
- **시험**: ⑧ 등에서 ×1.5, 등이면서 빈틈이면 ×2.0, 앞이면 그대로 ⑨ 펫을 노린 할퀴기에 등 뒤의 나는 안 맞고 앞의 나는 맞는다.
- **확인**: 여섯 쪽(0, 45, 90, 180, 225, 270도)을 한 장에 그려 `img/foe-facing.svg`와 나란히 본다. **소리와 글자 없이 멈춘 그림만 보고 등이 어디인지 알 수 있어야 다음으로 간다.**

### 걸음 4 — 재주·틈·합·겹
§3.6, `teamMul`·`teamUp`, `slide`, 눈치(`noticeHit`), §4의 9번, 한 입.
- **시험**: ⑩ 닿는 순간 틈이 열린다 ⑪ 다른 틈이면 겹이 늘고 같은 틈이면 안 는다 ⑫ 합은 틈 하나에 한 번, 가볍게는 셋째에 ⑬ 새로 들이대면 눈치가 0.5 빠진다 ⑭ 눈치 1이면 나를 노리고 준비가 550 이상, 그 공격이 나가면 0 ⑮ 염소에게 받혀 벽에 닿으면 틈이 1초 늘고 배수 2.6 ⑯ 스스로 쓰는 재주는 틈이 있을 때와 동작 둘이 끝나기 전에는 안 나간다.

### 걸음 5 — 맞기·빼기·휩쓸기
§3.4의 `strike`와 딱 맞춰 뺌, §3.5, §4의 6·10번과 12번의 나머지.
- **시험**: ⑰ 준비가 눈썰미보다 길면 0.35배, 짧으면 1배 ⑱ 준비 중에 빼면 헛손질 900ms, 아닐 때 빼면 그냥 온다 ⑲ 돌진을 준비할 때 빼면 벽을 받는다 ⑳ 휩쓸기는 동작 넷마다(끊긴 것도 셈), 둘 이상 나가 있을 때만, 남은 놈만 맞는다 ㉑ 다 빼면 넘어진다 ㉒ 0이면 못 나간다 ㉓ 팀의 `sweep`이 false면 안 휩쓴다.
- **확인**: 휩쓸기 한 번에 강아지 46 → 6, 염소 46 → 12, 숯돼지 184 → 160.

### 걸음 6 — 감각표와 그림의 나머지
§6.2~6.5와 §7을 표의 차례대로 하나씩. 다 넣은 뒤 표를 위에서부터 다시 읽으며 화면에서 하나씩 일으켜 본다.

### 걸음 7 — 흐름과 안내
- **안내**(저마다 한 번만, 화면 위쪽 y 118, 15px, 어두운 띠 위 흰 글, 2.5초):
  - 싸움 1을 시작하고 강아지를 내보내기 전까지: 단추 위에 👆가 까딱이고 '내보내 보세요'
  - 처음 나간 뒤: '등을 때려요'
  - 눈이 처음 주황: '눈치챘다! 한 발 물러나요'
  - '빼!'가 처음 뜨면 그 단추 곁에 👆
  - 싸움 3의 첫 휩쓸기: 준비가 시작되고 150ms 뒤 **1초 멈추고** '약한 놈만 빼세요'. 멈춘 동안에도 `controls.read`는 불러 누른 것을 모아 둔다
- **새 펫이 오는 장면**(싸움 2·3을 시작할 때 1.4초): 왼쪽 밖에서 뛰어와 울음소리와 함께 내 곁에 선다. 숯돼지는 땅에 주황 고리가 한 번 번지고 흔들림 5, 이름 '숯돼지 · 전설' 24px. 이동안 적은 안 움직인다.
- **모닥불**(싸움 2 뒤): 싸움터 땅에 불(`src/minigames/field/draw.ts:691`의 `drawFire`)을 (180, 260)에, 나는 (110, 300), 펫은 (180 + 44 × 번호, 312)에 앉는다. 다친 펫의 체력 고리가 1.5초 동안 차오른다. 쓰러진 펫은 누워 있고, 아래에 큰 단추 '부활약'(가운데 (180, 440), 200 × 56). 누르면 한 마리씩 일어난다. 쓰러진 수만큼 병이 있다. 아무도 안 쓰러졌으면 '안 썼네요. 대단해요'. 다 찼고 쓰러진 펫이 없으면 단추가 '가자'로 바뀐다.
- **진 뒤**: '다시 해 보자' 1.2초, 그 싸움부터.
- **결과 창**(`TryPack`): 제목 '셋이서 해냈다!'. 줄 넷: '합 {n}번' / '가장 길게 이은 것 {n}겹' / '딱 맞춰 뺀 것 {n}번' / '쓰러진 펫 {n}마리'(0이면 '아무도 안 쓰러졌어요'). 단추 '한 번 더'·'게임으로'. '맛보기예요. 저장되지 않아요.'
- `help`: '이동: 왼쪽 스틱 또는 WASD · 때리기: Space(꾹 누르면 세게) · 펫: 단추 또는 1~3, 모두는 F · 구르기: Shift'
- `inspect()`: `{ step: 0~3, mode: 'enter'|'fight'|'fire', foe, me, mates: [{ mode, hp }], notice, opening, tally }`.
- **E2E 하나** `tests/e2e/pack.spec.ts`(본보기 `ice.spec.ts`): 열린다 → 1을 누르면 강아지가 `stand`가 되고 적의 얼굴이 그쪽 → `minigame.finish(...)`로 결과 창 → '한 번 더'면 처음 싸움.

### 걸음 8 — 직접 해 보고 보이기
1. 360×640과 1280×800으로 다섯 장면을 찍어 본다: 강아지를 문 순간, 두 겹, 휩쓸기가 차오를 때, 모닥불, 셋이 함께. (`deviceScaleFactor: 1`)
2. 글쇠로 처음부터 끝까지 한 번. 걸린 시간과 진 횟수를 적는다. **바라는 값**: 싸움 1은 20~40초, 2는 30~60초, 3은 50~100초.
3. §9를 한 줄씩 견준다.
4. `npm run check:fast` → `npm run build && npm run -s check:bundle`(첫 화면 200KB 안) → 세션 가지에 push → 전체 검사 → `scripts/ship.sh`.

## 9. 흔한 실패 (보이기 전에 한 줄씩)

- [ ] 누르고 한참 뒤에 재주가 나간다 → 0.4초 안
- [ ] 등 뒤에 있는데 할퀴기에 맞는다 → §4의 12번
- [ ] 적이 줄곧 넘어져만 있다 → `sinceOpen`이 듣는지
- [ ] 셋을 다 내보내 놓고 때리기만 하면 끝난다 → 휩쓸기가 나오는지, 약한 둘이 빨강까지 닳는지
- [ ] 적이 나를 완전히 잊는다 → 눈치가 듣는지
- [ ] 적이 펫을 보면서도 빙빙 돌아 등을 못 잡는다 → 12번의 '거의 서 있다'
- [ ] 멈춘 그림에서 등이 어디인지 모르겠다 → 6.1
- [ ] 겹쳐서 누가 누군지 안 보인다 → 자리와 26px 밀어내기
- [ ] '빼!'가 화면 위쪽에만 있다 → 단추가 붉어져야 한다
- [ ] 옆 단추가 눌린다 → 360×640에서 스무 번 눌러 본다
- [ ] 셋이 같은 느낌이다 → 6.2의 저마다 다른 모습

## 10. 보일 때와 그 뒤

- 드릴 말은 주소와 물음 둘뿐이다: "강아지를 빼는 순간이 조마조마했나요?" "셋이 함께 나갈 때 시원했나요?"
- **재미있다고 하시면** `?try=pack.max`(PET 2.5)의 지시서를 쓴다. 저장과 필드는 그 뒤다.
- **걸리는 데가 있다고 하시면** 이만큼은 묻지 않고 고친다: 등 뒤로 돌기 귀찮다 → `SLOTS`의 첫째를 140, `BACK_ARC`를 80 / 눈치가 빠르다 → 0.12를 0.09 / 바쁘다 → `trickMs`를 1.3배.
- 두 번 고쳐도 "펫 없이 때리는 게 편하다"고 하시면 멈추고 높은 추론에 돌려보낸다.

## 11. 만들면서 막힌 것 (만든 사람이 적는다)

이 지시서에 없어서 멈추거나 스스로 정한 것을 한 줄씩 적는다. 다음 지시서를 고치는 데 쓴다.

**지시서에 없어서 정한 것**
- `Mate`에 `def`·`owed`(적이 움직이는 중이라 미룬 재주)·`going`(자리를 다시 찾는 중), `MateDef`에 `name`·`size`·`glow`·`rank`를 더했다. 사건 `mateTrick`·`sweep`도 더했다(피해 숫자와 그림에 쓴다).
- 자리를 다시 찾는 동안에는 적의 지금 자리를 계속 좇는다. 늦게 문 한 입은 밀린 만큼 몰아 물지 않는다.
- 두 펫이 함께 스스로 재주를 빛내지 않는다(하나씩). 딱 맞춰 뺌은 자리를 지키고 있을 때만.
- 곁에서 걷는 빠르기 170(또는 거리 × 4), 곁의 자리 다섯. 첫째 자리가 내 반대쪽이라 염소는 적을 **내 쪽으로** 민다.
- 걸음의 차례를 1 → 2·4·5의 규칙과 시험을 한꺼번에 → 3·6의 그림 → 7 → 8로 했다. 규칙을 나눠 짜면 같은 함수를 세 번 고치게 된다.
- 멈춤(오는 장면·첫 휩쓸기)은 `DuelScene.idle(at)`을 새로 두어 싸움은 세우고 그림만 흐르게 했다.
- 숫자 1~3은 단추 **아래**가 아니라 왼쪽 위 귀퉁이. 아래에 두면 옆 단추에 가린다.
- 숯돼지 단추는 이모지가 아니라 제 그림. 이모지로는 분홍 돼지로 보인다.
- 안내 글은 y 118이지만 적이 위쪽(y 215 위)에 있으면 446. 118은 적의 눈을 가린다.
- ❗은 눈 위가 아니라 눈 오른쪽. 위에는 '지금!'이 있다. 펫이 준 피해는 적의 옆(머리 위는 울음소리와 겹친다).
- '숯돼지 · 전설'은 y 300. 진 싸움의 합·겹은 결과에 세지 않는다.
- 주소 `?try=pack.2`·`?try=pack.3`으로 뒤의 싸움부터 열 수 있다.

- `PACK_MATES`의 숫자와 이름은 첫 판이라 코드에 있다. 게임에 넣을 때 `src/data`로 옮긴다.

**재어 본 것**(글쇠를 누르는 봇. 사람보다 덜 헤맨다)
- 싸움 1은 15~18초, 2는 12~24초, 3은 23~29초. 바라는 값(20~40, 30~60, 50~100)보다 **짧다**. 숫자는 사용자가 해 본 뒤에 고친다: 짧다고 하시면 셋째 적의 체력 2.1154를 3으로.
- 펫을 안 내보내고 셋째 싸움을 하면 여덟 번 모두 진다. 셋을 내보내 두고 안 빼면 이기지만 약한 둘이 쓰러진다. 준비 때마다 빼면 강아지가 한 번도 안 다친다.

**다음 지시서에 옮길 것**
- 눈·느낌표·'지금!'·울음·피해 숫자가 모두 '적의 머리 위'를 쓴다. 지시서는 한 자리에 하나만 준다.
- 안내 글의 자리는 적이 어디에 있든 안 가리는 곳으로 적는다.
- 브라우저 시험은 빌드한 것을 연다. `npm run build` 뒤에 돌린다.

**해 보신 뒤 바꾼 것**(v1.25.4)
- 말씀: "나름 재미는 있거든? 근데 내가 멀티가 안되어서 펫 죽을동안 보기도 힘드네." → `?try=pack`은 그대로 두고(펫이 죽는다), 조련 고렙의 재주 '살아서 후퇴'를 켠 판을 `?try=pack.tame`으로 보인다(PET §4). 이 판에서는 '빼!' 글자·손가락이 안 뜨고 결과 창에 '살아서 후퇴한 것'이 나온다.
- `pack.tame`에서 다 내보내 두고 한 번도 안 빼는 봇이 세 싸움을 모두 이긴다(셋째 25~40초, 후퇴 한두 번).

## 12. 게임에 넣으며 정한 것 (M9-73·74, v1.38.0)

규칙 `core/mates.ts`(내 펫 → 싸움터의 펫)·`core/petHeal.ts`(낫기), 숫자 `data/mates.json`(손으로 정한 목표), 첫 안내 `duel/mateGuide.ts`.

- **싸움 펫 열여섯이 모두 나간다.** 데리고 다니는 차례대로 다섯까지(단추 1~5, `F` 모두, `G` 금빛 큰 재주). 일 펫 일곱(수달·까치·섬 고양이·두더지·가마우지·금두꺼비·아기 물범)은 안 나간다. 숲·돌문·굴·길의 모든 결투가 같다.
- 처음부터 셋까지 데리고 다닌다. 예전의 재주·장비·키운 방향·보석은 세기와 시간에 얹힌다.
- 체력은 저장된다. 다친 펫은 자거나 모닥불 곁에서 다 낫고, 고약은 걷다가 단추로 바른다. **쓰러진 펫은 부활약**을 먹어야 일어나고, 그때까지 내 등에 업혀 있으며 싸움·일·수레·겨루기를 못 한다. 처음 쓰러지면 달래가 넣어 둔 한 병이 나온다.
- 새끼 용의 숨결은 보통 적을 싸움 없이 치운다. 강아지가 함께 이겨야 하는 적만 넘겨준다(`wantedFoes`).
- 아직 안 넣은 것: 조련 스탯과 후퇴(SELF 1.1), 우르르, 잇기 사전, 외상.
- 준비된 자리: `?try=mates`(어릴 때)·`mates.2`(자랐을 때)·`mates.3`(다 자란 전설들)·`mates.4`(다친 펫 돌보기).
