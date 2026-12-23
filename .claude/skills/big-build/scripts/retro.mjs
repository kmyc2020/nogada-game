#!/usr/bin/env node
/**
 * `npm run retro` — 일하는 방법을 돌아볼 때 보는 숫자(MT-08). 인상 대신 git 기록으로 잰다.
 * 읽는 법: 지운 줄이 몰린 커밋이 '다시 한 일'이다. 왜 다시 했는지 하나씩 답하면 고칠 곳이 나온다.
 * 의존성이 없어 어느 저장소에나 옮겨 쓸 수 있다. `npm run retro -- 2026-12-23`처럼 날짜를 주면 그 뒤만 본다.
 * 세션의 얕은 클론이면 먼저 `git fetch --unshallow`.
 */
import { execFileSync } from 'node:child_process';

const since = process.argv[2];
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
if (git('rev-parse', '--is-shallow-repository').trim() === 'true')
  console.log('※ 얕은 클론이라 앞의 기록이 빠져 있습니다: git fetch --unshallow\n');

const isCode = (f) => /\.(tsx?|jsx?|mjs|css|py|go|rs|java|kt|swift|cs|cpp|h)$/.test(f);
const isDoc = (f) => /\.md$/.test(f);
const commits = [];
const log = git('log', '--no-merges', '--numstat', '--format=\x01%h\x02%ad\x02%s', '--date=short');
for (const line of log.split('\n')) {
  if (line.startsWith('\x01')) {
    const [hash, date, title] = line.slice(1).split('\x02');
    commits.push({ hash, date, title, added: 0, removed: 0, docs: 0 });
  } else if (line) {
    const [added, removed, file] = line.split('\t');
    const commit = commits.at(-1);
    if (isDoc(file)) commit.docs += Number(added) || 0;
    if (!isCode(file)) continue;
    commit.added += Number(added) || 0;
    commit.removed += Number(removed) || 0;
  }
}
const list = commits.filter((c) => !since || c.date >= since);
const sum = (key) => list.reduce((total, c) => total + c[key], 0);
const removed = sum('removed');
const sizes = list
  .map((c) => c.added + c.removed)
  .filter((n) => n > 0)
  .sort((a, b) => a - b);
const at = (p) => sizes[Math.min(sizes.length - 1, Math.floor(sizes.length * p))] ?? 0;
const n = (value) => value.toLocaleString('ko-KR');

console.log(`커밋 ${n(list.length)}개 (${list.at(-1)?.date} ~ ${list[0]?.date})`);
console.log(`코드 +${n(sum('added'))} −${n(removed)}줄 · 문서 +${n(sum('docs'))}줄`);
console.log(`커밋 크기: 가운데 ${n(at(0.5))}줄, 큰 쪽 10%는 ${n(at(0.9))}줄 넘음\n`);
console.log('지운 줄이 많은 커밋 (다시 한 일)');
let running = 0;
for (const c of [...list].sort((a, b) => b.removed - a.removed).slice(0, 8)) {
  running += c.removed;
  const share = Math.round((running / Math.max(1, removed)) * 100);
  console.log(`  −${n(c.removed).padStart(6)}  누적 ${share}%  ${c.date} ${c.hash} ${c.title}`);
}
