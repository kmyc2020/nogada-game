/** 플레이 기록 파일 요약 출력: npm run playlog -- <파일> */
import { readFileSync } from 'node:fs';
import { PLAY_LOG_KEY, readPlayLog } from '../src/store/playLog';
import { createMemoryStore } from '../src/store/storage';
import { playLogMarkdown, summarizePlayLog } from './playlog';
import { profiles } from './schema';

const file = process.argv[2];
if (!file) {
  console.error('사용법: npm run playlog -- <nogada-playlog-*.json>');
  process.exit(1);
}
const raw = JSON.parse(readFileSync(file, 'utf8')) as { records?: unknown };
// 앱과 같은 검사로 깨진 항목을 걸러 낸다
const records = readPlayLog(
  createMemoryStore({ [PLAY_LOG_KEY]: JSON.stringify(raw.records ?? []) }),
);
console.log(playLogMarkdown(summarizePlayLog(records), profiles));
