#!/usr/bin/env node
/**
 * 대화 길이 알림(MT-06, MT-10에서 바꿈). 길이는 자동 압축(`.claude/settings.json`의 autoCompactWindow)이 맡고, 이 훅은 두 가지만 한다.
 *   1. 요약된 직후: 기록 파일을 다시 보고 이어 가게 한다. 요약에서는 자세한 지시가 빠질 수 있다
 *   2. 기준을 훌쩍 넘었을 때: 자동 압축이 안 걸린 것이므로 사용자에게 알리게 한다. Claude는 자기 대화 길이를 모른다
 * 어떻게: 대화 기록(transcript)의 마지막 응답에 적힌 토큰 수를 읽는다. 기준을 처음 넘을 때와 그 뒤 STEP마다 한 번씩만 말한다.
 * 무슨 일이 있어도 작업을 막지 않는다(실패하면 조용히 끝난다).
 */
import {
  closeSync,
  existsSync,
  fstatSync,
  openSync,
  readFileSync,
  readSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** 처음 알리는 길이(토큰). 자동 압축 20만이 걸려 있으면 여기까지 오지 않는다 */
const FIRST = Number(process.env.SESSION_LENGTH_FIRST) || 250_000;
/** 그 뒤로 다시 알리는 간격 */
const STEP = Number(process.env.SESSION_LENGTH_STEP) || 100_000;
/** 기록 파일의 끝에서 읽는 크기. 파일이 수십 MB여도 빠르게 */
const TAIL = 2 * 1024 * 1024;

function tail(path) {
  const fd = openSync(path, 'r');
  try {
    const { size } = fstatSync(fd);
    const length = Math.min(size, TAIL);
    const buffer = Buffer.alloc(length);
    readSync(fd, buffer, 0, length, size - length);
    return buffer.toString('utf8');
  } finally {
    closeSync(fd);
  }
}

/** 마지막 응답이 읽은 토큰 수. 갈라져 나간 에이전트의 응답은 뺀다 */
function contextTokens(path) {
  const lines = tail(path).split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"usage"')) continue;
    try {
      const entry = JSON.parse(lines[i]);
      const usage = entry.message?.usage;
      if (entry.type !== 'assistant' || entry.isSidechain || !usage) continue;
      const total =
        (usage.input_tokens ?? 0) +
        (usage.cache_read_input_tokens ?? 0) +
        (usage.cache_creation_input_tokens ?? 0);
      if (total > 0) return total;
    } catch {
      // 잘린 첫 줄
    }
  }
  return 0;
}

const AFTER_COMPACT =
  '앞부분이 요약으로 줄었습니다. 새 대화로 옮기라고 하지 말고 하던 일을 이어 가십시오. ' +
  '먼저 PROGRESS.md와 하던 작업의 docs/PLAN.md 줄, git status를 보고 요약과 다르면 파일을 믿으십시오.';
const NOT_COMPACTED =
  '자동 압축이 걸리지 않은 것 같습니다. 하던 조각을 끝내고 기록을 push한 뒤, 답의 끝에 ' +
  '`/autocompact 200k`를 한 번 입력하시면 된다고 한 줄로 알리십시오.';

function say(event, fact) {
  const additionalContext = `[대화 길이 알림] ${fact}`;
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext } }));
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const event = input.hook_event_name;
  if (event === 'SessionStart') {
    // settings.json이 '줄여서 이어 쓴 직후'(compact)에만 부른다
    say(event, AFTER_COMPACT);
  } else {
    const tokens = contextTokens(input.transcript_path);
    const level = tokens < FIRST ? 0 : 1 + Math.floor((tokens - FIRST) / STEP);
    const id = String(input.session_id ?? 'unknown').replace(/[^\w-]/g, '');
    const memo = join(tmpdir(), `session-length-${id}`);
    const told = existsSync(memo) ? Number(readFileSync(memo, 'utf8')) : 0;
    // 대화를 줄여 이어 쓰면 짧아지므로 기억도 함께 내린다
    if (level !== told) writeFileSync(memo, String(level));
    if (level > told)
      say(event, `이 대화가 약 ${Math.round(tokens / 10_000)}만 토큰입니다. ${NOT_COMPACTED}`);
  }
} catch {
  // 알림은 덤이다. 못 재면 말하지 않는다
}
