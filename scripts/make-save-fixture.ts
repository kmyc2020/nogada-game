/**
 * 저장 fixture 생성: `npx tsx scripts/make-save-fixture.ts`
 * 현재 저장 버전으로 몇 날을 플레이한 저장 파일을 tests/fixtures/saves/v<버전>.json에 쓴다.
 * GameState 구조를 바꾸기 **전에** 실행해 이전 버전 fixture를 남겨 두고, 이후에는 고치지 않는다.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Action } from '../src/core/actions.ts';
import { reduce } from '../src/core/reducer.ts';
import { makeSaveFile, saveFileToJson } from '../src/core/save/index.ts';
import { createInitialState, SAVE_VERSION } from '../src/core/state.ts';
import { getGameData } from '../src/data/index.ts';

const data = getGameData();
let state = createInitialState(data, { seed: 'fixture', now: Date.UTC(2026, 11, 14) });
state = structuredClone(state);
state.inventory.push(
  { itemId: 'fish.goby', qty: 12, age: 0, quality: 0 },
  { itemId: 'fish.mackerel', qty: 4, age: 0, quality: 0 },
  { itemId: 'junk.driftwood', qty: 1, age: 0, quality: 0 },
);
state.player.money = 2000;
const actions: Action[] = [
  { type: 'market/sell', itemId: 'fish.goby', age: 0, qty: 8 },
  { type: 'bank/deposit', amount: 1500 },
  { type: 'day/sleep' },
  { type: 'market/sell', itemId: 'fish.mackerel', age: 1, qty: 2 },
  { type: 'day/sleep' },
];
for (const action of actions) state = reduce(state, action, data).state;

const file = makeSaveFile(state, '0.0.0', Date.UTC(2026, 11, 14, 12));
const path = join(import.meta.dirname, '..', 'tests', 'fixtures', 'saves', `v${SAVE_VERSION}.json`);
writeFileSync(path, `${saveFileToJson(file)}\n`);
console.log(`저장 fixture를 썼습니다: ${path}`);
