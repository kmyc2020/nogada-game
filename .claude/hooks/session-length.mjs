#!/usr/bin/env node
/**
 * 대화 길이 알림(MT-06). 대화가 길어지면 Claude에게 "새 대화로 옮기자고 먼저 말하라"고 알린다.
 *
 * 왜: 요청 한 번마다 대화 전체를 다시 읽으므로 길수록 느리고 한도를 빨리 쓰고, 앞의 내용을 놓친다.
 *     "길어지면 옮기자"를 글로만 적어 두면 Claude는 자기 대화 길이를 몰라 지키지 못한다. 그래서 재서 알려 준다.
 * 어떻게: 대화 기록(transcript)의 마지막 응답에 적힌 토큰 수를 읽는다. 기준을 처음 넘을 때와 그 뒤 STEP마다 한 번씩만 말한다.
 * 다른 프로젝트에서: 이 파일과 `.claude/settings.json`의 hooks 부분만 옮기면 된다(의존성 없음).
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

/** 처음 알리는 길이(토큰). 새 대화의 시작이 약 8만이라 실제 작업이 12만쯤 쌓인 때 */
const FIRST = Number(process.env.SESSION_LENGTH_FIRST) || 200_000;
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

const ASK =
  '사용자는 대화가 길어지면 Claude가 먼저 새 대화로 옮기자고 말해 주기를 바랍니다. ' +
  '지금 하던 조각까지만 끝내고 새 조각은 시작하지 마십시오. 진행 파일(PROGRESS.md)을 갱신해 커밋·push한 뒤, ' +
  '답의 끝에 (1) 새 대화로 옮기자는 말과 (2) 새 대화에 그대로 붙여 넣을 첫 문장을 적으십시오. ' +
  '첫 문장에는 할 일 하나, 이미 해 보고 버린 길, 볼 파일을 넣습니다.';

function say(event, fact) {
  const additionalContext = `[대화 길이 알림] ${fact} ${ASK}`;
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext } }));
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const event = input.hook_event_name;
  if (event === 'SessionStart') {
    // settings.json이 '줄여서 이어 쓴 직후'(compact)에만 부른다
    say(event, '대화가 너무 길어져 앞부분을 요약으로 줄였습니다. 자세한 내용은 이미 빠졌습니다.');
  } else {
    const tokens = contextTokens(input.transcript_path);
    const level = tokens < FIRST ? 0 : 1 + Math.floor((tokens - FIRST) / STEP);
    const id = String(input.session_id ?? 'unknown').replace(/[^\w-]/g, '');
    const memo = join(tmpdir(), `session-length-${id}`);
    const told = existsSync(memo) ? Number(readFileSync(memo, 'utf8')) : 0;
    // 대화를 줄여 이어 쓰면 짧아지므로 기억도 함께 내린다
    if (level !== told) writeFileSync(memo, String(level));
    if (level > told) say(event, `이 대화가 약 ${Math.round(tokens / 10_000)}만 토큰이 됐습니다.`);
  }
} catch {
  // 알림은 덤이다. 못 재면 말하지 않는다
}
