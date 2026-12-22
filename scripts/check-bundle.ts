/**
 * `npm run check:bundle` — 첫 화면에 필요한 JS가 200KB(gzip) 이하인지 본다(PLAN §7, M7-06).
 * index.html이 바로 부르는 파일만 센다. 뒤에서 미리 받는 묶음은 참고로 보인다.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 200;
const dist = join(import.meta.dirname, '..', 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const files = readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js'));
const size = (f: string) => gzipSync(readFileSync(join(dist, 'assets', f))).length / 1024;
const first = files.filter((f) => html.includes(f));
const firstKb = first.reduce((n, f) => n + size(f), 0);
const restKb = files.filter((f) => !first.includes(f)).reduce((n, f) => n + size(f), 0);
console.log(
  `첫 화면 JS ${firstKb.toFixed(1)}KB / ${LIMIT_KB}KB (gzip), 뒤에서 받는 JS ${restKb.toFixed(1)}KB`,
);
if (first.length === 0 || firstKb > LIMIT_KB) {
  console.error('첫 화면 JS가 너무 큽니다. 새 화면은 src/ui/chunks.tsx의 묶음에 넣어 주세요.');
  process.exit(1);
}
